/* Step 2.3 UI: trim modes, blade, adjustment layer, gaps, compounds, track options, markers, history, loop, skimming, labels, paste attributes. Logic: edit-tools.js */
(function (root) {
  'use strict';
  const U = root.EdUI, E = root.EdEdit, T = root.EdTimeline; if (!U || !E) return;
  const S = U.S, M = U.M, h = U.h, $ = U.$, doc = root.document, toast = U.toast;
  const ids = () => (S.multi && S.multi.length ? S.multi.slice() : S.sel ? [S.sel] : []);
  const COLOURS = ['#E5534B', '#E8943A', '#D6AD70', '#4CAF7A', '#3FA7D6', '#8B6FD6', '#D66FB0'];
  const MODES = [['normal', 'Normal trim'], ['ripple', 'Ripple trim'], ['roll', 'Roll edit'], ['slip', 'Slip'], ['slide', 'Slide']];
  const modeName = (m) => (MODES.find((x) => x[0] === m) || MODES[0])[1];
  const fine = (t) => Math.floor(t / 60) + ':' + (t % 60).toFixed(2).padStart(5, '0');
  S.trimMode = S.trimMode || 'normal';
  const skimOn = () => { try { return localStorage.getItem('genesis.editor.skim') !== 'off' && !!(root.matchMedia && root.matchMedia('(hover:hover) and (pointer:fine)').matches); } catch (_) { return false; } };

  /* ---------- state shown as one small bar on the timeline ---------- */
  function sync() {
    const tl = $('#tl'); if (!tl) return; tl.classList.toggle('blade', !!S.blade);
    let bar = $('.tl-mode'); const nest = S.p && S.p.nest && S.p.nest.length, bits = [];
    if (nest) bits.push('Inside ' + S.p.nest[S.p.nest.length - 1].name);
    if (S.trimMode !== 'normal') bits.push(modeName(S.trimMode)); if (S.blade) bits.push('Blade'); if (S.loop) bits.push('Loop');
    if (!bits.length) { if (bar) bar.remove(); return; }
    if (!bar) { bar = h('div', { class: 'tl-mode', role: 'status' }); tl.append(bar); }
    bar.innerHTML = ''; bar.append(h('span', null, bits.join(' · ')));
    if (nest) bar.append(h('button', { class: 'chip', id: 'compBack', onclick: closeCompound }, 'Back'));
    if (S.trimMode !== 'normal' || S.blade) bar.append(h('button', { class: 'chip', id: 'modeOff', onclick: () => { S.trimMode = 'normal'; S.blade = false; sync(); } }, 'Normal'));
  }
  const setMode = (m) => { S.trimMode = m; S.blade = false; sync(); toast(modeName(m) + (m === 'slip' || m === 'slide' ? ': drag the selected clip' : ': drag a clip edge')); };
  const blade = () => { S.blade = !S.blade; if (S.blade) S.trimMode = 'normal'; sync(); toast(S.blade ? 'Blade: tap a clip to cut it there' : 'Blade off'); };
  if (S.eng) S.eng.loopFn = null;
  const loop = () => { S.loop = !S.loop; S.eng.loopFn = () => (S.loop ? (S.p.range || { in: 0, out: S.eng.dur }) : null); sync(); toast(S.loop ? (S.p.range ? 'Loop: playing the range again and again' : 'Loop: playing the project again and again') : 'Loop off'); };

  /* ---------- F071 / F134 ---------- */
  function addAdjust() { U.edit(() => { const c = M.baseClip({ type: 'adjust', start: S.eng.t, dur: Math.max(1, Math.min(5, M.duration(S.p) - S.eng.t || 3)) }); M.addClip(S.p, c); S.sel = c.id; }); toast('Adjustment layer added: colour applies to everything below it'); U.openTool('adjust'); }
  function addGap() { U.edit(() => { S.sel = E.insertGap(S.p, S.eng.t, 1); }); toast('1 second gap added. Drag its end to change it'); }
  function closeGaps(trId) { const n = U.edit(() => E.closeGaps(S.p, trId)); toast(n ? 'Gaps closed' : 'No gaps to close'); }

  /* ---------- F103 / F104 ---------- */
  function compound() { const l = ids(); if (!l.length) { toast('Select clips first'); return; } let r; U.edit(() => { r = E.makeCompound(S.p, l); if (r && !r.error) { S.sel = r; S.multi = null; } }); toast(r && r.error ? r.error : 'Compound made. Tap Open to edit inside it'); }
  function openCompound(id) { U.edit(() => { E.enter(S.p, id); S.sel = null; S.multi = null; }); S.eng.t = 0; U.seekTo(0); toast('Editing inside the compound. Tap Back when done'); }
  function closeCompound() { const name = S.p.nest && S.p.nest.length ? S.p.nest[S.p.nest.length - 1].id : null; U.edit(() => { E.exit(S.p); S.sel = name; }); }
  function breakApart(id) { U.edit(() => { const o = E.breakApart(S.p, id); S.sel = o && o[0]; S.multi = null; }); toast('Compound broken apart'); }

  /* ---------- F127 ---------- */
  async function label(id) { const f = M.findClip(S.p, id); if (!f) return; const n = await U.askText('Clip label', f.c.label || '', 'Save'); if (n == null) return; U.edit(() => { if (n.trim()) f.c.label = n.trim().slice(0, 30); else delete f.c.label; }); }
  function colour(list) {
    let m; const set = (c) => { m.close(); U.edit(() => list.forEach((id) => { const f = M.findClip(S.p, id); if (f) { if (c) f.c.col = c; else delete f.c.col; } })); };
    m = U.modal([h('h3', null, 'Clip colour'), h('div', { class: 'chips' }, COLOURS.map((c) => h('button', { class: 'chip swatch', 'aria-label': c, 'data-col': c, style: 'background:' + c, onclick: () => set(c) }, '   ')), h('button', { class: 'chip', 'data-col': '', onclick: () => set('') }, 'None')), h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'))]);
  }

  /* ---------- F086 ---------- */
  function pasteAttrs() {
    const clip = U.kit.clipboard(); const src = clip && (clip.list ? clip.list[0].c : clip.c); const dsts = ids().map((i) => M.findClip(S.p, i)).filter((f) => f && !f.tr.locked).map((f) => f.c);
    if (!src || !dsts.length) { toast(src ? 'Select the clips to change' : 'Copy a clip first'); return; }
    const gs = E.groupsFor(src, dsts); if (!gs.length) { toast('Nothing in common to paste'); return; }
    let m; const boxes = gs.map((g) => h('input', { type: 'checkbox', checked: true, value: g[0], id: 'pa_' + g[0] }));
    m = U.modal([h('h3', null, 'Paste attributes'), h('div', { class: 'checks' }, gs.map((g, i) => h('label', null, boxes[i], g[1]))),
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Cancel'), h('button', { class: 'btn key', id: 'paDo', onclick: () => { const pick = boxes.filter((b) => b.checked).map((b) => b.value); m.close(); if (!pick.length) return; U.edit(() => dsts.forEach((d) => E.pasteAttrs(d, src, pick))); toast('Attributes pasted'); } }, 'Paste'))]);
  }

  /* ---------- F090 / F091 / F093 ---------- */
  function trackMenu(id) {
    const tr = S.p.tracks.find((t) => t.id === id); if (!tr) return; let m; const go = (fn) => () => { m.close(); fn(); };
    const move = (d) => go(() => { const ok = U.edit(() => E.moveTrack(S.p, id, d)); if (!ok) toast('It is already at the ' + (d === 'up' ? 'top' : 'bottom')); });
    const hb = (k, n) => h('button', { class: 'btn' + ((tr.height || 'm') === k ? ' key' : ''), 'data-h': k, onclick: go(() => U.edit(() => E.setHeight(S.p, id, k))) }, n);
    m = U.modal([h('h3', null, tr.name || ({ main: 'Main track', overlay: 'Layer', audio: 'Sound', text: 'Text', fx: 'Effects', adjust: 'Adjustment' }[tr.kind] || 'Track')),
      h('div', { class: 'col' },
        h('button', { class: 'btn', id: 'trRename', onclick: go(async () => { const n = await U.askText('Track name', tr.name || '', 'Save'); if (n != null) U.edit(() => E.renameTrack(S.p, id, n)); }) }, 'Rename'),
        tr.kind !== 'main' ? [h('button', { class: 'btn', id: 'trUp', onclick: move('up') }, 'Move up'), h('button', { class: 'btn', id: 'trDown', onclick: move('down') }, 'Move down')] : null,
        h('button', { class: 'btn', id: 'trGaps', onclick: go(() => closeGaps(id)) }, 'Close gaps on this track')),
      h('p', { class: 'mut' }, 'Track height'), h('div', { class: 'mbtns wrap' }, hb('s', 'Small'), hb('m', 'Normal'), hb('l', 'Large')),
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'))]);
  }

  /* ---------- F123 / F124 ---------- */
  function markerEditor(t) {
    const mk = E.markers(S.p).find((x) => Math.abs(x.t - t) < 0.006); if (!mk) return; let m;
    const note = h('input', { class: 'txt', id: 'mkNote', value: mk.note || '', maxlength: 80, placeholder: 'Note', 'aria-label': 'Marker note' });
    const save = (o) => U.edit(() => E.setMarker(S.p, mk.t, o));
    m = U.modal([h('h3', null, 'Marker ' + fine(mk.t)), note,
      h('div', { class: 'chips' }, COLOURS.map((c) => h('button', { class: 'chip swatch', 'data-col': c, 'aria-label': c, style: 'background:' + c, onclick: () => { m.close(); save({ color: c, note: note.value.trim() }); } }, '   ')), h('button', { class: 'chip', 'data-col': '', onclick: () => { m.close(); save({ color: '', note: note.value.trim() }); } }, 'No colour')),
      h('div', { class: 'mbtns wrap' }, h('button', { class: 'btn', onclick: () => { m.close(); U.edit(() => E.removeMarker(S.p, mk.t)); } }, 'Delete'), h('button', { class: 'btn', onclick: () => { m.close(); U.seekTo(mk.t); } }, 'Go here'), h('button', { class: 'btn key', id: 'mkSave', onclick: () => { m.close(); save({ note: note.value.trim() }); } }, 'Save'))]);
  }
  function markerList() {
    const list = E.markers(S.p); let m;
    m = U.modal([h('h3', null, 'Markers'), list.length ? h('div', { class: 'hist', id: 'mkList' }, list.map((k) => h('div', { class: 'mkrow' },
      h('i', { class: 'mk-dot', style: 'background:' + (k.color || 'var(--key)') }), h('button', { class: 'btn', 'data-t': k.t, onclick: () => { m.close(); U.seekTo(k.t); } }, fine(k.t) + (k.note ? '  ' + k.note : '')),
      h('button', { class: 'chip', 'data-edit': k.t, onclick: () => { m.close(); markerEditor(k.t); } }, 'Edit')))) : h('p', { class: 'empty' }, 'No markers yet. Press M to add one at the playhead.'),
      h('div', { class: 'mbtns wrap' }, h('button', { class: 'btn', onclick: () => { m.close(); U.edit(() => { if (!(S.p.markers || []).some((x) => Math.abs(x - S.eng.t) <= 0.1)) M.toggleMarker(S.p, S.eng.t); }); } }, 'Add at playhead'), h('button', { class: 'btn key', onclick: () => m.close() }, 'Done'))]);
  }

  /* ---------- F108 ---------- */
  function history() {
    const H = S.hist, cur = M.snap(S.p), rows = []; let m;
    const jump = (n, kind) => () => { m.close(); for (let i = 0; i < n; i++) { const s = kind === 'u' ? H.undo(M.snap(S.p)) : H.redo(M.snap(S.p)); if (s) M.restore(S.p, s); } U.changed(); };
    const top = H.r.length - 1;
    for (let j = 0; j <= top; j++) rows.push(h('button', { class: 'btn redo', 'data-step': 'redo', onclick: jump(top - j + 1, 'r') }, E.describe(j === top ? cur : H.r[j + 1], H.r[j])));
    rows.push(h('div', { class: 'mut', 'data-step': 'now' }, 'Now'));
    for (let i = H.u.length - 1; i >= 0; i--) rows.push(h('button', { class: 'btn', 'data-step': 'undo', onclick: jump(H.u.length - i, 'u') }, E.describe(H.u[i], i + 1 < H.u.length ? H.u[i + 1] : cur)));
    m = U.modal([h('h3', null, 'History'), H.u.length || H.r.length ? h('div', { class: 'hist', id: 'histList' }, rows) : h('p', { class: 'empty' }, 'Nothing to undo yet.'), h('div', { class: 'mbtns' }, h('button', { class: 'btn key', onclick: () => m.close() }, 'Close'))]);
  }

  /* ---------- drag: ripple, roll, slip, slide ---------- */
  function drag(e, handle, f) {
    if (S.blade) { e.preventDefault(); return true; }
    const mode = S.trimMode; if (mode === 'normal') return false;
    const id = f.c.id, edge = handle === 'l' || handle === 'r';
    if ((mode === 'slip' || mode === 'slide') ? edge || S.sel !== id : !edge) return false;
    e.preventDefault(); const snap = M.snap(S.p), x0 = e.clientX; let moved = false, raf = 0, dt = 0;
    const apply = () => { raf = 0; M.restore(S.p, snap); if (mode === 'ripple') E.ripple(S.p, id, handle, dt); else if (mode === 'roll') E.roll(S.p, id, handle, dt); else if (mode === 'slip') E.slip(S.p, id, dt); else E.slide(S.p, id, dt); U.renderTimeline(); };
    const mv = (ev) => { if (!moved && Math.abs(ev.clientX - x0) < 4) return; moved = true; dt = (ev.clientX - x0) / S.pps; if (!raf) raf = root.requestAnimationFrame(apply); };
    const end = (ev) => {
      root.removeEventListener('pointermove', mv); root.removeEventListener('pointerup', end); root.removeEventListener('pointercancel', end); if (raf) { root.cancelAnimationFrame(raf); raf = 0; }
      if (!moved) return; if (ev.type === 'pointercancel') { M.restore(S.p, snap); U.changed(); return; }
      M.restore(S.p, snap); const ok = mode === 'ripple' ? E.ripple(S.p, id, handle, dt) : mode === 'roll' ? E.roll(S.p, id, handle, dt) : mode === 'slip' ? E.slip(S.p, id, dt) : E.slide(S.p, id, dt);
      if (!ok) { M.restore(S.p, snap); U.changed(); toast(mode === 'roll' ? 'Roll needs a clip touching this edge' : mode === 'slide' ? 'Slide needs a clip on each side' : mode === 'slip' ? 'Slip works on video and sound clips' : 'Locked'); return; }
      S.hist.push(snap); U.changed();
    };
    root.addEventListener('pointermove', mv); root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end); return true;
  }
  /* blade and marker taps */
  function click(e) {
    const mk = e.target.closest('.mk'); if (mk && mk.dataset.t) { markerEditor(+mk.dataset.t); return true; }
    if (!S.blade) return false; const el = e.target.closest('.clip'); if (!el) return false;
    const inner = $('#tlInner'), t = (e.clientX - inner.getBoundingClientRect().left - S.vw / 2) / S.pps, f = M.findClip(S.p, el.dataset.id); if (!f || f.tr.locked) return true;
    const r = U.edit(() => T.splitLinked(S.p, f.c.id, t)); if (!r || !r.length) toast('Too close to the edge to cut'); else if (root.GenesisHaptics) root.GenesisHaptics.medium(); return true;
  }

  /* ---------- F121 skimming ---------- */
  function initSkim() {
    const sc = $('#tlScroll'); if (!sc) return; let line = null, on = false, last = 0;
    const off = () => { if (line) { line.remove(); line = null; } if (on) { on = false; S.eng.renderAt(S.eng.t); } };
    sc.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || e.buttons || !S.p || S.eng.playing || !skimOn() || e.target.closest('.ln-ctl')) { if (on && e.buttons) off(); return; }
      const now = performance.now(); if (now - last < 50) return; last = now;
      const t = Math.max(0, Math.min(S.eng.dur, (sc.scrollLeft + e.clientX - sc.getBoundingClientRect().left - S.vw / 2) / S.pps)), keep = S.eng.t;
      if (!line) { line = h('i', { class: 'tl-skim' }); $('#tlInner').append(line); } line.style.left = (S.vw / 2 + t * S.pps) + 'px';
      on = true; S.eng.renderAt(t); S.eng.t = keep; /* the picture follows the mouse; the playhead and time stay where they were */
    });
    sc.addEventListener('pointerleave', off); sc.addEventListener('pointerdown', off);
  }

  /* ---------- menus ---------- */
  function actions(out, f) {
    const c = f.c; if (f.tr.locked) return;
    if (c.type !== 'gap') out.push(['label', 'Label', 'text', () => label(c.id)]);
    out.push(['colour', 'Colour tag', 'sparkles', () => colour([c.id])]);
    if (c.type === 'gap') out.push(['closegap', 'Close gap', 'trash', () => { U.edit(() => { const g = c.dur, st = c.start; f.tr.clips = f.tr.clips.filter((x) => x.id !== c.id); f.tr.clips.forEach((x) => { if (x.start >= st) x.start = Math.max(0, x.start - g); }); S.sel = null; }); }]);
    /* F150 layer order: bring a picture, text or sticker layer to the front or back (moves its track) */
    if (f.tr.kind === 'overlay' || f.tr.kind === 'text' || f.tr.kind === 'fx') {
      const walk = (dir) => U.edit(() => { let n = 0; while (E.moveTrack(S.p, f.tr.id, dir)) n++; return n > 0; });
      out.push(['front', 'Bring to front', 'layers', () => walk('up')], ['back', 'Send to back', 'layers', () => walk('down')]);
    }
    if (c.type !== 'gap' && c.type !== 'adjust' && c.type !== 'fx') out.push(['compound', 'Make compound', 'layers', compound]);
    if (c.type === 'compound') out.push(['opencomp', 'Open compound', 'layers', () => openCompound(c.id)], ['breakcomp', 'Break apart', 'layers', () => breakApart(c.id)]);
    if (U.kit.clipboard()) out.push(['pasteattr', 'Paste attributes', 'paste', pasteAttrs]);
  }
  function multiActions(list) { list.push(['compound', 'Make compound', 'layers', compound], ['colour', 'Colour tag', 'sparkles', () => colour(ids())]); if (U.kit.clipboard()) list.push(['pasteattr', 'Paste attributes', 'paste', pasteAttrs]); }
  function menuItems(item) {
    const out = [item('Add adjustment layer', 'sliders', addAdjust), item('Insert 1 s gap here', 'minus', addGap), item('Close gaps on main track', 'trash', () => closeGaps(M.mainTrack(S.p).id)),
      item(S.blade ? 'Blade off' : 'Blade tool', 'scissors', blade)];
    MODES.forEach((m) => { if (m[0] !== S.trimMode) out.push(item(m[1], 'layers', () => setMode(m[0]))); });
    out.push(item(S.loop ? 'Loop off' : 'Loop playback', 'rewind', loop), item(skimOn() ? 'Skim preview off' : 'Skim preview on', 'eye', () => { try { localStorage.setItem('genesis.editor.skim', skimOn() ? 'off' : 'on'); } catch (_) { /* ignore */ } toast(skimOn() ? 'Skim preview on' : 'Skim preview off'); }),
      item('Markers', 'flag', markerList), item('History', 'back', history));
    if (ids().length) out.push(item('Make compound', 'layers', compound));
    return out;
  }
  const cmd = {
    blade: ['Blade tool on or off', blade, 'cut razor'], loop: ['Loop playback on or off', loop, 'repeat'], history: ['Show the undo history', history, 'undo list'], markers: ['Show the marker list', markerList, 'flags'],
    adjustlayer: ['Add an adjustment layer', addAdjust, 'colour grade layer'], addgap: ['Insert a gap at the playhead', addGap, 'empty space'], closegaps: ['Close gaps on the main track', () => closeGaps(M.mainTrack(S.p).id), 'ripple'],
    compound: ['Make compound', compound, 'nest group', () => ids().length > 0], pasteattr: ['Paste attributes only', pasteAttrs, 'paste colour', () => !!U.kit.clipboard()],
    trimnormal: ['Trim mode: normal', () => setMode('normal')], trimripple: ['Trim mode: ripple', () => setMode('ripple')], trimroll: ['Trim mode: roll', () => setMode('roll')], trimslip: ['Trim mode: slip', () => setMode('slip')], trimslide: ['Trim mode: slide', () => setMode('slide')]
  };
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', initSkim); else initSkim();
  root.EdEditUI = { sync, actions, multiActions, menuItems, trackMenu, drag, click, cmd, history, markerList, markerEditor, setMode, blade, loop, addAdjust, addGap, compound, openCompound, closeCompound, breakApart, label, colour, pasteAttrs };
})(window);
