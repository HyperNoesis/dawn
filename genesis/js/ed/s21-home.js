/* Step 2.1: project search (F009), folders (F010), bulk delete (F012), storage cleanup (F015), cover picker (F028).
   Step 3.1: project tags (F011) and a caption-only project from an .srt/.vtt file (F030). */
(function (root) {
  'use strict';
  const ALL = null;
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const folders = (list) => Array.from(new Set(list.map((p) => p.folder).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  /* F011 tags: short lowercase labels kept on the project as p.tags. */
  const cleanTag = (t) => String(t || '').trim().replace(/^#+\s*/, '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 24);
  const parseTags = (str) => Array.from(new Set(String(str || '').split(/[,\n;]+/).map(cleanTag).filter(Boolean))).slice(0, 12);
  const tagsOf = (p) => (Array.isArray(p.tags) ? p.tags : []);
  const allTags = (list) => Array.from(new Set(list.flatMap(tagsOf))).sort((a, b) => a.localeCompare(b));
  /* Sets the project's tags; an empty list removes the field so old projects stay identical. */
  function setTags(p, tags) { const t = parseTags(Array.isArray(tags) ? tags.join(',') : tags); if (t.length) p.tags = t; else delete p.tags; return p; }
  function addTags(p, str) { return setTags(p, tagsOf(p).concat(parseTags(str))); }
  /* A search looks in every folder and tag; with no search the chosen folder and tag apply together. */
  function filter(list, q, folder, tag) {
    const words = norm(q).split(/\s+/).filter(Boolean);
    if (words.length) return list.filter((p) => words.every((w) => norm(p.name + ' ' + (p.folder || '') + ' ' + tagsOf(p).join(' ')).includes(w)));
    return list.filter((p) => (folder === ALL || folder === undefined || p.folder === folder) && (!tag || tagsOf(p).includes(tag)));
  }
  /* F030: a project with captions only. The timeline is the subtitle file; media can be added later. */
  function fromSRT(text, name, ratio) {
    const M = root.EdModel, items = M.parseSRT(String(text || '').replace(/(\d\d:\d\d)\.(\d{3})/g, '$1,$2'));
    if (!items.length) return null;
    const p = M.newProject(String(name || 'Subtitles').slice(0, 60), ratio || '16:9');
    items.forEach((it) => { const c = M.textClip(it.start, it.text, { size: 22, bg: '#000000', bgOp: 0.6 }); c.dur = Math.max(0.2, it.end - it.start); c.aIn = 'none'; c.cap = 'srt'; M.addClip(p, c, { at: it.start }); });
    p.tags = ['subtitles']; p.captionsOnly = true;
    return p;
  }
  /* Imported media that no project, version or template mentions. Studio takes are never listed. */
  function orphans(assets, docs) {
    const text = JSON.stringify(docs);
    return assets.filter((a) => a.source === 'import' && !a.id.startsWith('font_') /* your font library */ && !text.includes(a.id.replace(/:px$/, '')));
  }
  const bytes = (n) => (n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.ceil(n / 1e3) + ' KB');

  const view = { q: '', folder: ALL, tag: '', picking: false, picked: new Set() };

  function render(ctx, list) {
    const { h, body, card } = ctx;
    if (view.folder !== ALL && !folders(list).includes(view.folder)) view.folder = ALL;
    if (view.tag && !allTags(list).includes(view.tag)) view.tag = '';
    const grid = h('div', { class: 'pgrid' }), chips = h('div', { class: 'chips' }), tagRow = h('div', { class: 'chips', 'data-ctl': 'tag-chips' }), bar = h('div', { class: 'mbtns' });
    const search = h('input', { class: 'txt', type: 'search', placeholder: 'Search projects', value: view.q, 'aria-label': 'Search projects', oninput: (e) => { view.q = e.target.value; draw(); } });
    function draw() {
      const shown = filter(list, view.q, view.folder, view.tag);
      chips.innerHTML = '';
      const names = folders(list);
      if (names.length) [ALL, ...names].forEach((f) => chips.append(h('button', { class: 'chip' + (view.folder === f ? ' on' : ''), onclick: () => { view.folder = f; view.q = ''; search.value = ''; draw(); } }, f === ALL ? 'All' : f)));
      tagRow.innerHTML = '';
      allTags(list).forEach((t) => tagRow.append(h('button', { class: 'chip' + (view.tag === t ? ' on' : ''), 'aria-pressed': view.tag === t, onclick: () => { view.tag = view.tag === t ? '' : t; view.q = ''; search.value = ''; draw(); } }, '#' + t)));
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
          h('button', { class: 'btn sm', onclick: async () => { if (!view.picked.size) return; if (await tagBulk(ctx, chosen())) stop(); } }, 'Tag'),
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
    if (list.length) body.append(search, chips, tagRow, bar);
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

  /* Tag one project (shows its current tags) or add the same tags to several at once. */
  async function editTags(ctx, p) {
    const v = await ctx.askText('Tags, separated by commas', tagsOf(p).join(', '));
    if (v === null || v === undefined || v === false) return false;
    setTags(p, v); await ctx.Store.putProject(p); return true;
  }
  async function tagBulk(ctx, projects) {
    const v = await ctx.askText('Add tags to ' + projects.length + ' project(s), separated by commas', '');
    if (v === null || v === undefined || v === false || !parseTags(v).length) return false;
    for (const p of projects) { addTags(p, v); await ctx.Store.putProject(p); }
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
    const words = h('input', { class: 'txt', value: p.coverText || '', maxlength: 60, placeholder: 'Words on your cover (optional)', 'aria-label': 'Words on your cover' });
    const save = async (url) => { if (url) { p.coverBase = url; p.coverText = words.value.trim(); p.cover = root.GenesisCover && root.GenesisCover.stamp ? await root.GenesisCover.stamp(url, p.coverText).catch(() => url) : url; } else { delete p.cover; delete p.coverBase; delete p.coverText; } await Store.putProject(p); m.close(); ctx.refresh(); };
    const shrink = (src, w, ht) => { const c = document.createElement('canvas'); c.width = 320; c.height = Math.round(320 * ht / w) || 180; c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.75); };
    const fromImage = async (blob) => { const b = await createImageBitmap(blob); const u = shrink(b, b.width, b.height); b.close(); return u; };
    const file = h('input', { type: 'file', accept: 'image/*', 'aria-label': 'Cover picture from device', onchange: async (e) => { const f = e.target.files[0]; if (!f) return; try { await save(await fromImage(f)); } catch (_) { ctx.toast('That picture could not be read'); } } });
    m = ctx.modal([h('h3', null, 'Project cover'), h('p', { class: 'mut' }, 'Type your words, then tap a picture'), words, row, file, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => save('') }, 'Use automatic'), h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'))]);
    const add = (url) => { if (url) row.append(h('button', { class: 'chip', 'aria-label': 'Use this frame', onclick: () => save(url) }, h('img', { src: url, alt: '', style: 'height:64px;display:block' }))); };
    if (p.coverBase) add(p.coverBase);   // re-word the current picture
    if (root.GenesisCover && root.GenesisCover.arts) root.GenesisCover.arts(p.name || 'My project').forEach((u) => add(u));   // Genesis' own covers
    for (const id of Object.keys(p.assets || {}).slice(0, 6)) {
      const a = p.assets[id], rec = await Store.getMedia(id); if (!rec) continue;
      try {
        if (a.kind === 'image') add(await fromImage(rec.blob));
        else if (a.kind === 'video') { const u = URL.createObjectURL(rec.blob); try { (await Store.thumbs('cover:' + id, u, a.dur, 3, 180)).urls.forEach(add); } finally { URL.revokeObjectURL(u); } }
      } catch (_) { /* skip a file that cannot be read */ }
    }
  }

  root.EdHome = { folders, filter, orphans, bytes, render, moveTo, pickCover, parseTags, tagsOf, allTags, setTags, addTags, editTags, tagBulk, fromSRT };
  /* the editor can start before this file has loaded: draw the list that was skipped */
  if (root.EdUI && root.document && !root.document.getElementById('home').hidden) root.EdUI.renderHome();
  if (typeof module !== 'undefined') module.exports = root.EdHome;
})(typeof window !== 'undefined' ? window : globalThis);
