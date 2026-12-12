// Desktop shell: rail, clip list, shortcuts and command palette. It drives the
// phone shell's own buttons, so both layouts share one set of edit actions.
import { commandFor, clipIndexAt, cutFrom } from './desktop-keys.js';
import { commandPalette, contextMenu } from './components/kit-advanced.js';
import { tool } from './components/kit.js';
import { icon } from './components/icons.js';
import { shell } from './phone.js';
import { select } from '../core/index.js';

const $ = id => document.getElementById(id), tl = $('timeline'), track = $('track'), list = $('clipList'), sheet = $('sheet');
const clips = () => [...track.querySelectorAll('.k-clip')];
const spans = () => clips().map(c => ({ left: parseFloat(c.style.left), width: parseFloat(c.style.width) + 2 }));
const selected = () => track.querySelector('.k-clip[aria-pressed=true]');
const button = label => [...$('tools').querySelectorAll('button'), ...$('transport').querySelectorAll('button')]
  .find(b => b.dataset.name === label || (b.getAttribute('aria-label') || b.textContent.trim()) === label);
const press = label => () => button(label)?.click();
// Clip commands act on the selection, or else on the clip under the playhead.
const select_ = () => {
  if (selected()) return;
  const p = shell.state(), t = shell.time(), items = p ? p.sequences.main.tracks[0].items : [];
  const n = items.findIndex(i => !i.disabled && t >= i.start && t < i.start + i.duration);
  clips()[n < 0 ? clipIndexAt(spans(), tl.scrollLeft) : n]?.click();
};
const onClip = label => () => { select_(); press(label)(); };
const jump = x => { press('Pause')(); shell.seekPx(Math.ceil(x())); };
const go = f => () => { const p = shell.state(); if (p) shell.seek(f(p, shell.time())); };
const zoom = deltaY => tl.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY, cancelable: true }));

const commands = [
  ['stop', 'Stop', 'K', () => shell.shuttle('k')],
  ['shuttleBack', 'Play backwards, press again to speed up', 'J', () => shell.shuttle('j')],
  ['shuttleFwd', 'Play forwards, press again to speed up', 'L', () => shell.shuttle('l')],
  ['play', 'Play or pause', 'Space', () => (button('Play') || button('Pause'))?.click()],
  ['undo', 'Undo', 'Ctrl+Z', press('Undo')],
  ['redo', 'Redo', 'Ctrl+Shift+Z', press('Redo')],
  ['select', 'Select clip at playhead', 'V', select_],
  ['split', 'Split', 'Ctrl+B', onClip('Split')],
  ['trimStart', 'Trim start to playhead', 'Q', onClip('Trim start')],
  ['trimEnd', 'Trim end to playhead', 'W', onClip('Trim end')],
  ['moveLeft', 'Move clip left', 'Alt+Left', onClip('Move left')],
  ['moveRight', 'Move clip right', 'Alt+Right', onClip('Move right')],
  ['volume', 'Volume', '', onClip('Volume')],
  ['delete', 'Delete clip', 'Del', onClip('Delete')],
  ['splitAll', 'Split all tracks', 'Ctrl+Shift+B', press('Split all')],
  ['copy', 'Copy', 'Ctrl+C', () => { select_(); shell.copy(); }],
  ['cut', 'Cut', 'Ctrl+X', () => { select_(); shell.cut(); }],
  ['paste', 'Paste at playhead', 'Ctrl+V', () => shell.paste()],
  ['disable', 'Disable or enable clip', 'E', onClip('Disable')],
  ['magnet', 'Main track magnet on or off', 'P', () => (button('Magnet on') || button('Magnet off'))?.click()],
  ['markIn', 'Mark in', 'I', press('Mark in')],
  ['markOut', 'Mark out', 'O', press('Mark out')],
  ['clearRange', 'Clear in and out range', '', () => shell.run({ type: 'range.clear' })],
  ['muteTrack', 'Mute or unmute main track', '', () => (button('Mute track') || button('Unmute track'))?.click()],
  ['soloTrack', 'Solo main track', '', () => (button('Solo track') || button('Unsolo track'))?.click()],
  ['freeHead', 'Free playhead on or off', '', () => shell.setFree(!shell.free())],
  ['prevCut', 'Previous cut', 'Up', go(select.prevCut)],
  ['nextCut', 'Next cut', 'Down', go(select.nextCut)],
  ['start', 'Go to start', 'Home', () => shell.seek(0)],
  ['end', 'Go to end', 'End', () => shell.seek(Infinity)],
  ['zoomIn', 'Zoom timeline in', '+', () => zoom(-1)],
  ['zoomOut', 'Zoom timeline out', '-', () => zoom(1)],
  ['fit', 'Fit timeline', 'Shift+Z', () => fit()],
  ['import', 'Import videos', 'Ctrl+I', () => $('file').click()],
  ['export', 'Export MP4', 'Ctrl+E', () => $('export').click()],
].map(([id, label, keys, run]) => ({ id, label, keys, run }));
const byId = Object.fromEntries(commands.map(c => [c.id, c]));
byId.close = { run: () => { if (!sheet.hidden) sheet.querySelector('button')?.click(); } };

const palette = commandPalette(commands);
document.body.append(palette);
byId.palette = { run: () => palette.open_() };

for (const [ic, label, id] of [['import', 'Import', 'import'], ['export', 'Export', 'export'], ['search', 'Commands', 'palette']]) {
  const b = tool(ic, label); b.onclick = () => byId[id].run(); $('rail').append(b);
}

addEventListener('keydown', e => {
  if (document.querySelector('dialog[open]')) return;
  if (e.target.matches('textarea, input:not([type=range]):not([type=checkbox]), [contenteditable]')) return;   // typing keeps its own keys
  const id = commandFor(e); if (!id) return;
  // A focused slider or button keeps its own keys.
  if (e.target.matches('input[type=range]') && !(e.ctrlKey || e.metaKey) && id !== 'close') return;
  if (e.key === ' ' && e.target.closest('button, a')) return;
  e.preventDefault();
  if (!e.repeat || id.startsWith('zoom')) byId[id].run();
});

function drawClips() {
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.n : null;
  const rows = clips().map((c, n) => {
    const b = Object.assign(document.createElement('button'), { type: 'button', className: 'k-item', textContent: `${n + 1}. ${c.textContent}` });
    b.dataset.n = n; b.setAttribute('aria-pressed', c.getAttribute('aria-pressed'));
    b.onclick = () => { jump(() => parseFloat(c.style.left)); clips()[n]?.click(); };
    return b;
  });
  if (rows.length) list.replaceChildren(...rows); else list.textContent = 'No clips yet. Import a video.';
  if (focused !== null) rows[focused]?.focus();
}
new MutationObserver(drawClips).observe(track, { childList: true });
new MutationObserver(() => { if (!sheet.hidden) sheet.querySelector('input')?.focus(); }).observe(sheet, { attributeFilter: ['hidden'] });
drawClips();

function fit() {
  if (!clips().length) return;
  jump(() => 0);
  const width = () => parseFloat(track.style.width), room = tl.clientWidth / 2 - 16;
  for (let i = 0; i < 30 && width() > room; i++) zoom(1);
  for (let i = 0; i < 30 && width() * 1.2 <= room; i++) zoom(-1);
  tl.scrollLeft = 0;
}

// Drop files anywhere to import them. Non-video files are named and skipped by the importer.
addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); });
addEventListener('drop', e => {
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  if (document.querySelector('dialog[open]')) return;
  shell.importFiles([...e.dataTransfer.files]);
});

const used = document.createElement('p');
$('library').append(used);
async function showStorage() {
  const s = await navigator.storage?.estimate?.();
  if (s) used.textContent = `Storage used by this site: ${Math.round(s.usage / 1e6)} MB`;
}
new MutationObserver(() => setTimeout(showStorage, 1000)).observe(track, { childList: true });
showStorage();

// One tab at a time, so two tabs never overwrite the same saved project.
navigator.locks?.request('genesis-ed-shell', { ifAvailable: true }, lock => {
  if (lock) return new Promise(() => {});
  const d = Object.assign(document.createElement('dialog'), { className: 'k-menu' });
  d.innerHTML = '<p>The editor is open in another tab. Close that tab, then reload this one.</p><button type="button" class="k-btn primary">Reload</button>';
  d.querySelector('button').onclick = () => location.reload();
  d.oncancel = e => e.preventDefault();
  d.onclose = () => d.showModal();
  document.body.append(d); d.showModal();
});

// Timeline header, zoom buttons and mouse-wheel scrubbing.
const head = Object.assign(document.createElement('div'), { id: 'trackhead', textContent: 'Main video' });
document.body.append(head);
for (const [ic, id] of [['minus', 'zoomOut'], ['duration', 'fit'], ['plus', 'zoomIn']]) {
  const b = Object.assign(document.createElement('button'), { type: 'button', className: 'k-icon desk', title: `${byId[id].label} (${byId[id].keys})`, innerHTML: icon(ic) });
  b.setAttribute('aria-label', byId[id].label); b.onclick = () => byId[id].run(); $('transport').append(b);
}
tl.addEventListener('wheel', e => {
  if (e.ctrlKey) return;
  e.preventDefault(); press('Pause')(); tl.scrollLeft += e.deltaY || e.deltaX;
}, { passive: false });

// Right click (or Shift+F10) on a clip.
const menu = contextMenu(track, ['split', 'trimStart', 'trimEnd', 'moveLeft', 'moveRight', 'volume', 'copy', 'cut', 'paste', 'disable', 'delete'].map(id => byId[id]));
document.body.append(menu);
const openMenu = track.oncontextmenu;
track.oncontextmenu = e => {
  const c = e.target.closest('.k-clip');
  if (!c || !matchMedia('(min-width:1024px)').matches) return;
  c.click(); openMenu(e);
};
track.addEventListener('pointerdown', e => { if (e.button === 2) e.stopPropagation(); }, true);

// Resizable panels: drag, or focus a divider and use the arrow keys.
function splitter(name, label, min, max, from) {
  const s = Object.assign(document.createElement('div'), { id: `split-${name}`, className: 'split', tabIndex: 0 });
  s.setAttribute('role', 'separator'); s.setAttribute('aria-label', label);
  s.setAttribute('aria-orientation', name === 'tlh' ? 'horizontal' : 'vertical');
  const set = v => {
    const size = Math.round(Math.min(max(), Math.max(min, v)));
    document.body.style.setProperty(`--${name}`, `${size}px`); s.setAttribute('aria-valuenow', size);
    try { localStorage.setItem(`ed-${name}`, size); } catch {}
    dispatchEvent(new Event('resize'));
    return size;
  };
  let size = parseFloat(getComputedStyle(document.body).getPropertyValue(`--${name}`)) || min;
  try { const saved = Number(localStorage.getItem(`ed-${name}`)); if (saved) size = set(saved); } catch {}
  s.onpointerdown = e => { e.preventDefault(); s.setPointerCapture(e.pointerId); };
  s.onpointermove = e => { if (s.hasPointerCapture(e.pointerId)) size = set(from(e)); };
  s.onkeydown = e => {
    const d = (name === 'tlh' ? { ArrowUp: 16, ArrowDown: -16 } : name === 'lib' ? { ArrowRight: 16, ArrowLeft: -16 } : { ArrowLeft: 16, ArrowRight: -16 })[e.key];
    if (!d) return;
    e.preventDefault(); e.stopPropagation(); size = set(size + d);
  };
  document.body.append(s);
}
splitter('lib', 'Resize clip list', 240, () => 480, e => e.clientX - 72);
splitter('ins', 'Resize tools panel', 280, () => 420, e => innerWidth - e.clientX);
splitter('tlh', 'Resize timeline', 200, () => innerHeight * 0.6, e => innerHeight - e.clientY);
