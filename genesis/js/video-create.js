import { check, generate, cancel } from './services/video-engine.js';
import { generateOnline } from './services/video-online.js';

const $ = (id) => document.getElementById(id);
const IDEAS = [
  ['Beach', 'A calm tropical beach at golden hour, gentle waves, palm leaves swaying, static camera, no people, photorealistic'],
  ['Rainy lounge', 'A cosy modern living room at night, warm lamps, rain running down a large window, static camera, no people, photorealistic'],
  ['City night', 'A city skyline at night seen from a high studio window, soft moving traffic lights, static camera, no people, photorealistic'],
  ['Garden', 'A quiet green garden in morning light, leaves moving in a light breeze, static camera, no people, photorealistic'],
];
const QUALITY = {
  test: { long: 416, short: 240, frames: 33, steps: 20 },
  standard: { long: 832, short: 480, frames: 33, steps: 30 },
  full: { long: 832, short: 480, frames: 81, steps: 30 },
};
const STAGES = { text_encoder: 'Reading your words', transformer: 'Getting ready', denoise: 'Painting the video', vae: 'Finishing the frames' };
const state = { where: 'online', seconds: '3', detail: 'fast', abort: null, shape: 'wide', quality: 'test', busy: false, supported: false, blob: null, url: '', name: '', timer: 0 };

function pick(group, key, value) {
  state[key] = value;
  group.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === value)));
}
for (const [label, text] of IDEAS) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'is-chip'; b.textContent = label;
  b.onclick = () => { $('vcPrompt').value = text; refresh(); };
  $('vcIdeas').appendChild(b);
}
$('vcShape').onclick = (e) => { const b = e.target.closest('button'); if (b && !state.busy) { pick($('vcShape'), 'shape', b.dataset.v); $('vcStage').dataset.shape = state.shape; } };
$('vcQuality').onclick = (e) => { const b = e.target.closest('button'); if (b && !state.busy) pick($('vcQuality'), 'quality', b.dataset.v); };

for (const [id, key] of [['vcWhere', 'where'], ['vcSeconds', 'seconds'], ['vcDetail', 'detail']]) {
  $(id).onclick = (e) => { const b = e.target.closest('button'); if (b && !state.busy) { pick($(id), key, b.dataset.v); refresh(); } };
}
const downloaded = () => { try { return localStorage.getItem('genesis.video.model') === '1'; } catch (e) { return false; } };
function refresh() {
  $('vcCount').textContent = $('vcPrompt').value.length + ' / 600';
  const online = state.where === 'online';
  $('vcSecondsRow').hidden = $('vcDetailRow').hidden = $('vcOnlineNote').hidden = !online;
  $('vcQualityRow').hidden = $('vcDevice').hidden = online;
  $('vcConsentRow').hidden = online || downloaded();
  $('vcMake').disabled = state.busy || !$('vcPrompt').value.trim() || !(online || (state.supported && (downloaded() || $('vcConsent').checked)));
}
$('vcPrompt').oninput = refresh;
$('vcConsent').onchange = refresh;

function status(text) { $('vcStatus').textContent = text; }
function progress(label, ratio) {
  $('vcStep').textContent = label;
  const bar = $('vcBar');
  if (ratio == null) bar.removeAttribute('value'); else bar.value = ratio;
}
function onDownload(e) {
  if (e.phase === 'download' && e.total && e.loaded != null) {
    progress((e.fromCache ? 'Opening saved files' : 'Downloading (first time only)') + ' · ' + Math.round(100 * e.loaded / e.total) + '% of this part', e.loaded / e.total);
  }
}
function onStage(stage, step, total) {
  if (stage === 'denoise' && step !== undefined && total) progress(STAGES.denoise + ' · step ' + step + ' of ' + total, step / total);
  else progress(STAGES[stage] || 'Working', null);
}

let wake = null;
function busy(on) {
  state.busy = on;
  $('vcWait').classList.toggle('is-on', on);
  $('vcEmpty').hidden = on || !!state.blob;
  $('vcResult').hidden = on || !state.blob;
  $('vcActions').hidden = on || !state.blob;
  clearInterval(state.timer);
  if (on) {
    const t0 = Date.now();
    state.timer = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); $('vcTime').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }, 1000);
    $('vcTime').textContent = '0:00';
    if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => { wake = w; }).catch(() => {});
  } else if (wake) { wake.release().catch(() => {}); wake = null; }
  refresh();
}
window.addEventListener('beforeunload', (e) => { if (state.busy) { e.preventDefault(); e.returnValue = ''; } });

$('vcMake').onclick = async () => {
  const q = QUALITY[state.quality], wide = state.shape === 'wide', prompt = $('vcPrompt').value.trim();
  const online = state.where === 'online';
  state.abort = online ? new AbortController() : null;
  busy(true); status('Working'); progress('Starting', null);
  try {
    const blob = online
      ? await generateOnline({ prompt, seconds: +state.seconds, shape: state.shape, detail: state.detail, signal: state.abort.signal })
      : await generate({ prompt, width: wide ? q.long : q.short, height: wide ? q.short : q.long, frames: q.frames, steps: q.steps, onDownload, onStage });
    if (!online) { try { localStorage.setItem('genesis.video.model', '1'); } catch (e) {} }
    if (state.url) URL.revokeObjectURL(state.url);
    state.blob = blob; state.url = URL.createObjectURL(blob); state.name = prompt.slice(0, 40);
    $('vcResult').src = state.url;
    status('Done');
  } catch (e) {
    const stopped = e && e.name === 'AbortError';
    status(stopped ? 'Cancelled' : 'Did not work');
    $('vcError').hidden = stopped;
    $('vcError').textContent = stopped ? '' : online ? String((e && e.message) || e).slice(0, 180) : 'This device could not finish it. Try Quick test, close other tabs, then try again. (' + String((e && e.message) || e).slice(0, 180) + ')';
  } finally { busy(false); }
};
$('vcMake').addEventListener('click', () => { $('vcError').hidden = true; });
$('vcCancel').onclick = () => { status('Stopping'); if (state.abort) state.abort.abort(); else cancel(); };

$('vcDownload').onclick = () => {
  const a = document.createElement('a'); a.href = state.url; a.download = 'genesis-video.mp4'; a.click();
};
/* Same store that js/video-rooms.js reads, so the clip appears in Studio as a moving room. */
$('vcUse').onclick = () => {
  const id = 'video:' + Date.now().toString(36);
  const fail = () => status('Not enough storage. Download it instead.');
  const open = indexedDB.open('genesis-video-rooms', 1);
  open.onupgradeneeded = () => open.result.createObjectStore('v', { keyPath: 'id' });
  open.onerror = fail;
  open.onsuccess = () => {
    const db = open.result, t = db.transaction('v', 'readwrite');
    t.objectStore('v').put({ id, name: state.name || 'My video', blob: state.blob });
    t.oncomplete = () => { db.close(); location.href = 'studio.html?env=' + encodeURIComponent(id); };
    t.onerror = t.onabort = () => { db.close(); fail(); };
  };
};

refresh();
if (window.VS && window.VS.renderNav) window.VS.renderNav('video'); // also sends signed-out visitors to sign in
check().then((r) => {
  state.supported = r.ok;
  const weak = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const note = $('vcDevice');
  note.dataset.tone = !r.ok ? 'bad' : weak ? 'warn' : 'good';
  note.textContent = !r.ok ? 'Video creation can’t run here. ' + (r.reason || '')
    : weak ? 'This looks like a phone or tablet. It may run out of memory and close the page. A computer with a good graphics card works best.'
    : 'This browser can try it. Speed depends on your graphics card.';
  refresh();
});
