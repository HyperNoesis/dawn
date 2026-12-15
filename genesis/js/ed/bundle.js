/* Genesis Editor Pro: project bundles (B10). One file holds a project AND its media, so an edit can move between devices.
   Format (.genp): "GENP1" + uint32 header length + JSON header { v, project, media:[{id,name,type,size}] } + the media blobs back to back.
   Pure logic (pack / unpack / remap) is Node-testable; the UI part at the bottom only runs in the editor page. */
(function (root) {
  'use strict';
  const M = root.EdModel || (typeof require !== 'undefined' ? require('./model.js') : null);
  const MAGIC = 'GENP1', MAX_HEADER = 8 * 1024 * 1024, ID_OK = /^[A-Za-z0-9_:.-]{1,64}$/;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const slug = (n) => String(n || 'project').replace(/[^A-Za-z0-9 ._-]+/g, '').trim().slice(0, 40) || 'project';
  const damaged = () => new Error('This project file is damaged');

  /* items: [{ id, blob, name }]. Proxy copies are not bundled: they are rebuilt on the other device. */
  function pack(project, items) {
    const p = JSON.parse(JSON.stringify(project)); Object.keys(p.assets || {}).forEach((id) => { delete p.assets[id].proxy; });
    const media = items.map((i) => ({ id: i.id, name: i.name || '', type: i.blob.type || '', size: i.blob.size }));
    const header = enc.encode(JSON.stringify({ v: 1, app: 'genesis-editor', created: Date.now(), project: p, media }));
    const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, header.length);
    return new Blob([enc.encode(MAGIC), len, header].concat(items.map((i) => i.blob)), { type: 'application/octet-stream' });
  }

  async function unpack(file) {
    const head = new Uint8Array(await file.slice(0, 9).arrayBuffer());
    if (head.length < 9 || dec.decode(head.subarray(0, 5)) !== MAGIC) throw new Error('This is not a Genesis project file');
    const hl = new DataView(head.buffer, head.byteOffset + 5, 4).getUint32(0);
    if (hl < 2 || hl > MAX_HEADER || 9 + hl > file.size) throw damaged();
    let hd; try { hd = JSON.parse(dec.decode(new Uint8Array(await file.slice(9, 9 + hl).arrayBuffer()))); } catch (_) { throw damaged(); }
    if (!hd || hd.v !== 1 || !hd.project || !Array.isArray(hd.project.tracks) || typeof hd.project.assets !== 'object' || !Array.isArray(hd.media)) throw damaged();
    let off = 9 + hl; const items = [];
    for (const m of hd.media) {
      if (!m || !ID_OK.test(String(m.id)) || !(m.size >= 0)) throw damaged();
      if (off + m.size > file.size) throw new Error('This project file is incomplete. Was it cut short while copying?');
      items.push({ id: m.id, name: m.name || '', blob: file.slice(off, off + m.size, m.type || undefined) }); off += m.size;
    }
    return { project: hd.project, items };
  }

  /* Give an imported asset a fresh id wherever its id is already taken by different media. Returns the old -> new map. */
  function remapAssets(project, taken) {
    const map = {};
    Object.keys(project.assets || {}).forEach((id) => { if (taken.has(id)) { let n; do { n = M.uid('a'); } while (project.assets[n] || taken.has(n)); map[id] = n; } });
    const olds = Object.keys(map); if (!olds.length) return map;
    olds.forEach((o) => { const a = project.assets[o]; delete project.assets[o]; project.assets[map[o]] = Object.assign({}, a, { id: map[o] }); });
    const swap = (c) => { if (c.assetId && map[c.assetId]) c.assetId = map[c.assetId]; }; if (root.EdEdit) root.EdEdit.walk(project, swap); else project.tracks.forEach((t) => t.clips.forEach(swap));
    return map;
  }
  /* A new local copy of an imported project: own id, no stale proxy flags, listed first. */
  function prepareImport(project, nameSuffix) {
    const p = JSON.parse(JSON.stringify(project)); p.id = M.uid('p'); p.updated = Date.now();
    p.name = String(p.name || 'Project').slice(0, 60) + (nameSuffix === undefined ? ' (imported)' : nameSuffix);
    Object.keys(p.assets || {}).forEach((id) => { delete p.assets[id].proxy; });
    return p;
  }

  const api = { MAGIC, pack, unpack, remapAssets, prepareImport, slug };
  root.EdBundle = api; if (typeof module !== 'undefined') module.exports = api;

  /* ---------------- UI (editor page only) ---------------- */
  if (typeof document === 'undefined' || !root.EdUI) return;
  const U = root.EdUI, S = U.S, Store = U.Store, h = U.h, I = U.I, $ = U.$, toast = U.toast;

  async function exportBundle() {
    if (!S.p) return; S.eng.pause(); U.updPlay(); const done = U.busy('Packing project and media…'); let blob, missing = 0, name;
    try {
      const items = []; for (const id of Object.keys(S.p.assets)) { const rec = await Store.getMedia(id); if (rec && rec.blob) items.push({ id, blob: rec.blob, name: (S.p.assets[id] || {}).name }); else missing++; }
      blob = pack(S.p, items); name = slug(S.p.name) + '.genp';
    } catch (e) { done(); toast('Could not pack this project: ' + (e && e.message ? e.message : e)); return; }
    done();
    try {
      const f = new File([blob], name, { type: 'application/octet-stream' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: S.p.name }); toast('Project file ready' + (missing ? '. ' + missing + ' missing media file(s) were left out' : '')); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; /* otherwise fall back to a download */ }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast('Saved ' + name + (missing ? '. ' + missing + ' missing media file(s) were left out' : ''));
  }

  async function importBundle(file) {
    const done = U.busy('Reading project file…'); let p, missing = 0, opened = false;
    try {
      const { project, items } = await unpack(file), taken = new Set();
      for (const it of items) { const have = await Store.getMedia(it.id); if (have && have.blob && have.blob.size !== it.blob.size) taken.add(it.id); }
      Object.keys(project.assets || {}).forEach((id) => { if (!items.some((i) => i.id === id)) missing++; });
      p = prepareImport(project); const map = remapAssets(p, taken);
      for (const it of items) { const id = map[it.id] || it.id; const have = await Store.getMedia(id); if (!have) await Store.putMedia(id, it.blob, { name: it.name }); }
      await Store.putProject(p); opened = true;
    } catch (e) { done(); toast(e && e.message ? e.message : 'That file could not be imported'); return; }
    done(); if (opened) { await U.openProject(p); toast('Imported “' + p.name + '”' + (missing ? '. ' + missing + ' media file(s) were not in the bundle' : '')); }
  }
  function pickFile() {
    const inp = h('input', { type: 'file', accept: '.genp,application/octet-stream', style: 'display:none' });
    inp.addEventListener('change', () => { const f = inp.files && inp.files[0]; inp.remove(); if (f) importBundle(f); }); document.body.append(inp); inp.click();
  }

  const ex = h('button', { id: 'btnBundle', class: 'ibtn', 'aria-label': 'Save project as a file to move it to another device', title: 'Project file', onclick: exportBundle }, I('share', 22));
  const top = $('#studio .top'), exp = $('#btnExport'); if (top && exp) top.insertBefore(ex, exp);
  const im = h('button', { id: 'btnImport', class: 'btn sm', onclick: pickFile }, 'Import'), hn = $('#btnNew'); if (hn && hn.parentNode) hn.parentNode.insertBefore(im, hn);
  root.EdBundleUI = { exportBundle, importBundle };
})(typeof window !== 'undefined' ? window : globalThis);
