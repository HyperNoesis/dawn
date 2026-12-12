import { createBus, timelineCommands, editCommands, copyItems, cutItems, select, shuttleRate, shuttleAdvance, formatTimecode, snapToFrame, secToTicks, ticksToSec } from '../core/index.js';
import { itemAt, sourceSec, projectFromClips, shellCommands, appendCommand } from './shell-logic.js';
import { mediaCommands } from './media-commands.js';
import { kindOf, sortFiles, skipNote, sniffVideo, unplayableMessage, hdrNote, replaceImpact } from './media-logic.js';
import * as store from './shell-store.js';
import { exportProject } from './shell-export.js';
import * as k from './components/kit.js';
import { icon } from './components/icons.js';
const $ = id => document.getElementById(id), ZOOM = [8, 400];
let PX = 48; // pixels per second
const video = $('video'), tl = $('timeline'), track = $('track'), urls = {}, listeners = new Set();
let bus = null, t = 0, selected = null, playing = false, shown = null, n = 0, clipboard = null, rate = 0, free = false, shuttling = false;
const mainTrack = () => bus?.state.sequences.main.tracks[0];
const items = () => bus ? bus.state.sequences.main.tracks[0].items : [];
const uid = () => `s${Date.now().toString(36)}-${n++}`;
// The selected clip plus anything grouped or linked with it.
const picked = () => bus && selected ? select.expandSelection(bus.state, [selected]) : [];
const end = () => items().reduce((m, i) => Math.max(m, i.start + i.duration), 0);
const say = m => { $('msg').textContent = m; };
$('back').innerHTML = icon('back');

const iconButton = (name, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'k-icon'; b.setAttribute('aria-label', label); b.innerHTML = icon(name); b.onclick = fn; return b; };
const playBtn = iconButton('play', 'Play', () => setPlaying(!playing));
const undoBtn = iconButton('undo', 'Undo', () => { bus?.undo(); render(); save(); });
const redoBtn = iconButton('redo', 'Redo', () => { bus?.redo(); render(); save(); });
$('transport').querySelector('span').append(undoBtn, playBtn, redoBtn);

function run(cmd) { const r = bus.dispatch(cmd); say(r.ok ? '' : r.error.message); render(); if (r.ok) save(); return r; }
let saving = Promise.resolve();
function save() {
  const copy = structuredClone(bus.state);
  saving = saving.then(() => store.saveProject(copy)).catch(() => say('Could not save. Free some storage on this device.'));
}
const trim = (id, edge, delta) => run({ type: 'main.trim', itemId: id, edge, delta: Math.round(delta) });
const at = () => snapToFrame(t, bus.state.fps);
const tools = [
  ['split', 'Split', s => { const ids = picked(); run(ids.length > 1 ? { type: 'clip.splitMany', at: at(), items: ids.map(itemId => ({ itemId, newId: uid() })) } : { type: 'clip.split', itemId: s.id, at: at(), newId: uid() }); }],
  ['back', 'Trim start', s => trim(s.id, 'start', at() - s.start)],
  ['duration', 'Trim end', s => trim(s.id, 'end', at() - s.start - s.duration)],
  ['undo', 'Move left', s => run({ type: 'main.move', itemId: s.id, to: items().indexOf(s) - 1 })],
  ['redo', 'Move right', s => run({ type: 'main.move', itemId: s.id, to: items().indexOf(s) + 1 })],
  ['volume', 'Volume', s => openVolume(s)],
  ['delete', 'Delete', s => { const ids = picked(); selected = null; run({ type: 'clip.delete', itemIds: ids, ripple: mainTrack().flags.magnet !== false }); }],
].map(([ic, label, fn]) => { const b = k.tool(ic, label); b.onclick = () => { const s = items().find(i => i.id === selected); if (s) fn(s); }; return b; });
// Tools that do not need a selected clip.
const always = [
  ['track', 'Magnet', () => run({ type: 'track.flag', trackId: mainTrack().id, flag: 'magnet' })],
  ['split', 'Split all', () => run({ type: 'clip.splitMany', at: at(), items: select.planSplitAll(bus.state, at(), uid) })],
  ['back', 'Mark in', () => run({ type: 'range.set', in: at() })],
  ['duration', 'Mark out', () => run({ type: 'range.set', out: at() })],
  ['mute', 'Mute track', () => run({ type: 'track.flag', trackId: mainTrack().id, flag: 'mute' })],
  ['solo', 'Solo track', () => run({ type: 'track.flag', trackId: mainTrack().id, flag: 'solo' })],
  ['import', 'Paste', () => paste()],
].map(([ic, label, fn]) => { const b = k.tool(ic, label); b.dataset.always = 1; b.onclick = () => { if (bus) fn(); }; return b; });
// Tools that act on the selection and anything grouped or linked with it.
const onSelection = [
  ['duplicate', 'Copy', () => copy()],
  ['crop', 'Cut', () => cut()],
  ['eye', 'Disable', () => { const f = bus.state.sequences.main.tracks.flatMap(x => x.items).find(i => i.id === selected); run({ type: 'clip.disable', itemIds: picked(), disabled: !f?.disabled }); }],
].map(([ic, label, fn]) => { const b = k.tool(ic, label); b.onclick = () => { if (selected) fn(); }; return b; });
tools.push(...onSelection, ...always);
tools.forEach(b => { b.dataset.name = b.querySelector('span').textContent; });
$('tools').append(...tools);
function copy() { clipboard = copyItems(bus.state, picked()); say(clipboard ? `Copied ${clipboard.items.length} clip${clipboard.items.length > 1 ? 's' : ''}.` : ''); }
function cut() { clipboard = cutItems(bus, picked(), { ripple: mainTrack().flags.magnet !== false }); selected = null; render(); save(); }
function paste() {
  if (!clipboard) return say('Copy or cut a clip first.');
  const ids = clipboard.items.map(() => uid());
  const r = run({ type: 'clip.paste', payload: clipboard, at: at(), newIds: ids }); if (r.ok) selected = ids[0];
}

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
  video.muted = !select.itemAudible(bus.state, item.id); video.volume = Math.min(1, item.audio.gain); video.playbackRate = Math.min(16, item.source.timeMap.speed);
  if (playing && video.paused) video.play().catch(() => setPlaying(false));
}
function update() {
  $('time').textContent = formatTimecode(t, bus?.state.fps || { num: 30, den: 1 });
  const hasSel = items().some(i => i.id === selected), tr = mainTrack(), sel = items().find(i => i.id === selected);
  tools.forEach(b => { b.disabled = b.dataset.always ? !bus : !hasSel; });
  const label = (name, text, on) => { const b = tools.find(x => x.dataset.name === name); if (!b) return; b.querySelector('span').textContent = text; b.setAttribute('aria-pressed', !!on); };
  label('Magnet', tr?.flags.magnet === false ? 'Magnet off' : 'Magnet on', tr?.flags.magnet !== false);
  label('Mute track', tr?.flags.mute ? 'Unmute track' : 'Mute track', tr?.flags.mute);
  label('Solo track', tr?.flags.solo ? 'Unsolo track' : 'Solo track', tr?.flags.solo);
  label('Disable', sel?.disabled ? 'Enable' : 'Disable', sel?.disabled);
  tools.find(x => x.dataset.name === 'Paste').disabled = !bus || !clipboard;
  undoBtn.disabled = !bus?.canUndo(); redoBtn.disabled = !bus?.canRedo(); playBtn.disabled = !end();
  placeFree(); preview();
}
function render() {
  track.style.width = ticksToSec(end()) * PX + 'px';
  track.replaceChildren(...items().map(i => {
    const c = k.clip('video', bus.state.assets[i.source.assetId].name, { selected: i.id === selected });
    Object.assign(c.style, { left: ticksToSec(i.start) * PX + 'px', width: ticksToSec(i.duration) * PX - 2 + 'px' });
    movable(c, i);
    if (i.disabled) { c.style.opacity = '.4'; c.title = 'Disabled'; }
    c.onclick = () => { selected = i.id; $('sheet').hidden = true; render(); };
    return c;
  }));
  const rg = select.rangeOf(bus.state, end());
  if (rg.active) { const w = document.createElement('i'); w.className = 'range-wash'; w.title = 'In and out range'; Object.assign(w.style, { left: ticksToSec(rg.in) * PX + 'px', width: ticksToSec(rg.out - rg.in) * PX + 'px' }); track.prepend(w); }
  const sel = items().find(i => i.id === selected);
  if (sel) for (const edge of ['start', 'end']) track.append(handle(sel, edge));
  t = Math.min(t, end()); shown = null; update();
  listeners.forEach(fn => { try { fn(); } catch { /* a panel must never break editing */ } });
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
function zoom(px) {
  if (!bus) return;
  const keep = t, off = free ? ticksToSec(keep) * PX - tl.scrollLeft : 0;       // free playhead: keep it where it is on screen
  PX = Math.min(ZOOM[1], Math.max(ZOOM[0], px)); render(); tl.scrollLeft = ticksToSec(keep) * PX - off;
}
const touches = new Map(); let pinch = null;
const spread = () => { const [a, b] = [...touches.values()]; return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY); };
tl.addEventListener('pointerdown', e => { touches.set(e.pointerId, e); if (touches.size === 2) pinch = { d: spread(), px: PX }; }, true);
tl.addEventListener('pointermove', e => { if (!touches.has(e.pointerId)) return; touches.set(e.pointerId, e); if (pinch && touches.size === 2) zoom(pinch.px * spread() / pinch.d); });
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; }, true);
tl.addEventListener('wheel', e => { if (e.ctrlKey) { e.preventDefault(); zoom(PX * (e.deltaY < 0 ? 1.2 : 1 / 1.2)); } }, { passive: false });
function setPlaying(v) {
  if (v) { shuttling = false; rate = 0; }
  playing = v; playBtn.innerHTML = icon(v ? 'pause' : 'play'); playBtn.setAttribute('aria-label', v ? 'Pause' : 'Play');
  if (!v) { video.pause(); return; }
  if (t >= end()) t = 0;
  let last = performance.now();
  const step = now => {
    if (!playing) return;
    t = Math.min(end(), t + secToTicks((now - last) / 1000)); last = now;
    moveHead(); update();
    if (t >= end()) setPlaying(false); else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
tl.onscroll = () => { if (free) return placeFree(); if (playing || shuttling) return; t = Math.min(end(), secToTicks(tl.scrollLeft / PX)); update(); };
tl.onpointerdown = () => { if (playing) setPlaying(false); shuttling = false; rate = 0; };

// Playhead. Phone: fixed in the centre, the timeline scrolls under it. Desktop (F132): a free playhead you can click or drag
// anywhere on the timeline; the timeline only scrolls to keep it in view while playing.
function placeFree() {
  const head = $('head');
  if (!free) { head.style.left = ''; head.style.display = ''; return; }
  const r = tl.getBoundingClientRect(), x = r.left + innerWidth / 2 + ticksToSec(t) * PX - tl.scrollLeft;
  head.style.left = x + 'px'; head.style.display = x < r.left || x > r.right ? 'none' : '';
}
function follow() {
  const w = tl.clientWidth, cx = innerWidth / 2 + ticksToSec(t) * PX, vx = cx - tl.scrollLeft;
  if (vx > w * 0.9) tl.scrollLeft = cx - w * 0.1; else if (vx < 0) tl.scrollLeft = cx - w * 0.9;
}
function moveHead() { if (!free) tl.scrollLeft = ticksToSec(t) * PX; else { follow(); placeFree(); } }
function seek(tick) { t = Math.max(0, Math.min(end(), Math.round(tick))); moveHead(); update(); }
function setFree(v) { free = !!v; try { localStorage.setItem('ed-free', free ? '1' : '0'); } catch {} placeFree(); if (!free) tl.scrollLeft = ticksToSec(t) * PX; }
let scrubbing = false;
const seekAt = x => seek(snapToFrame(secToTicks((x - tl.getBoundingClientRect().left - innerWidth / 2 + tl.scrollLeft) / PX), bus.state.fps));
tl.addEventListener('pointerdown', e => {
  if (!free || !bus || e.pointerType !== 'mouse' || e.button !== 0 || e.target.closest('.k-clip, .k-handle-trim')) return;
  setPlaying(false); scrubbing = true; tl.setPointerCapture(e.pointerId); seekAt(e.clientX);
});
tl.addEventListener('pointermove', e => { if (scrubbing) seekAt(e.clientX); });
for (const type of ['pointerup', 'pointercancel']) tl.addEventListener(type, () => { scrubbing = false; });
const wide = matchMedia('(min-width:1024px)');
{ let saved = null; try { saved = localStorage.getItem('ed-free'); } catch {} free = saved === null ? wide.matches : saved === '1'; }
wide.addEventListener('change', () => setFree(wide.matches));

// J K L (F117): L plays forward and doubles the speed each press, J does the same backwards, K stops. Preview follows by seeking.
function shuttle(key, kHeld = false) {
  if (!bus || !end()) return;
  const was = playing ? 1 : shuttling ? rate : 0;
  setPlaying(false);
  rate = shuttleRate(was, key, kHeld);
  if (!rate) { shuttling = false; return say(''); }
  say(`${rate > 0 ? '' : '-'}${Math.abs(rate)}x`);
  if (shuttling) return;
  shuttling = true;
  let last = performance.now();
  const step = now => {
    if (!shuttling) return;
    const r = shuttleAdvance(t, rate, now - last, end()); last = now; t = r.t; rate = r.rate;
    moveHead(); update();
    if (!rate) { shuttling = false; return say(''); }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
const placeHead = () => { $('head').style.top = tl.getBoundingClientRect().top + 'px'; };
addEventListener('resize', () => { placeHead(); placeFree(); });
// Read part of a file for the header check.
const readerOf = f => (o, len) => f.slice(o, o + len).arrayBuffer().then(b => new Uint8Array(b));
const probe = (file, info) => new Promise((res, rej) => {
  const v = document.createElement('video'), url = URL.createObjectURL(file);
  const ok = () => res({ url, name: file.name, dur: v.duration, w: v.videoWidth, h: v.videoHeight });
  v.preload = 'metadata';
  v.onloadedmetadata = () => {
    if (v.duration !== Infinity) return ok();
    // Some browsers write recordings with no length. Seeking far ahead makes them work it out.
    v.ontimeupdate = () => { v.ontimeupdate = null; v.currentTime = 0; ok(); }; v.currentTime = 1e101;
  };
  v.onerror = () => { URL.revokeObjectURL(url); rej(new Error(unplayableMessage(file.name, info))); }; v.src = url;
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
const start = state => { bus = createBus({ state, commands: { ...timelineCommands, ...editCommands, ...shellCommands, ...mediaCommands } }); };

// Add videos from the picker, a drop or the camera. Anything that is not video is named and skipped.
async function importFiles(all) {
  const { videos, skipped } = sortFiles([...all]), note = skipNote(skipped);
  if (!videos.length) return say(note || 'Choose a video file.');
  try {
    const infos = await Promise.all(videos.map(f => sniffVideo(readerOf(f), f.size)));
    const files = await Promise.all(videos.map((f, i) => probe(f, infos[i])));
    const cmd = appendCommand(files, Date.now().toString(36)), ids = Object.keys(cmd.assets);
    ids.forEach((id, i) => { urls[id] = files[i].url; });
    let kept = true;
    await Promise.all(ids.map((id, i) => store.saveMedia(id, videos[i]))).catch(() => { kept = false; });
    if (!bus) start(projectFromClips([]));
    const r = run(cmd); if (!r.ok) return;
    say([kept ? '' : 'Imported, but not enough storage to save these videos.', note, ...files.map((f, i) => hdrNote(f.name, infos[i]))].filter(Boolean).join(' '));
  } catch (err) { say(err.message); }
}
// Swap one video for another file. The clips keep their place and edits; the old file comes back on undo.
async function replaceMedia(id, file) {
  if (!bus) return;
  if (kindOf(file) !== 'video') return say(`${file.name} is not a video. Choose a video to replace it.`);
  try {
    const info = await sniffVideo(readerOf(file), file.size), f = await probe(file, info);
    const newId = 'r' + Date.now().toString(36), duration = secToTicks(f.dur), cut = replaceImpact(bus.state, id, duration);
    urls[newId] = f.url;
    try { await store.saveMedia(newId, file); } catch { delete urls[newId]; return say('Not enough storage to keep the new video.'); }
    const r = run({ type: 'asset.replace', assetId: id, newId, asset: { name: f.name, duration, w: f.w, h: f.h, kind: 'video' } });
    if (r.ok) say([cut ? `${cut} clip${cut > 1 ? 's were' : ' was'} shortened to fit the new video.` : '', hdrNote(f.name, info)].filter(Boolean).join(' '));
  } catch (err) { say(err.message); }
}
$('file').onchange = e => { importFiles(e.target.files); e.target.value = ''; };
async function restore() {
  const p = await store.loadProject(); if (!p || bus) return;
  let missing = 0;
  await Promise.all(Object.keys(p.assets).map(async id => { const blob = await store.loadMedia(id); if (blob) urls[id] = URL.createObjectURL(blob); else missing++; }));
  start(p); render(); say(missing ? `${missing} video file(s) could not be restored.` : '');
}
restore().catch(() => say('Saved project could not be opened.'));
placeHead(); update();

// What the media bin, camera and drop handler use.
export const shell = {
  state: () => bus?.state, urls, importFiles, replaceMedia,
  run: cmd => (bus ? run(cmd) : null),
  time: () => t, seek, seekPx: px => { if (free) seek(secToTicks(px / PX)); else tl.scrollLeft = px; },
  free: () => free, setFree, shuttle, copy: () => selected && copy(), cut: () => selected && cut(), paste: () => bus && paste(),
  selected: () => selected, ids: picked, fps: () => bus?.state.fps,
  onChange: fn => { listeners.add(fn); },
};
