// Projects dialog: create, open, rename, trash, restore, sizes and relinking.
import * as store from './shell-store.js';
import { daysLeft } from './projects-logic.js';
const $ = id => document.getElementById(id);
const make = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const fail = () => { $('msg').textContent = 'That did not work. Free some storage and try again.'; };
const btn = (text, fn, label = text) => {
  const b = make('button', { type: 'button', className: 'k-btn', textContent: text, onclick: () => Promise.resolve(fn()).catch(fail) });
  b.setAttribute('aria-label', label); return b;
};
const mb = n => `${(n / 1e6).toFixed(1)} MB`;
const newId = () => 'p' + Date.now().toString(36);

const dialog = make('dialog', { className: 'k-menu projects' });
dialog.setAttribute('aria-label', 'Projects');
document.body.append(dialog);

async function draw() {
  let all = await store.listProjects();
  const expired = all.filter(p => p.trashed && !daysLeft(p.trashed, Date.now()) && p.id !== store.current);
  for (const p of expired) await store.purge(p.id);
  all = all.filter(p => !expired.includes(p)).sort((a, b) => b.updated - a.updated);

  const name = make('input', { className: 'k-hex', placeholder: 'Project name' });
  name.setAttribute('aria-label', 'New project name');
  const fps = make('select', { className: 'k-hex' }, ...[24, 25, 30, 50, 60].map(f => new Option(`${f} fps`, f, f === 30, f === 30)));
  fps.setAttribute('aria-label', 'Frame rate');
  const create = async () => {
    const id = newId();
    await store.setMeta(id, { name: name.value.trim() || 'Untitled', fps: Number(fps.value), updated: Date.now() });
    store.switchTo(id);
  };

  const rows = await Promise.all(all.map(async p => {
    const size = mb(await store.mediaSize(p.state));
    if (p.trashed) return make('li', {}, make('span', { textContent: `${p.name} (in trash, ${daysLeft(p.trashed, Date.now())} days left)` }),
      btn('Restore', async () => { await store.setMeta(p.id, { trashed: null }); await draw(); }, `Restore ${p.name}`));
    const rename = async () => {
      const next = prompt('New name', p.name)?.trim(); if (!next) return;
      await store.setMeta(p.id, { name: next });
      if (p.id === store.current) $('name').textContent = next;
      await draw();
    };
    const trash = async () => {
      await store.setMeta(p.id, { trashed: Date.now() });
      if (p.id !== store.current) return draw();
      const id = newId(); await store.setMeta(id, { updated: Date.now() }); store.switchTo(id);
    };
    const here = p.id === store.current;
    return make('li', {}, make('span', { textContent: `${p.name}${here ? ' (open)' : ''}, ${p.fps} fps, ${size}` }),
      ...(here ? [] : [btn('Open', () => store.switchTo(p.id), `Open ${p.name}`)]),
      btn('Rename', rename, `Rename ${p.name}`), btn('Move to trash', trash, `Move ${p.name} to trash`));
  }));

  const used = await navigator.storage?.estimate?.();
  dialog.replaceChildren(
    make('h2', { textContent: 'Projects' }),
    make('div', { className: 'row' }, name, fps, btn('New project', create)),
    make('ul', {}, ...rows),
    make('p', { textContent: used ? `Storage used by this site: ${mb(used.usage)} of ${mb(used.quota)}` : '' }),
    btn('Close', () => dialog.close()));
}

// Ask for any video file the open project can no longer find.
async function relink() {
  const p = await store.loadProject(); if (!p) return;
  const missing = [];
  for (const [id, a] of Object.entries(p.assets)) if (!await store.loadMedia(id)) missing.push([id, a]);
  if (!missing.length) return;
  const [id, a] = missing[0];
  const input = make('input', { type: 'file', accept: 'video/*' });
  const note = make('p', { textContent: `Missing video: ${a.name} (${missing.length} missing). Choose the file again.` });
  input.onchange = () => {
    const file = input.files[0]; if (!file) return;
    const v = document.createElement('video'), url = URL.createObjectURL(file);
    v.onerror = () => { note.textContent = 'That file cannot be read. Choose another.'; };
    v.onloadedmetadata = async () => {
      URL.revokeObjectURL(url);
      if (v.duration * 240000 < (a.duration || 0) - 120000) { note.textContent = `That video is shorter than ${a.name}. Choose the original.`; return; }
      try { await store.saveMedia(id, file); location.reload(); } catch { fail(); }
    };
    v.preload = 'metadata'; v.src = url;
  };
  dialog.replaceChildren(make('h2', { textContent: 'Relink media' }), note, input, btn('Skip', () => dialog.close()));
  dialog.showModal();
}

const opener = btn('Projects', async () => { await draw(); if (!dialog.open) dialog.showModal(); });
$('export').before(opener);
store.meta(store.current).then(m => { $('name').textContent = m.name; }).catch(fail);
relink().catch(fail);
