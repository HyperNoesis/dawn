/* Lab only: see the cut-out over a background, from the camera or from a video file, and record the result. */
import { EffectsPipeline } from '../vendor/longpipe/dist/longpipe-pipeline.js';

const box = document.createElement('section');
box.innerHTML = `<h1>Cut-out preview</h1>
<p class="sub">Stop the test above first. Pick a source and a background.</p>
<div class="row">
  <label>Video file (empty = camera)<input type="file" id="pvFile" accept="video/*"></label>
  <label>Background<select id="pvBg"><option value="blur">blur</option><option value="green">green</option><option value="room">moving room</option><option value="photo">my photo</option></select></label>
  <label>My photo<input type="file" id="pvPhoto" accept="image/*"></label>
  <label>Model<select id="pvTier"><option>auto</option><option>xs</option><option>small</option><option>medium</option><option>large</option><option>xl</option></select></label>
</div>
<div class="row"><button id="pvGo" class="primary">Show cut-out</button><button id="pvRec" disabled>Record</button><button id="pvStop" disabled>Stop preview</button></div>
<p class="sub" id="pvInfo" role="status"></p>
<video id="pvOut" muted playsinline style="max-height:70vh;background:#000"></video>
<p><a id="pvSave" hidden>Save recording</a></p>`;
document.querySelector('#errors').before(box);
const $ = (id) => box.querySelector('#' + id);
let pipe, source, rec, timer, src, room, frames = 0, gen = 0;

async function background() {
  const kind = $('pvBg').value;
  if (kind === 'green') return { color: '#00b140' };
  if (kind === 'photo' && $('pvPhoto').files[0]) return { image: await createImageBitmap($('pvPhoto').files[0]) };
  if (kind === 'room') {
    room = document.createElement('video'); room.muted = room.loop = room.playsInline = true;
    room.src = 'assets/videorooms/sunset-beach.mp4'; await room.play();
    return { image: await createImageBitmap(room) };
  }
  return 'blur';
}

async function input() {
  const file = $('pvFile').files[0];
  if (!file) return navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, frameRate: { ideal: 30 }, facingMode: 'user' } });
  src = document.createElement('video'); src.muted = src.loop = src.playsInline = true;
  src.src = URL.createObjectURL(file); await src.play();
  return src.captureStream ? src.captureStream() : src.mozCaptureStream();
}

function stop() {
  gen++; clearInterval(timer);
  if (rec && rec.state !== 'inactive') rec.stop();
  if (pipe) pipe.destroy();
  if (source) source.getTracks().forEach((t) => t.stop());
  [src, room].forEach((v) => { if (v) { v.pause(); v.removeAttribute('src'); } });
  pipe = source = src = room = null;
  $('pvGo').disabled = false; $('pvRec').disabled = $('pvStop').disabled = true; $('pvRec').textContent = 'Record';
}

$('pvGo').onclick = async () => {
  stop(); const mine = gen;
  $('pvGo').disabled = true; $('pvStop').disabled = false; $('pvInfo').textContent = 'Starting\u2026';
  try {
    const stream = await input();
    if (mine !== gen) return stream.getTracks().forEach((t) => t.stop());
    source = stream;
    const opts = { background: await background(), weightsBaseUrl: new URL('models/longpipe/', location.href).href };
    if ($('pvTier').value !== 'auto') opts.preset = $('pvTier').value;
    if (mine !== gen) return;
    const p = pipe = new EffectsPipeline(new MediaStream(source.getVideoTracks()), opts);
    const info = await p.ready;
    if (mine !== gen) return;
    const out = $('pvOut'); out.srcObject = p.stream; await out.play();
    $('pvRec').disabled = false;
    let last = performance.now(), busy = false; frames = 0;
    const count = () => { if (mine !== gen) return; frames++; out.requestVideoFrameCallback(count); };
    out.requestVideoFrameCallback(count);
    timer = setInterval(async () => {
      const now = performance.now();
      if (now - last >= 1000) { $('pvInfo').textContent = `${info.preset} \u00b7 ${info.backend} \u00b7 ${Math.round(frames * 1000 / (now - last))} fps`; frames = 0; last = now; }
      if (room && !busy) { busy = true; try { const image = await createImageBitmap(room); if (mine === gen) await p.setBackground({ image }); } catch (e) {} busy = false; }
    }, 100);
  } catch (e) { if (mine === gen) { stop(); $('pvInfo').textContent = 'Could not start: ' + (e.message || e); } }
};

$('pvRec').onclick = () => {
  if (rec && rec.state !== 'inactive') { rec.stop(); $('pvRec').textContent = 'Record'; return; }
  const chunks = [], r = rec = new MediaRecorder($('pvOut').srcObject);
  r.ondataavailable = (e) => chunks.push(e.data);
  r.onstop = () => {
    const a = $('pvSave'), type = r.mimeType || 'video/webm';
    a.href = URL.createObjectURL(new Blob(chunks, { type })); a.download = 'cutout.' + (type.includes('mp4') ? 'mp4' : 'webm'); a.hidden = false;
  };
  r.start(); $('pvRec').textContent = 'Stop recording';
};
$('pvStop').onclick = () => { stop(); $('pvInfo').textContent = ''; };
addEventListener('pagehide', stop);
