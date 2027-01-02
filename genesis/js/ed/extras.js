/* Genesis Editor Pro: Phase B extras UI. Version history + templates, colour LUTs (Filters panel), Whisper captions, export hooks. */
(function (root) {
  'use strict';
  const U = root.EdUI, S = U.S, M = U.M, Store = U.Store, h = U.h, I = U.I, PANELS = U.PANELS, edit = U.edit, toast = U.toast, UI = U.ui;
  const V = root.EdVersions, G = root.EdGpu, C = root.EdCaptions, $ = U.$;

  /* =========================================================
     Version history
     ========================================================= */
  async function saveVersion(label, auto) {
    if (!S.p || !V) return null;
    try {
      const list = await Store.listVersions(S.p.id), v = V.make(S.p, label, auto); try { v.thumb = root.Ed42UI && root.Ed42UI.thumb(); } catch (_) { /* the version is still saved without a picture */ }
      if (auto && V.isDuplicate(list, v.snap)) return null;
      await Store.putVersion(v); const keep = new Set(V.prune(list.concat([v])).map((x) => x.id)); for (const o of list) if (!keep.has(o.id)) await Store.delVersion(o.id);
      return v;
    } catch (_) { return null; }
  }
  let tracked = null, lastAuto = 0;
  function watch() {
    if (!S.p || $('#studio').hidden) return;
    if (!tracked || tracked !== S.p.id) { tracked = S.p.id; lastAuto = Date.now(); saveVersion('When opened', true); return; }
    if (Date.now() - lastAuto > 5 * 60 * 1000 && S.p.updated > lastAuto) { lastAuto = Date.now(); saveVersion('Auto-save', true); }
  }
  setInterval(watch, 20000);
  U.beforeExport = () => { saveVersion('Before export', true); };
  const closeBtn = $('#btnClose'); if (closeBtn) closeBtn.addEventListener('click', () => { saveVersion('When closed', true); tracked = null; }, true);

  async function openHistory() {
    if (!S.p) return; S.eng.pause(); U.updPlay();
    const list = await Store.listVersions(S.p.id), box = h('div', { class: 'vlist' }), bar = h('div', { class: 'chips', 'data-ctl': 'branches' }); let m, pick = null;
    const drawBar = () => {
      bar.textContent = ''; const bs = V.branches(list), cur = S.p.branch || 'main'; if (bs.length < 2 && cur === 'main') return;
      bs.forEach((b) => bar.append(h('button', { class: 'chip' + (b.name === cur ? ' on' : ''), 'data-branch': b.name, onclick: async () => {
        if (b.name === cur) return; await saveVersion('Before switching to ' + b.name, true); let r = null; edit(() => { r = V.switchTo(S.p, list, b.name); }); S.sel = null; m.close(); toast('Now on “' + b.name + '”. Undo goes back.');
      } }, b.name + ' (' + b.versions.length + ')')));
    };
    const draw = (items) => {
      box.innerHTML = '';
      if (!items.length) { box.append(h('p', { class: 'mut' }, 'No versions yet. They are saved automatically while you edit, and before every export.')); return; }
      items.forEach((v) => {
        box.append(h('div', { class: 'vrow', 'data-vid': v.id }, h('div', { class: 'vmeta' }, h('b', null, v.label || (v.auto ? 'Auto-save' : 'Saved version')), h('small', null, V.ago(v.t) + ' · ' + M.fmt(v.dur) + ' · ' + v.n + ' clips')),
          h('button', { class: 'chip', 'data-act': 'restore', onclick: async () => {
            const cur = await Store.listVersions(S.p.id); if (!V.isDuplicate(cur, M.snap(S.p))) await saveVersion('Before restore', true);
            let r = { missing: [] }; edit(() => { r = V.restore(S.p, v); }); S.sel = null; m.close();
            toast(r.missing.length ? 'Restored, but ' + r.missing.length + ' clip(s) use media that is no longer in this project' : 'Restored “' + (v.label || V.ago(v.t)) + '”. Undo brings back what you had.');
          } }, 'Restore'),
          v.thumb ? h('img', { src: v.thumb, alt: '', class: 'vthumb', style: 'width:44px;height:auto;border-radius:4px;margin-right:6px' }) : '',
          h('button', { class: 'chip' + (pick && pick.id === v.id ? ' on' : ''), 'data-act': 'compare', onclick: () => { if (!pick) { pick = v; toast('Now tap Compare on a second version'); draw(items); return; } if (pick.id === v.id) { pick = null; draw(items); return; } const a = pick, b = v; pick = null; m.close(); root.Ed42UI.openCompare(a.t <= b.t ? a : b, a.t <= b.t ? b : a); } }, 'Compare'),
          h('button', { class: 'chip', 'data-act': 'branch', onclick: async () => { const n = await U.askText('Name the new branch', 'Alternate cut'); if (!n) return; const cur = await Store.listVersions(S.p.id); if (!V.isDuplicate(cur, M.snap(S.p))) await saveVersion('Before branching', true); let r = null; edit(() => { r = V.startBranch(S.p, v, n, cur); }); S.sel = null; m.close(); toast('Branch “' + r.branch + '” started from “' + (v.label || V.ago(v.t)) + '”. Save versions to keep each branch.'); } }, 'Branch'),
          h('button', { class: 'chip', 'aria-label': 'Delete version', onclick: async () => { await Store.delVersion(v.id); const n = items.filter((x) => x.id !== v.id); items = n; draw(n); } }, I('trash', 16))));
      });
    };
    draw(list); drawBar();
    m = U.modal([h('h3', null, 'Versions'), bar, h('div', { class: 'chips' },
      h('button', { class: 'btn key sm', 'data-act': 'save-version', onclick: async () => { const n = await U.askText('Name this version', 'Version ' + (list.length + 1)); if (!n) return; await saveVersion(n, false); m.close(); toast('Version saved'); } }, 'Save version'),
      h('button', { class: 'btn sm', 'data-act': 'save-template', onclick: async () => {
        const n = await U.askText('Template name', S.p.name); if (!n) return; const t = V.toTemplate(S.p, n);
        if (!t.slots.length && !t.layers.length) { toast('Add some clips or text first'); return; }
        await Store.putTemplate(t); m.close(); toast('Template saved' + (t.skipped ? ' (' + t.skipped + ' overlay or audio clip(s) are not included)' : ''));
      } }, 'Save as template')), box, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Done'))]);
  }
  const histBtn = $('#btnHist'); if (histBtn) histBtn.onclick = openHistory;

  /* =========================================================
     Templates (home screen)
     ========================================================= */
  async function openTemplates() {
    const mine = await Store.listTemplates().catch(() => []), all = V.BUILTIN.concat(mine), grid = h('div', { class: 'tgrid' }); let m;
    const card = (t) => h('div', { class: 'tplcard', 'data-tpl': t.name }, h('button', { class: 'tplmain', onclick: async () => {
      const name = await U.askText('Project name', t.name); if (!name) return; const p = V.fromTemplate(t, name); await Store.putProject(p); m.close(); await U.openProject(p, true);
      S.mediaTab = 'dev'; U.renderSheet(); toast('Add ' + t.slots.length + ' clip' + (t.slots.length === 1 ? '' : 's') + ' to fill this template');
    } }, h('b', null, t.name), h('small', null, t.ratio + ' · ' + t.slots.length + ' clip' + (t.slots.length === 1 ? '' : 's') + ' · ' + t.layers.length + ' text/effects')),
    t.builtin === false || !String(t.id).startsWith('b-') ? h('button', { class: 'chip', 'aria-label': 'Delete template', onclick: async () => { await Store.delTemplate(t.id); m.close(); openTemplates(); } }, I('trash', 16)) : '');
    all.forEach((t) => grid.append(card(t)));
    m = U.modal([h('h3', null, 'Templates'), h('p', { class: 'mut' }, 'Start with a finished look, then add your own clips. Your own templates come from Versions, “Save as template”.'), grid, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'))]);
  }
  const tplBtn = $('#btnTpl'); if (tplBtn) tplBtn.onclick = openTemplates;

  /* clips added through the media panel fill the waiting template slots */
  const origImport = U.importBlobs;
  U.importBlobs = async function (items, opt) {
    const before = new Set(M.mainTrack(S.p).clips.map((c) => c.id)), r = await origImport.call(U, items, opt);
    try {
      if (V && V.slotsLeft(S.p) && !(opt && opt.overlay)) {
        const ids = M.mainTrack(S.p).clips.filter((c) => !before.has(c.id)).map((c) => c.id);
        if (ids.length) { let n = 0; edit(() => { n = V.fillSlots(S.p, ids); }); if (n) toast('Template applied to ' + n + ' clip' + (n === 1 ? '' : 's') + (V.slotsLeft(S.p) ? '. ' + V.slotsLeft(S.p) + ' more to fill.' : '.')); }
      }
    } catch (_) { /* template fill is best effort */ }
    return r;
  };

  /* =========================================================
     Colour LUTs (inside Filters)
     ========================================================= */
  const origFilters = PANELS.filters.build;
  PANELS.filters.build = function (body) {
    origFilters.call(this, body); if (!G) return;
    const tg = UI.mediaTargets(); if (!tg.length) return; const cur = tg[0].lut && tg[0].lut.id;
    body.append(UI.sect('Colour looks (LUT)'));
    const cv = document.createElement('canvas'), W = 84; cv.width = W; cv.height = Math.round(W * S.eng.h / S.eng.w); cv.getContext('2d').drawImage(S.eng.cv, 0, 0, cv.width, cv.height);
    const base = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
    const thumb = (lut) => { const t = document.createElement('canvas'); t.width = cv.width; t.height = cv.height; const x = t.getContext('2d'), im = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height); if (lut) G.applyCPU(im.data, lut, 1); x.putImageData(im, 0, 0); return t.toDataURL('image/jpeg', 0.6); };
    const tile = (id, name, lut) => h('button', { class: 'tile ft' + ((cur || '') === (id || '') ? ' on' : ''), 'data-lut': id || 'none', onclick: () => edit(() => tg.forEach((c) => { if (id) c.lut = { id, k: c.lut && c.lut.k != null ? c.lut.k : 100 }; else delete c.lut; })) },
      h('div', { class: 'fthumb', style: 'background-image:url(' + thumb(lut) + ')' }), h('span', null, name));
    const grid = h('div', { class: 'grid fl' }, tile('', 'None', null));
    G.LOOKS.forEach((l) => grid.append(tile('b:' + l.id, l.n, G.builtin(l.id))));
    Object.keys(S.p.luts || {}).forEach((id) => { try { grid.append(tile(id, S.p.luts[id].name, G.unpack(S.p.luts[id]))); } catch (_) { /* skip a damaged LUT */ } });
    body.append(grid, UI.slider('Look strength', 0, 100, 1, () => (tg[0].lut ? tg[0].lut.k : 100), (v) => tg.forEach((c) => { if (c.lut) c.lut.k = v; }), (v) => Math.round(v) + '%'),
      h('div', { class: 'chips' }, h('button', { class: 'chip', 'data-act': 'import-cube', onclick: () => UI.pick('.cube,text/plain', false, async (fl) => {
        try {
          const l = G.parseCube(await fl[0].text()); if (fl[0].name && l.name === 'Imported look') l.name = fl[0].name.replace(/\.cube$/i, '').slice(0, 24);
          const id = 'u:' + M.uid('lut'); edit(() => { S.p.luts = S.p.luts || {}; S.p.luts[id] = G.pack(l); tg.forEach((c) => { c.lut = { id, k: 100 }; }); }); toast('“' + l.name + '” applied');
        } catch (e) { toast(e.message || 'That LUT could not be read'); }
      }) }, 'Import .cube'), h('span', { class: 'mut small' }, G.available() ? 'Graded on the GPU' : 'Graded on the CPU (WebGL not available)')));
  };

  /* =========================================================
     Auto captions (Whisper, on this device)
     ========================================================= */
  const cap = S.cap = { model: 'tiny', lang: 'auto', style: 'classic', replace: true, busy: false };
  try { const l = localStorage.getItem('gx-cap-lang'); if (C.LANGS.some((x) => x[0] === l)) cap.lang = l; } catch (_) { /* private mode */ }
  function captionTargets() {
    const f = U.selClip(); if (f && (f.c.type === 'video' || f.c.type === 'audio')) return [f.c];
    const out = []; S.p.tracks.forEach((t) => { if (t.hidden || t.kind === 'text' || t.kind === 'fx') return; t.clips.forEach((c) => { if ((c.type === 'video' || c.type === 'audio') && !c.muted) out.push(c); }); });
    return out.sort((a, b) => a.start - b.start);
  }
  PANELS.captions = {
    title: 'Auto captions', keep: true,
    build(body) {
      const tg = captionTargets(), has = S.p.tracks.some((t) => t.clips.some((c) => c.cap));
      body.append(h('p', { class: 'mut' }, tg.length ? (U.selClip() ? 'Captions for this clip.' : 'Nothing selected: captions for all ' + tg.length + ' clip' + (tg.length === 1 ? '' : 's') + ' with sound.') : 'Add a video or audio clip first.'));
      body.append(UI.sect('Speech model'), UI.chips(C.MODELS.map((m) => [m[0], m[1]]), cap.model, (v) => { cap.model = v; U.renderSheet(); }),
        UI.sect('Language'), UI.chips(C.LANGS, cap.lang, (v) => { cap.lang = v; try { localStorage.setItem('gx-cap-lang', v); } catch (_) { /* ignore */ } U.renderSheet(); }),
        UI.sect('Look'), h('div', { class: 'grid tx' }, C.STYLES.map((st) => h('button', { class: 'tile tp' + (cap.style === st.id ? ' on' : ''), 'data-style': st.id, onclick: () => { cap.style = st.id; U.renderSheet(); } },
          h('b', { style: 'color:' + (st.t.color || '#fff') + ';' + (st.t.bg ? 'background:' + st.t.bg + ';padding:2px 8px;border-radius:6px;' : '') + (st.t.stroke ? '-webkit-text-stroke:1px ' + st.t.stroke + ';' : '') }, 'Aa'), h('span', null, st.n)))),
        h('div', { class: 'chips' }, h('button', { class: 'chip' + (cap.replace ? ' on' : ''), onclick: () => { cap.replace = !cap.replace; U.renderSheet(); } }, 'Replace earlier captions')));
      const prog = h('div', { class: 'prog', hidden: true }, h('i')), msg = h('p', { class: 'mut', 'aria-live': 'polite' });
      const go = h('button', { class: 'btn key big', 'data-act': 'run-captions', disabled: cap.busy || !tg.length, onclick: () => run(tg, go, prog, msg) }, I('caption', 20), cap.busy ? 'Working…' : 'Create captions');
      const heard = tg.filter((c) => root.EdTranscript.forClip(S.p, c).length);
      if (heard.length) body.append(h('button', { class: 'btn big', 'data-act': 'transcript', onclick: () => transcript(heard[0]) }, 'Edit by words'));
      /* the speech model's own card: size before, progress, Pause and Continue while it comes, "saved" after */
      if (root.GenesisDownloads && !C.hasOwnTranscriber()) body.append(root.GenesisDownloads.card('captions-' + cap.model, { then: captionsLater() }));
      body.append(go, prog, msg, h('p', { class: 'mut small' }, 'Runs on this device. The speech model downloads once and stays on this phone. You can leave this screen while it comes. Captions are normal text clips, so you can edit, move or restyle them.'));
      if (cap.note) msg.textContent = cap.note;
      if (has) {
        const O = root.EdCaptionOps, save = (name, text) => { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/plain' })), download: name }); document.body.append(a); a.click(); a.remove(); };
        body.append(UI.sect('Edit captions'), h('div', { class: 'chips' },
          h('button', { class: 'chip', 'data-act': 'cap-list', onclick: () => editor() }, 'Caption list'),
          h('button', { class: 'chip', onclick: async () => { const a = await U.askText('Find', ''); if (!a) return; const b = await U.askText('Replace with', a); if (b == null) return; let n = 0; edit(() => { n = O.replaceAll(S.p, a, b); }); toast(n + ' replaced'); } }, 'Find and replace'),
          h('button', { class: 'chip', onclick: () => save((S.p.name || 'captions') + '.vtt', O.toVTT(S.p)) }, 'Export .vtt')),
          UI.sect('Position all'), h('div', { class: 'chips' }, [['Top', -0.34], ['Middle', 0], ['Bottom', 0.34]].map(([n, y]) => h('button', { class: 'chip', onclick: () => edit(() => { O.positionAll(S.p, y); }) }, n))));
      }
      if (has) body.append(UI.sect('Restyle existing captions'), h('div', { class: 'chips' }, C.STYLES.map((st) => h('button', { class: 'chip', onclick: () => { edit(() => { S.p.tracks.forEach((t) => t.clips.forEach((c) => { if (c.cap) C.applyStyle(c, st); })); }); toast('Captions restyled'); } }, st.n))));
    }
  };
  /* where "your speech model is ready" leads when the person has gone somewhere else meanwhile */
  const captionsLater = () => ({ label: 'Make captions', project: S.p.id, tool: 'captions', url: 'editor-pro.html?project=' + encodeURIComponent(S.p.id) + '&tool=captions' });
  async function run(tg, btn, prog, msg) {
    if (cap.busy || !tg.length) return; cap.busy = true; cap.note = ''; btn.disabled = true; btn.lastChild.textContent = 'Working…'; prog.hidden = false; const bar = prog.firstChild; let added = 0, lines = 0, used = null, segOnly = false; const fresh = [];
    const project = S.p.id, say = (text) => { msg.textContent = text; };
    try {
      const D = root.GenesisDownloads, pack = 'captions-' + cap.model;
      if (D && !C.hasOwnTranscriber() && !(await D.has(pack))) {
        prog.hidden = true; say('The captions are made by themselves as soon as the speech model is here.');
        if (root.Ed121UI && !(await root.Ed121UI.allow(pack))) { say('Download not started. Nothing was fetched.'); return; }
        if (root.EdNet) await root.EdNet.gate('The caption model', 'about ' + Math.round((await D.left(pack, true)) / 1e6) + ' MB');
        /* keep: a dropped connection does not end this, the card's Continue button does */
        await D.ensure(pack, { keep: true, then: captionsLater(), here: () => !!S.p && S.p.id === project });
        if (!S.p || S.p.id !== project) return;   // another project is open now: nothing is added to it
        const still = new Set(tg.map((c) => c.id)); tg = captionTargets().filter((c) => still.has(c.id));
        prog.hidden = false; say('');
        if (!tg.length) return;
      }
      for (let i = 0; i < tg.length; i++) {
        const c = tg[i], blob = S.blobs[c.assetId]; if (!blob) continue; const label = tg.length > 1 ? 'Clip ' + (i + 1) + ' of ' + tg.length + ': ' : '';
        msg.textContent = label + 'preparing the sound'; bar.style.width = (i / tg.length * 100) + '%';
        let r; try {
          r = await C.captionClip(c, blob, { model: cap.model, lang: cap.lang, style: cap.style, onProgress: (p) => { msg.textContent = label + p.text + (p.stage === 'download' && !p.line ? ' ' + Math.round(p.pct * 100) + '%' : ''); bar.style.width = ((i + (p.stage === 'download' ? 0.05 + p.pct * 0.55 : p.stage === 'listen' ? 0.7 : 0.02)) / tg.length * 100) + '%'; } });
        } catch (e) { if (/decode|EncodingError|audio/i.test(String(e && e.message)) ) { msg.textContent = label + 'no sound found in this clip'; continue; } throw e; }
        fresh.push({ clip: c, clips: r.clips, words: r.list }); added += r.clips.length; lines += r.lines; used = r.device; segOnly = segOnly || r.segmentsOnly;
      }
      if (!added) { msg.textContent = 'No speech was found.'; }
      else {
        edit(() => {
          const ids = new Set(fresh.map((f) => f.clip.id));
          if (cap.replace) S.p.tracks.forEach((t) => { t.clips = t.clips.filter((x) => !(x.cap && ids.has(x.cap))); });
          fresh.forEach((f) => { root.EdTranscript.save(S.p, f.clip, f.words); f.clips.forEach((c) => M.addClip(S.p, c)); });
        });
        msg.textContent = added + ' caption' + (added === 1 ? '' : 's') + ' added' + (used ? ' (' + used + ')' : '') + (segOnly ? '. This model gave phrase timing, so words are spread evenly.' : '.'); bar.style.width = '100%';
        toast(added + ' captions added');
      }
    } catch (e) {
      const why = (e && e.message ? e.message : String(e)).replace(/\.$/, '');
      msg.textContent = /cancelled|^Stopped/.test(why) ? why + '.' : 'Captions failed: ' + why + '. Check your connection for the first download and try again.';
    }
    finally {
      cap.busy = false; btn.disabled = false; btn.lastChild.textContent = 'Create captions';
      /* the panel may have been closed and opened again during a long download: draw it fresh, keeping what was said */
      if (!btn.isConnected && S.tool === 'captions' && S.p && S.p.id === project) { cap.note = msg.textContent; U.renderSheet(); cap.note = ''; }
    }
  }
  function editor() {
    const O = root.EdCaptionOps; let m;
    const act = (fn) => { m.close(); edit(fn); editor(); };
    const rows = O.list(S.p).map(({ c }) => h('div', { class: 'chips' },
      h('input', { type: 'text', value: c.text.str, 'aria-label': 'Caption at ' + c.start.toFixed(1) + ' seconds', style: 'flex:1 1 100%;min-height:44px', onchange: (e) => edit(() => { O.setText(S.p, c.id, e.target.value); }) }),
      h('span', { class: 'mut small' }, c.start.toFixed(1) + 's'),
      h('button', { class: 'chip', onclick: () => act(() => { O.split(S.p, c.id); }) }, 'Split'),
      h('button', { class: 'chip', onclick: () => act(() => { O.merge(S.p, c.id); }) }, 'Merge next'),
      h('button', { class: 'chip', onclick: () => act(() => { O.remove(S.p, c.id); }) }, 'Delete')));
    m = U.modal([h('h3', null, 'Captions'), h('div', { style: 'max-height:55vh;overflow:auto' }, rows), h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Done'))]);
  }
  /* Transcript: tap words, then cut them out of the video or fix their spelling. */
  function transcript(clip) {
    const T = root.EdTranscript, words = T.forClip(S.p, clip), picked = new Set(), can = T.canCut(S.p, clip.id);
    const style = () => cap.style;
    const cutBtn = h('button', { class: 'btn key', 'data-act': 'cut-words', disabled: true }, 'Cut from video');
    const fixBtn = h('button', { class: 'btn', 'data-act': 'fix-word', disabled: true }, 'Fix word');
    const list = h('div', { class: 'words', role: 'group', 'aria-label': 'Transcript' }, words.map((w) => h('button', { class: 'word' + (w.conf != null && w.conf < 0.5 ? ' low' : ''), title: w.conf != null && w.conf < 0.5 ? 'Check this word' : null, 'aria-pressed': 'false', 'data-i': w.i, onclick: (e) => {
      const b = e.currentTarget; if (picked.has(w.i)) picked.delete(w.i); else picked.add(w.i); b.setAttribute('aria-pressed', String(picked.has(w.i)));
      cutBtn.disabled = !can || !picked.size; fixBtn.disabled = picked.size !== 1; } }, w.text)));
    const m = U.modal([h('h3', null, 'Edit by words'), h('p', { class: 'mut' }, can ? 'Tap the words to remove. Undo brings them back.' : 'You can fix spelling here. Cutting needs a normal-speed clip on the main track.'), list,
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'), fixBtn, cutBtn)]);
    cutBtn.addEventListener('click', () => { let n = 0; edit(() => { n = T.cut(S.p, clip.id, picked, style()); }); m.close(); toast(n ? 'Cut. Use Undo to bring it back' : 'Those words are too short to cut'); });
    fixBtn.addEventListener('click', async () => { const i = [...picked][0], w = S.p.assets[clip.assetId].words[i]; m.close();
      const v = await U.askText('Fix word', w.text); if (!v) return; w.text = v; edit(() => { T.recaption(S.p, [clip.id], style()); }); transcript(clip); });
  }
  /* entry from the Text panel */
  const origText = PANELS.text.build;
  PANELS.text.build = function (body) {
    const f = U.selClip(); origText.call(this, body);
    if (!(f && f.c.type === 'text')) { const b = h('button', { class: 'btn key big', 'data-act': 'auto-captions', onclick: () => U.openTool('captions') }, I('caption', 20), 'Auto captions'); body.insertBefore(b, body.firstChild); }
  };

  root.EdExtras = { saveVersion, openHistory, openTemplates, captionTargets };
})(window);
