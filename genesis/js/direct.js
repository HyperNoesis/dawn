// Genesis Direct: upstream Longpipe EffectsPipeline exactly as the official demo uses it (camera in, finished picture out).
// Longpipe cuts out the person, places the background and outputs the picture in one GPU step; this page only shows it.
import { EffectsPipeline } from '../vendor/longpipe/dist/longpipe-pipeline.js';

const $ = (id) => document.getElementById(id);
const SCENES = [
  ['scene-premium-talkshow', 'Talk show'], ['scene-news-desk', 'News desk'], ['scene-premium-tech', 'Tech'], ['scene-premium-podcast', 'Podcast'],
  ['scene-premium-minimal', 'Minimal studio'], ['scene-premium-library', 'Library'], ['scene-premium-living', 'Living room'],
  ['scene-premium-classroom', 'Classroom'], ['scene-premium-stage', 'Stage'], ['scene-premium-terrace', 'Terrace'],
  ['scene-exec-office', 'Executive office'], ['scene-office-bright', 'Bright office'], ['outdoor', 'Outdoor'], ['newsroom', 'Newsroom']
];
for (const [f, label] of SCENES) { const o = document.createElement('option'); o.value = 'assets/environments/' + f + '.jpg'; o.textContent = label; $('scene').appendChild(o); }

let stream = null, pipeline = null, mode = 'scene', userImg = null, userVid = null;
let recorder = null, chunks = [], recStart = 0, recTimer = 0, building = false;
const err = (m) => { $('err').textContent = m ? String(m) : ''; };
const fmt = (n) => (Number.isFinite(n) ? n.toFixed(0) : '-');

function meter(video, onFps) {
  const t = []; if (!video.requestVideoFrameCallback) return;
  const tick = () => { const n = performance.now(); t.push(n); while (t.length && t[0] < n - 2000) t.shift(); video.requestVideoFrameCallback(tick); };
  video.requestVideoFrameCallback(tick);
  setInterval(() => onFps(t.length > 1 ? (t.length - 1) * 1000 / (t[t.length - 1] - t[0]) : 0), 700);
}

function currentBackground() {
  if (mode === 'blur') return 'blur';
  if (mode === 'none') return 'none';
  if (mode === 'color') return { color: $('color').value };
  if (mode === 'myimage' && userImg) return { image: userImg };
  if (mode === 'myvideo' && userVid) return { video: userVid };
  return { image: $('scene').value };
}

async function buildPipeline() {
  if (building) return; building = true; err('');
  try {
    if (recorder) stopRecording();
    if (pipeline) { try { pipeline.destroy(); } catch (_) {} pipeline = null; }
    $('msg').style.display = 'flex'; $('msg').textContent = 'Starting Longpipe…';
    const tier = $('tier').value;
    const opts = {
      background: currentBackground(),
      weightsBaseUrl: new URL('models/longpipe/', location.href).href,
      onError: (e) => err(`[${e.type}${e.fatal ? ' FATAL' : ''}] ${e.message || ''}`),
    };
    if (tier !== 'auto') opts.preset = tier;
    pipeline = new EffectsPipeline(stream, opts);
    $('outVid').srcObject = pipeline.stream; await $('outVid').play().catch(() => {});
    const info = await pipeline.ready;
    if (!info || info.backend === 'none') throw new Error('Longpipe found no usable GPU backend on this browser.');
    $('msg').style.display = 'none';
    const b = $('badge'); b.style.display = 'block'; b.dataset.info = `${String(info.preset || tier).toUpperCase()} · ${String(info.backend).toUpperCase()}`;
    b.textContent = b.dataset.info;
  } catch (e) { err('Longpipe failed: ' + (e && e.message || e)); $('msg').textContent = 'Longpipe could not start. Details below.'; }
  finally { building = false; }
}

async function start() {
  $('start').disabled = true; err('');
  try {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    const video = { facingMode: $('cam').value, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
    try { stream = await navigator.mediaDevices.getUserMedia({ video, audio: true }); }
    catch (_) { stream = await navigator.mediaDevices.getUserMedia({ video, audio: false }); }   // no mic: still works, recording is silent
    $('inVid').srcObject = stream; await $('inVid').play().catch(() => {});
    $('ctl').style.display = $('ctl2').style.display = 'block';
    $('start').textContent = 'Camera on'; 
    await buildPipeline();
    meter($('outVid'), (f) => { if ($('badge').dataset.info) $('badge').textContent = $('badge').dataset.info + ' · ' + fmt(f) + ' fps'; });
  } catch (e) { err('Could not start the camera: ' + (e && e.message || e)); $('start').disabled = false; }
}

async function applyBackground() {
  if (!pipeline) return;
  try { await pipeline.setBackground(currentBackground()); err(''); } catch (e) { err('Background failed: ' + (e && e.message || e)); }
}
function pick(m) { mode = m; document.querySelectorAll('#bgChips button').forEach((b) => b.classList.toggle('on', b.dataset.bg === m)); applyBackground(); }

document.querySelectorAll('#bgChips button').forEach((b) => { b.onclick = () => pick(b.dataset.bg); });
$('scene').onchange = () => pick('scene');
$('color').oninput = () => { if (mode !== 'color') mode = 'color'; pick('color'); };
$('imgFile').onchange = (e) => { const f = e.target.files[0]; if (!f) return; createImageBitmap(f).then((bm) => { userImg = bm; pick('myimage'); }).catch((x) => err('Could not read that image: ' + x.message)); };
$('vidFile').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { userVid = { data: await f.arrayBuffer(), type: f.type || 'video/mp4' }; pick('myvideo'); } catch (x) { err('Could not read that video: ' + x.message); } };
$('tier').onchange = () => stream && buildPipeline();
$('cam').onchange = async () => { if (!stream) return; $('start').disabled = false; await start(); };

function stopRecording() { if (recorder && recorder.state !== 'inactive') recorder.stop(); }
$('rec').onclick = () => {
  if (recorder && recorder.state !== 'inactive') { stopRecording(); return; }
  if (!pipeline) return;
  const types = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const mime = types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  try { recorder = new MediaRecorder(pipeline.stream, mime ? { mimeType: mime, videoBitsPerSecond: 4e6 } : { videoBitsPerSecond: 4e6 }); }
  catch (e) { err('Recording is not supported here: ' + e.message); return; }
  chunks = []; $('dl').textContent = '';
  recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  recorder.onstop = () => {
    clearInterval(recTimer); $('recTag').style.display = 'none'; $('rec').textContent = 'Record'; $('rec').classList.remove('stop');
    const type = recorder.mimeType || 'video/webm'; const blob = new Blob(chunks, { type }); const ext = /mp4/.test(type) ? 'mp4' : 'webm';
    const a = document.createElement('a'); a.className = 'dl'; a.href = URL.createObjectURL(blob); a.download = 'genesis-direct-' + Date.now() + '.' + ext; a.textContent = 'Download recording (' + (blob.size / 1048576).toFixed(1) + ' MB)';
    $('dl').textContent = ''; $('dl').appendChild(a); recorder = null;
  };
  recorder.start(1000); recStart = Date.now();
  $('rec').textContent = 'Stop'; $('rec').classList.add('stop'); $('recTag').style.display = 'block';
  recTimer = setInterval(() => { const s = Math.floor((Date.now() - recStart) / 1000); $('recTag').textContent = 'REC ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }, 500);
};
$('start').onclick = start;
