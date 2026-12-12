// Media bin (desktop library), camera button and drag-and-drop highlight.
import { shell } from './phone.js';
import * as store from './shell-store.js';
import { projectFromClips } from './shell-logic.js';
import { binRows, kindsPresent, formatClock, TICKS } from './media-logic.js';
import { openRecorder, canRecord } from './record.js';
import { icon } from './components/icons.js';

const $ = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const btn = (text, label, fn) => { const b = make('button', { type: 'button', className: 'k-btn', textContent: text, onclick: fn }); b.setAttribute('aria-label', label); return b; };
const mb = n => `${(n / 1e6).toFixed(1)} MB`;

// ---- record from camera (header button, every layout)
if (canRecord()) {
  const rec = make('button', { type: 'button', className: 'k-icon', innerHTML: icon('record') });
  rec.setAttribute('aria-label', 'Record from camera'); rec.title = 'Record from camera';
  rec.onclick = () => openRecorder(f => shell.importFiles([f]), m => { $('msg').textContent = m; });
  $('file').parentElement.before(rec);
}

// ---- drop highlight (the drop itself is handled in desktop.js)
let depth = 0;
const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
addEventListener('dragenter', e => { if (hasFiles(e)) { depth++; document.body.classList.add('dropping'); } });
addEventListener('dragleave', e => { if (hasFiles(e) && --depth <= 0) { depth = 0; document.body.classList.remove('dropping'); } });
addEventListener('drop', () => { depth = 0; document.body.classList.remove('dropping'); });

// ---- the bin
const thumbs = new Map(), sizes = new Map();
let kind = 'all', queue = Promise.resolve();
const filters = make('div', { id: 'binFilters', className: 'row' });
const list = make('ul', { id: 'binList' });
$('library').prepend(make('section', { id: 'bin' }, make('h2', { textContent: 'Media' }), filters, list));

// One small picture per video, made one at a time so a big import never stalls the page.
function thumbnail(id) {
  if (!thumbs.has(id)) thumbs.set(id, null), queue = queue.then(() => new Promise(res => {
    const url = shell.urls[id]; if (!url) return res();
    const v = make('video', { muted: true, preload: 'auto', playsInline: true }), done = () => { clearTimeout(t); v.removeAttribute('src'); v.load(); res(); };
    const t = setTimeout(done, 6000);
    v.onloadeddata = () => { v.currentTime = Math.min(0.1, (v.duration || 0) / 2); };
    v.onseeked = () => {
      try {
        const c = make('canvas', { width: 96, height: 54 }), x = c.getContext('2d'), s = Math.max(96 / v.videoWidth, 54 / v.videoHeight);
        x.drawImage(v, (96 - v.videoWidth * s) / 2, (54 - v.videoHeight * s) / 2, v.videoWidth * s, v.videoHeight * s);
        thumbs.set(id, c.toDataURL('image/jpeg', 0.6)); draw();
      } catch { /* no picture: the placeholder stays */ }
      done();
    };
    v.onerror = done; v.src = url;
  }));
  return thumbs.get(id);
}
async function sizeOf(id) {
  if (sizes.has(id)) return sizes.get(id);
  sizes.set(id, null);
  try { const b = await store.loadMedia(id); sizes.set(id, b ? b.size : -1); } catch { sizes.set(id, -1); }
  draw(); return sizes.get(id);
}

function add(a) {
  const tpl = projectFromClips([{ dur: 1, w: a.w, h: a.h, name: a.name }]).sequences.main.tracks[0].items[0];
  shell.run({ type: 'main.append', assets: {}, items: [{ ...tpl, id: `c${Date.now().toString(36)}`, duration: a.duration, source: { ...tpl.source, assetId: a.id } }] });
}
function replace(a) {
  const input = make('input', { type: 'file', accept: 'video/*,.mov,.m4v,.hevc' });
  input.onchange = () => { if (input.files[0]) shell.replaceMedia(a.id, input.files[0]); };
  input.click();
}

function row(a) {
  const missing = !shell.urls[a.id], src = thumbnail(a.id), size = sizes.get(a.id);
  void sizeOf(a.id);
  const img = src ? make('img', { src, alt: '', width: 64, height: 36 }) : make('span', { className: 'thumb' });
  const meta = [formatClock(a.duration), a.w && a.h ? `${a.w}×${a.h}` : '', size > 0 ? mb(size) : '', a.uses ? `used ${a.uses}×` : 'not used'].filter(Boolean).join(' · ');
  return make('li', {}, img,
    make('div', {}, make('b', { textContent: a.name }), make('small', { textContent: missing ? `Missing file. ${meta}` : meta })),
    make('div', { className: 'bin-actions' }, btn('Add', `Add ${a.name} to the end of the timeline`, () => add(a)), btn('Replace', `Replace ${a.name} and keep its edits`, () => replace(a))));
}
function draw() {
  const p = shell.state(); if (!p) { list.replaceChildren(make('li', { className: 'bin-empty', textContent: 'No media yet. Import, record or drop a video.' })); filters.hidden = true; return; }
  const kinds = kindsPresent(p.assets); if (kind !== 'all' && !kinds.includes(kind)) kind = 'all';
  filters.hidden = kinds.length < 2;
  filters.replaceChildren(...['all', ...kinds].map(k => { const b = btn(k === 'all' ? 'All' : k[0].toUpperCase() + k.slice(1), `Show ${k === 'all' ? 'all media' : k}`, () => { kind = k; draw(); }); b.setAttribute('aria-pressed', String(k === kind)); return b; }));
  const rows = binRows(p, kind);
  list.replaceChildren(...(rows.length ? rows.map(row) : [make('li', { className: 'bin-empty', textContent: 'No media yet. Import, record or drop a video.' })]));
}
shell.onChange(draw); draw();
