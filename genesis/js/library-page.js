/* Library: takes, exports, projects and rooms in one grid, from the one store (spec section 4, W2). */
(async function () {
  'use strict';
  const $ = (i) => document.getElementById(i);
  const st = window.VS.storage, store = await window.VS.loadStore();
  let filter = 'all', items = [], pending = null, urls = [];
  const fmt = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(0) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB');
  const ago = (t) => { const d = (Date.now() - t) / 6e4; return d < 1 ? 'Just now' : d < 60 ? Math.round(d) + ' min ago' : d < 1440 ? Math.round(d / 60) + ' h ago' : Math.round(d / 1440) + ' d ago'; };
  const rooms = () => { try { return JSON.parse(localStorage.getItem('vs_custom_environments') || '[]') || []; } catch (e) { return []; } };
  const saveRooms = (list) => { try { localStorage.setItem('vs_custom_environments', JSON.stringify(list)); } catch (e) { /* full */ } };

  async function load() {
    let takes = [];
    try { takes = await st.listRecordings(); } catch (e) { const msg = String(e && e.message || e); if (!/signed in/i.test(msg)) say('Could not list recordings: ' + msg); /* signed out: no cloud takes, nothing to report */ }
    takes = takes.filter((r) => !(r.meta && r.meta.cleanOf));          // the clean camera copy belongs to its take, not the grid
    const n = takes.length, projects = await store.listProjects();
    items = takes.map((r, i) => {
      const m = r.meta || {}, isExport = m.source === 'editor', isMix = m.source === 'mix';
      return { kind: isMix ? 'mixdown' : isExport ? 'export' : 'take', id: r.id, name: m.title || m.name || ((isMix ? 'Mix ' : isExport ? 'Export ' : 'Take ') + (n - i)), t: Number(r.createdAt) || Date.parse(r.createdAt) || 0, blob: r.blob || null, size: r.blob ? r.blob.size : 0, thumb: m.thumb };
    })
      .concat(projects.map((p) => ({ kind: 'project', id: p.id, name: p.name, t: p.updated, project: p, thumb: p.thumb })))
      .concat(rooms().map((r) => ({ kind: 'room', id: r.id, name: r.name || 'Room', t: Number(String(r.id).split('-')[1]) || 0, thumb: r.dataUrl })))
      .sort((a, b) => b.t - a.t);
    render();
  }

  const LABEL = { take: 'Take', project: 'Project', export: 'Export', room: 'Room', mixdown: 'Mix' };
  const hrefOf = (it) => (it.kind === 'project' ? 'editor-pro.html?project=' : it.kind === 'mixdown' ? 'mix.html?id=' : it.kind === 'room' ? 'studio.html?env=' : 'take.html?id=') + encodeURIComponent(it.id);
  function iconBtn(act, label, glyph) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ibtn'; b.dataset.a = act; b.setAttribute('aria-label', label); b.title = label; b.textContent = glyph; return b; }

  function render() {
    urls.forEach(URL.revokeObjectURL); urls = [];
    const g = $('grid'); g.textContent = '';
    const list = items.filter((i) => (filter === 'all' || i.kind === filter) && !i.hidden);
    $('empty').hidden = list.length > 0;
    list.forEach((it) => {
      const c = document.createElement('article'); c.className = 'card';
      const a = document.createElement('a'); a.className = 'thumb'; a.href = hrefOf(it); a.setAttribute('aria-label', 'Open ' + it.name);
      const k = document.createElement('span'); k.className = 'kind ' + it.kind; k.textContent = LABEL[it.kind]; a.appendChild(k);
      if (it.thumb) { const im = document.createElement('img'); im.alt = ''; im.src = it.thumb; a.appendChild(im); }
      else if (it.kind === 'mixdown') { const g = document.createElement('span'); g.className = 'mixglyph'; g.textContent = '♪'; a.appendChild(g); }
      else if (it.blob) { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'metadata'; const u = URL.createObjectURL(it.blob); urls.push(u); v.src = u + '#t=0.1'; a.appendChild(v); }
      const meta = document.createElement('div'); meta.className = 'meta';
      const nm = document.createElement('div'); nm.className = 'nm';
      const inp = document.createElement('input'); inp.setAttribute('aria-label', 'Name'); inp.value = it.name; inp.maxLength = 80;
      const small = document.createElement('small'); small.textContent = (it.t ? ago(it.t) : '') + (it.size ? ' · ' + fmt(it.size) : '');
      nm.append(inp, small); meta.appendChild(nm);
      inp.onchange = () => rename(it, inp.value.trim() || it.name);
      if (it.kind !== 'room') { const d = iconBtn('dup', 'Duplicate', '⧉'); d.onclick = () => duplicate(it); meta.appendChild(d); const b = iconBtn('backup', 'Back up to a file', '⤓'); b.onclick = () => backup(it); meta.appendChild(b); }
      const x = iconBtn('del', 'Delete', '✕'); x.onclick = () => del(it); meta.appendChild(x);
      c.append(a, meta); g.appendChild(c);
    });
  }

  async function rename(it, name) {
    it.name = name;
    if (it.kind === 'project') { it.project.name = name; await store.putProject(it.project); }
    else if (it.kind === 'room') saveRooms(rooms().map((r) => (r.id === it.id ? Object.assign({}, r, { name }) : r)));
    else await st.updateRecordingMeta(it.id, { title: name });
  }
  async function duplicate(it) {
    try {
      if (it.kind === 'project') { const cp = JSON.parse(JSON.stringify(it.project)); cp.id = 'p_' + Date.now().toString(36); cp.name = it.name + ' copy'; cp.updated = Date.now(); await store.putProject(cp); }
      else await st.duplicateRecording(it.id);
      await load();
    } catch (e) { say('Could not duplicate. Free some storage and try again.'); }
  }
  function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  async function backup(it) {
    try {
      if (it.kind === 'project') {
        const media = []; let missing = 0;
        for (const id of Object.keys(it.project.assets || {})) { const r = await store.getAsset(id); if (r) media.push({ id, blob: r.blob, name: (it.project.assets[id] || {}).name }); else missing++; }
        download(window.EdBundle.pack(it.project, media), window.EdBundle.slug(it.name) + '.genp');
        say(missing ? missing + ' missing media file(s) were left out' : 'Backup saved');
      } else {
        const r = it.blob ? { blob: it.blob } : await st.getRecording(it.id);
        download(r.blob, window.EdBundle.slug(it.name) + (/mp4/.test(r.blob.type) ? '.mp4' : '.webm')); say('Backup saved');
      }
    } catch (e) { say('Backup failed: ' + (e && e.message || e)); }
  }
  async function restore(file) {
    try {
      const { project, items: media } = await window.EdBundle.unpack(file), taken = new Set();
      for (const m of media) { const have = await store.getAsset(m.id); if (have && have.size !== m.blob.size) taken.add(m.id); }
      const p = window.EdBundle.prepareImport(project, ' (restored)'), map = window.EdBundle.remapAssets(p, taken);
      for (const m of media) { const id = map[m.id] || m.id; if (!(await store.getAsset(id))) await store._put({ id, blob: m.blob, mime: m.blob.type, size: m.blob.size, hash: null, source: 'import', created: Date.now(), meta: { name: m.name } }); }
      await store.putProject(p); await load(); say('Restored “' + p.name + '”');
    } catch (e) { say(e && e.message || 'That file could not be restored'); }
  }

  function say(text, undoable) {
    $('tmsg').textContent = text; $('undo').hidden = !undoable; $('toast').hidden = false;
    clearTimeout(say.t); if (!undoable) say.t = setTimeout(() => { if (!pending) $('toast').hidden = true; }, 4000);
  }
  function del(it) { commit(); it.hidden = true; render(); pending = { it, timer: setTimeout(commit, 6000) }; say('“' + it.name + '” deleted', true); }
  async function commit() {
    if (!pending) return;
    clearTimeout(pending.timer); const it = pending.it; pending = null; $('toast').hidden = true;
    try {
      if (it.kind === 'project') await store.delProject(it.id);
      else if (it.kind === 'room') saveRooms(rooms().filter((r) => r.id !== it.id));
      else await st.deleteRecording(it.id);
      items = items.filter((x) => x !== it);
    } catch (e) { it.hidden = false; say('Could not delete: ' + (e && e.message || e)); }
    render();
  }
  $('undo').onclick = () => { if (!pending) return; clearTimeout(pending.timer); pending.it.hidden = false; pending = null; $('toast').hidden = true; render(); };
  window.addEventListener('pagehide', commit);
  document.querySelectorAll('button.chip').forEach((b) => { b.onclick = () => { filter = b.dataset.f; document.querySelectorAll('button.chip').forEach((x) => x.setAttribute('aria-pressed', x === b)); render(); }; });
  $('rfile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); };
  $('restore').tabIndex = 0; $('restore').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('rfile').click(); } };
  try { if (navigator.storage.persist) await navigator.storage.persist(); const e = await navigator.storage.estimate(); $('used').textContent = 'Using ' + fmt(e.usage) + ' of ' + fmt(e.quota) + ' on this device'; $('bar').style.width = Math.min(100, e.usage / e.quota * 100) + '%'; } catch (x) { $('used').textContent = 'Stored on this device'; }
  await load();
})();
