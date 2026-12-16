/* Step 2.1: project search (F009), folders (F010), bulk delete (F012), storage cleanup (F015), cover picker (F028). */
(function (root) {
  'use strict';
  const ALL = null;
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const folders = (list) => Array.from(new Set(list.map((p) => p.folder).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  /* A search looks in every folder; with no search the chosen folder applies. */
  function filter(list, q, folder) {
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (words.length) return list.filter((p) => words.every((w) => norm(p.name + ' ' + (p.folder || '')).includes(w)));
    return folder === ALL ? list : list.filter((p) => p.folder === folder);
  }
  /* Imported media that no project, version or template mentions. Studio takes are never listed. */
  function orphans(assets, docs) {
    const text = JSON.stringify(docs);
    return assets.filter((a) => a.source === 'import' && !a.id.startsWith('font_') /* your font library */ && !text.includes(a.id.replace(/:px$/, '')));
  }
  const bytes = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.ceil(n / 1e3) + ' KB');

  const view = { q: '', folder: ALL, picking: false, picked: new Set() };

  function render(ctx, list) {
    const { h, body, card } = ctx;
    if (view.folder !== ALL && !folders(list).includes(view.folder)) view.folder = ALL;
    const grid = h('div', { class: 'pgrid' }), chips = h('div', { class: 'chips' }), bar = h('div', { class: 'mbtns' });
    const search = h('input', { class: 'txt', type: 'search', placeholder: 'Search projects', value: view.q, 'aria-label': 'Search projects', oninput: (e) => { view.q = e.target.value; draw(); } });
    function draw() {
      const shown = filter(list, view.q, view.folder);
      chips.innerHTML = '';
      const names = folders(list);
      if (names.length) [ALL, ...names].forEach((f) => chips.append(h('button', { class: 'chip' + (view.folder === f ? ' on' : ''), onclick: () => { view.folder = f; view.q = ''; search.value = ''; draw(); } }, f === ALL ? 'All' : f)));
      grid.innerHTML = '';
      if (!view.picking) grid.append(ctx.newCard());
      shown.forEach((p) => {
        const c = card(p);
        if (view.picking) {
          c.onclick = () => { if (view.picked.has(p.id)) view.picked.delete(p.id); else view.picked.add(p.id); draw(); };
          c.setAttribute('aria-pressed', view.picked.has(p.id));
          c.style.outline = view.picked.has(p.id) ? '2px solid var(--key)' : '';
          const d = c.querySelector('.dots'); if (d) d.remove();
        }
        grid.append(c);
      });
      if (!shown.length && list.length) grid.append(h('p', { class: 'empty' }, 'No project matches.'));
      bar.innerHTML = '';
      if (!list.length) return;
      if (view.picking) {
        const chosen = () => list.filter((p) => view.picked.has(p.id));
        bar.append(
          h('button', { class: 'btn sm', onclick: () => { shown.forEach((p) => view.picked.add(p.id)); draw(); } }, 'Select all'),
          h('button', { class: 'btn sm', onclick: async () => { if (!view.picked.size) return; if (await moveTo(ctx, chosen())) stop(); } }, 'Move'),
          h('button', { class: 'btn sm', onclick: async () => {
            const sel = chosen(); if (!sel.length) return;
            if (!(await ctx.confirmBox('Delete ' + sel.length + ' project(s)?', 'This removes them from this device. Exported videos you already saved are not affected.'))) return;
            for (const p of sel) await ctx.removeProject(p);
            stop();
          } }, 'Delete (' + view.picked.size + ')'),
          h('button', { class: 'btn sm', onclick: stop }, 'Done'));
      } else bar.append(h('button', { class: 'btn sm', onclick: () => { view.picking = true; draw(); } }, 'Select'), h('button', { class: 'btn sm', onclick: () => cleanup(ctx) }, 'Storage'));
    }
    function stop() { view.picking = false; view.picked.clear(); ctx.refresh(); }
    body.innerHTML = '';
    if (list.length) body.append(search, chips, bar);
    body.append(grid);
    if (!list.length) body.append(h('p', { class: 'empty' }, 'Your edits live here. Everything is saved on this device automatically.'), h('button', { class: 'btn sm', onclick: () => cleanup(ctx) }, 'Storage'));
    draw();
  }

  async function moveTo(ctx, projects) {
    const name = await ctx.askText('Folder name (leave empty to remove from folder)', (projects.length === 1 && projects[0].folder) || '');
    if (name === null || name === undefined || name === false) return false;
    const f = String(name).trim().slice(0, 40);
    for (const p of projects) { if (f) p.folder = f; else delete p.folder; await ctx.Store.putProject(p); }
    return true;
  }

  async function cleanup(ctx) {
    const { h, Store } = ctx, db = root.GenesisStore.shared();
    const projects = await Store.listProjects(), docs = [projects, await Store.listTemplates()];
    for (const p of projects) docs.push(await Store.listVersions(p.id));
    const unused = orphans(await db.listAssets(), docs);
    const ids = new Set(projects.map((p) => 'job_' + p.id)), jobs = (await Store.listJobs()).filter((j) => !ids.has(j.id));
    const size = unused.reduce((n, a) => n + (a.size || 0), 0);
    const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
    let m;
    m = ctx.modal([h('h3', null, 'Storage'),
      est ? h('p', { class: 'mut' }, 'Genesis is using ' + bytes(est.usage || 0) + ' on this device.') : null,
      h('p', null, unused.length + ' unused imported file(s), ' + bytes(size) + '. ' + jobs.length + ' leftover export(s).'),
      h('p', { class: 'mut' }, 'Studio recordings and anything a project, version or template uses are kept.'),
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'),
        unused.length || jobs.length ? h('button', { class: 'btn key', onclick: async () => {
          m.close();
          for (const a of unused) await Store.delMedia(a.id);
          for (const j of jobs) await Store.delJob(j.id);
          ctx.toast('Freed ' + bytes(size));
        } }, 'Clean up') : null)].filter(Boolean));
  }

  /* Cover: a frame from one of the project's clips, or a picture from the device. Stored on the project as a small JPEG. */
  async function pickCover(ctx, p) {
    const { h, Store } = ctx, row = h('div', { class: 'chips' });
    let m;
    const save = async (url) => { if (url) p.cover = url; else delete p.cover; await Store.putProject(p); m.close(); ctx.refresh(); };
    const shrink = (src, w, ht) => { const c = document.createElement('canvas'); c.width = 320; c.height = Math.round(320 * ht / w) || 180; c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.75); };
    const fromImage = async (blob) => { const b = await createImageBitmap(blob); const u = shrink(b, b.width, b.height); b.close(); return u; };
    const file = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Cover picture from device', onchange: async (e) => { const f = e.target.files[0]; if (!f) return; try { await save(await fromImage(f)); } catch (_) { ctx.toast('That picture could not be read'); } } });
    m = ctx.modal([h('h3', null, 'Project cover'), row, file, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => save('') }, 'Use automatic'), h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'))]);
    const add = (url) => { if (url) row.append(h('button', { class: 'chip', 'aria-label': 'Use this frame', onclick: () => save(url) }, h('img', { src: url, alt: '', style: 'height:64px;display:block' }))); };
    for (const id of Object.keys(p.assets || {}).slice(0, 6)) {
      const a = p.assets[id], rec = await Store.getMedia(id); if (!rec) continue;
      try {
        if (a.kind === 'image') add(await fromImage(rec.blob));
        else if (a.kind === 'video') { const u = URL.createObjectURL(rec.blob); try { (await Store.thumbs('cover:' + id, u, a.dur, 3, 180)).urls.forEach(add); } finally { URL.revokeObjectURL(u); } }
      } catch (_) { /* skip a file that cannot be read */ }
    }
  }

  root.EdHome = { folders, filter, orphans, bytes, render, moveTo, pickCover };
  /* the editor can start before this file has loaded: draw the list that was skipped */
  if (root.EdUI && root.document && !root.document.getElementById('home').hidden) root.EdUI.renderHome();
  if (typeof module !== 'undefined') module.exports = root.EdHome;
})(typeof window !== 'undefined' ? window : globalThis);
