/* Genesis Editor Pro: UI core (state, project list, timeline, preview gestures). Panels live in panels.js. */
(function (root) {
  'use strict';
  const M = root.EdModel, Store = root.EdStore, Engine = root.EdEngine, clamp = M.clamp;
  const $ = (s, r) => (r || document).querySelector(s);
  const IC = {
    plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>', check: '<path d="M20 6 9 17l-5-5"/>', warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17.2v.1"/>', chevron: '<path d="M9 6l6 6-6 6"/>',
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor"/>', pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
    undo: '<path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', redo: '<path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
    music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>', text: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
    smile: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>', sparkles: '<path d="m12 3 1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>', crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14M18 22V8a2 2 0 0 0-2-2H2"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>', copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    gauge: '<path d="M12 14l4-4M3.3 17a10 10 0 1 1 17.4 0"/>', volume: '<path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    diamond: '<path d="M12 2l10 10-10 10L2 12z"/>', mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3"/>',
    film: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M17 3v18M3 8h4M3 12h4M3 16h4M17 8h4M17 12h4M17 16h4"/>', layers: '<path d="m12 2 10 5-10 5L2 7zM2 17l10 5 10-5M2 12l10 5 10-5"/>',
    wand: '<path d="M15 4V2M15 16v-2M8 9h2M20 9h2M17.8 11.8 19 13M17.8 6.2 19 5M3 21l9-9M12.2 6.2 11 5"/>', flag: '<path d="M4 22V4M4 4h13l-2 4 2 4H4"/>',
    trans: '<rect x="2" y="5" width="12" height="14" rx="2"/><rect x="10" y="5" width="12" height="14" rx="2" opacity=".6"/>', download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    back: '<path d="m15 18-6-6 6-6"/>', blend: '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>', image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    flip: '<path d="M12 3v18M8 7 3 12l5 5zM16 7l5 5-5 5z"/>', rotate: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>', beat: '<path d="M2 12h3l3-8 4 16 3-8h7"/>',
    share: '<path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/>', dots: '<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
    audio: '<path d="M3 12h2M7 7v10M11 4v16M15 8v8M19 10v4"/>', fit: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
    cutout: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>', mute: '<path d="M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6"/>', solo: '<path d="M4 15v-3a8 8 0 0 1 16 0v3M4 15a2 2 0 0 1 4 0v3a2 2 0 0 1-4 0zM20 15a2 2 0 0 0-4 0v3a2 2 0 0 0 4 0z"/>', mainlock: '<rect x="2" y="7" width="8" height="10" rx="1.5"/><rect x="14" y="7" width="8" height="10" rx="1.5"/><path d="M10 12h4"/>', magnet: '<path d="M6 3v8a6 6 0 0 0 12 0V3h-4v8a2 2 0 0 1-4 0V3zM6 7h4M14 7h4"/>', eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', eyeoff: '<path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.6A16 16 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 4.4-1"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2"/>', tpl: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/>', caption: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 11h4M13 11h4M7 15h2M11 15h6"/>', lut: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/>',
    chart: '<path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
    star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    rewind: '<path d="M11 6 3 12l8 6zM21 6l-8 6 8 6z"/>', paste: '<rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4V3h6v1M9 11h6M9 15h6"/>', mask: '<path d="M12 21s-8-4.9-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6.1-8 11-8 11z"/>'
  };
  const ic = (n, s) => '<svg viewBox="0 0 24 24" width="' + (s || 22) + '" height="' + (s || 22) + '" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">' + (IC[n] || '') + '</svg>';
  const I = (n, s) => { const e = document.createElement('span'); e.className = 'ic'; e.innerHTML = ic(n, s); return e; };
  function h(tag, attrs) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ''); else e.setAttribute(k, v); }
    for (let i = 2; i < arguments.length; i++) { const kid = arguments[i]; (Array.isArray(kid) ? kid : [kid]).forEach((c) => { if (c == null || c === false) return; e.append(c.nodeType ? c : document.createTextNode(c)); }); }
    return e;
  }

  const S = { headOff: 0, p: null, eng: null, sel: null, tool: null, sub: '', pps: 70, hist: new M.History(), blobs: {}, saveT: 0, mediaTab: 'lib', mediaOverlay: false, mediaSel: new Set(), drag: null, lastSet: 0, vw: 360, sliderSnap: null, refresh: null, rec: null };
  const PANELS = {};

  /* ---------- small UI services ---------- */
  let toastT = 0;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
  function modal(content, opt) {
    opt = opt || {}; const back = h('div', { class: 'modal' }), card = h('div', { class: 'mcard' }, content); back.append(card);
    const close = () => { back.remove(); opt.onClose && opt.onClose(); };
    if (!opt.lock) back.addEventListener('pointerdown', (e) => { if (e.target === back) close(); });
    document.body.append(back); return { close, card };
  }
  function askText(title, val, ok) {
    return new Promise((res) => {
      const inp = h('input', { class: 'txt', value: val || '', maxlength: 80 }); let m;
      const done = (v) => { res(v); m.close(); }; /* resolve first: close() fires onClose, which would otherwise win with null */
      m = modal([h('h3', null, title), inp, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn key', onclick: () => done(inp.value.trim()) }, ok || 'Save'))], { onClose: () => res(null) });
      setTimeout(() => { inp.focus(); inp.select(); }, 50); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') done(inp.value.trim()); });
    });
  }
  function confirmBox(title, body, ok) {
    return new Promise((res) => { let m; const done = (v) => { res(v); m.close(); }; /* resolve first: close() fires onClose, which would otherwise win with null */ m = modal([h('h3', null, title), h('p', { class: 'mut' }, body), h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => done(false) }, 'Cancel'), h('button', { class: 'btn danger', onclick: () => done(true) }, ok || 'Delete'))], { onClose: () => res(false) }); });
  }
  function busy(msg) { const m = modal([h('div', { class: 'spin' }), h('p', null, msg)], { lock: true }); return m.close; }

  /* ---------- editing core ---------- */
  function updUndo() { if (root.EdEditUI) root.EdEditUI.sync(); $('#btnUndo').disabled = !S.hist.u.length; $('#btnRedo').disabled = !S.hist.r.length; }
  const buzz = (ms) => { if (navigator.vibrate && !matchMedia('(prefers-reduced-motion: reduce)').matches) navigator.vibrate(ms); };   // K-03
  function edit(fn) { const s = M.snap(S.p); const r = fn(); M.tidy(S.p); S.hist.push(s); changed(); return r; }
  function updProCount() { const n = $('#proCount'); if (n && root.GenesisPro && S.p) root.GenesisPro.setCount(n, S.p); }
  function changed() { updProCount(); S.p.updated = Date.now(); if (S.sel && !M.findClip(S.p, S.sel)) { S.sel = null; } renderTimeline(); renderTools(); renderSheet(); updUndo(); S.eng.refresh(); fitStage(); updTime(); queueSave(); }
  function live(fn) { fn(); S.eng.renderAt(S.eng.t); queueSave(); }
  function liveStruct(fn) { fn(); M.tidy(S.p); S.p.updated = Date.now(); renderTimeline(); S.eng.refresh(); updTime(); queueSave(); }
  function beginLive() { if (!S.sliderSnap) S.sliderSnap = M.snap(S.p); }
  function endLive() { if (S.sliderSnap) { S.hist.push(S.sliderSnap); S.sliderSnap = null; updUndo(); } }
  function undo() { const s = S.hist.undo(M.snap(S.p)); if (s) { M.restore(S.p, s); changed(); } }
  function redo() { const s = S.hist.redo(M.snap(S.p)); if (s) { M.restore(S.p, s); changed(); } }
  function saveState(t) { const el = $('#saveState'); if (el) el.textContent = t === 'Saved' && navigator.onLine === false ? 'Offline, saved on device' : t; }
  function queueSaveCore() {
    clearTimeout(S.saveT); saveState('Saving');
    S.saveT = setTimeout(async () => {
      if (!S.p) return;
      try { if (!S.eng.playing) S.p.thumb = await Store.snapshotImage(S.eng.cv, 160); await Store.putProject(S.p); saveState('Saved'); } catch (e) { saveState('Not saved: storage may be full'); }
    }, 700);
  }
  const selClip = () => (S.sel ? M.findClip(S.p, S.sel) : null);
  function selectClip(id) {
    S.sel = id; const P = S.tool && PANELS[S.tool];
    if (P && (P.needsSel ? !id : false)) S.tool = null; else if (P && !P.keep) S.tool = null;
    renderTimeline(); renderTools(); renderSheet(); onDrew();
  }
  function openTool(id, opt) {
    S.tool = id; S.sub = (opt && opt.sub) || ''; S.mediaOverlay = !!(opt && opt.overlay); renderTools(); renderSheet(); fitStage();
  }
  function closeTool() { if (S.rec) return; S.tool = null; renderTools(); renderSheet(); fitStage(); }

  /* ---------- proxy media (clips over 1080p get a light preview copy in the background) ---------- */
  const proxyBusy = new Set();
  async function useProxyBlob(id, pb) { const url = URL.createObjectURL(pb); S.eng.setProxyUrl(id, url); S.eng.refresh && S.eng.refresh(); }
  async function makeProxy(id, blob, info) {
    const P = root.EdProxy; if (!P || !P.needs(info) || !P.supported() || proxyBusy.has(id) || (root.EdBin && (!root.EdBin.proxyLong() || await root.EdBin.hasAlpha(blob)))) return; proxyBusy.add(id);
    toast('Making a light preview copy so editing stays smooth…');
    try {
      const pb = await P.make(blob, info, null, null); if (!pb || !S.p || !S.p.assets[id]) return;
      await Store.putMedia(id + ':px', pb, { name: 'proxy' }); S.p.assets[id].proxy = true; await useProxyBlob(id, pb); queueSave(); toast('Preview optimized. Export still uses the original');
    } catch (_) { /* original keeps playing */ } finally { proxyBusy.delete(id); }
  }

  /* ---------- media import ---------- */
  async function importBlobs(items, opt) {
    opt = opt || {}; const empty = !S.p.tracks.some((t) => t.clips.length); const done = busy('Importing…'); const snap = M.snap(S.p); let n = 0, firstNew = null;
    try {
      for (const it of items) {
        try {
          const info = await Store.probe(it.blob, it.name), id = it.assetId || M.uid('a');
          if (!it.assetId) await Store.putMedia(id, it.blob, { name: it.name }); S.blobs[id] = it.blob;
          const anim = info.kind === 'image' && root.EdAnim ? await root.EdAnim.load(it.blob, it.name) : null;
          S.eng.addAsset(id, { url: info.url, kind: info.kind, img: info.img, anim, dur: anim ? anim.total : info.dur, w: info.w, h: info.h });
          S.p.assets[id] = { id, kind: info.kind, name: it.name || 'Clip', dur: info.dur, w: info.w, h: info.h };
          const t = opt.at != null ? opt.at : S.eng.t; let c;
          if (opt.audio || info.kind === 'audio') c = M.baseClip({ type: 'audio', assetId: id, start: t, dur: info.dur || 3, in: 0 });
          else if (info.kind === 'image') c = M.baseClip({ type: 'image', assetId: id, start: t, dur: anim ? Math.max(1, Math.min(10, anim.total)) : 3 });
          else c = M.baseClip({ type: 'video', assetId: id, start: t, dur: info.dur || 3 });
          if (!opt.overlay && (c.type === 'video' || c.type === 'image')) c.fit = 'fill';
          if (opt.mark) opt.mark(c);
          if (opt.overlay && c.type !== 'audio') { c.tf.s = 0.5; c.tf.x = 0.2; c.tf.y = 0.22; M.addClip(S.p, c, { overlay: true }); } else M.addClip(S.p, c);
          if (empty && !firstNew && !S.p.ratioPicked && c.type !== 'audio' && info.w && info.h) {
            const off = (r) => Math.abs(Math.log((r.w / r.h) / (info.w / info.h)));
            S.p.ratio = M.RATIOS.reduce((a, b) => (off(b) < off(a) ? b : a)).id;
          }
          if (!firstNew) firstNew = c.id; n++; makeProxy(id, it.blob, info);
        } catch (e) { toast((it.name || 'File') + ': ' + (e.message || 'could not be imported')); }
      }
    } finally { done(); }
    if (n) { S.hist.push(snap); S.mediaSel.clear(); S.tool = null; S.sel = firstNew; changed(); fitStage(); toast(n + (n === 1 ? ' item added' : ' items added')); }
    return n;
  }


  /* Extension hooks. Modules loaded after this file cannot patch the local render functions by replacing
     EdUI.renderTools etc., because internal callers use the local bindings. They register here instead. */
  const HOOKS = { beforeSave: [], beforeTimeline: [], afterTimeline: [], afterTools: [], clipActions: [] };
  const runHooks = (list) => { for (const fn of list) { try { fn(); } catch (e) { if (root.console) root.console.error(e); } } };
  function queueSave() { runHooks(HOOKS.beforeSave); return queueSaveCore.apply(this, arguments); }
  function renderTimeline() { runHooks(HOOKS.beforeTimeline); const r = renderTimelineCore.apply(this, arguments); runHooks(HOOKS.afterTimeline); return r; }
  function renderTools() { const r = renderToolsCore.apply(this, arguments); runHooks(HOOKS.afterTools); return r; }

  /* ---------- toolbar ---------- */
  const ROOT = [['media', 'Media', 'film'], ['text', 'Text', 'text'], ['audio', 'Audio', 'music'], ['effects', 'Effects', 'sparkles'], ['captions', 'Captions', 'caption'], ['canvas', 'Ratio', 'crop'], ['studioplus', 'Studio+', 'sparkles'], ['talk', 'Talking photo', 'smile'], ['aivideo', 'AI video', 'film'], ['community', 'Community', 'layers'], ['sticker', 'Stickers', 'smile'], ['overlay', 'Overlay', 'layers'], ['filters', 'Filters', 'wand'], ['adjust', 'Adjust', 'sliders'], ['chart', 'Chart', 'chart'], ['punch', 'Punch-in', 'sparkles'], ['scenes', 'Scenes', 'film'], ['progress', 'Progress bar', 'sliders'], ['velocity', 'Velocity', 'speed'], ['screenrec', 'Screen record', 'film'], ['beats', 'Beats', 'music'], ['slides', 'PDF', 'film'], ['art3d', '3D words', 'text'], ['photo', 'Collage', 'layers'], ['spotfix', 'Spot fix', 'wand'], ['repair', 'Repair', 'sliders'], ['link', 'Link', 'film'], ['screen', '2nd screen', 'film'], ['brand', 'Brand', 'sparkles']];
  const TRACK_MSG = { hidden: ['Track hidden from preview and export', 'Track shown'], locked: ['Track locked', 'Track unlocked'], muted: ['Track muted', 'Track sound on'], solo: ['Only soloed tracks are heard', 'Solo off'] };
  function toggleTrack(tr, key) { edit(() => { tr[key] = !tr[key]; }); toast(TRACK_MSG[key][tr[key] ? 0 : 1]); }
  /* linked and grouped clips move, split and delete together (js/ed/timeline-ops.js) */
  const partners = (ids) => (root.EdTimeline ? root.EdTimeline.partners(S.p, ids) : ids);
  function removeIds(ids) { partners(ids).forEach((id) => { const f = M.findClip(S.p, id); if (f && !f.tr.locked) M.removeClip(S.p, id); }); }
  function splitOne(c, t) { return c.linkId && root.EdTimeline ? root.EdTimeline.splitLinked(S.p, c.id, t)[0] : M.splitAt(S.p, c.id, t); }
  /* clipboard: { list: [{ c, kind, off }] }, off = seconds after the earliest copied clip */
  const CLIP_KEY = 'genesis.editor.clip';
  const clipboard = () => { if (!S.clip) { try { S.clip = JSON.parse(localStorage.getItem(CLIP_KEY) || 'null'); } catch (_) { S.clip = null; } } return S.clip; };
  function copyClip() {
    const ids = S.multi && S.multi.length ? S.multi : (S.sel ? [S.sel] : []), fs = ids.map((id) => M.findClip(S.p, id)).filter(Boolean); if (!fs.length) return;
    const t0 = Math.min.apply(null, fs.map((f) => f.c.start)), assets = {};
    const keep = (c) => { if (c.assetId && S.p.assets[c.assetId]) assets[c.assetId] = M.clone(S.p.assets[c.assetId]); if (c.seq) c.seq.tracks.forEach((t) => t.clips.forEach(keep)); }; fs.forEach((f) => keep(f.c));
    S.clip = { from: S.p.id, assets, list: fs.sort((a, b) => a.c.start - b.c.start).map((f) => ({ c: M.clone(f.c), kind: f.tr.kind, off: f.c.start - t0 })) };
    try { localStorage.setItem(CLIP_KEY, JSON.stringify(S.clip)); } catch (_) { /* this session only */ }
    toast(fs.length > 1 ? fs.length + ' clips copied. Move the playhead and tap Paste' : 'Copied. Move the playhead and tap Paste'); renderTools();
  }
  /* media the current project does not have yet (the clip came from another project) */
  async function bringAssets(assets) {
    let missing = 0;
    for (const id of Object.keys(assets || {})) {
      if (S.eng.assets[id]) continue;
      const rec = await Store.getMedia(id), a = assets[id]; if (!rec) { missing++; continue; }
      const url = URL.createObjectURL(rec.blob), info = { url, kind: a.kind, dur: a.dur, w: a.w, h: a.h, alpha: a.alpha }; S.blobs[id] = rec.blob;
      if (a.kind === 'image') { info.img = new Image(); info.img.src = url; try { await info.img.decode(); } catch (_) { /* ignore */ } info.anim = root.EdAnim ? await root.EdAnim.load(rec.blob, a.name) : null; }
      S.eng.addAsset(id, info); S.p.assets[id] = Object.assign({}, a, { proxy: undefined });
    }
    return missing;
  }
  async function pasteClip() {
    const clip = clipboard(); if (!clip) return; const list = clip.list || [{ c: clip.c, kind: clip.kind, off: 0 }];
    if (await bringAssets(clip.assets)) { toast('The media for this clip is no longer on this device'); return; }
    edit(() => { let run = S.eng.t, last = null; list.forEach((it) => { if (it.kind === 'main') { last = M.pasteClip(S.p, it.c, 'main', run); run += it.c.dur; } else last = M.pasteClip(S.p, it.c, it.kind, S.eng.t + it.off); }); S.sel = last; S.multi = null; });
  }
  function multiToggle(id) { if (!S.multi) S.multi = []; const i = S.multi.indexOf(id); if (i >= 0) S.multi.splice(i, 1); else S.multi.push(id); renderTimeline(); renderTools(); }
  function multiDelete() {
    const ids = (S.multi || []).filter((id) => { const f = M.findClip(S.p, id); return f && !f.tr.locked; }); if (!ids.length) { toast('Nothing to delete (locked tracks are skipped)'); return; }
    edit(() => { removeIds(ids); S.sel = null; S.multi = null; });
  }
  function actions() {
    if (S.multi) { const mul = [['mdone', 'Done', 'check', () => { S.multi = null; renderTimeline(); renderTools(); }], ['mdel', 'Delete (' + S.multi.length + ')', 'trash', multiDelete], ['mcopy', 'Copy (' + S.multi.length + ')', 'paste', () => { copyClip(); S.multi = null; renderTimeline(); renderTools(); }]]; if (root.EdProTools) root.EdProTools.multiActions(mul); if (root.EdEditUI) root.EdEditUI.multiActions(mul); return mul; }
    const f = selClip(); if (!f) return null; const c = f.c, now = S.eng.t, out = [];
    if (f.tr.locked) return [['trkunlock', 'Unlock track', 'unlock', () => toggleTrack(f.tr, 'locked')], ['copy', 'Copy', 'paste', copyClip]];
    const split = ['split', 'Split', 'scissors', () => { const r = edit(() => splitOne(c, now)); if (!r) toast('Move the playhead inside the clip to split'); else if (root.GenesisHaptics) root.GenesisHaptics.medium(); }];
    const copy = ['copy', 'Copy', 'paste', copyClip];
    const dup = ['dup', 'Duplicate', 'copy', () => edit(() => { S.sel = M.dupClip(S.p, c.id); })];
    const del = ['del', 'Delete', 'trash', () => buzz(24) || edit(() => { removeIds([c.id]); S.sel = null; })];
    if (c.type === 'video' || c.type === 'image') {
      out.push(split); if (c.type === 'image') out.push(['speed', 'Length', 'gauge'], ['motion', 'Auto motion', 'sparkles', () => edit(() => { M.autoMotion(S.p, c); })]); if (c.type === 'video') out.push(['speed', 'Speed', 'gauge'], ['reverse', c.rev ? 'Reversed' : 'Reverse', 'rewind', () => edit(() => { M.toggleReverse(c); })], ['volume', 'Volume', 'volume']);
      out.push(['crop', 'Crop & mask', 'crop'], ['key', 'Cutout', 'cutout']); if (c.type === 'video') out.push(['captions', 'Captions', 'caption']);
      out.push(['transform', 'Animation', 'diamond']); if (f.tr.kind === 'overlay') out.push(['track', 'Follow', 'fit']); out.push(['filters', 'Filters', 'wand'], ['adjust', 'Adjust', 'sliders']);
      if (M.trPrev(S.p, c)) out.push(['transition', 'Transition', 'trans']);
      out.push(['effects', 'Effects', 'sparkles'], dup);
      if (c.type === 'video') out.push(['silence', 'Cut silences', 'scissors', () => removeSilences(c)], ['hlt', 'Highlights', 'sparkles', () => makeHighlights(c)], ['smart', 'Smart tools', 'sparkles', () => openTool('smart')], ['reframe', 'Auto-reframe', 'crop', () => autoReframe(c)], ['freeze', 'Freeze', 'image', () => freezeFrame(c)], ['voicefx', 'Voice', 'mic', () => openTool('audio', { sub: 'voice' })], ['extract', 'Extract audio', 'audio', () => edit(() => { S.sel = M.detachAudio(S.p, c).id; })], ['mute', c.muted ? 'Unmute' : 'Mute', 'volume', () => edit(() => { c.muted = !c.muted; })]);
      out.push(copy, del);
    } else if (c.type === 'audio') out.push(split, ['volume', 'Volume', 'volume'], ['voicefx', 'Voice', 'mic', () => openTool('audio', { sub: 'voice' })], ['mix', 'Mix', 'audio', () => root.EdMixLink && root.EdMixLink.go()], ['denoise', 'Denoise', 'wand', () => root.EdMixLink && root.EdMixLink.go()], ['captions', 'Captions', 'caption'], ['speed', 'Speed', 'gauge'], ['beats', 'Beats', 'beat', () => detectBeats(c)], ['mark', 'Mark beat', 'beat', () => { let on; edit(() => { on = M.toggleMarker(S.p, S.eng.t); }); toast(on ? 'Marker added' : 'Marker removed'); }], ['mute', c.muted ? 'Unmute' : 'Mute', 'volume', () => edit(() => { c.muted = !c.muted; })], ...(c.from ? [['reattach', 'Re-attach', 'audio', () => edit(() => { M.reattachAudio(S.p, c.id); S.sel = c.from; })]] : []), ['cutbeat', 'Cut to beat', 'scissors', () => cutToBeat(c)], dup, copy, del);
    else if (c.type === 'text') out.push(['text', 'Edit', 'text'], ['transform', 'Animate', 'diamond'], split, dup, copy, del);
    else if (c.type === 'sticker') out.push(...(c.shape ? [['sticker', 'Shape', 'sparkles']] : []), ['transform', 'Animate', 'diamond'], ['track', 'Follow', 'fit'], dup, copy, del);
    else if (c.type === 'fx') out.push(['effects', 'Effect', 'sparkles'], split, dup, copy, del);
    else if (c.type === 'adjust') out.push(['adjust', 'Adjust', 'sliders'], ['filters', 'Filters', 'wand'], split, dup, copy, del);
    else if (c.type === 'gap') out.push(split, dup, copy, del);
    else if (c.type === 'compound') out.push(split, ['volume', 'Volume', 'volume'], ['transform', 'Animation', 'diamond'], ['filters', 'Filters', 'wand'], ['adjust', 'Adjust', 'sliders'], ['crop', 'Crop & mask', 'crop'], ...(M.trPrev(S.p, c) ? [['transition', 'Transition', 'trans']] : []), dup, copy, del);
    if (!f.tr.locked && c.type !== 'sticker' && c.type !== 'gap') out.push(['delleft', 'Delete left', 'trash', () => deleteSide(c, 'left')], ['delright', 'Delete right', 'trash', () => deleteSide(c, 'right')]);
    HOOKS.clipActions.forEach((fn) => { try { fn(c, out); } catch (e) { if (root.console) root.console.error(e); } });
    out.push(['brand', 'Brand', 'sparkles']);
    out.push(['selafter', 'Select later', 'layers', () => selectSide('later')], ['selbefore', 'Select earlier', 'layers', () => selectSide('earlier')]);
    out.push(['multi', 'Select many', 'layers', () => { S.multi = [c.id]; renderTimeline(); renderTools(); toast('Tap clips to add or remove them'); }]);
    if (clipboard()) out.push(['paste', 'Paste', 'paste', pasteClip]);
    /* v3 screen 18: the common tools come first, in one fixed order; everything else follows */
    const FIRST = { video: ['split', 'speed', 'volume', 'key', 'transform', 'adjust', 'del'], image: ['split', 'speed', 'key', 'transform', 'adjust', 'del'], audio: ['split', 'volume', 'denoise', 'mix', 'del'], text: ['text', 'transform', 'del'] }[c.type] || [];
    const rank = (a) => { const i = FIRST.indexOf(a[0]); return i < 0 ? 99 : i; }; out.sort((a, b) => rank(a) - rank(b));
    out.push(['trkhide', f.tr.hidden ? 'Show track' : 'Hide track', f.tr.hidden ? 'eyeoff' : 'eye', () => toggleTrack(f.tr, 'hidden')], ['trklock', 'Lock track', 'lock', () => toggleTrack(f.tr, 'locked')]);
    if (root.EdProTools) root.EdProTools.actions(out, f);
    if (root.EdEditUI) root.EdEditUI.actions(out, f);
    return out;
  }
  /* S18a: cut at the playhead and drop one side. Needs the playhead inside the clip, like Split. */
  function deleteSide(c, side) {
    const now = S.eng.t; if (now <= c.start + 0.1 || now >= c.start + c.dur - 0.1) { toast('Move the playhead inside the clip first'); return; }
    edit(() => { const right = M.splitAt(S.p, c.id, now); if (!right) return; if (side === 'left') { M.removeClip(S.p, c.id); S.sel = right; } else { M.removeClip(S.p, right); S.sel = c.id; } });
    if (root.GenesisHaptics) root.GenesisHaptics.medium();
  }
  /* S18a: select every unlocked clip that starts at or after the playhead (later) or ends at or before it (earlier) */
  function selectSide(which) {
    const now = S.eng.t, ids = [];
    S.p.tracks.forEach((tr) => { if (tr.locked) return; tr.clips.forEach((c) => { if (which === 'later' ? c.start >= now - 0.05 : c.start + c.dur <= now + 0.05) ids.push(c.id); }); });
    if (!ids.length) { toast(which === 'later' ? 'No clips after the playhead' : 'No clips before the playhead'); return; }
    S.multi = ids; S.sel = null; renderTimeline(); renderTools(); toast(ids.length + (ids.length === 1 ? ' clip selected' : ' clips selected'));
  }
  async function freezeFrame(c) {
    const now = S.eng.t; if (now < c.start + 0.1 || now > c.start + c.dur - 0.1) { toast('Move the playhead inside the clip to freeze a frame'); return; }
    const e = S.eng._el(c); if (!e || !e.el.videoWidth) { toast('Frame is not ready yet. Try again'); return; }
    const cv = document.createElement('canvas'); cv.width = e.el.videoWidth; cv.height = e.el.videoHeight; cv.getContext('2d').drawImage(e.el, 0, 0);
    const blob = await new Promise((r) => cv.toBlob(r, 'image/png')); if (!blob) { toast('Could not capture the frame'); return; }
    const done = busy('Freezing frame…'); let info, id;
    try {
      info = await Store.probe(blob, 'freeze.png'); id = M.uid('a'); await Store.putMedia(id, blob, { name: 'Freeze frame' }); S.blobs[id] = blob;
      S.eng.addAsset(id, { url: info.url, kind: 'image', img: info.img, dur: 0, w: info.w, h: info.h }); S.p.assets[id] = { id, kind: 'image', name: 'Freeze frame', dur: 0, w: info.w, h: info.h };
    } catch (er) { done(); toast('Could not freeze this frame'); return; }
    done();
    edit(() => {
      M.splitAt(S.p, c.id, now); const f = M.baseClip({ type: 'image', freeze: true, assetId: id, start: now - 0.0005, dur: 2 });
      f.fit = c.fit; f.filter = M.clone(c.filter); f.adj = M.clone(c.adj); f.tf = M.clone(c.tf); M.addClip(S.p, f, { at: now - 0.0005 }); S.sel = f.id;
    });
    toast('Frame frozen for 2 seconds. Tap Length to change it');
  }
  function zoomFit() { const dur = Math.max(M.duration(S.p), 1); setZoom(clamp((S.vw * 0.78) / dur, 8, 600)); }
  /* ---------- smart edits ---------- */
  async function peaksOf(c, msg) { const blob = S.blobs[c.assetId]; const done = busy(msg); try { return blob ? await Store.peaks(c.assetId, blob) : null; } finally { done(); } }
  async function removeSilences(c) {
    if (M.hasCurve(c) || c.rev) { toast('Remove silences works on clips without a speed curve or reverse'); return; }
    const pk = await peaksOf(c, 'Finding silences…'); if (!pk) { toast('Could not analyse this audio'); return; }
    const o = await silenceOptions(); if (!o) return;
    const sil = M.findSilences(pk, o).map((r) => ({ a: Math.max(r.a, c.in), b: Math.min(r.b, c.in + c.dur * c.speed) })).filter((r) => r.b - r.a > 0.15);
    if (!sil.length) { toast('No silences found'); return; }
    const gone = sil.reduce((s, r) => s + (r.b - r.a) / c.speed, 0); let n = 0; edit(() => { n = M.cutRanges(S.p, c.id, sil); S.sel = null; });
    toast(n + ' silent parts removed (' + gone.toFixed(1) + 's shorter)');
  }
  const silence = { thresh: '', minLen: '0.6', pad: '0.12' };
  function silenceOptions() {
    return new Promise((res) => {
      const pick = (key, label, opts) => h('label', { style: 'display:flex;justify-content:space-between;align-items:center;min-height:44px' }, label,
        h('select', { onchange: (e) => { silence[key] = e.target.value; } }, opts.map(([v, n]) => h('option', { value: v, selected: silence[key] === v ? '' : null }, n))));
      let m; const done = (v) => { res(v); m.close(); };
      m = modal([h('h3', null, 'Cut silences'),
        pick('thresh', 'Counts as silence', [['', 'Auto'], ['0.03', 'Very quiet only'], ['0.08', 'Quiet'], ['0.15', 'Also low noise']]),
        pick('minLen', 'Shortest pause', [['0.3', '0.3 s'], ['0.6', '0.6 s'], ['1', '1 s'], ['2', '2 s']]),
        pick('pad', 'Keep around speech', [['0.05', '0.05 s'], ['0.12', '0.12 s'], ['0.25', '0.25 s']]),
        h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => done(null) }, 'Cancel'), h('button', { class: 'btn key', onclick: () => done({ thresh: silence.thresh ? +silence.thresh : null, minLen: +silence.minLen, pad: +silence.pad }) }, 'Cut'))], { onClose: () => res(null) });
    });
  }
  async function makeHighlights(c) {
    if (M.hasCurve(c) || c.rev) { toast('Highlights works on clips without a speed curve or reverse'); return; }
    if (c.dur < 15) { toast('Clip is too short to pick highlights from (needs 15s or more)'); return; }
    const pk = await peaksOf(c, 'Finding the best moments…'); if (!pk) { toast('Could not analyse this audio'); return; }
    const lo = c.in, hi = c.in + c.dur * c.speed, len = 6, nHl = Math.max(1, Math.min(4, Math.floor(c.dur / 20)));
    const hl = M.findHighlights(pk, nHl, len).map((r) => ({ a: Math.max(r.a, lo), b: Math.min(r.b, hi) })).filter((r) => r.b - r.a > 1); if (!hl.length) { toast('No clear highlights found'); return; }
    const rm = []; let cur = lo; hl.forEach((r) => { if (r.a - cur > 0.3) rm.push({ a: cur, b: r.a }); cur = Math.max(cur, r.b); }); if (hi - cur > 0.3) rm.push({ a: cur, b: hi });
    edit(() => { M.cutRanges(S.p, c.id, rm); S.sel = null; }); toast(hl.length + ' highlight' + (hl.length > 1 ? 's' : '') + ' kept. Undo brings the rest back');
  }
  async function autoReframe(c) {
    const a = S.p.assets[c.assetId], eng = S.eng.assets[c.assetId]; if (!a || !eng || !a.w || !a.h) { toast('Could not read this clip'); return; }
    const done = busy('Finding the action…'); let pt;
    try { pt = await Store.saliency(eng.url, a.dur || c.dur, 8); } finally { done(); }
    const r = M.ratioOf(S.p.ratio), off = M.reframeOffset(pt.x, pt.y, a.w / a.h, r.w / r.h);
    edit(() => { c.fit = 'fill'; c.tf.s = 1; c.tf.x = off.x; c.tf.y = off.y; }); toast('Reframed to follow the action. Fine-tune in Animate');
  }
  /* Cut the picture on the beats of an audio clip: main-track clips are split at beats at least ~1s apart (every 2nd/4th beat when the tempo is fast). */
  async function cutToBeat(c) {
    if (M.hasCurve(c) || c.rev) { toast('Cut to beat works on audio without a speed curve'); return; }
    const pk = await peaksOf(c, 'Listening for beats…'); if (!pk) { toast('Could not analyse this audio'); return; }
    const beats = M.detectBeats(pk).map((b) => c.start + M.ltAt(c, b)), cuts = M.pickCuts(beats, c.start, c.start + c.dur, 1);
    if (!cuts.length) { toast('No clear beats found to cut on'); return; }
    let n = 0; edit(() => { n = M.cutAt(S.p, cuts); const set = new Set((S.p.markers || []).map((m) => Math.round(m * 100) / 100)); cuts.forEach((t) => set.add(Math.round(t * 100) / 100)); S.p.markers = Array.from(set).sort((a, b) => a - b); });
    toast(n ? 'Cut on ' + n + ' beats. Drag clips or swap shots to taste' : 'The picture already has cuts there, markers added');
  }
  async function detectBeats(c) {
    const blob = S.blobs[c.assetId]; const done = busy('Listening for beats…'); let pk = null;
    try { pk = blob ? await Store.peaks(c.assetId, blob) : null; } finally { done(); }
    if (!pk) { toast('Could not analyse this audio'); return; }
    const bs = M.detectBeats(pk).map((b) => c.start + M.ltAt(c, b)).filter((t) => t >= c.start && t <= c.start + c.dur);
    edit(() => { const set = new Set((S.p.markers || []).map((m) => Math.round(m * 100) / 100)); bs.forEach((t) => set.add(Math.round(t * 100) / 100)); S.p.markers = Array.from(set).sort((a, b) => a - b); });
    toast(bs.length ? bs.length + ' beat markers added. Cuts will snap to them' : 'No clear beats found');
  }
  function renderToolsCore() {
    updProCount();
    const bar = $('#tools'); bar.innerHTML = ''; const acts = actions();
    const btn = (id, label, icon, fn) => h('button', { class: 'tool' + (S.tool === id ? ' on' : ''), 'data-tool': id, onclick: () => { if (fn) fn(); else if (id === 'overlay') openTool('media', { overlay: true }); else openTool(id); } }, I(icon, 22), h('span', null, label));
    if (acts) { bar.append(h('button', { class: 'tool back', onclick: () => selectClip(null) }, I('back', 22), h('span', null, 'Back'))); acts.forEach((a) => bar.append(btn(a[0], a[1], a[2], a[3]))); }
    else { ROOT.forEach((r) => bar.append(btn(r[0], r[1], r[2]))); if (clipboard()) bar.append(btn('paste', 'Paste', 'paste', pasteClip)); }
  }
  function renderSheet() {
    const body = $('#sheetBody'); S.refresh = null; document.body.classList.toggle('sheet-open', !!S.tool); body.innerHTML = '';
    document.body.dataset.tool = S.tool || ''; if (S.tool !== 'audio' && root.EdSound) root.EdSound.stop(); // no preview keeps playing behind a closed panel
    const P = S.tool && PANELS[S.tool]; $('#sheetTitle').textContent = P ? (typeof P.title === 'function' ? P.title() : P.title) : '';
    if (P) P.build(body);
    if (S.tool) requestAnimationFrame(() => { const m = $('.tl-lane.k-main'), sc = $('#tlScroll'); if (m && sc && !sc.classList.contains('ph-fixed')) sc.scrollTop = Math.max(0, m.offsetTop - 26); });
  }

  /* ---------- timeline ---------- */
  const tkf = (t) => { const m = Math.floor(t / 60), s = t - m * 60; return m ? m + ':' + String(Math.floor(s)).padStart(2, '0') : (s % 1 ? s.toFixed(1) : s) + 's'; };
  function renderTimelineCore() {
    const sc = $('#tlScroll'), inner = $('#tlInner'), vw = S.vw = sc.clientWidth || 360, dur = Math.max(M.duration(S.p), 4);
    inner.style.width = (vw + dur * S.pps + vw * 0.5) + 'px'; inner.innerHTML = '';
    const ru = h('div', { class: 'tl-ruler' }), steps = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300], step = steps.find((s) => s * S.pps >= 64) || 300;
    for (let t = 0; t <= dur + step; t += step) ru.append(h('span', { class: 'tk', style: 'left:' + (vw / 2 + t * S.pps) + 'px' }, tkf(t)));
    root.EdEdit.markers(S.p).forEach((m) => ru.append(h('i', { class: 'mk', 'data-t': m.t, title: m.note || 'Marker', style: 'left:' + (vw / 2 + m.t * S.pps) + 'px' + (m.color ? ';background:' + m.color : '') })));
    inner.append(ru);
    M.displayLanes(S.p).forEach((tr) => { const lane = h('div', { class: 'tl-lane k-' + tr.kind + (tr.hidden ? ' hid' : '') + (tr.locked ? ' lck' : ''), 'data-id': tr.id }); if (tr.height) lane.style.height = Math.round(({ main: 54, overlay: 40, audio: 36, text: 30, fx: 30, adjust: 30 }[tr.kind] || 30) * root.EdEdit.HEIGHTS[tr.height]) + 'px'; lane.append(laneCtl(tr)); if (tr.name) lane.append(h('span', { class: 'ln-name' }, tr.name)); tr.clips.forEach((c, i) => lane.append(clipEl(tr, c, i))); inner.append(lane); });
    endingBlock(inner, vw);
    if (root.EdProTools) root.EdProTools.decorate(inner, ru, vw);
    if (S.eng) { setScroll(S.eng.t); placeHead(); }
    const has = (k) => S.p.tracks.some((t) => t.kind === k && t.clips.length), empty = !S.p.tracks.some((t) => t.clips.length); $('#tl').classList.toggle('empty', empty);
    const ghost = (tool, label) => h('div', { class: 'tl-ghost' }, h('button', { style: 'margin-left:' + (vw / 2) + 'px', onclick: () => openTool(tool) }, '+ ' + label));
    if (empty) inner.querySelectorAll('.tl-lane').forEach((l) => l.remove()); // the small + adds the first clip
    else { if (!has('text')) inner.append(ghost('text', 'Add text')); if (!has('audio')) inner.append(ghost('audio', 'Add audio')); }
    inner.append(h('i', { class: 'tl-snap', hidden: true }));
  }
  /* the Genesis ending sits after the last clip, like any other block; the cross takes it off this video */
  function endingBlock(inner, vw) {
    const end = M.contentEnd(S.p), lane = inner.querySelector('.tl-lane.k-main');
    if (!lane || !(end > 0)) return;
    if (!(S.p.outro && S.p.outro.on)) {
      lane.append(h('button', { type: 'button', class: 'tl-ending add', style: 'left:' + (vw / 2 + end * S.pps) + 'px', onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); endingEditor(); } }, '+ Add ending'));
      return;
    }
    lane.append(h('div', { class: 'tl-ending', style: 'left:' + (vw / 2 + end * S.pps) + 'px;width:' + ((M.duration(S.p) - end) * S.pps) + 'px', onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); if (S.p.outro.kind === 'text') endingEditor(); else S.eng.seek(end + 1.9); } },
      h('button', { 'aria-label': 'Delete ending', title: 'Delete ending', onclick: (e) => { e.stopPropagation(); edit(() => { S.p.outro.on = false; }); toast('Ending removed. Undo brings it back'); } }, '✕'), h('span', null, 'Ending')));
  }
  /* "Add ending": the person writes their own, or brings their own GIF or video. The Genesis card is never forced back. */
  function endingEditor() {
    if (S.eng.playing) { S.eng.pause(); updPlay(); }
    const old = S.p.outro || {}, o = { on: true, kind: 'text', text: old.kind === 'text' ? old.text || '' : '', style: old.style || 'gold', name: old.name || '' };
    const r = M.ratioOf(S.p.ratio), cv = h('canvas', { width: 360, height: Math.round(360 * r.h / r.w), 'aria-hidden': 'true' });
    const paint = () => root.EdOutro.draw(cv.getContext('2d'), Object.assign({}, o, { text: o.text || 'Your ending' }), 2, cv.width, cv.height);
    const input = h('textarea', { rows: 2, maxlength: 90, placeholder: 'Type your ending', 'aria-label': 'Ending words', oninput: (e) => { o.text = e.target.value; paint(); } });
    input.value = o.text;
    const chip = (text, fn) => h('button', { type: 'button', class: 'chip', onclick: fn }, text);
    const close = () => box.remove();
    const own = () => root.EdUI.ui.pick('image/gif,image/*,video/*', false, async (fl) => { close(); if (S.p.outro) S.p.outro.on = false; await importBlobs([{ blob: fl[0], name: fl[0].name }], { at: M.contentEnd(S.p) }); });
    const done = () => { if (!o.text.trim()) { input.focus(); toast('Type your ending first'); return; } close(); edit(() => { S.p.outro = o; }); S.eng.seek(M.contentEnd(S.p) + 1.9); updTime(); };
    const box = h('div', { class: 'end-ed', role: 'dialog', 'aria-label': 'Your ending' },
      h('div', { class: 'end-bar' }, h('button', { type: 'button', class: 'ibtn', 'aria-label': 'Close', onclick: close }, '✕'), h('b', null, 'Your ending'), h('button', { type: 'button', class: 'btn key sm', 'data-act': 'end-done', onclick: done }, 'Done')),
      input,
      h('div', { class: 'chips' }, ['Subscribe on YouTube', 'Follow for more', 'Thanks for watching'].map((t) => chip(t, () => { o.text = input.value = t; paint(); }))),
      h('div', { class: 'end-view' }, cv),
      h('div', { class: 'chips' }, [['gold', 'Black'], ['night', 'Night'], ['light', 'Light']].map((v) => chip(v[1], () => { o.style = v[0]; paint(); }))),
      h('button', { type: 'button', class: 'btn', 'data-act': 'end-own', onclick: own }, 'Use my own GIF or video'));
    document.body.append(box); paint(); input.focus();
  }
  function laneCtl(tr) {
    const b = (key, on, off) => h('button', { class: 'lnb' + (tr[key] ? ' on' : ''), 'aria-label': tr[key] ? on[1] : off[1], title: tr[key] ? on[1] : off[1], onclick: (e) => { e.stopPropagation(); toggleTrack(tr, key); }, 'data-k': key }, I(tr[key] ? on[0] : off[0], 13));
    return h('div', { class: 'ln-ctl' }, b('hidden', ['eyeoff', 'Show track'], ['eye', 'Hide track']), b('locked', ['lock', 'Unlock track'], ['unlock', 'Lock track']),
      tr.kind === 'main' || tr.kind === 'overlay' || tr.kind === 'audio' ? [b('muted', ['mute', 'Turn track sound on'], ['volume', 'Mute track']), b('solo', ['solo', 'Solo off'], ['solo', 'Solo track'])] : null,
      h('button', { class: 'lnb', 'data-k': 'more', 'aria-label': 'Track options', title: 'Track options', onclick: (e) => { e.stopPropagation(); if (root.EdEditUI) root.EdEditUI.trackMenu(tr.id); } }, I('dots', 13)));
  }
  function clipEl(tr, c, i) {
    const sel = S.sel === c.id, w = Math.max(8, c.dur * S.pps), a = S.p.assets[c.assetId];
    const el = h('div', { class: 't-' + c.type + ' clip' + (sel ? ' sel' : '') + (S.multi && S.multi.indexOf(c.id) >= 0 ? ' msel' : '') + (c.disabled ? ' off' : ''), style: 'left:' + (S.vw / 2 + c.start * S.pps) + 'px;width:' + w + 'px', 'data-id': c.id }), inn = h('div', { class: 'in' });
    if (c.type === 'video' || c.type === 'image') { const strip = h('div', { class: 'strip' }); inn.append(strip); fillThumbs(strip, c, a); }
    else if (c.type === 'audio') { const cv = h('canvas', { class: 'wave', height: 30 }); inn.append(cv); fillWave(cv, c); }
    const label = c.label ? c.label : c.type === 'compound' ? c.name : c.type === 'gap' ? 'Gap' : c.type === 'adjust' ? 'Adjustment' : c.type === 'text' ? c.text.str : c.type === 'sticker' ? c.sticker : c.type === 'fx' ? (M.FX.find((f) => f.id === c.fx) || {}).n : c.type === 'audio' ? (a && a.name) || 'Audio' : '';
    if (label) inn.append(h('span', { class: 'lbl' }, label));
    inn.append(h('span', { class: 'glyph', 'aria-hidden': 'true' }, I({ video: 'film', image: 'image', audio: 'music', text: 'text', sticker: 'smile', fx: 'sparkles', adjust: 'sliders', compound: 'layers', gap: 'minus' }[c.type] || 'film', 12)));
    if (c.pro) inn.append(root.GenesisPro ? root.GenesisPro.badge('corner') : h('span', { class: 'pro-badge corner', title: 'Pro', 'aria-label': 'Pro' }, 'PRO'));
    { const bd = []; if (c.disabled) bd.push('Off'); if (c.linkId) bd.push('Linked'); if (c.groupId) bd.push('Group'); if (Math.abs(c.speed - 1) > 0.005) bd.push((Math.round(c.speed * 100) / 100) + 'x'); if (c.rev) bd.push('Rev'); if (M.hasCurve(c)) bd.push('Curve'); if (M.maskOf(c).shape !== 'none') bd.push('Mask'); const cr = M.cropOf(c); if (cr.l + cr.t + cr.r + cr.b > 0.001) bd.push('Crop'); if (bd.length) inn.append(h('span', { class: 'bdg' }, bd.join(' · '))); }
    if (c.type === 'video' || c.type === 'image' || c.type === 'audio') inn.append(h('span', { class: 'len' }, c.dur < 60 ? (Math.round(c.dur * 10) / 10) + 's' : tkf(c.dur)));
    if (M.hasKf(c)) inn.append(h('span', { class: 'kfd' }, I('diamond', 10)));
    if (M.hasKf(c)) M.kfTimes(c).forEach((t) => el.append(h('i', { class: 'kfm', 'data-t': t, style: 'left:' + (t * S.pps) + 'px', title: 'Keyframe' })));
    el.append(inn);
    if (sel && !tr.locked) el.append(h('i', { class: 'hd l', 'data-h': 'l' }), h('i', { class: 'hd r', 'data-h': 'r' }));
    if (M.trPrev(S.p, c)) el.append(h('b', { class: 'trb' + (c.tr ? ' on' : ''), 'data-id': c.id }, I('trans', 14)));
    return el;
  }
  async function fillThumbs(strip, c, a) {
    const ea = a && S.eng.assets[a.id]; if (!ea) return;
    if (c.type === 'image') { strip.style.backgroundImage = 'url(' + ea.url + ')'; return; }
    const n = clamp(Math.ceil(a.dur / 1.5), 1, 24), f = await Store.thumbs(a.id, ea.url, a.dur, n, 56); if (!f.urls.length) return;
    const tw = f.w * 54 / 56, wpx = c.dur * S.pps;
    f.urls.forEach((u, k) => { const ts = (k + 0.5) * a.dur / n, left = M.ltAt(c, ts) * S.pps - tw / 2; if (left + tw < 0 || left > wpx || !u) return; strip.append(h('img', { src: u, draggable: 'false', style: 'left:' + left + 'px;width:' + tw + 'px' })); });
  }
  async function fillWave(cv, c) {
    const blob = S.blobs[c.assetId], asset = S.p.assets[c.assetId];
    let pk = null;
    if (blob) {
      pk = await Store.peaks(c.assetId, blob);
    }
    const W = Math.min(3000, Math.max(8, Math.round(c.dur * S.pps)));
    cv.width = W; cv.style.width = (c.dur * S.pps) + 'px';
    const x = cv.getContext('2d'), H = cv.height; x.fillStyle = 'rgba(255,255,255,.85)';
    if (!pk || !pk.length) { x.fillRect(0, H / 2 - 1, W, 2); return; }
    for (let px = 0; px < W; px += 2) {
      const ts = M.srcAt(c, (px / W) * c.dur);
      const v = pk[Math.min(pk.length - 1, Math.max(0, Math.floor(ts * 20)))] || 0;
      const hh = Math.max(1.5, v * H * 0.92);
      x.fillRect(px, (H - hh) / 2, 1, hh);
    }
  }
  function snapPt(t, ignore) {
    if (S.snapOff) return t;
    const th = 9 / S.pps, pts = [S.eng.t, 0].concat(S.p.markers || []); let best = t, bd = th;
    S.p.tracks.forEach((tr) => tr.clips.forEach((o) => { if (o.id !== ignore) pts.push(o.start, o.start + o.dur); }));
    pts.forEach((p) => { const d = Math.abs(t - p); if (d < bd) { bd = d; best = p; } }); if (best !== t) { if (S.snapAt !== best) buzz(8); S.snapAt = best; } return best;
  }
  function snapMove(ns, c) {
    const cand = [], a = snapPt(ns, c.id), e = snapPt(ns + c.dur, c.id);
    if (a !== ns) cand.push(a); if (e !== ns + c.dur) cand.push(e - c.dur);
    if (!cand.length) return Math.max(0, ns); cand.sort((x, y) => Math.abs(x - ns) - Math.abs(y - ns)); return Math.max(0, cand[0]);
  }
  let lastSnap = null;
  function snapGuide() { const g = $('.tl-snap'); if (!g) return; if (S.snapAt != null && S.snapAt !== S._lastTick && root.GenesisHaptics) root.GenesisHaptics.tick(); S._lastTick = S.snapAt; g.hidden = S.snapAt == null; if (S.snapAt != null && S.snapAt !== lastSnap && root.GenesisHaptics) root.GenesisHaptics.tick(); lastSnap = S.snapAt; if (S.snapAt != null) g.style.left = (S.vw / 2 + S.snapAt * S.pps) + 'px'; }
  const hideSnap = () => { S.snapAt = null; snapGuide(); };
  addEventListener('pointerup', hideSnap); addEventListener('pointercancel', hideSnap);
  function startMove(e, f, el) {
    const c = f.c, d = { id: c.id, x0: e.clientX, y0: e.clientY, s0: c.start, snap: M.snap(S.p), moved: false, ns: c.start, trk: f.tr.id }, flat = matchMedia('(max-width:640px)').matches; el.setPointerCapture(e.pointerId); el.classList.add('drag');
    el.onpointermove = (ev) => { const dx = ev.clientX - d.x0, dy = ev.clientY - d.y0; if (!d.moved && Math.hypot(dx, dy) < 6) return; d.moved = true; S.snapAt = null; d.ns = snapMove(Math.max(0, d.s0 + dx / S.pps), c); snapGuide(); el.style.left = (S.vw / 2 + d.ns * S.pps) + 'px'; el.style.transform = flat ? '' : 'translateY(' + dy + 'px)'; };
    el.onpointerup = (ev) => {
      el.onpointermove = el.onpointerup = el.onpointercancel = null; el.classList.remove('drag'); if (!d.moved) return;
      el.style.pointerEvents = 'none'; const under = document.elementFromPoint(ev.clientX, ev.clientY); el.style.pointerEvents = ''; const lane = !flat && under && under.closest('.tl-lane');
      const dl = lane && S.p.tracks.find((t) => t.id === lane.dataset.id); M.moveClip(S.p, d.id, dl && !dl.locked ? dl.id : d.trk, d.ns); M.tidy(S.p);
      const moved = M.findClip(S.p, d.id), by = moved.c.start - d.s0;
      partners([d.id]).forEach((id) => { const o = id !== d.id && M.findClip(S.p, id); if (o && !o.tr.locked && (o.tr.kind !== 'main' || S.p.magnet === false)) M.moveClip(S.p, id, o.tr.id, o.c.start + by); });
      S.hist.push(d.snap); changed();
    };
    el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; renderTimeline(); };
  }
  let seekRaf = 0, seekT = 0;
  function throttleSeek(t) { seekT = t; if (seekRaf) return; seekRaf = requestAnimationFrame(() => { seekRaf = 0; S.eng.renderAt(seekT); panelTick(); }); }
  function startTrim(e, side, f, el) {
    const c = f.c, c0 = M.clone(c), d = { x0: e.clientX, snap: M.snap(S.p), moved: false }; el.setPointerCapture(e.pointerId);
    el.onpointermove = (ev) => {
      const dx = ev.clientX - d.x0; if (Math.abs(dx) > 3) d.moved = true; if (!d.moved) return; const dt = dx / S.pps; S.snapAt = null;
      const n = side === 'r' ? M.trimR(S.p, c0, snapPt(c0.start + c0.dur + dt, c.id) - c0.start) : M.trimL(S.p, c0, snapPt(c0.start + dt, c.id) - c0.start);
      snapGuide(); c.start = n.start; c.dur = n.dur; c.in = n.in; c.speed = n.speed; if (n.sc) c.sc = n.sc;
      el.style.left = (S.vw / 2 + c.start * S.pps) + 'px'; el.style.width = Math.max(8, c.dur * S.pps) + 'px';
      const len = el.querySelector('.len'); if (len) len.textContent = c.dur < 60 ? c.dur.toFixed(1) + 's' : tkf(c.dur);
      const tt = side === 'l' ? c.start + 0.02 : Math.max(c.start, c.start + c.dur - 0.04); S.eng.t = tt; setScroll(tt); updTime(); throttleSeek(tt);
    };
    el.onpointerup = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; if (d.moved) { M.tidy(S.p); S.hist.push(d.snap); changed(); } };
    el.onpointercancel = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; M.restore(S.p, d.snap); changed(); };
  }
  /* F251: drag a keyframe diamond along its clip */
  function startKfMove(e, km) {
    const cl = km.closest('.clip'), f = cl && M.findClip(S.p, cl.dataset.id); if (!f || f.tr.locked) return;
    e.preventDefault(); if (S.eng.playing) { S.eng.pause(); updPlay(); }
    const c = f.c, from = +km.dataset.t, x0 = e.clientX, snap = M.snap(S.p); let to = from, moved = false;
    const at = (ev) => clamp(from + (ev.clientX - x0) / S.pps, 0, c.dur);
    const mv = (ev) => { if (!moved && Math.abs(ev.clientX - x0) < 4) return; moved = true; to = at(ev); km.style.left = (to * S.pps) + 'px'; };
    const end = (ev) => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      if (!moved) return; if (ev.type === 'pointercancel') { renderTimeline(); return; }
      M.moveKf(c, from, to); S.hist.push(snap); changed(); seekTo(c.start + to); };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }
  function onTlDown(e) {
    const km = e.target.closest('.kfm'); if (km) { startKfMove(e, km); return; }
    const el = e.target.closest('.clip'); if (!el) return; if (S.eng.playing) { S.eng.pause(); updPlay(); }
    const f = M.findClip(S.p, el.dataset.id); if (!f) return; const hd = e.target.closest('.hd');
    if (S.multi) return; if (f.tr.locked) return; if (root.EdEditUI && root.EdEditUI.drag(e, hd ? hd.dataset.h : null, f, el)) return; if (hd) { e.preventDefault(); startTrim(e, hd.dataset.h, f, el); } else if (S.sel === f.c.id && !e.target.closest('.trb')) startMove(e, f, el);
  }
  function seekTo(t) { t = Math.max(0, t); S.eng.t = t; setScroll(t); S.eng.renderAt(t); updTime(); if (S.refresh) S.refresh(); }
  /* F132: the playhead sits in the middle unless it was placed elsewhere with a click on the ruler (headOff = px from the middle) */
  function placeHead() { const ph = $('.tl-ph'); if (ph) ph.style.marginLeft = (S.headOff - 1) + 'px'; }
  function setScroll(t) { const sc = $('#tlScroll'); if (S.headOff > t * S.pps) { S.headOff = t * S.pps; placeHead(); } sc.scrollLeft = Math.round(t * S.pps - S.headOff); S.lastSet = sc.scrollLeft; }
  function movePlayhead(clientX) {
    const sc = $('#tlScroll'), x = clientX - sc.getBoundingClientRect().left, t = clamp((sc.scrollLeft + x - S.vw / 2) / S.pps, 0, S.eng.dur);
    if (S.eng.playing) { S.eng.pause(); updPlay(); }
    S.headOff = clamp(t * S.pps - sc.scrollLeft, -S.vw / 2 + 8, S.vw / 2 - 8); S.headOff = Math.min(S.headOff, t * S.pps); placeHead(); S.lastSet = sc.scrollLeft; S.eng.t = t; updTime(); throttleSeek(t);
  }
  let zoomRaf = 0;
  function setZoom(v) { const t = S.eng.t; S.pps = clamp(v, 8, 600); if (zoomRaf) return; zoomRaf = requestAnimationFrame(() => { zoomRaf = 0; renderTimeline(); setScroll(S.eng.t); }); void t; }
  function initTimeline() {
    const sc = $('#tlScroll'), inner = $('#tlInner');
    inner.addEventListener('pointerdown', onTlDown);
    inner.addEventListener('click', (e) => {
      if (root.EdEditUI && root.EdEditUI.click(e)) return;
      if (e.target.closest('.tl-ruler')) { movePlayhead(e.clientX); return; }
      const km = e.target.closest('.kfm'); if (km) { const cl = km.closest('.clip'), f = cl && M.findClip(S.p, cl.dataset.id); if (f) seekTo(f.c.start + +km.dataset.t); return; }
      const tb = e.target.closest('.trb'); if (tb) { S.sel = tb.dataset.id; renderTimeline(); renderTools(); openTool('transition'); return; }
      const el = e.target.closest('.clip'); if (S.multi) { if (el) multiToggle(el.dataset.id); return; } if (el) { if (S.sel !== el.dataset.id) selectClip(el.dataset.id); } else if (S.sel) selectClip(null);
    });
    sc.addEventListener('scroll', () => { if (!S.p || S.eng.playing) return; if (Math.abs(sc.scrollLeft - S.lastSet) < 1.5) return; S.lastSet = sc.scrollLeft; const t = clamp((sc.scrollLeft + S.headOff) / S.pps, 0, S.eng.dur); S.eng.t = t; updTime(); throttleSeek(t); });
    sc.addEventListener('pointerdown', () => { if (S.eng && S.eng.playing) { S.eng.pause(); updPlay(); } });
    let pz = null; const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    sc.addEventListener('touchstart', (e) => { if (e.touches.length === 2) { e.preventDefault(); pz = { d: dist(e.touches), p: S.pps }; } }, { passive: false });
    sc.addEventListener('touchmove', (e) => { if (pz && e.touches.length === 2) { e.preventDefault(); setZoom(pz.p * dist(e.touches) / pz.d); } }, { passive: false });
    sc.addEventListener('touchend', (e) => { if (e.touches.length < 2) pz = null; });
    sc.addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); setZoom(S.pps * (e.deltaY < 0 ? 1.12 : 0.89)); } }, { passive: false });
  }

  /* ---------- transport + stage ---------- */
  const clock = (t) => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  function updTime() { $('#tcur').textContent = clock(S.eng.t); $('#ttot').textContent = clock(S.eng.dur); endHint(); }
  /* on the ending, say what a tap does (only on screen, never in the exported video) */
  function endHint() {
    const wrap = $('#cvWrap'); let b = wrap.querySelector('.end-hint');
    const end = S.p ? M.contentEnd(S.p) : 0, show = !!(S.p && S.p.outro && S.p.outro.on && end > 0 && !S.eng.playing && S.eng.t >= end - 0.001);
    if (show && !b) { b = h('button', { type: 'button', class: 'end-hint', onpointerdown: (e) => e.stopPropagation(), onclick: (e) => { e.stopPropagation(); endingEditor(); } }, 'Tap to edit text'); wrap.append(b); }
    if (b) b.hidden = !show;
  }
  function updPlay() { $('#btnPlay').innerHTML = ic(S.eng.playing ? 'pause' : 'play', 24); }
  function onTick(t, done) { updTime(); setScroll(t); if (done) updPlay(); else panelTick(); }
  function panelTick() { if (S.refresh) S.refresh(); }
  function togglePlay() { if (root.EdProTools && root.EdProTools.stopShuttle()) { updPlay(); return; } if (S.eng.playing) S.eng.pause(); else S.eng.play(); updPlay(); }
  function fitStage() {
    if (!S.eng) return; const st = $('#stage'), r = M.ratioOf(S.p.ratio), pad = matchMedia('(max-width:640px)').matches ? 4 : 16, W = st.clientWidth - pad, Hh = st.clientHeight - pad; if (W <= 0 || Hh <= 0) return;
    let w = W, hh = W * r.h / r.w; if (hh > Hh) { hh = Hh; w = Hh * r.w / r.h; } const wr = $('#cvWrap'); wr.style.width = Math.floor(w) + 'px'; wr.style.height = Math.floor(hh) + 'px'; onDrew();
  }
  function onDrew() {
    const b = S.sel && S.eng && S.eng.boxes[S.sel], sb = $('#selbox'); if (!b) { sb.style.display = 'none'; return; }
    sb.style.display = 'block'; sb.style.left = (b.cx / S.eng.w * 100) + '%'; sb.style.top = (b.cy / S.eng.h * 100) + '%'; sb.style.width = (b.w / S.eng.w * 100) + '%'; sb.style.height = (b.h / S.eng.h * 100) + '%'; sb.style.transform = 'translate(-50%,-50%) rotate(' + b.r + 'deg)';
  }
  function hitTest(e) {
    const r = $('#cv').getBoundingClientRect(), x = (e.clientX - r.left) / r.width * S.eng.w, y = (e.clientY - r.top) / r.height * S.eng.h, ids = Object.keys(S.eng.boxes).reverse();
    for (const id of ids) { const b = S.eng.boxes[id], a = -b.r * Math.PI / 180, dx = x - b.cx, dy = y - b.cy, lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a); if (Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2) return id; }
    return null;
  }
  /* F141 centre guides and F142 rotation snap (x and y are canvas fractions, centre = 0) */
  const CENTRE_SNAP = 0.012, ANGLE_SNAP = 4;
  function snapCentre(x, y) {
    const gx = Math.abs(x) < CENTRE_SNAP, gy = Math.abs(y) < CENTRE_SNAP;
    if (gx && !S._gx && root.GenesisHaptics) root.GenesisHaptics.tick();
    if (gy && !S._gy && root.GenesisHaptics) root.GenesisHaptics.tick();
    S._gx = gx; S._gy = gy;
    return { x: gx ? 0 : x, y: gy ? 0 : y, gx, gy };
  }
  function centreGuide(kind) {
    const wrap = $('#cvWrap'); let el = wrap.querySelector('.stage-guide.' + kind);
    if (!el) { el = document.createElement('div'); el.className = 'stage-guide ' + kind; wrap.append(el); }
    return el;
  }
  function showCentreGuides(gx, gy) { centreGuide('v').hidden = !gx; centreGuide('h').hidden = !gy; }
  function hideCentreGuides() { showCentreGuides(false, false); S._gx = S._gy = false; }
  function snapAngle(deg) {
    for (const t of [-360, -270, -180, -90, 0, 90, 180, 270, 360]) if (Math.abs(deg - t) < ANGLE_SNAP) return t;
    return deg;
  }
  function initStage() {
    const wrap = $('#stage'), ptrs = new Map(); let g = null; /* the whole preview area, so a pinch can start beside the picture */
    const base = () => { const f = selClip(); if (!f) return null; const lt = clamp(S.eng.t - f.c.start, 0, f.c.dur); return { f, lt, x: M.propAt(f.c, 'x', lt), y: M.propAt(f.c, 'y', lt), s: M.propAt(f.c, 's', lt), r: M.propAt(f.c, 'r', lt) }; };
    wrap.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button,a,input,.sbh,.cbh')) return; wrap.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 1) { const hit = hitTest(e); if (hit && hit !== S.sel) selectClip(hit); g = { mode: 'tap', x0: e.clientX, y0: e.clientY, hit, snap: M.snap(S.p), b: base(), changed: false }; }
      else if (ptrs.size === 2 && g) { const p = Array.from(ptrs.values()); g.mode = 'pinch'; g.d0 = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) || 1; g.a0 = Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x); g.mx = (p[0].x + p[1].x) / 2; g.my = (p[0].y + p[1].y) / 2; g.twist = false;
        if (!selClip()) { const tr = M.mainTrack(S.p), c = tr && tr.clips.find((k) => S.eng.t >= k.start && S.eng.t < k.start + k.dur); if (c) selectClip(c.id); }
        g.b = base(); }
    });
    wrap.addEventListener('pointermove', (e) => {
      if (!ptrs.has(e.pointerId) || !g || !g.b) return; ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); const r = $('#cv').getBoundingClientRect(), c = g.b.f.c, lt = g.b.lt;
      if (g.mode !== 'pinch' && (g.mode === 'drag' || Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > 4)) { g.mode = 'drag'; g.changed = true; const sn = place(g.b.x + (e.clientX - g.x0) / r.width, g.b.y + (e.clientY - g.y0) / r.height, c.id); live(() => { M.setProp(c, 'x', sn.x, lt); M.setProp(c, 'y', sn.y, lt); }); readout(null); }
      else if (g.mode === 'pinch' && ptrs.size === 2) {
        /* as in CapCut: both fingers move, size and turn the clip at once, and what is between them stays between them */
        const p = Array.from(ptrs.values()), d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), mx = (p[0].x + p[1].x) / 2, my = (p[0].y + p[1].y) / 2;
        let turn = (Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x) - g.a0) * 180 / Math.PI; turn = ((turn + 540) % 360) - 180;
        if (!g.twist && Math.abs(turn) > 8) { g.twist = true; g.slack = Math.sign(turn) * 8; }   // a pinch must not tilt by accident
        const deg = g.twist ? snapAngle(g.b.r + turn - g.slack) : g.b.r, size = clamp(g.b.s * d / g.d0, 0.05, 8), k = size / g.b.s, t = (deg - g.b.r) * Math.PI / 180;
        const vx = (0.5 + g.b.x) * r.width - (g.mx - r.left), vy = (0.5 + g.b.y) * r.height - (g.my - r.top);
        const sn = place((mx - r.left + (vx * Math.cos(t) - vy * Math.sin(t)) * k) / r.width - 0.5, (my - r.top + (vx * Math.sin(t) + vy * Math.cos(t)) * k) / r.height - 0.5);
        g.changed = true; live(() => { M.setProp(c, 's', size, lt); M.setProp(c, 'r', deg, lt); M.setProp(c, 'x', sn.x, lt); M.setProp(c, 'y', sn.y, lt); });
        readout(Math.round(size * 100) + '%' + (Math.round(deg) ? ' · ' + Math.round(deg) + '°' : ''));
      }
    });
    /* centre first; while dragging, the edges of the clip also catch on the edges of the frame */
    const place = (x, y, id) => {
      const sn = snapCentre(x, y), b = id && S.eng.boxes[id];
      if (b && Math.abs(b.r % 180) < 0.5) {
        const ex = Math.abs(0.5 - b.w / S.eng.w / 2), ey = Math.abs(0.5 - b.h / S.eng.h / 2);
        if (!sn.gx && ex > 0.02 && Math.abs(Math.abs(x) - ex) < CENTRE_SNAP) sn.x = Math.sign(x) * ex;
        if (!sn.gy && ey > 0.02 && Math.abs(Math.abs(y) - ey) < CENTRE_SNAP) sn.y = Math.sign(y) * ey;
      }
      showCentreGuides(sn.gx, sn.gy); return sn;
    };
    const readout = (text) => { let n = $('#cvWrap').querySelector('.gesture-read'); if (!n) { n = h('output', { class: 'gesture-read', style: 'position:absolute;left:50%;top:8px;transform:translateX(-50%);z-index:6;padding:4px 10px;border-radius:99px;background:rgba(0,0,0,.65);color:#fff;font:600 12px system-ui;pointer-events:none' }); $('#cvWrap').append(n); } n.hidden = !text; n.textContent = text || ''; };
    const up = (e) => { hideCentreGuides(); readout(null); ptrs.delete(e.pointerId); if (ptrs.size === 0 && g) { if (g.changed) { S.hist.push(g.snap); updUndo(); renderTimeline(); panelTick(); } else if (g.mode === 'tap' && !g.hit && S.sel) selectClip(null); g = null; } else if (ptrs.size === 1 && g && g.mode === 'pinch') { const left = ptrs.values().next().value; g.mode = 'drag'; g.x0 = left.x; g.y0 = left.y; g.b = base(); } };   // carry on from the finger still down: no jump
    wrap.addEventListener('pointerup', up); wrap.addEventListener('pointercancel', up);
    /* F149 edit text on the canvas: double-tap a text layer to change its words (one undo step) */
    wrap.addEventListener('dblclick', async (e) => {
      const hit = hitTest(e), f = hit && M.findClip(S.p, hit); if (!f || f.c.type !== 'text' || !f.c.text) return;
      const snap = M.snap(S.p), v = await askText('Edit text', f.c.text.str || ''); if (v == null || v === f.c.text.str) return;
      f.c.text.str = v; S.hist.push(snap); updUndo(); S.eng.refresh(); queueSave(); panelTick();
    });
    const hd = $('.sbh');
    hd.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); const b = base(); if (!b) return; hd.setPointerCapture(e.pointerId); const rc = $('#selbox').getBoundingClientRect(), cx = rc.left + rc.width / 2, cy = rc.top + rc.height / 2;
      const d0 = Math.hypot(e.clientX - cx, e.clientY - cy) || 1, a0 = Math.atan2(e.clientY - cy, e.clientX - cx), snap = M.snap(S.p); let moved = false;
      hd.onpointermove = (ev) => { moved = true; live(() => { M.setProp(b.f.c, 's', clamp(b.s * Math.hypot(ev.clientX - cx, ev.clientY - cy) / d0, 0.05, 8), b.lt); M.setProp(b.f.c, 'r', snapAngle(b.r + (Math.atan2(ev.clientY - cy, ev.clientX - cx) - a0) * 180 / Math.PI), b.lt); }); };
      hd.onpointerup = hd.onpointercancel = () => { hd.onpointermove = hd.onpointerup = hd.onpointercancel = null; if (moved) { S.hist.push(snap); updUndo(); panelTick(); } };
    });
  }

  /* F175 crop handles on the canvas: drag an edge of the selected clip to trim that side (writes the clip's crop, undoable) */
  function initCropHandles() {
    const sb = $('#selbox'); if (!sb || sb.querySelector('.cbh')) return;
    ['l', 't', 'r', 'b'].forEach((edge) => { const d = document.createElement('i'); d.className = 'cbh'; d.dataset.edge = edge; sb.append(d);
      d.addEventListener('pointerdown', (e) => {
        e.stopPropagation(); const f = selClip(); if (!f) return; d.setPointerCapture(e.pointerId);
        const c = f.c, snap = M.snap(S.p), c0 = Object.assign({ l: 0, t: 0, r: 0, b: 0 }, c.crop || {}), x0 = e.clientX, y0 = e.clientY, b0 = S.eng.boxes[c.id];
        if (!b0) return; const a = -b0.r * Math.PI / 180; let moved = false;
        d.onpointermove = (ev) => {
          const dx = ev.clientX - x0, dy = ev.clientY - y0; const r = $('#cv').getBoundingClientRect(), k = S.eng.w / r.width;
          const lx = (dx * Math.cos(a) - dy * Math.sin(a)) * k, ly = (dx * Math.sin(a) + dy * Math.cos(a)) * k;
          const vis = 1 - c0.l - c0.r, visV = 1 - c0.t - c0.b; const nc = Object.assign({}, c0);
          if (edge === 'l') nc.l = clamp(c0.l + lx / b0.w * vis, 0, 0.9 - c0.r);
          if (edge === 'r') nc.r = clamp(c0.r - lx / b0.w * vis, 0, 0.9 - c0.l);
          if (edge === 't') nc.t = clamp(c0.t + ly / b0.h * visV, 0, 0.9 - c0.b);
          if (edge === 'b') nc.b = clamp(c0.b - ly / b0.h * visV, 0, 0.9 - c0.t);
          moved = true; c.crop = nc; S.eng.renderAt(S.eng.t); queueSave();
        };
        d.onpointerup = d.onpointercancel = () => { d.onpointermove = d.onpointerup = d.onpointercancel = null; if (moved) { S.hist.push(snap); updUndo(); panelTick(); } };
      });
    });
  }
  initCropHandles();

  /* ---------- project list ---------- */
  async function renderHome() {
    $('#studio').hidden = true; const home = $('#home'); home.hidden = false; document.body.classList.remove('sheet-open');
    const all = await Store.listProjects(), DAY = 864e5, now = Date.now();
    for (const t of all.filter((x) => x.trashedAt && now - x.trashedAt > 30 * DAY)) await removeProject(t); /* F013: 30-day trash */
    const list = all.filter((x) => !x.trashedAt), trashed = all.filter((x) => x.trashedAt && now - x.trashedAt <= 30 * DAY);
    if (!root.EdHome) return; /* s21-home.js is still loading; it draws the list when it arrives */
    root.EdHome.render(Object.assign(homeCtx(), { body: $('#homeBody'), card: projectCard, newCard: () => h('button', { class: 'pcard new', onclick: newProjectDialog }, h('div', { class: 'plus' }, I('plus', 34)), h('b', null, 'New project'), h('small', null, 'Start from a Genesis recording or your files')) }), list);
    if (root.EdSyncUI) root.EdSyncUI.mount(Object.assign(homeCtx(), { M }), $('#homeBody'));
    if (trashed.length) $('#homeBody').append(h('button', { class: 'btn', 'data-act': 'trash', onclick: () => openTrash(trashed) }, 'Trash (' + trashed.length + ')'));
  }
  /* F013: restore a project from Trash, or delete it for good */
  async function openTrash(trashed) {
    let m; const row = (p) => h('div', { class: 'mitem' }, p.name + ' · deleted ' + new Date(p.trashedAt).toLocaleDateString(),
      h('button', { class: 'chip', onclick: async () => { delete p.trashedAt; if (p.removedElsewhere) { const q = M.clone(p); q.id = M.uid('p'); delete q.removedElsewhere; await Store.putProject(q); await Store.delProject(p.id); } else await Store.putProject(p); m.close(); renderHome(); } }, 'Restore'),
      h('button', { class: 'chip bad', onclick: async () => { if (!(await confirmBox('Delete forever?', '“' + p.name + '” will be removed from this device.'))) return; await removeProject(p); m.close(); renderHome(); } }, 'Delete forever'));
    m = modal([h('h3', null, 'Trash'), h('p', { class: 'mut' }, 'Projects here are kept for 30 days, then removed.'), ...trashed.map(row), h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'))]);
  }
  const homeCtx = () => ({ h, Store, modal, askText, confirmBox, toast, removeProject, refresh: renderHome });
  function projectCard(p) {
    const pic = p.cover || 'assets/covers/genesis-studio.jpg';
    const card = h('div', { class: 'pcard', onclick: () => openProject(p) },
      h('div', { class: 'thumb', style: pic ? 'background-image:url(' + pic + ')' : '' }, h('span', { class: 'rt' }, p.ratio), h('span', { class: 'dr' }, M.fmt(M.duration(p)))),
      h('div', { class: 'pmeta' }, h('b', null, p.name), h('small', null, new Date(p.updated).toLocaleDateString() + (p.tags && p.tags.length ? ' · ' + p.tags.slice(0, 2).map((t) => '#' + t).join(' ') : '')), h('button', { class: 'dots', 'aria-label': 'Edit cover', title: 'Edit cover', onclick: (e) => { e.stopPropagation(); root.EdHome.pickCover(homeCtx(), p); } }, '\u270E'), h('button', { class: 'dots', onclick: (e) => { e.stopPropagation(); projectMenu(p); }, 'aria-label': 'Project options' }, I('dots', 20))));
    if (!p.cover && root.GenesisCover) root.GenesisCover.of(p, { getAsset: (id) => Store.getMedia(id) }).then((url) => { const t = card.querySelector('.thumb'); if (t) t.style.backgroundImage = 'url(' + url + ')'; });
    return card;
  }
  function newProjectDialog() {
    let picked = false; let ratio = root.matchMedia('(min-width: 980px)').matches ? '16:9' : '9:16'; const name = h('input', { class: 'txt', value: 'Project ' + new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), maxlength: 60 });
    const chipWrap = h('div', { style: 'max-height:42vh;overflow:auto' }); const draw = () => { const top = chipWrap.scrollTop; chipWrap.innerHTML = ''; chipWrap.append(root.EdShapes.grid(ratio, (id) => { ratio = id; picked = true; draw(); })); chipWrap.scrollTop = top; }; draw();
    let fps = 30; const fpsWrap = h('div', { class: 'chips' }); const drawFps = () => { fpsWrap.innerHTML = ''; [24, 25, 30, 50, 60].forEach((f) => fpsWrap.append(h('button', { class: 'chip' + (fps === f ? ' on' : ''), 'data-fps': f, onclick: () => { fps = f; drawFps(); } }, f + ' fps'))); }; drawFps(); /* F027 */
    let m; m = modal([h('h3', null, 'New project'), name, h('p', { class: 'mut' }, 'Canvas'), chipWrap, h('p', { class: 'mut' }, 'Frame rate'), fpsWrap, h('button', { class: 'chip', 'data-act': 'from-srt', onclick: () => root.EdUI.ui.pick('.srt,.vtt,text/plain', false, async (fl) => { const p = root.EdHome.fromSRT(await fl[0].text(), name.value.trim() || String(fl[0].name || '').replace(/\.[^.]+$/, '') || 'Subtitles', ratio); if (!p) { toast('No captions found in that file'); return; } await Store.putProject(p); m.close(); await openProject(p, true); }) }, 'Start from subtitles (.srt or .vtt)'), h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn key', onclick: async () => { const p = M.newProject(name.value.trim() || 'Untitled', ratio); p.fps = fps; p.ratioPicked = picked; await Store.putProject(p); m.close(); await openProject(p, true); } }, 'Create'))]);
  }
  function projectMenu(p) {
    let m; const item = (label, icon, fn, cls) => h('button', { class: 'mitem ' + (cls || ''), onclick: async () => { m.close(); await fn(); } }, I(icon, 20), label);
    m = modal([h('h3', null, p.name), item('Rename', 'text', async () => { const n = await askText('Rename project', p.name); if (n) { p.name = n; await Store.putProject(p); renderHome(); } }),
      item('Duplicate', 'copy', async () => { const q = M.clone(p); q.id = M.uid('p'); q.name = p.name + ' copy'; q.updated = Date.now(); await Store.putProject(q); renderHome(); }),
      item('Move to folder', 'copy', async () => { if (await root.EdHome.moveTo(homeCtx(), [p])) renderHome(); }),
      item('Tags', 'text', async () => { if (await root.EdHome.editTags(homeCtx(), p)) renderHome(); }),
      item('Choose cover', 'text', () => root.EdHome.pickCover(homeCtx(), p)),
      item('Storage used', 'text', async () => { let bytes = 0; for (const id of Object.keys(p.assets || {})) { const rec = await Store.getMedia(id); const bl = rec && (rec.blob || rec); bytes += (bl && bl.size) || 0; } toast('Media for this project: ' + (bytes > 1048576 ? (bytes / 1048576).toFixed(1) + ' MB' : Math.max(0, Math.round(bytes / 1024)) + ' KB')); }),
      item('Move to Trash', 'trash', async () => { if (!(await confirmBox('Move “' + p.name + '” to Trash?', 'You can restore it within 30 days. Exported videos you already saved are not affected.'))) return; p.trashedAt = Date.now(); await Store.putProject(p); toast('Moved to Trash'); renderHome(); }, 'bad')]);
  }
  async function removeProject(p) {
    await Store.delProject(p.id); if (root.EdSyncUI) root.EdSyncUI.noteDelete(p.id); try { await Store.delVersionsOf(p.id); await Store.delJob('job_' + p.id); } catch (_) { /* best effort */ } const others = await Store.listProjects(), used = new Set(); others.forEach((o) => Object.keys(o.assets || {}).forEach((a) => used.add(a)));
    const kept = [await Store.listTemplates()]; for (const o of others) kept.push(await Store.listVersions(o.id));
    const text = JSON.stringify(kept); for (const id of Object.keys(p.assets || {})) if (text.includes('"' + id + '"')) used.add(id);
    for (const id of Object.keys(p.assets || {})) if (!used.has(id) && !id.startsWith('font_')) { await Store.delMedia(id); await Store.delMedia(id + ':px'); }
  }

  /* ---------- open / close project ---------- */
  /* F023 single-tab lock: a project can be edited in one tab at a time. Tabs ask each other over a BroadcastChannel. */
  const TAB_ID = Math.random().toString(36).slice(2), tabChan = typeof root.BroadcastChannel === 'function' ? new root.BroadcastChannel('genesis-editor-lock') : null;
  let lockWaiter = null;
  if (tabChan) tabChan.onmessage = (ev) => {
    const d = ev.data || {};
    if (d.tab === TAB_ID) return;
    if (d.type === 'query' && S.p && S.p.id === d.id) tabChan.postMessage({ type: 'held', id: d.id, tab: TAB_ID });
    if (d.type === 'held' && lockWaiter && lockWaiter.id === d.id) { lockWaiter.held = true; }
  };
  function heldElsewhere(id) {
    if (!tabChan) return Promise.resolve(false);
    return new Promise((resolve) => { lockWaiter = { id, held: false }; tabChan.postMessage({ type: 'query', id, tab: TAB_ID }); setTimeout(() => { const w = lockWaiter; lockWaiter = null; resolve(!!(w && w.held)); }, 250); });
  }
  /* F016 relink missing media: pick the new file for each missing item; it keeps every edit that used it */
  function relinkDialog(p, ids) {
    let m; const row = (id) => { const a = p.assets[id] || {}; const input = document.createElement('input'); input.type = 'file'; input.accept = (a.kind === 'audio' ? 'audio/*' : a.kind === 'image' ? 'image/*' : a.kind === 'video' ? 'video/*' : '*/*');
      input.addEventListener('change', async () => { const f = input.files && input.files[0]; if (!f) return; await Store.putMedia(id, f, { name: a.name || f.name, source: 'relink' }); toast('Relinked ' + (a.name || 'media')); ids.splice(ids.indexOf(id), 1); m.close(); if (ids.length) relinkDialog(p, ids); else await openProject(p); });
      return h('div', { class: 'mitem' }, (a.name || 'Media') + ' · ' + (a.kind || 'file'), h('label', { class: 'chip' }, 'Choose file', input)); };
    m = modal([h('h3', null, 'Relink media'), h('p', { class: 'mut' }, 'These files are not on this device. Choose the same files to restore them.'), ...ids.map(row), h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Later'))]);
  }
  async function openProject(p, fresh) {
    if (!fresh && p && (await heldElsewhere(p.id))) { toast('This project is open in another tab. Close that tab to edit it here.'); return; }
    const done = busy('Opening…');
    try {
      if (S.eng) { S.eng.pause(); S.eng.pool.forEach((e) => { try { e.el.removeAttribute('src'); } catch (_) { /* ignore */ } }); if (S.eng.ac) { try { S.eng.ac.close(); } catch (_) { /* ignore */ } } }
      root.EdEdit.exitAll(p); S.p = p; if (!p.outro) p.outro = { on: localStorage.getItem('genesis.editor.ending') !== '0', style: 'gold', name: '' }; /* "Add default ending" */ S.sel = null; S.multi = null; S.tool = null; S.hist = new M.History(); S.blobs = {}; S.pps = 70; S.headOff = 0;
      $('#home').hidden = true; $('#studio').classList.add('opening'); $('#studio').hidden = false; S.eng = new Engine($('#cv')); S.eng.onMatte = () => S.eng.refresh(); let missing = 0, unavailableLegacyMusic = 0; const missingIds = [];
      for (const id of Object.keys(p.assets)) {
        const a = p.assets[id], rec = await Store.getMedia(id);
        if (!rec && a.audius && a.audius.providerId) { unavailableLegacyMusic++; continue; }
        if (!rec) { missing++; missingIds.push(id); continue; }
        if (a.kind === 'font') { S.blobs[id] = rec.blob; root.EdText.rememberFont(id, a.name); continue; }
        const url = URL.createObjectURL(rec.blob); S.blobs[id] = rec.blob; const info = { url, kind: a.kind, dur: a.dur, w: a.w, h: a.h };
        if (a.kind === 'image') { info.img = new Image(); info.img.src = url; try { await info.img.decode(); } catch (_) { /* ignore */ } info.anim = root.EdAnim ? await root.EdAnim.load(rec.blob, (rec.meta && rec.meta.name) || a.name) : null; } S.eng.addAsset(id, info);
        if (a.proxy) { const px = await Store.getMedia(id + ':px'); if (px && px.blob) info.purl = URL.createObjectURL(px.blob); } else if (a.kind === 'video') setTimeout(() => makeProxy(id, rec.blob, a), 1500);
      }
      if (p.bg && p.bg.assetId && S.eng.assets[p.bg.assetId] && S.eng.assets[p.bg.assetId].img) S.eng.bgImg = S.eng.assets[p.bg.assetId].img; /* F160 */
      S.eng.onTick = onTick; S.eng.onDrew = onDrew; S.eng.setProject(p); $('#pname').textContent = p.name;
      fitStage(); renderTimeline(); renderTools(); renderSheet(); updTime(); updPlay(); updUndo(); setScroll(0);
      if (missing) { toast(missing + ' media file(s) are missing from this device'); relinkDialog(p, missingIds); }
      if (unavailableLegacyMusic) toast(unavailableLegacyMusic + ' old Audius music reference(s) are not local audio files. Add replacement tracks from the ccMixter library.');
      if (fresh) openTool('media');
    } finally { $('#studio').classList.remove('opening'); done(); }
  }
  async function closeProject() {
    if (root.EdProTools) root.EdProTools.stopShuttle();
    if (S.eng) { S.eng.pause(); updPlay(); } clearTimeout(S.saveT);
    const creatorProjectId = S.p && S.p.creator && S.p.creator.version === 1 ? S.p.id : null;
    if (S.p) { root.EdEdit.exitAll(S.p); try { S.p.thumb = await Store.snapshotImage(S.eng.cv, 160); await Store.putProject(S.p); } catch (_) { /* ignore */ } }
    if (creatorProjectId) { root.location.href = 'studio.html?project=' + encodeURIComponent(creatorProjectId); return; }
    renderHome();
  }


  /* ---------- hand-off from Studio / Library: open a recording as a new project ---------- */
  async function openFromRecording(id, projectId) {
    const st = root.VS && root.VS.storage; if (!st) { toast('Your Genesis library is not available here'); return false; }
    let rec = null; try { rec = await st.getRecording(id); } catch (_) { rec = null; }
    if (!rec) { toast('That recording could not be found on this device'); return false; }
    let blob = rec.blob; if (!blob && rec.url) { try { blob = await (await fetch(rec.url)).blob(); } catch (_) { blob = null; } }
    if (!blob) { toast('That recording could not be loaded'); return false; }
    const meta = rec.meta || {}, name = meta.title || meta.name || meta.environment || 'Recording';
    const ratio = M.RATIOS.some((r) => r.id === meta.aspect) ? meta.aspect : '9:16';
    let p = projectId ? await Store.getProject(projectId) : null;
    if (projectId && !p) { toast('The Studio project could not be found. Your original take is still safe in the Library.'); return false; }
    if (!p) p = M.newProject(name, ratio);
    if (p.creator && p.creator.version === 1) { p.creator.status = 'editing'; p.creator.activeTakeId = id; p.creator.updatedAt = Date.now(); }
    if (!(await Store.getMedia(id))) await Store.putMedia(id, blob, { name, source: 'studio' });
    await Store.putProject(p); await openProject(p);
    const inSequence = (p.tracks || []).some(track => (track.clips || []).some(clip => clip.assetId === id));
    if (!inSequence) { S.tool = null; await importBlobs([{ blob, name, assetId: id }], { at: 0 }); closeTool && closeTool(); }
    else { const clip = (p.tracks || []).flatMap(track => track.clips || []).find(item => item.assetId === id); if (clip) { S.sel = clip.id; renderTimeline(); renderTools(); } }
    return true;
  }
  async function openById(id) { const p = await Store.getProject(id); if (!p) { toast('That project is not on this device'); return false; } await openProject(p); return true; }

  /* ---------- keyboard + boot ---------- */
  function onKey(e) {
    if (!S.p || $('#studio').hidden || document.querySelector('.modal')) return; /* a dialog is open: keys belong to it, not to the clip behind it */ const tg = e.target; if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.tagName === 'SELECT')) return;
    if (e.key === 'Escape') { if (S.multi) { S.multi = null; renderTimeline(); renderTools(); } return; }
    if (root.Ed121UI) root.Ed121UI.onKey(e); /* B12: every shortcut goes through one remappable table (js/ed/s121-logic.js DEFAULT_KEYS) */
  }
  /* what the shortcuts and the command palette call */
  const kit = {
    ROOT, actions, clipboard, togglePlay, undo, redo, copyClip, pasteClip, addMarker: () => addMarker(), zoomFit, zoomBy: (k) => setZoom(S.pps * k),
    pause: () => { S.eng.pause(); updPlay(); }, play: () => { if (!S.eng.playing) togglePlay(); },
    step: (d) => { S.eng.pause(); updPlay(); const t = clamp(S.eng.t + d, 0, S.eng.dur); S.eng.t = t; setScroll(t); updTime(); throttleSeek(t); },
    splitSelected: () => { const f = selClip(); if (!f) return; if (f.tr.locked) { toast('Track is locked'); return; } const r = edit(() => splitOne(f.c, S.eng.t)); if (!r) toast('Move the playhead inside the clip'); else if (root.GenesisHaptics) root.GenesisHaptics.medium(); },
    deleteSelected: () => { if (S.multi) { multiDelete(); return; } const f = selClip(); if (f && f.tr.locked) toast('Track is locked'); else if (f) edit(() => { removeIds([f.c.id]); S.sel = null; }); },
    multiDelete, toggleTrack, removeIds, splitOne
  };
  function addMarker() {
    edit(() => { const t = Math.round(S.eng.t * 100) / 100, i = (S.p.markers || []).findIndex((m) => Math.abs(m - t) < 0.15); if (i >= 0) S.p.markers.splice(i, 1); else S.p.markers = (S.p.markers || []).concat([t]).sort((a, b) => a - b); });
  }
  function boot() {
    $('#btnFull').innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>';
    $('#btnFull').onclick = () => { if (document.fullscreenElement) document.exitFullscreen(); else if ($('#stage').requestFullscreen) $('#stage').requestFullscreen().catch(() => toast('Full screen is not available here')); else toast('Full screen is not available here'); };
    $('#btnPlay').onclick = togglePlay; $('#btnUndo').onclick = undo; $('#btnRedo').onclick = redo; $('#btnMark').onclick = addMarker;
    $('#btnSnap').onclick = () => { S.snapOff = !S.snapOff; const b = $('#btnSnap'); b.classList.toggle('on', !S.snapOff); b.setAttribute('aria-pressed', String(!S.snapOff)); b.setAttribute('aria-label', S.snapOff ? 'Snapping off' : 'Snapping on'); toast(S.snapOff ? 'Snapping off' : 'Snapping on'); };
    $('#btnFit').onclick = zoomFit; $('#btnZoomIn').onclick = () => setZoom(S.pps * 1.35); $('#btnZoomOut').onclick = () => setZoom(S.pps / 1.35);
    $('#btnClose').onclick = closeProject; $('#btnAdd').onclick = () => openTool('media');
    $('#btnExport').onclick = () => { S.eng.pause(); updPlay(); if (root.EdEdit.exitAll(S.p)) { S.sel = null; S.multi = null; changed(); } EdUI.openExport(); }; $('#sheetClose').onclick = closeTool;
    $('#pname').onclick = async () => { const n = await askText('Project name', S.p.name); if (n) { S.p.name = n; $('#pname').textContent = n; queueSave(); } };
    $('#btnNew').onclick = newProjectDialog; initTimeline(); initStage();
    root.addEventListener('keydown', onKey); root.addEventListener('resize', () => { if (S.p && !$('#studio').hidden) { fitStage(); renderTimeline(); setScroll(S.eng.t); } });
    if (root.ResizeObserver) new ResizeObserver(() => { if (S.p && !$('#studio').hidden) fitStage(); }).observe($('#stage'));
    root.addEventListener('pagehide', () => { if (S.p) Store.putProject(S.p); });
    const hush = () => { if (S.eng && root.document.hidden) S.eng.silence(); };
    root.document.addEventListener('visibilitychange', hush); root.addEventListener('pagehide', () => { if (S.eng) S.eng.silence(); });
    /* boot() runs before the later modules (home list, phone layout, tools) have loaded: wait for all of them, then show the screen once. */
    let rid = null, pid = null, tool = null;
    try { const q = new URLSearchParams(location.search); rid = q.get('rec'); pid = q.get('project'); tool = q.get('tool'); if (rid || pid) history.replaceState(null, '', location.pathname); } catch (_) { /* ignore */ }
    const shown = () => root.document.documentElement.classList.remove('ed-boot');
    const start = async () => {
      try {
        if (rid) await openFromRecording(rid, pid);
        else if (!(pid && await openById(pid))) await renderHome();
        else if (tool === 'captions' && PANELS[tool]) openTool(tool);   // "your speech model is ready" comes back here
      }
      finally { shown(); }
    };
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start); else start();
  }

  /* F037 drag and drop files from the desktop: into the open project, or onto the home screen as a new project */
  function initDrop() {
    const hasFiles = (e) => Array.from((e.dataTransfer && e.dataTransfer.types) || []).includes('Files');
    window.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
    window.addEventListener('drop', async (e) => {
      if (!hasFiles(e)) return; e.preventDefault();
      const files = Array.from(e.dataTransfer.files || []).filter((f) => /^(video|image|audio)\//.test(f.type));
      if (!files.length) { toast('Drop a video, photo or audio file'); return; }
      const items = files.map((f) => ({ blob: f, name: f.name }));
      if (!$('#studio').hidden && S.p) { await importBlobs(items, { at: S.eng ? S.eng.t : 0 }); return; }
      const p = M.newProject(files[0].name.replace(/\.[^.]+$/, '') || 'Untitled', '9:16'); await Store.putProject(p); await openProject(p, true); await importBlobs(items, { at: 0 });
    });
  }
  initDrop();

  root.EdUI = { hooks: HOOKS, kit, seekTo, S, M, Store, $, h, I, ic, PANELS, toast, modal, askText, confirmBox, busy, edit, live, liveStruct, beginLive, endLive, changed, renderSheet, renderTimeline, renderTools, openTool, closeTool, selClip, selectClip, importBlobs, openFromRecording, openProject, renderHome, updUndo, fitStage, panelTick, queueSave, updPlay, boot, openExport: null };
})(window);
