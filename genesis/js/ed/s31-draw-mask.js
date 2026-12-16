/* Step 2.6: freeform pen mask (F196), brush mask (F197) and cutout edge refine brush (F211).
   Drawing happens on the preview. Geometry and rendering live in maskgeom.js, so preview and export share them. */
(function (root) {
  'use strict';
  const G = root.EdMaskGeom, M = root.EdModel, U = root.EdUI;
  if (!G || !M || !U || !U.PANELS.crop || !U.PANELS.key) return;
  const S = U.S, h = U.h, edit = U.edit, slider = U.ui.slider, wrap = U.$('#cvWrap');
  const st = { mode: null, id: null, erase: false, size: 0.08 }; /* mode: 'pen' | 'brush' | 'refine' */
  const media = () => { const f = U.selClip(); return f && (f.c.type === 'video' || f.c.type === 'image') ? f.c : null; };
  const stop = () => { st.mode = null; st.id = null; if (wrap) wrap.style.cursor = ''; };
  const start = (mode, c) => { stop(); st.mode = mode; st.id = c.id; st.erase = false; if (wrap) wrap.style.cursor = 'crosshair'; S.eng.pause(); };
  const setMask = (c, o) => { c.mask = Object.assign(M.maskOf(c), o); };
  const chip = (label, act, on, fn) => h('button', { class: 'chip' + (on ? ' on' : ''), 'data-act': act, 'aria-pressed': String(!!on), onclick: () => { fn(); U.renderSheet(); } }, label);
  const sizeRow = () => slider('Brush size', 0.01, 0.3, 0.005, () => st.size, (v) => { st.size = v; }, (v) => Math.round(v * 100) + '%');
  const drawChip = (mode, c, label) => chip(st.mode === mode && st.id === c.id ? 'Done drawing' : label, 'draw-' + mode, st.mode === mode && st.id === c.id, () => (st.mode === mode && st.id === c.id ? stop() : start(mode, c)));
  const eraseChips = () => [chip(st.mode === 'refine' ? 'Keep' : 'Paint', 'brush-add', !st.erase, () => { st.erase = false; }), chip(st.mode === 'refine' ? 'Remove' : 'Rub out', 'brush-erase', st.erase, () => { st.erase = true; })];

  const crop = U.PANELS.crop.build;
  U.PANELS.crop.build = function (body) {
    crop.call(this, body); const c = media(); if (!c) return;
    const ms = M.maskOf(c); if (ms.shape !== 'pen' && ms.shape !== 'brush') return;
    const box = h('div', { 'data-box': 'draw-mask' });
    if (ms.shape === 'pen') {
      const n = (ms.pts || []).length;
      box.append(h('p', { class: 'mut' }, 'Tap the video to add points. Drag a point to move it. Three points make a shape.'),
        h('div', { class: 'chips' }, drawChip('pen', c, 'Draw points'),
          chip('Curved', 'pen-smooth', ms.smooth, () => edit(() => setMask(c, { smooth: !ms.smooth }))),
          n ? chip('Undo point', 'pen-pop', false, () => edit(() => setMask(c, { pts: ms.pts.slice(0, -1) }))) : null,
          n ? chip('Clear', 'pen-clear', false, () => edit(() => setMask(c, { pts: [] }))) : null));
    } else {
      const n = (ms.strokes || []).length;
      box.append(h('p', { class: 'mut' }, 'Paint over what you want to keep.'),
        h('div', { class: 'chips' }, drawChip('brush', c, 'Paint'), st.mode === 'brush' ? eraseChips() : null,
          n ? chip('Undo stroke', 'brush-pop', false, () => edit(() => setMask(c, { strokes: ms.strokes.slice(0, -1) }))) : null,
          n ? chip('Clear', 'brush-clear', false, () => edit(() => setMask(c, { strokes: [] }))) : null), sizeRow());
    }
    body.prepend(box);
  };

  const key = U.PANELS.key.build;
  U.PANELS.key.build = function (body) {
    key.call(this, body); const c = media(); if (!c || !(c.cutout && c.cutout.on)) return;
    const n = (c.refine || []).length, on = st.mode === 'refine' && st.id === c.id;
    body.append(h('div', { 'data-box': 'refine' }, h('p', { class: 'mut' }, 'Fix the cutout edge: paint back what was lost, or remove what was left behind. A stroke stays in the same place for the whole clip.'),
      h('div', { class: 'chips' }, drawChip('refine', c, 'Edge brush'), on ? eraseChips() : null,
        n ? chip('Undo stroke', 'refine-pop', false, () => edit(() => { c.refine = c.refine.slice(0, -1); })) : null,
        n ? chip('Clear fixes', 'refine-clear', false, () => edit(() => { delete c.refine; })) : null), on ? sizeRow() : null));
  };

  /* capture phase, so the stroke draws instead of selecting or dragging the clip */
  if (wrap) wrap.addEventListener('pointerdown', (e) => {
    if (!st.mode) return;
    const tool = st.mode === 'refine' ? 'key' : 'crop', f = M.findClip(S.p, st.id);
    if (S.tool !== tool || S.sel !== st.id || !f) { stop(); return; } /* panel closed: an ordinary tap */
    e.preventDefault(); e.stopImmediatePropagation();
    const c = f.c, eng = S.eng, box = eng.boxes[c.id]; if (!box) { U.toast('That clip is not showing at the playhead'); return; }
    const cv = U.$('#cv'), mode = st.mode;
    const at = (ev) => {
      const r = cv.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * eng.w, py = (ev.clientY - r.top) / r.height * eng.h;
      if (mode !== 'refine') return G.canvasToMask(box, c.tf, M.maskOf(c), px, py);
      const uv = G.canvasToSource(box, c.tf, M.cropOf(c), px, py); return uv ? [uv.u, uv.v] : null;
    };
    const p0 = at(e); if (!p0) return;
    const round = (v) => Math.round(v * 10000) / 10000, q = p0.map(round);
    U.beginLive();
    let move;
    if (mode === 'pen') {
      const pts = (M.maskOf(c).pts || []).map((p) => p.slice()), near = 16 / cv.getBoundingClientRect().width * eng.w;
      const ms = M.maskOf(c);
      let i = pts.findIndex((p) => Math.hypot((p[0] - q[0]) * box.w * ms.size, (p[1] - q[1]) * box.h * ms.size) < near);
      if (i < 0) i = pts.push(q) - 1;
      move = (v) => { pts[i] = v; U.live(() => setMask(c, { pts: pts.slice() })); };
      move(q);
    } else {
      /* brush radius is kept relative to the picture, so it looks the same at any export size */
      const stroke = { e: st.erase ? 1 : 0, r: st.size, p: q.slice() };
      const list = (mode === 'brush' ? M.maskOf(c).strokes : c.refine) || [];
      const save = () => U.live(() => { const all = list.concat([{ e: stroke.e, r: stroke.r, p: stroke.p.slice() }]); if (mode === 'brush') setMask(c, { strokes: all }); else c.refine = all; });
      move = (v) => { const n = stroke.p.length; if (Math.hypot(v[0] - stroke.p[n - 2], v[1] - stroke.p[n - 1]) < 0.004) return; stroke.p.push(v[0], v[1]); save(); };
      save();
    }
    const onMove = (ev) => { if (ev.pointerId !== e.pointerId) return; const v = at(ev); if (v) move(v.map(round)); };
    const onUp = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onUp);
      U.endLive(); U.renderSheet();
    };
    root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp);
  }, true);
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && st.mode) { stop(); U.renderSheet(); } });

  root.EdDrawMask = { stop, state: st };
})(window);
