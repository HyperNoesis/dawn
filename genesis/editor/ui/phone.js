import { createBus, timelineCommands, formatTimecode, snapToFrame, secToTicks, ticksToSec } from '../core/index.js';
import { itemAt, sourceSec, projectFromClips, shellCommands, appendCommand } from './shell-logic.js';
import * as store from './shell-store.js';
import { exportProject } from './shell-export.js';
import * as k from './components/kit.js';
import { icon } from './components/icons.js';
const $ = id => document.getElementById(id), ZOOM = [8, 400];
let PX = 48; // pixels per second
const video = $('video'), tl = $('timeline'), track = $('track'), urls = {};
let bus = null, t = 0, selected = null, playing = false, shown = null, n = 0;
const items = () => bus ? bus.state.sequences.main.tracks[0].items : [];
const end = () => items().reduce((m, i) => Math.max(m, i.start + i.duration), 0);
const say = m => { $('msg').textContent = m; };
$('back').innerHTML = icon('back');

const iconButton = (name, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'k-icon'; b.setAttribute('aria-label', label); b.innerHTML = icon(name); b.onclick = fn; return b; };
const playBtn = iconButton('play', 'Play', () => setPlaying(!playing));
const undoBtn = iconButton('undo', 'Undo', () => { bus?.undo(); render(); save(); });
const redoBtn = iconButton('redo', 'Redo', () => { bus?.redo(); render(); save(); });
$('transport').querySelector('span').append(undoBtn, playBtn, redoBtn);

function run(cmd) { const r = bus.dispatch(cmd); say(r.ok ? '' : r.error.message); render(); if (r.ok) save(); }
let saving = Promise.resolve();
function save() {
  const copy = structuredClone(bus.state);
  saving = saving.then(() => store.saveProject(copy)).catch(() => say('Could not save. Free some storage on this device.'));
}
const trim = (id, edge, delta) => run({ type: 'main.trim', itemId: id, edge, delta: Math.round(delta) });
const at = () => snapToFrame(t, bus.state.fps);
const tools = [
  ['split', 'Split', s => run({ type: 'clip.split', itemId: s.id, at: at(), newId: `s${Date.now()}-${n++}` })],
  ['back', 'Trim start', s => trim(s.id, 'start', at() - s.start)],
  ['duration', 'Trim end', s => trim(s.id, 'end', at() - s.start - s.duration)],
  ['undo', 'Move left', s => run({ type: 'main.move', itemId: s.id, to: items().indexOf(s) - 1 })],
  ['redo', 'Move right', s => run({ type: 'main.move', itemId: s.id, to: items().indexOf(s) + 1 })],
  ['volume', 'Volume', s => openVolume(s)],
  ['delete', 'Delete', s => { selected = null; run({ type: 'clip.delete', itemIds: [s.id], ripple: true }); }],
].map(([ic, label, fn]) => { const b = k.tool(ic, label); b.onclick = () => { const s = items().find(i => i.id === selected); if (s) fn(s); }; return b; });
$('tools').append(...tools);

function openVolume(item) {
  const sheet = $('sheet'), s = k.slider('Volume %', { max: 200, value: Math.round(item.audio.gain * 100), def: 100 }), done = k.button('Done');
  s.querySelector('input').onchange = e => run({ type: 'item.set', itemId: item.id, path: ['audio', 'gain'], value: e.target.value / 100 });
  s.querySelector('input').addEventListener('input', e => { s.querySelector('output').textContent = e.target.value; });
  done.onclick = () => { sheet.hidden = true; };
  sheet.replaceChildren(s, done); sheet.hidden = false;
}
function preview() {
  const item = itemAt(items(), t);
  video.hidden = !item; if (!item) { shown = null; video.pause(); return; }
  const want = sourceSec(item, t);
  if (shown !== item.id) { shown = item.id; const url = urls[item.source.assetId]; if (video.src !== url) video.src = url; video.currentTime = want; }
  else if (!playing || Math.abs(video.currentTime - want) > 0.3) video.currentTime = want;
  video.volume = Math.min(1, item.audio.gain); video.playbackRate = item.source.timeMap.speed;
  if (playing && video.paused) video.play().catch(() => setPlaying(false));
}
function update() {
  $('time').textContent = formatTimecode(t, bus?.state.fps || { num: 30, den: 1 });
  tools.forEach(b => { b.disabled = !items().some(i => i.id === selected); });
  undoBtn.disabled = !bus?.canUndo(); redoBtn.disabled = !bus?.canRedo(); playBtn.disabled = !end();
  preview();
}
function render() {
  track.style.width = ticksToSec(end()) * PX + 'px';
  track.replaceChildren(...items().map(i => {
    const c = k.clip('video', bus.state.assets[i.source.assetId].name, { selected: i.id === selected });
    Object.assign(c.style, { left: ticksToSec(i.start) * PX + 'px', width: ticksToSec(i.duration) * PX - 2 + 'px' });
    movable(c, i);
    c.onclick = () => { selected = i.id; $('sheet').hidden = true; render(); };
    return c;
  }));
  const sel = items().find(i => i.id === selected);
  if (sel) for (const edge of ['start', 'end']) track.append(handle(sel, edge));
  t = Math.min(t, end()); shown = null; update();
}
let dragging = false;
tl.addEventListener('touchmove', e => { if (dragging) e.preventDefault(); }, { passive: false });
function movable(c, item) {
  let timer = null, from = 0;
  const cancel = () => { clearTimeout(timer); dragging = false; c.style.transform = ''; };
  c.onpointerdown = e => { from = e.clientX; timer = setTimeout(() => { dragging = true; c.setPointerCapture(e.pointerId); c.style.zIndex = 3; c.style.transform = 'scale(1.05)'; navigator.vibrate?.(15); }, 350); };
  c.onpointermove = e => { if (dragging) c.style.transform = `translateX(${e.clientX - from}px)`; else if (Math.abs(e.clientX - from) > 8) clearTimeout(timer); };
  c.onpointerup = e => {
    const moved = dragging; cancel(); if (!moved) return;
    const centre = item.start + item.duration / 2 + secToTicks((e.clientX - from) / PX);
    run({ type: 'main.move', itemId: item.id, to: items().filter(i => i.id !== item.id && i.start + i.duration / 2 < centre).length });
  };
  c.onpointercancel = cancel;
}
function handle(item, edge) {
  const h = document.createElement('button'), x = ticksToSec(edge === 'start' ? item.start : item.start + item.duration) * PX;
  h.type = 'button'; h.className = 'k-handle-trim'; h.style.left = x - 22 + 'px';
  h.setAttribute('aria-label', edge === 'start' ? 'Drag to trim start' : 'Drag to trim end');
  let from = null;
  h.onpointerdown = e => { e.stopPropagation(); setPlaying(false); from = e.clientX; h.setPointerCapture(e.pointerId); };
  h.onpointermove = e => { if (from !== null) h.style.left = x - 22 + e.clientX - from + 'px'; };
  h.onpointerup = e => { if (from === null) return; const delta = secToTicks((e.clientX - from) / PX); from = null; if (delta) trim(item.id, edge, snapToFrame(delta, bus.state.fps)); else render(); };
  h.onpointercancel = () => { from = null; render(); };
  return h;
}
function zoom(px) { if (!bus) return; PX = Math.min(ZOOM[1], Math.max(ZOOM[0], px)); const keep = t; render(); tl.scrollLeft = ticksToSec(keep) * PX; }
const touches = new Map(); let pinch = null;
const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); };
tl.addEventListener('pointerdown', e => { touches.set(e.pointerId, e); if (touches.size === 2) pinch = { d: spread(), px: PX }; }, true);
tl.addEventListener('pointermove', e => { if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, e); if (pinch && touches.size === 2) zoom(pinch.px * spread() / pinch.d); });
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; }, true);
tl.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); zoom(PX * (e.deltaY < 0 ? 1.2 : 1 / 1.2)); } }, { passive: false });
function setPlaying(v) {
  playing = v; playBtn.innerHTML = icon(v ? 'pause' : 'play'); playBtn.setAttribute('aria-label', v ? 'Pause' : 'Play');
  if (!v) { video.pause(); return; }
  if (t >= end()) t = 0;
  let last = performance.now();
  const step = now => {
    if (!playing) return;
    t = Math.min(end(), t + secToTicks((now - last) / 1000)); last = now;
    tl.scrollLeft = ticksToSec(t) * PX; update();
    if (t >= end()) setPlaying(false); else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
tl.onscroll = () => { if (playing) return; t = Math.min(end(), secToTicks(tl.scrollLeft / PX)); update(); };
tl.onpointerdown = () => { if (playing) setPlaying(false); };
const placeHead = () => { $('head').style.top = tl.getBoundingClientRect().top + 'px'; };
addEventListener('resize', placeHead);
const probe = file => new Promise((res, rej) => {
  const v = document.createElement('video'), url = URL.createObjectURL(file);
  v.preload = 'metadata'; v.onloadedmetadata = () => res({ url, name: file.name, dur: v.duration, w: v.videoWidth, h: v.videoHeight });
  v.onerror = () => rej(new Error(`Cannot read ${file.name}. Try an MP4 (H.264) file.`)); v.src = url;
});
$('export').onclick = async () => {
  if (!end()) return say('Import a video first.');
  const btn = $('export'); btn.disabled = true; setPlaying(false); video.pause();
  try {
    const blob = await exportProject(bus.state, urls, v => say(`Exporting ${Math.round(v * 100)}%. Keep this screen open.`));
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'genesis-edit.mp4', textContent: 'Save video', className: 'k-btn primary' });
    $('msg').replaceChildren(a);
  } catch (e) { say(e.message); }
  btn.disabled = false;
};
const start = state => { bus = createBus({ state, commands: { ...timelineCommands, ...shellCommands } }); };
$('file').onchange = async e => {
  try {
    const picked = [...e.target.files], files = await Promise.all(picked.map(probe)); if (!files.length) return;
    const cmd = appendCommand(files, Date.now().toString(36)), ids = Object.keys(cmd.assets);
    ids.forEach((id, i) => { urls[id] = files[i].url; });
    await Promise.all(ids.map((id, i) => store.saveMedia(id, picked[i]))).catch(() => say('Imported, but not enough storage to save these videos.'));
    if (!bus) start(projectFromClips([]));
    run(cmd); e.target.value = '';
  } catch (err) { say(err.message); }
};
async function restore() {
  const p = await store.loadProject(); if (!p || bus) return;
  let missing = 0;
  await Promise.all(Object.keys(p.assets).map(async id => { const blob = await store.loadMedia(id); if (blob) urls[id] = URL.createObjectURL(blob); else missing++; }));
  start(p); render(); say(missing ? `${missing} video file(s) could not be restored.` : '');
}
restore().catch(() => say('Saved project could not be opened.'));
placeHead(); update();
