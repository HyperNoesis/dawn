// Longpipe lab (A): stock upstream EffectsPipeline on the phone camera, with measured fps and every error shown.
import { EffectsPipeline, PRESETS } from '../vendor/longpipe/dist/longpipe-pipeline.js';

const $ = (id) => document.getElementById(id);
const log = (...a) => { $('log').textContent += '\n' + a.join(' '); $('log').scrollTop = 1e9; };
const err = (m) => { $('errors').textContent += m + '\n'; };
const report = { page: 'longpipe-lab A (stock EffectsPipeline)', ua: navigator.userAgent, started: null, ready: null, errors: [], sweep: [] };
let pipeline = null, stream = null, meters = null;

// Counts frames actually presented by a <video> using requestVideoFrameCallback; returns a getter for fps over the last window.
function meter(video) {
  const times = [];
  let live = true;
  const tick = (_now, md) => { if (!live) return; times.push(performance.now()); while (times.length && times[0] < performance.now() - 2000) times.shift(); video.requestVideoFrameCallback(tick); };
  if (!video.requestVideoFrameCallback) return { fps: () => NaN, stop() {} };
  video.requestVideoFrameCallback(tick);
  return { fps: () => (times.length > 1 ? (times.length - 1) * 1000 / (times[times.length - 1] - times[0]) : 0), stop() { live = false; } };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fmt = (n) => (Number.isFinite(n) ? n.toFixed(1) : 'n/a');

async function start() {
  $('start').disabled = true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: $('cam').value, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
    const s = stream.getVideoTracks()[0].getSettings();
    report.camera = { w: s.width, h: s.height, fps: s.frameRate };
    log('camera', s.width + 'x' + s.height, '@', s.frameRate);
    $('inVid').srcObject = stream; await $('inVid').play();
    const bgv = $('bg').value; const bg = bgv === 'green' ? { color: '#00b140' } : bgv === 'matte' ? 'matte' : 'blur';
    const tier = $('tier').value;
    const opts = {
      background: bg, backend: $('backend').value === 'auto' ? 'auto' : $('backend').value,
      weightsBaseUrl: new URL('models/longpipe/', location.href).href, debug: false,
      onError: (e) => { const m = `[${e.type}${e.fatal ? ' FATAL' : ''}] ${e.message || ''}`; err(m); report.errors.push(m); },
      onRecovered: (i) => log('recovered', JSON.stringify(i)),
    };
    if (tier !== 'auto') opts.preset = tier;
    const t0 = performance.now();
    pipeline = new EffectsPipeline(stream, opts);
    $('outVid').srcObject = pipeline.stream; await $('outVid').play().catch(() => {});
    const info = await pipeline.ready;
    report.ready = { ms: Math.round(performance.now() - t0), info };
    log('ready in', report.ready.ms, 'ms', JSON.stringify(info));
    $('backendOut').textContent = info.backend || '?';
    meters = { in: meter($('inVid')), out: meter($('outVid')) };
    setInterval(() => { $('fpsIn').textContent = fmt(meters.in.fps()); $('fpsOut').textContent = fmt(meters.out.fps()); }, 500);
    $('sweep').disabled = $('copy').disabled = $('stop').disabled = false;
  } catch (e) { err('start failed: ' + (e && e.message || e)); report.errors.push('start: ' + (e && e.message)); $('start').disabled = false; }
}

async function sweep() {
  $('sweep').disabled = true;
  const names = ['auto', 'xs', 'small', 'medium'];
  for (const name of names) {
    try {
      log('sweep ->', name);
      await pipeline.setPreset(name);
      await sleep(3000);                      // warm-up (autotune / weights / flow warm-up)
      const samples = [];
      for (let i = 0; i < 8; i++) { await sleep(1000); samples.push(meters.out.fps()); }
      let stats = null; try { stats = await pipeline.getStats(); } catch (e) { stats = { error: String(e.message || e) }; }
      const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
      report.sweep.push({ tier: name, outFpsAvg: +avg.toFixed(1), outFpsMin: +Math.min(...samples).toFixed(1), camFps: +meters.in.fps().toFixed(1), stats });
      log(name, 'out fps avg', fmt(avg), 'cam', fmt(meters.in.fps()));
    } catch (e) { err(`sweep ${name}: ${e.message || e}`); report.sweep.push({ tier: name, error: String(e.message || e) }); }
  }
  $('sweep').disabled = false;
  log('sweep done. Tap Copy report.');
}

async function copy() {
  const txt = JSON.stringify(report, null, 1);
  try { await navigator.clipboard.writeText(txt); log('report copied'); } catch (e) { $('log').textContent = txt; log('(clipboard blocked: report shown above, select and copy it)'); }
}
function stop() { try { pipeline && pipeline.destroy(); } catch (_) {} if (stream) stream.getTracks().forEach((t) => t.stop()); location.reload(); }

$('start').onclick = start; $('sweep').onclick = sweep; $('copy').onclick = copy; $('stop').onclick = stop;
log('presets:', JSON.stringify(PRESETS.map((p) => p.model)));
