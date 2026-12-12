// Record from the camera. The clip goes through the same import path as a picked file.
import { pickMime, recordingName, cameraMessage, formatClock, TICKS } from './media-logic.js';
const MAX_SEC = 600; // keep the recording in memory, so cap it
const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

// onFile(File) gets the finished recording; say(text) shows a status line outside the dialog.
export function openRecorder(onFile, say) {
  if (!canRecord()) return say('This browser cannot record video. Record with your camera app, then import the clip.');
  let stream = null, rec = null, chunks = [], blob = null, url = null, facing = 'user', tick = null, began = 0;
  const video = make('video', { muted: true, playsInline: true, autoplay: true });
  const note = make('p', { role: 'status', textContent: 'Starting the camera.' });
  const clock = make('output', { textContent: '0:00' });
  const btn = (text, fn) => make('button', { type: 'button', className: 'k-btn', textContent: text, onclick: fn });
  const record = btn('Record', () => (rec ? stop() : start()));
  const flip = btn('Switch camera', async () => { facing = facing === 'user' ? 'environment' : 'user'; await camera(); });
  const use = btn('Use clip', () => { const f = new File([blob], recordingName(blob.type), { type: blob.type }); d.close(); onFile(f); });
  const retake = btn('Retake', async () => { discard(); await camera(); });
  const cancel = btn('Cancel', () => d.close());
  use.classList.add('primary'); record.classList.add('primary');
  const d = make('dialog', { className: 'k-menu recorder' }, make('h2', { textContent: 'Record' }), video, clock, note, make('div', { className: 'row' }, record, flip, use, retake, cancel));
  d.setAttribute('aria-label', 'Record from camera');

  const show = mode => { // 'live' | 'recording' | 'review'
    record.hidden = mode === 'review'; record.textContent = mode === 'recording' ? 'Stop' : 'Record';
    flip.hidden = mode !== 'live'; use.hidden = retake.hidden = mode !== 'review'; cancel.hidden = false;
  };
  const stopStream = () => { stream?.getTracks().forEach(t => t.stop()); stream = null; };
  function discard() { if (url) URL.revokeObjectURL(url); url = blob = null; chunks = []; video.controls = false; video.removeAttribute('src'); clock.textContent = '0:00'; }
  async function camera() {
    stopStream(); show('live'); record.disabled = true;
    const ask = audio => navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio });
    try {
      try { stream = await ask(true); } catch (e) {
        if (e.name !== 'NotFoundError') throw e;
        stream = await ask(false); note.textContent = 'No microphone found. This clip will have no sound.'; // camera works, microphone missing
      }
    } catch (e) { note.textContent = cameraMessage(e); return; }
    if (!d.open) return stopStream(); // closed while the permission prompt was up
    video.srcObject = stream; video.muted = true; await video.play().catch(() => {});
    if (!note.textContent.startsWith('No microphone')) note.textContent = 'Ready.';
    record.disabled = false;
  }
  function start() {
    const type = pickMime(m => MediaRecorder.isTypeSupported(m));
    try { rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined); } catch { return void (note.textContent = 'This camera cannot be recorded in this browser.'); }
    chunks = []; rec.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    rec.onerror = () => { note.textContent = 'Recording stopped because of an error.'; stop(); };
    rec.onstop = () => {
      clearInterval(tick); const r = rec; rec = null;
      if (!chunks.length) { note.textContent = 'Nothing was recorded. Try again.'; return void show('live'); }
      blob = new Blob(chunks, { type: r.mimeType || type || 'video/webm' }); url = URL.createObjectURL(blob);
      stopStream(); video.srcObject = null; video.muted = false; video.controls = true; video.src = url; show('review');
      note.textContent = `Recorded ${clock.textContent}. Use it, or retake.`;
    };
    rec.start(1000); began = performance.now(); show('recording'); note.textContent = 'Recording.';
    tick = setInterval(() => {
      const s = (performance.now() - began) / 1000; clock.textContent = formatClock(s * TICKS);
      if (s >= MAX_SEC) { note.textContent = 'Stopped at 10 minutes.'; stop(); }
    }, 250);
  }
  function stop() { if (rec && rec.state !== 'inactive') rec.stop(); }
  d.addEventListener('close', () => { clearInterval(tick); if (rec && rec.state !== 'inactive') { rec.onstop = null; rec.stop(); } rec = null; stopStream(); discard(); d.remove(); });
  document.body.append(d); d.showModal(); camera();
}
