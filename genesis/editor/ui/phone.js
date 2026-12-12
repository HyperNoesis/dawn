import { createBus, timelineCommands, formatTimecode, snapToFrame, secToTicks, ticksToSec } from '../core/index.js';
import { itemAt, sourceSec, projectFromClips } from './shell-logic.js';
import * as k from './components/kit.js';
import { icon } from './components/icons.js';
const $ = id => document.getElementById(id), PX = 48; // pixels per second
const video = $('video'), tl = $('timeline'), track = $('track'), urls = {};
let bus = null, t = 0, selected = null, playing = false, shown = null, n = 0;
const items = () => bus ? bus.state.sequences.main.tracks[0].items : [];
const end = () => items().reduce((m, i) => Math.max(m, i.start + i.duration), 0);
const say = m => { $('msg').textContent = m; };
$('back').innerHTML = icon('back');

const iconButton = (name, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'k-icon'; b.setAttribute('aria-label', label); b.innerHTML = icon(name); b.onclick = fn; return b; };
const playBtn = iconButton('play', 'Play', () => setPlaying(!playing));
const undoBtn = iconButton('undo', 'Undo', () => { bus?.undo(); render(); });
const redoBtn = iconButton('redo', 'Redo', () => { bus?.redo(); render(); });
$('transport').querySelector('span').append(undoBtn, playBtn, redoBtn);

function run(cmd) { const r = bus.dispatch(cmd); say(r.ok ? '' : r.error.message); render(); }
const at = () => snapToFrame(t, bus.state.fps);
const tools = [
  ['split', 'Split', s => run({ type: 'clip.split', itemId: s.id, at: at(), newId: `s${Date.now()}-${n++}` })],
  ['back', 'Trim start', s => run({ type: 'clip.trim', itemId: s.id, edge: 'start', to: at() })],
  ['duration', 'Trim end', s => run({ type: 'clip.trim', itemId: s.id, edge: 'end', to: at() })],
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
    c.onclick = () => { selected = i.id; $('sheet').hidden = true; render(); };
    return c;
  }));
  t = Math.min(t, end()); shown = null; update();
}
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
$('file').onchange = async e => {
  try {
    const files = await Promise.all([...e.target.files].map(probe)); if (!files.length) return;
    files.forEach((f, i) => { urls['a' + i] = f.url; });
    bus = createBus({ state: projectFromClips(files), commands: timelineCommands });
    t = 0; selected = null; say(''); render(); tl.scrollLeft = 0;
  } catch (err) { say(err.message); }
};
placeHead(); update();
