/* Library: takes, exports, projects and rooms in one grid, from the one store (spec section 4, W2). */
(async function () {
  'use strict';
  const $ = (i) => document.getElementById(i);
  const st = window.VS.storage, store = await window.VS.loadStore();
  const FMAP = { takes: 'take', take: 'take', projects: 'project', project: 'project', exports: 'export', export: 'export', rooms: 'room', room: 'room', audio: 'audio', mixes: 'audio', pro: 'pro', all: 'all' };
  const params = new URLSearchParams(location.search), projectId = params.get('project') || '';
  let filter = FMAP[(params.get('filter') || '').toLowerCase()] || 'all', items = [], pending = null, urls = [];
  let query = '', sortBy = 'new', selecting = false, sel = [], pressT = 0, detailProject = null, detailTab = ['takes','edits','assets','deliverables'].includes(params.get('tab')) ? params.get('tab') : 'takes';
  const fmtDur = (s) => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const fmt = (b) => (b > 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b > 1e6 ? (b / 1e6).toFixed(0) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB');
  const ago = (t) => { const d = (Date.now() - t) / 6e4; return d < 1 ? 'Just now' : d < 60 ? Math.round(d) + ' min ago' : d < 1440 ? Math.round(d / 60) + ' h ago' : Math.round(d / 1440) + ' d ago'; };
  const rooms = () => { try { return JSON.parse(localStorage.getItem('vs_custom_environments') || '[]') || []; } catch (e) { return []; } };
  const saveRooms = (list) => { try { localStorage.setItem('vs_custom_environments', JSON.stringify(list)); } catch (e) { /* full */ } };

  function skeleton() { const g = $('grid'); g.textContent = ''; g.setAttribute('aria-busy', 'true'); for (let i = 0; i < 6; i++) { const d = document.createElement('div'); d.className = 'skel'; g.appendChild(d); } }
  async function load() {
    $('err').hidden = true; skeleton();
    try { await loadItems(); } catch (e) { $('grid').textContent = ''; $('grid').removeAttribute('aria-busy'); $('empty').hidden = true; $('err').hidden = false; }
  }
  async function loadItems() {
    let takes = [];
    try { takes = await st.listRecordings(); } catch (e) { const msg = String(e && e.message || e); if (!/signed in/i.test(msg)) say('Could not list recordings: ' + msg); /* signed out: no cloud takes, nothing to report */ }
    takes = takes.filter((r) => !(r.meta && r.meta.cleanOf));          // the clean camera copy belongs to its take, not the grid
    const n = takes.length, projects = (await store.listProjects()).filter((p) => !p.trashedAt);
    items = takes.map((r, i) => {
      const m = r.meta || {}, isExport = m.source === 'editor', isMix = m.source === 'mix';
      return { kind: isMix ? 'mixdown' : isExport ? 'export' : 'take', id: r.id, name: m.title || m.name || ((isMix ? 'Mix ' : isExport ? 'Export ' : 'Take ') + (n - i)), t: Number(r.createdAt) || Date.parse(r.createdAt) || 0, blob: r.blob || null, size: r.blob ? r.blob.size : 0, thumb: m.thumb, meta: m, projectId: m.projectId || null };
    })
      .concat(projects.map((p) => ({ kind: 'project', id: p.id, name: p.name, t: p.updated, project: p, thumb: p.thumb })))
      .concat(rooms().map((r) => ({ kind: 'room', id: r.id, name: r.name || 'Room', t: Number(String(r.id).split('-')[1]) || 0, thumb: r.dataUrl })))
      .sort((a, b) => b.t - a.t);
    $('grid').removeAttribute('aria-busy');
    if (projectId) {
      detailProject = projects.find(p => p.id === projectId) || await store.loadProject(projectId);
      renderProjectDetail();
      return;
    }
    render();
  }

  function renderProjectDetail() {
    const p = detailProject;
    const host = document.getElementById('creatorProjectDetail') || document.createElement('section');
    host.id = 'creatorProjectDetail'; host.className = 'creator-project-detail'; host.textContent = '';
    const main = document.querySelector('.lib');
    if (!host.parentNode) main.insertBefore(host, $('grid'));
    const grid = $('grid'), emptyEl = $('empty'), err = $('err');
    grid.hidden = true; emptyEl.hidden = true; err.hidden = true;
    document.querySelectorAll('.lib > .filters,.lib > .lsearch,.lib > .foot').forEach(x => { x.hidden = true; });
    const bulk = $('bulk'); if (bulk) bulk.hidden = true;
    ['tsearch','tview','tselect'].forEach(id => { if ($(id)) $(id).hidden = !!p; });
    const record = document.querySelector('.bar .btn.key');
    if (record) { record.textContent = p && p.creator ? 'New take' : 'Record'; record.href = p && p.creator ? 'studio.html?project=' + encodeURIComponent(p.id) + '&newSession=1' : 'studio.html?action=start&new=1'; }
    if (!p) {
      const title = document.createElement('h2'); title.textContent = 'Project not found'; host.appendChild(title);
      const back = document.createElement('a'); back.href = 'library.html'; back.className = 'btn'; back.textContent = 'Back to Library'; host.appendChild(back);
      return;
    }
    document.title = (p.name || 'Project') + ' · Genesis Library';
    const creator = p.creator && p.creator.version === 1 ? p.creator : null;
    const back = document.createElement('a'); back.className = 'creator-project-back'; back.href = 'library.html'; back.textContent = '← Back to Library'; host.appendChild(back);
    const head = document.createElement('div'); head.className = 'creator-project-detail-head';
    const info = document.createElement('div'); info.className = 'creator-project-detail-info';
    const title = document.createElement('h2'); title.textContent = p.name || 'Untitled project';
    const meta = document.createElement('p');
    const takeCount = creator ? creator.takes.length : 0;
    const status = creator ? (creator.status || 'preparing') : 'editing';
    meta.textContent = (creator ? 'Studio project' : 'Editor project') + ' · ' + takeCount + ' take' + (takeCount === 1 ? '' : 's') + ' · ' + status.replace(/-/g, ' ');
    info.append(title, meta); head.appendChild(info);
    const actions = document.createElement('div'); actions.className = 'creator-project-detail-actions';
    const studio = document.createElement('a'); studio.className = 'btn key';
    studio.href = creator ? 'studio.html?project=' + encodeURIComponent(p.id) + '&newSession=1' : 'studio.html?action=start&new=1';
    studio.textContent = creator ? 'Record another take' : 'Start in Studio';
    const editor = document.createElement('a'); editor.className = 'btn'; editor.href = 'editor-pro.html?project=' + encodeURIComponent(p.id); editor.textContent = 'Open in Editor';
    actions.append(studio, editor); head.appendChild(actions); host.appendChild(head);
    const tabs = document.createElement('div'); tabs.className = 'creator-project-tabs'; tabs.setAttribute('role','tablist'); tabs.setAttribute('aria-label','Project contents');
    const names = [['takes','Takes'],['edits','Edits'],['assets','Assets'],['deliverables','Deliverables']];
    names.forEach(([id,label]) => { const b=document.createElement('button');b.type='button';b.className='chip';b.textContent=label;b.setAttribute('role','tab');b.setAttribute('aria-selected',String(detailTab===id));b.setAttribute('aria-pressed',String(detailTab===id));b.onclick=()=>{detailTab=id;renderProjectDetail();};tabs.appendChild(b); });
    host.appendChild(tabs);
    const body=document.createElement('div');body.className='creator-project-content';host.appendChild(body);
    function empty(text,href,label){const box=document.createElement('div');box.className='creator-project-empty';const p=document.createElement('p');p.textContent=text;box.appendChild(p);if(href){const a=document.createElement('a');a.className='btn';a.href=href;a.textContent=label;box.appendChild(a);}body.appendChild(box);}
    function itemCard(name,description,href,thumb){const a=document.createElement('a');a.className='creator-project-item';a.href=href;if(thumb){const im=document.createElement('img');im.src=thumb;im.alt='';a.appendChild(im);}const copy=document.createElement('span');copy.className='creator-project-item-copy';const strong=document.createElement('strong');strong.textContent=name;const small=document.createElement('small');small.textContent=description;copy.append(strong,small);a.appendChild(copy);body.appendChild(a);}
    if(detailTab==='takes'){
      const takes=creator?creator.takes.slice().sort((a,b)=>(Number(b.createdAt)||0)-(Number(a.createdAt)||0)):[];
      if(!takes.length)empty('No takes have been recorded in this project yet.',creator?'studio.html?project='+encodeURIComponent(p.id)+'&newSession=1':'studio.html?action=start&new=1', 'Record in Studio');
      takes.forEach(t=>itemCard(t.title||'Recording',[fmtDur(t.duration||0),t.size?fmt(t.size):'',ago(Number(t.createdAt)||0)].filter(Boolean).join(' · '),'take.html?id='+encodeURIComponent(t.id)+'&project='+encodeURIComponent(p.id),t.thumbnail||(window.GenesisCover&&window.GenesisCover.DEFAULT)));
      if(!window.GenesisCover)return;
      Array.from(body.querySelectorAll('.creator-project-item img')).forEach((im,i)=>{const t=takes[i];if(t)window.GenesisCover.takeThumb(t.id,window.VS.storage).then(u=>{if(u)im.src=u;});});
    } else if(detailTab==='edits'){
      const clips=(p.tracks||[]).reduce((n,t)=>n+(t.clips||[]).length,0);
      if(clips)itemCard('Master sequence',clips+' timeline clip'+(clips===1?'':'s'),'editor-pro.html?project='+encodeURIComponent(p.id),p.thumb);
      else empty('No edit sequence yet. Your original takes stay here until you choose to edit them.','editor-pro.html?project='+encodeURIComponent(p.id),'Create an edit');
    } else if(detailTab==='assets'){
      const takes=new Set(creator?creator.takes.map(t=>t.id):[]);
      const assets=Object.values(p.assets||{}).filter(a=>!takes.has(a.id));
      if(!assets.length)empty('No additional assets have been added to this project yet.','editor-pro.html?project='+encodeURIComponent(p.id),'Add media in Editor');
      assets.forEach(a=>itemCard(a.name||a.filename||a.id,(a.kind||'media')+(a.duration?' · '+fmtDur(a.duration):''),'editor-pro.html?project='+encodeURIComponent(p.id)));
    } else {
      const deliverables=creator?creator.deliverables:[];
      if(!deliverables.length)empty('No exported deliverables have been saved to this project yet.','editor-pro.html?project='+encodeURIComponent(p.id),'Finish in Editor');
      deliverables.forEach(d=>itemCard(d.name||d.title||'Deliverable',d.format||d.createdAt&&ago(Number(d.createdAt))||'Export','editor-pro.html?project='+encodeURIComponent(p.id)));
    }
  }

  const LABEL = { take: 'Take', project: 'Project', export: 'Export', room: 'Room', mixdown: 'Mix' };
  const hrefOf = (it) => {
    if (it.kind === 'project') return 'library.html?project=' + encodeURIComponent(it.id);
    if (it.kind === 'mixdown') return 'mix.html?id=' + encodeURIComponent(it.id);
    if (it.kind === 'room') return 'studio.html?env=' + encodeURIComponent(it.id) + '&new=1';
    if (it.kind === 'take') return 'take.html?id=' + encodeURIComponent(it.id) + (it.projectId ? '&project=' + encodeURIComponent(it.projectId) : '');
    return 'take.html?id=' + encodeURIComponent(it.id);
  };
  function iconBtn(act, label, glyph) { const b = document.createElement('button'); b.type = 'button'; b.className = 'ibtn'; b.dataset.a = act; b.setAttribute('aria-label', label); b.title = label; b.textContent = glyph; return b; }

  /* Folders ("Move to"). Membership is kept on this device in localStorage, keyed by item id, so it works for takes, projects and rooms
     without changing how any of them are stored. Backing up an item does not carry its folder. */
  const FKEY = 'genesis.library.folders.v1';
  const folders = () => { try { return JSON.parse(localStorage.getItem(FKEY) || '{}') || {}; } catch (e) { return {}; } };
  const saveFolders = (m) => { try { localStorage.setItem(FKEY, JSON.stringify(m)); } catch (e) { say('Could not save folders on this device.'); } };
  const folderOf = (id) => folders()[id] || '';
  const folderNames = () => [...new Set(Object.values(folders()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  function moveTo(its, name) { const m = folders(); its.forEach((it) => { if (name) m[it.id] = name; else delete m[it.id]; }); saveFolders(m); say(its.length === 1 ? '“' + its[0].name + '” ' + (name ? 'moved to ' + name : 'removed from its folder') : its.length + ' items ' + (name ? 'moved to ' + name : 'removed from their folders')); }
  function drawFolderChips() {
    const host = $('folderChips'); host.textContent = ''; const names = folderNames(); host.hidden = !names.length;
    names.forEach((n) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.f = 'f:' + n; b.textContent = n; b.setAttribute('aria-pressed', filter === 'f:' + n); b.onclick = () => { filter = 'f:' + n; syncChips(); render(); }; host.appendChild(b); });
    if (filter.startsWith('f:') && !names.includes(filter.slice(2))) { filter = 'all'; }
  }
  const syncChips = () => document.querySelectorAll('button.chip').forEach((x) => x.setAttribute('aria-pressed', x.dataset.f === filter));
  function moveSheet(its) {
    const old = document.getElementById('moveSheet'); if (old) old.remove();
    const scrim = document.createElement('div'); scrim.id = 'moveSheet'; scrim.className = 'mv-scrim';
    const sh = document.createElement('div'); sh.className = 'mv-sheet'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-label', 'Move to');
    const close = () => { scrim.remove(); document.removeEventListener('keydown', esc); }; const esc = (e) => { if (e.key === 'Escape') close(); };
    const h = document.createElement('h2'); h.textContent = 'Move ' + (its.length === 1 ? '“' + its[0].name + '”' : its.length + ' items') + ' to'; sh.appendChild(h);
    const pick = (n) => { moveTo(its, n); close(); setSelecting(false); drawFolderChips(); render(); };
    folderNames().forEach((n) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = n; b.onclick = () => pick(n); sh.appendChild(b); });
    const row = document.createElement('div'); row.className = 'mv-new'; const inp = document.createElement('input'); inp.type = 'text'; inp.maxLength = 40; inp.placeholder = 'New folder name'; inp.setAttribute('aria-label', 'New folder name');
    const mk = document.createElement('button'); mk.type = 'button'; mk.className = 'btn key'; mk.textContent = 'Create and move'; mk.onclick = () => { const n = inp.value.trim(); if (n) pick(n); else inp.focus(); };
    inp.onkeydown = (e) => { if (e.key === 'Enter') mk.click(); }; row.append(inp, mk); sh.appendChild(row);
    if (its.some((it) => folderOf(it.id))) { const rm = document.createElement('button'); rm.type = 'button'; rm.className = 'btn ghost'; rm.textContent = 'Remove from folder'; rm.onclick = () => pick(''); sh.appendChild(rm); }
    const cx = document.createElement('button'); cx.type = 'button'; cx.className = 'btn ghost'; cx.textContent = 'Cancel'; cx.onclick = close; sh.appendChild(cx);
    scrim.appendChild(sh); scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); }); document.addEventListener('keydown', esc); document.body.appendChild(scrim); inp.focus();
  }
  /* Cards or List. Remembered on this device. */
  let view = (() => { try { return localStorage.getItem('genesis.library.view') === 'list' ? 'list' : 'grid'; } catch (e) { return 'grid'; } })();
  function applyView() { $('grid').classList.toggle('as-list', view === 'list'); const b = $('tview'); b.setAttribute('aria-pressed', view === 'list'); b.setAttribute('aria-label', view === 'list' ? 'Show as cards' : 'Show as list'); b.title = b.getAttribute('aria-label'); }

  const STEP = 6; let shown = STEP, shownFor = '';
  function render() {
    if (projectId) { renderProjectDetail(); return; }
    applyView();
    urls.forEach(URL.revokeObjectURL); urls = [];
    const g = $('grid'); g.textContent = '';
    const q = query.trim().toLowerCase();
    const match = (i) => filter === 'all' || (filter.startsWith('f:') ? folderOf(i.id) === filter.slice(2) : filter === 'audio' ? i.kind === 'mixdown' : filter === 'pro' ? !!i.pro : i.kind === filter);
    const list = items.filter((i) => match(i) && !i.hidden && (!q || i.name.toLowerCase().includes(q)));
    list.sort(sortBy === 'old' ? (a, b) => a.t - b.t : sortBy === 'name' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => b.t - a.t);
    document.querySelector('.lib').classList.toggle('selecting', selecting);
    sel = sel.filter((id) => items.some((x) => x.id === id && !x.hidden));
    $('bulk').hidden = !selecting; $('cnt').textContent = sel.length + ' selected'; $('bShare').hidden = !(navigator.canShare && navigator.share);
    $('empty').hidden = list.length > 0;
    if (!list.length) {
      const none = items.some((i) => !i.hidden);
      $('etitle').textContent = none ? 'Nothing matches' : 'Nothing here yet';
      $('etext').textContent = none ? (filter === 'pro' ? 'Nothing is marked Pro yet.' : 'Clear the search or pick another filter.') : 'Record or import a video.';
      $('eacts').hidden = none;
    }
    /* show a few; the rest on request */
    const view = filter + '|' + q + '|' + sortBy; if (view !== shownFor) { shownFor = view; shown = STEP; }
    list.slice(0, shown).forEach((it) => {
      const c = document.createElement('article'); c.className = 'card' + (it.kind === 'room' ? ' is-room' : '') + (sel.includes(it.id) ? ' sel' : '');
      const a = document.createElement('a'); a.className = 'thumb'; a.href = hrefOf(it); a.setAttribute('aria-label', 'Open ' + it.name);
      a.addEventListener('click', (ev) => { if (selecting) { ev.preventDefault(); toggle(it); } });
      a.addEventListener('pointerdown', () => { clearTimeout(pressT); pressT = setTimeout(() => { if (!selecting) { selecting = true; toggle(it); } }, 550); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((n) => a.addEventListener(n, () => clearTimeout(pressT)));
      a.addEventListener('contextmenu', (ev) => { if (selecting) ev.preventDefault(); });
      const k = document.createElement('span'); k.className = 'kind ' + it.kind; k.textContent = LABEL[it.kind]; a.appendChild(k);
      const fo = folderOf(it.id); if (fo) { const ft = document.createElement('span'); ft.className = 'ftag'; ft.textContent = fo; a.appendChild(ft); }
      if (it.kind === 'project') { const im = document.createElement('img'); im.alt = ''; im.src = it.project.cover || window.GenesisCover.DEFAULT; if (!it.project.cover) window.GenesisCover.of(it.project, store).then((u) => { im.src = u; }); a.appendChild(im); }
      else if ((it.kind === 'take' || it.kind === 'export') && window.GenesisCover) { const im = document.createElement('img'); im.alt = ''; im.src = it.thumb || window.GenesisCover.DEFAULT; a.appendChild(im); if (!it.thumb) window.GenesisCover.takeThumb(it.id, window.VS.storage).then((u) => { if (u) { im.src = u; it.thumb = u; } }); }
      else if (it.thumb) { const im = document.createElement('img'); im.alt = ''; im.src = it.thumb; a.appendChild(im); }
      else if (it.kind === 'mixdown') { const g = document.createElement('span'); g.className = 'mixglyph'; g.textContent = '♪'; a.appendChild(g); }
      else if (it.blob) { const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'metadata'; const u = URL.createObjectURL(it.blob); urls.push(u); v.src = u + '#t=0.1'; a.appendChild(v);
        const du = document.createElement('span'); du.className = 'dur'; du.hidden = true; a.appendChild(du);
        v.addEventListener('loadedmetadata', () => { if (isFinite(v.duration) && v.duration > 0) { du.textContent = fmtDur(v.duration); du.hidden = false; } }); }
      if (it.pro) { const pt = document.createElement('span'); pt.className = 'pro-badge corner'; pt.textContent = 'PRO'; pt.setAttribute('aria-label', 'Pro'); a.appendChild(pt); }
      const ring = document.createElement('span'); ring.className = 'ring'; ring.setAttribute('aria-hidden', 'true'); const at = sel.indexOf(it.id); ring.textContent = at >= 0 ? String(at + 1) : ''; a.appendChild(ring);
      const meta = document.createElement('div'); meta.className = 'meta';
      const nm = document.createElement('div'); nm.className = 'nm';
      const inp = document.createElement('input'); inp.setAttribute('aria-label', 'Name'); inp.value = it.name; inp.maxLength = 80;
      const small = document.createElement('small'); small.textContent = (it.t ? ago(it.t) : '') + (it.size ? ' · ' + fmt(it.size) : '');
      nm.append(inp, small); meta.appendChild(nm);
      inp.onchange = () => rename(it, inp.value.trim() || it.name);
      if (it.kind !== 'room') { const d = iconBtn('dup', 'Duplicate', '⧉'); d.onclick = () => duplicate(it); meta.appendChild(d); const b = iconBtn('backup', 'Back up to a file', '⤓'); b.onclick = () => backup(it); meta.appendChild(b); }
      if (it.kind === 'project') { const e = iconBtn('cover', 'Title and cover', '✎'); e.onclick = () => window.GenesisCover.edit(it.project, store, () => { load(); }); meta.appendChild(e); }
      if ((it.kind === 'take' || it.kind === 'export') && window.GenesisCover) { const e = iconBtn('cover', 'Change cover', '✎'); e.onclick = () => window.GenesisCover.editTake(it.id, window.VS.storage, () => { load(); }); meta.appendChild(e); }
      const x = iconBtn('del', 'Delete', '✕'); x.onclick = () => del(it); meta.appendChild(x);
      c.append(a, meta); g.appendChild(c);
    });
    if (list.length > shown) { const more = document.createElement('button'); more.type = 'button'; more.className = 'btn'; more.textContent = 'See more (' + (list.length - shown) + ')'; more.style.cssText = 'grid-column:1/-1;justify-self:center;min-height:44px'; more.onclick = () => { shown += STEP; render(); }; g.appendChild(more); }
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
  function del(it) {
    if (it.kind === 'room' && window.GenesisSystem && window.GenesisSystem.confirm) { window.GenesisSystem.confirm('Delete this environment?', '“' + it.name + '” will be removed from this device.', 'Delete').then((ok) => { if (ok) doDel(it); }); return; }
    doDel(it);
  }
  function doDel(it) { commit(); it.hidden = true; render(); pending = { it, timer: setTimeout(commit, 6000) }; say('“' + it.name + (it.kind === 'project' ? '” moved to Trash (Editor, 30 days)' : '” deleted'), true); }
  async function commit() {
    if (!pending) return;
    clearTimeout(pending.timer); const all = pending.all || [pending.it]; pending = null; $('toast').hidden = true;
    for (const it of all) try {
      if (it.kind === 'project') { const p = await store.loadProject(it.id); if (p) { p.trashedAt = Date.now(); await store.putProject(p); } }
      else if (it.kind === 'room') saveRooms(rooms().filter((r) => r.id !== it.id));
      else await st.deleteRecording(it.id);
      items = items.filter((x) => x !== it);
    } catch (e) { it.hidden = false; say('Could not delete: ' + (e && e.message || e)); }
    render();
  }
  $('undo').onclick = () => { if (!pending) return; clearTimeout(pending.timer); (pending.all || [pending.it]).forEach((x) => { x.hidden = false; }); pending = null; $('toast').hidden = true; render(); };
  window.addEventListener('pagehide', commit);
  document.querySelectorAll('button.chip').forEach((b) => { b.onclick = () => { filter = b.dataset.f; document.querySelectorAll('button.chip').forEach((x) => x.setAttribute('aria-pressed', x === b)); render(); }; });
  $('rfile').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); };
  $('restore').tabIndex = 0; $('restore').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('rfile').click(); } };
  try { if (navigator.storage.persist) await navigator.storage.persist(); const e = await navigator.storage.estimate(); $('used').textContent = 'Using ' + fmt(e.usage) + ' of ' + fmt(e.quota) + ' on this device'; $('bar').style.width = Math.min(100, e.usage / e.quota * 100) + '%'; } catch (x) { $('used').textContent = 'Stored on this device'; }
  function toggle(it) { const at = sel.indexOf(it.id); if (at >= 0) sel.splice(at, 1); else sel.push(it.id); if (!sel.length && selecting) { /* stay in selection mode until Select is tapped again */ } render(); }
  function setSelecting(on) { selecting = on; if (!on) sel = []; $('tselect').setAttribute('aria-pressed', on); render(); }
  const picked = () => sel.map((id) => items.find((x) => x.id === id)).filter(Boolean);
  $('tselect').onclick = () => setSelecting(!selecting);
  $('backupAll').onclick = () => { setSelecting(true); say('Select what to back up, then tap Back up.'); };
  $('tsearch').onclick = () => { const o = $('lsearch').hidden; $('lsearch').hidden = !o; $('tsearch').setAttribute('aria-pressed', o); if (o) $('q').focus(); else { query = ''; $('q').value = ''; render(); } };
  $('q').oninput = (e) => { query = e.target.value; render(); };
  $('sort').onchange = (e) => { sortBy = e.target.value; render(); };
  $('retry').onclick = () => load();
  $('bMove').onclick = () => { const ps = picked(); if (!ps.length) { say('Select something to move first.'); return; } moveSheet(ps); };
  $('tview').onclick = () => { view = view === 'list' ? 'grid' : 'list'; try { localStorage.setItem('genesis.library.view', view); } catch (e) {} render(); };
  $('bDup').onclick = async () => { for (const it of picked()) if (it.kind !== 'room') await duplicate(it); setSelecting(false); };
  $('bBack').onclick = async () => { for (const it of picked()) if (it.kind !== 'room') await backup(it); };
  $('bDel').onclick = () => { const ps = picked(); if (!ps.length) return; commit(); ps.forEach((it) => { it.hidden = true; }); const label = ps.length === 1 ? '“' + ps[0].name + (ps[0].kind === 'project' ? '” moved to Trash' : '” deleted') : ps.length + ' items deleted'; pending = { it: ps[0], all: ps, timer: setTimeout(commit, 6000) }; selecting = false; sel = []; $('tselect').setAttribute('aria-pressed', false); render(); say(label, true); };
  $('bShare').onclick = async () => { try { const fs = []; for (const it of picked()) { const r = it.blob ? { blob: it.blob } : (it.kind === 'project' || it.kind === 'room') ? null : await st.getRecording(it.id); if (r && r.blob) fs.push(new File([r.blob], window.EdBundle.slug(it.name) + (/mp4/.test(r.blob.type) ? '.mp4' : '.webm'), { type: r.blob.type })); } if (fs.length && navigator.canShare({ files: fs })) await navigator.share({ files: fs }); else say('Not available: this device cannot share these files. Use Back up.'); } catch (e) { /* cancelled */ } };
  const off = () => { $('offline').hidden = navigator.onLine; }; addEventListener('online', off); addEventListener('offline', off); off();
  document.querySelectorAll('button.chip').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === filter));
  drawFolderChips(); syncChips();
  await load();
})();
