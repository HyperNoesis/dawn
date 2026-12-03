// Longpipe lab. Mode A: stock upstream EffectsPipeline (blur). Mode B: the Genesis path (matte output + GPU alpha converter).
// Same fps meter for both so the numbers are comparable. Every error is shown.
import { EffectsPipeline, PRESETS } from '../vendor/longpipe/dist/longpipe-pipeline.js?v=284d3c6-m1';

const $ = (id) => document.getElementById(id);
const log = (...a) => { $('log').textContent += '\n' + a.join(' '); $('log').scrollTop = 1e9; };
const err = (m) => { $('errors').textContent += m + '\n'; };
const report = { page: 'longpipe-lab', ua: navigator.userAgent, mode: null, ready: null, errors: [], sweep: [] };
let pipeline = null, provider = null, stream = null, running = false, outTimes = [], inMeter = null, outMeter = null;

function videoMeter(video) {
  const times = []; let live = true;
  const tick = () => { if (!live) return; const n = performance.now(); times.push(n); while (times.length && times[0] < n - 2000) times.shift(); video.requestVideoFrameCallback(tick); };
  if (!video.requestVideoFrameCallback) return { fps: () => NaN, stop() {} };
  video.requestVideoFrameCallback(tick);
  return { fps: () => (times.length > 1 ? (times.length - 1) * 1000 / (times[times.length - 1] - times[0]) : 0), stop() { live = false; } };
}
const loopMeter = { mark() { const n = performance.now(); outTimes.push(n); while (outTimes.length && outTimes[0] < n - 2000) outTimes.shift(); }, fps: () => (outTimes.length > 1 ? (outTimes.length - 1) * 1000 / (outTimes[outTimes.length - 1] - outTimes[0]) : 0) };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (n) => (Number.isFinite(n) ? n.toFixed(1) : 'n/a');
const outFps = () => (report.mode === 'B' ? loopMeter.fps() : outMeter.fps());

async function start() {
  $('start').disabled = true;
  const mode = $('mode').value; report.mode = mode; report.tierAsked = $('tier').value; report.backendAsked = $('backend').value;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: $('cam').value, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    const s = stream.getVideoTracks()[0].getSettings();
    report.camera = { w: s.width, h: s.height, fps: s.frameRate };
    log('mode', mode, '| camera', s.width + 'x' + s.height, '@', s.frameRate);
    $('inVid').srcObject = stream; await $('inVid').play();
    inMeter = videoMeter($('inVid'));
    const t0 = performance.now();
    const tier = $('tier').value, backend = $('backend').value;
    if (mode === 'A') {
      const opts = { background: 'blur', backend, weightsBaseUrl: new URL('models/longpipe/', location.href).href,
        onError: (e) => { const m = `[${e.type}${e.fatal ? ' FATAL' : ''}] ${e.message || ''}`; err(m); report.errors.push(m); } };
      if (tier !== 'auto') opts.preset = tier;
      pipeline = new EffectsPipeline(stream, opts);
      $('outVid').srcObject = pipeline.stream; await $('outVid').play().catch(() => {});
      const info = await pipeline.ready;
      report.ready = { ms: Math.round(performance.now() - t0), info };
      $('backendOut').textContent = info.backend || '?';
      outMeter = videoMeter($('outVid'));
      log('ready in', report.ready.ms, 'ms', JSON.stringify(info));
    } else {
      provider = new window.VS.LongpipeSegmentationProvider({ tier, backend });
      await provider.initialize();
      report.ready = { ms: Math.round(performance.now() - t0), backend: provider.backend, dtype: provider.dtype, tier: provider.resolvedTier };
      $('backendOut').textContent = provider.backend;
      $('outVid').hidden = true; $('maskView').hidden = false; $('outTag').textContent = 'Longpipe matte (Genesis)';
      log('ready in', report.ready.ms, 'ms', JSON.stringify(report.ready));
      running = true; runB();
    }
    setInterval(() => { $('fpsIn').textContent = fmt(inMeter.fps()); $('fpsOut').textContent = fmt(outFps()); if (provider) $('lagOut').textContent = provider.lastLagMs == null ? '-' : provider.lastLagMs; }, 500);
    $('sweep').disabled = $('copy').disabled = $('stop').disabled = false;
  } catch (e) { err('start failed: ' + (e && e.message || e)); report.errors.push('start: ' + (e && e.message)); $('start').disabled = false; }
}

// Mode B loop = exactly what Genesis does: ask for a mask, get an alpha canvas. The preview copy is for looking only.
async function runB() {
  const view = $('maskView'), vctx = view.getContext('2d');
  let n = 0;
  while (running) {
    try {
      const r = await provider.segment($('inVid'));
      loopMeter.mark();
      if ((n++ % 3) === 0) { const m = r.segmentationMask; if (view.width !== m.width) { view.width = m.width; view.height = m.height; } vctx.clearRect(0, 0, view.width, view.height); vctx.fillStyle = '#000'; vctx.fillRect(0, 0, view.width, view.height); vctx.drawImage(m, 0, 0); }
    } catch (e) { err('segment: ' + (e && e.message || e)); report.errors.push(String(e && e.message || e)); await sleep(500); }
  }
}

async function sweep() {
  $('sweep').disabled = true;
  for (const name of ['auto', 'xs', 'small', 'medium']) {
    try {
      log('sweep ->', name);
      if (report.mode === 'A') await pipeline.setPreset(name); else await provider.setTier(name);
      await sleep(3000);
      const samples = [];
      for (let i = 0; i < 8; i++) { await sleep(1000); samples.push(outFps()); }
      let stats = null; try { stats = report.mode === 'A' ? await pipeline.getStats() : await provider.getStats(); } catch (e) { stats = { error: String(e.message || e) }; }
      const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
      const row = { tier: name, outFpsAvg: +avg.toFixed(1), outFpsMin: +Math.min(...samples).toFixed(1), camFps: +inMeter.fps().toFixed(1), stats };
      if (provider) { row.lagMs = provider.lastLagMs; row.coverage = provider.lastCoverage; row.resolved = provider.resolvedTier; }
      report.sweep.push(row);
      log(name, 'out fps avg', fmt(avg), 'cam', fmt(inMeter.fps()));
    } catch (e) { err(`sweep ${name}: ${e.message || e}`); report.sweep.push({ tier: name, error: String(e.message || e) }); }
  }
  $('sweep').disabled = false; log('sweep done. Tap Copy report.');
}

async function copy() {
  const txt = JSON.stringify(report, null, 1);
  try { await navigator.clipboard.writeText(txt); log('report copied'); } catch (e) { $('log').textContent = txt; log('(clipboard blocked: report shown above, select and copy it)'); }
}
function stop() { running = false; try { pipeline && pipeline.destroy(); provider && provider.dispose(); } catch (_) {} if (stream) stream.getTracks().forEach((t) => t.stop()); location.reload(); }

$('start').onclick = start; $('sweep').onclick = sweep; $('copy').onclick = copy; $('stop').onclick = stop;
log('tiers:', JSON.stringify(PRESETS.map((p) => p.model)));
