/* Genesis Editor, Step 1.9: masks, keying and cutout UI (F193 F194 F198 F200 F205).
   Extends the Crop & mask and Cutout panels the same way extras.js extends others. Loads after panels.js. Geometry lives in maskgeom.js. */
(function (root) {
  'use strict';
  const G = root.EdMaskGeom, M = root.EdModel, Engine = root.EdEngine, U = root.EdUI;
  if (!G || !M || !Engine || !U || !U.PANELS.crop || !U.PANELS.key) return;
  const S = U.S, h = U.h, PANELS = U.PANELS, edit = U.edit, toast = U.toast, UI = U.ui, wrap = U.$('#cvWrap');

  /* F193 / F194 / F198 / F200: the engine draws the two new shapes and any moved or rotated mask; Invert already existed */
  G.wrapEngine(Engine, M);

  /* ---------- Crop & mask panel: position, rotation, tidy-ups for the new shapes ---------- */
  const origCrop = PANELS.crop.build, pct = (v) => Math.round(v * 100) + '%';
  PANELS.crop.build = function (body) {
    origCrop.call(this, body);
    const f = U.selClip(); if (!f || (f.c.type !== 'video' && f.c.type !== 'image')) return;
    const c = f.c, ms = M.maskOf(c); if (ms.shape === 'none') return;
    const setMask = (o) => { c.mask = Object.assign(M.maskOf(c), o); };
    body.querySelectorAll('.row.sl').forEach((row) => { /* Linear has no size to set; the strip of Mirror band is its size */
      const lb = row.querySelector('label'); if (!lb || lb.textContent !== 'Size') return;
      if (ms.shape === 'linear') row.remove(); else if (ms.shape === 'mirror') lb.textContent = 'Band width';
    });
    const hint = ms.shape === 'linear' ? 'Keeps one side of a straight edge. Move it, turn it, or tap Invert to keep the other side.' : ms.shape === 'mirror' ? 'Keeps a strip through the middle. Move it, turn it, and set how wide it is.' : '';
    const extra = [hint ? h('p', { class: 'mut' }, hint) : null,
      UI.slider('Mask position X', -1, 1, 0.005, () => M.maskOf(c).mx, (v) => setMask({ mx: v }), pct),
      UI.slider('Mask position Y', -1, 1, 0.005, () => M.maskOf(c).my, (v) => setMask({ my: v }), pct),
      UI.slider('Mask rotation', -180, 180, 1, () => M.maskOf(c).rot, (v) => setMask({ rot: v }), (v) => Math.round(v) + '°'),
      h('div', { class: 'chips' }, h('button', { class: 'chip', 'data-act': 'centre-mask', onclick: () => edit(() => setMask({ mx: 0, my: 0, rot: 0 })) }, 'Centre mask'))];
    const inv = Array.from(body.querySelectorAll('.chips')).find((d) => d.textContent.indexOf('Invert mask') >= 0);
    extra.forEach((e) => { if (e) { if (inv) body.insertBefore(e, inv); else body.append(e); } });
  };

  /* ---------- Cutout & key panel: pick the key colour from the video (F205) ---------- */
  let picking = null; /* id of the clip waiting for a tap on the preview */
  const cursor = () => { if (wrap) wrap.style.cursor = picking ? 'crosshair' : ''; };
  const cancelPick = () => { if (!picking) return; picking = null; cursor(); if (S.tool === 'key') U.renderSheet(); };
  const origKey = PANELS.key.build;
  PANELS.key.build = function (body) {
    origKey.call(this, body);
    const f = U.selClip(); if (!f || (f.c.type !== 'video' && f.c.type !== 'image')) return;
    const c = f.c, on = picking === c.id;
    const btn = h('button', { class: 'chip' + (on ? ' on' : ''), 'data-act': 'pick-key', 'aria-pressed': String(on), onclick: () => {
      picking = on ? null : c.id; cursor(); U.renderSheet(); if (picking) toast('Tap the colour to remove in the preview');
    } }, on ? 'Tap the preview…' : 'Pick from video');
    const row = body.querySelector('.ckpick'); if (row && row.parentNode) row.parentNode.append(btn); else body.append(h('div', { class: 'chips' }, btn));
  };
  /* capture phase on the preview, so the tap picks a colour instead of selecting or dragging a clip */
  if (wrap) wrap.addEventListener('pointerdown', (e) => {
    if (!picking) return;
    if (S.tool !== 'key') { picking = null; cursor(); return; } /* the panel was closed: the tap is an ordinary tap */
    e.preventDefault(); e.stopImmediatePropagation();
    const id = picking; picking = null; cursor();
    const f = M.findClip(S.p, id), eng = S.eng, box = f && eng.boxes[id]; if (!f || !box) { toast('That clip is not showing at the playhead'); U.renderSheet(); return; }
    const c = f.c, r = U.$('#cv').getBoundingClientRect(), uv = G.canvasToSource(box, c.tf, M.cropOf(c), (e.clientX - r.left) / r.width * eng.w, (e.clientY - r.top) / r.height * eng.h);
    if (!uv) { toast('Tap on the clip itself'); U.renderSheet(); return; }
    const s = eng._src(c, eng.t), sw = s && (s.videoWidth || s.naturalWidth || s.width), sh = s && (s.videoHeight || s.naturalHeight || s.height);
    if (!sw || !sh) { toast('The frame is not ready yet. Try again'); U.renderSheet(); return; }
    const col = G.sampleColor(s, sw, sh, uv, (w, hh) => { const cv = root.document.createElement('canvas'); cv.width = w; cv.height = hh; return cv; }, 4);
    if (!col) { toast('That spot is see-through. Tap a solid colour'); U.renderSheet(); return; }
    edit(() => { c.ck = Object.assign(M.ckOf(c), { color: col, on: true }); }); toast('Key colour set to ' + col);
  }, true);
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') cancelPick(); });

  root.EdMaskTools = { cancelPick, picking: () => picking };
})(window);
