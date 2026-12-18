/* Genesis Editor: "Room" (W4). A take that kept its clean camera copy opens as ROOM (still, main track) + PERSON (clean camera, cutout on,
   overlay track), and the Room sheet swaps the room. Loaded after js/ed/ui.js and BEFORE js/ed/panels.js (panels.js calls EdUI.boot() last).
   It uses only EdUI's public surface, so ui.js and panels.js stay untouched. */
(function (root) {
  'use strict';
  const U = root.EdUI; if (!U || !root.GenesisSceneRecipe || !root.EdRooms) return;
  const S = U.S, M = U.M, Store = U.Store, h = U.h, SR = root.GenesisSceneRecipe, R = root.EdRooms;

  const personClip = () => { let c = null; ((S.p && S.p.tracks) || []).forEach((t) => (t.clips || []).forEach((x) => { if (x.person) c = x; })); return c; };
  const hasRoom = () => !!(S.p && SR.currentEnvironment(S.p));

  /* Make a blob usable by the engine and the project without adding a clip. A clean camera already in the shared store is not copied again. */
  async function registerAsset(blob, name, assetId) {
    const info = await Store.probe(blob, name), id = assetId || M.uid('a');
    if (!(await Store.getMedia(id))) await Store.putMedia(id, blob, { name }); S.blobs[id] = blob;
    S.eng.addAsset(id, { url: info.url, kind: info.kind, img: info.img, anim: null, dur: info.dur, w: info.w, h: info.h });
    S.p.assets[id] = { id, kind: info.kind, name: name || 'Clip', dur: info.dur, w: info.w, h: info.h };
    return id;
  }

  /* Cut the person out of the clean camera so the room shows behind them. Errors are shown, never swapped for another engine. */
  async function cutoutPerson(onProgress) {
    const c = personClip(), C = root.EdCutout; if (!c || !C) return false; if (C.get(c.assetId)) return true;
    const a = S.eng.assets[c.assetId]; if (!a || !a.url) { U.toast('Media is not ready yet'); return false; }
    try {
      await C.run({ assetId: c.assetId, url: a.url, from: Math.max(0, c.in - 0.1), to: c.in + c.dur * c.speed + 0.1, onProgress: (p) => { if (onProgress) onProgress(p); } });
      c.cutout = { on: true }; U.changed(); U.toast('Cutout ready'); return true;
    } catch (e) { U.toast(e && e.cancelled ? e.message : 'Cutout failed: ' + (e && e.message || e)); return false; }
  }

  /* Titles that were on screen while recording become ordinary, editable text clips (the clean camera has none burned in). */
  const CUE_LOOK = {
    lt: { y: 0.34, t: { size: 20, color: '#111111', bg: '#D6AD70', bgOp: 1, align: 'left' } },
    banner: { y: 0.4, t: { size: 18, color: '#ffffff', bg: '#B3261E', bgOp: 1 } },
    card: { y: 0, t: { size: 30, color: '#ffffff', bg: '#000000', bgOp: 0.75 } },
  };
  function addCues(cues, dur) {
    (Array.isArray(cues) ? cues : []).forEach((q) => {
      const look = q && CUE_LOOK[q.type], from = Math.max(0, Number(q && q.from) || 0), to = Math.min(dur, Number(q && q.to) || 0);
      if (!look || !q.str || to - from < 0.3) return;
      const c = M.textClip(from, String(q.str).slice(0, 220), Object.assign({}, look.t)); c.dur = to - from; c.tf.y = look.y; c.aIn = 'fade'; c.aOut = 'fade';
      M.addClip(S.p, c);
    });
  }

  /* Returns true when the take was opened as room + person; false means "open it the normal way". */
  async function openTake(id) {
    const st = root.VS && root.VS.storage; if (!st) return false;
    let rec = null; try { rec = await st.getRecording(id); } catch (_) { return false; }
    const meta = rec && rec.meta; if (!SR.canChangeRoom(meta)) return false;
    try {
      const clean = await st.getRecording(meta.cleanId); let cb = clean && clean.blob; if (!cb && clean && clean.url) cb = await (await fetch(clean.url)).blob();
      if (!cb) return false;
      const roomBlob = await R.blobOf(meta.scene.environmentId), name = meta.title || meta.name || meta.environment || 'Recording';
      const ratio = M.RATIOS.some((r) => r.id === meta.aspect) ? meta.aspect : '9:16';
      const p = M.newProject(name, ratio); await Store.putProject(p); await U.openProject(p);
      const done = U.busy('Opening your take…');
      try {
        const cleanAssetId = await registerAsset(cb, name + ' (clean camera)', meta.cleanId), roomAssetId = await registerAsset(roomBlob, 'Room', M.uid('a'));
        const dur = (S.p.assets[cleanAssetId] && S.p.assets[cleanAssetId].dur) || 3;
        S.tool = null; SR.applyTake(S.p, M, { recipe: meta.scene, roomAssetId, cleanAssetId, dur }); addCues(meta.cues, dur); S.sel = null; U.changed(); U.fitStage();
      } finally { done(); }
      U.toast('Opened with the clean camera. Preparing the cutout, then tap Room to change the room'); sync(); cutoutPerson(); return true;
    } catch (e) { U.toast('Could not open the clean camera, opening the finished take instead'); return false; }
  }

  /* ---- the Room sheet ---- */
  U.PANELS.room = {
    title: 'Room',
    build(body) {
      const grid = h('div', { class: 'grid media' }), msg = h('p', { class: 'muted' }, 'Your clean camera stays as recorded. Only the room changes, and Undo brings the old one back.');
      body.append(msg);
      const pc = personClip(), C = root.EdCutout;
      if (pc && C && !C.get(pc.assetId)) {
        const bar = h('i'), prog = h('div', { class: 'prog', hidden: true }, bar), st = h('p', { class: 'mut' }, 'The person is not cut out yet, so the room only shows after this step. It takes about as long as the clip.');
        const go = h('button', { class: 'btn key', onclick: async () => { go.disabled = true; prog.hidden = false; const ok = await cutoutPerson((p) => { bar.style.width = Math.round(p * 100) + '%'; st.textContent = 'Cutting out… ' + Math.round(p * 100) + '%'; }); if (ok) U.renderSheet(); else { go.disabled = false; st.textContent = 'Cutout did not finish. You can try again.'; } } }, 'Cut out the person');
        body.append(go, prog, st);
      }
      body.append(grid);
      const draw = () => { grid.innerHTML = ''; R.list().forEach((r) => {
        const on = r.id === SR.currentEnvironment(S.p);
        grid.append(h('button', { class: 'tile roomtile' + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-label': r.name + (on ? ', current room' : ''), onclick: () => choose(r) },
          h('img', { src: r.image, alt: '', loading: 'lazy' }), h('span', null, r.name))); }); };
      async function choose(r) {
        if (r.id === SR.currentEnvironment(S.p)) return;
        const done = U.busy('Changing the room…');
        try {
          const blob = await R.blobOf(r.id), id = await registerAsset(blob, r.name, M.uid('a'));
          U.edit(() => { SR.changeRoom(S.p, r.id, id); }); U.toast('Room changed to ' + r.name + '. Undo brings the old one back'); draw();
        } catch (e) { U.toast(e && e.message ? e.message : 'Could not change the room'); } finally { done(); }
      }
      R.load().then(draw); draw();
    }
  };

  /* ---- a "Room" button next to Export, shown only while the open project has a changeable room ---- */
  let btn = null;
  function sync() {
    const ex = root.document.getElementById('btnExport'); if (!ex) return;
    if (!btn) { btn = h('button', { id: 'btnRoom', class: 'btn sm', 'aria-label': 'Change the room behind you', hidden: true, onclick: () => U.openTool('room') }, 'Room'); ex.parentNode.insertBefore(btn, ex); }
    btn.hidden = !hasRoom();
  }
  setInterval(sync, 800);

  /* ---- ?rec=<take>: try the room layout first, fall back to the normal hand-off ---- */
  const bootOrig = U.boot;
  U.boot = function () {
    let rid = null;
    try { const q = new URLSearchParams(root.location.search); rid = q.get('rec'); if (rid) { q.delete('rec'); root.history.replaceState(null, '', root.location.pathname + (q.toString() ? '?' + q.toString() : '')); } } catch (_) { rid = null; }
    bootOrig.apply(this, arguments);
    if (rid) openTake(rid).then((ok) => { if (!ok) U.openFromRecording(rid); });
  };
  const style = root.document.createElement('style'); style.textContent = '.tile.roomtile{font-size:12px}.tile.roomtile img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px}'; root.document.head.appendChild(style);
  root.EdRoom = { openTake, cutoutPerson, personClip, hasRoom, registerAsset };
})(window);
