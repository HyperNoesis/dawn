/* Step 2.15 F500: editable, local vector doodles drawn directly over the editor preview. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const colorOf = (v) => /^#[0-9a-f]{6}$/i.test(String(v || '')) ? String(v).toLowerCase() : '#d6ad70';

  function makeStroke(points, color, width) {
    if (!Array.isArray(points)) return null;
    const clean = points.filter((p) => p && Number.isFinite(+p.x) && Number.isFinite(+p.y))
      .map((p) => ({ x: clamp(+p.x, 0, 1), y: clamp(+p.y, 0, 1) }));
    if (!clean.length) return null;
    return { points: clean, color: colorOf(color), width: clamp(Number(width) || 0.01, 0.001, 0.08) };
  }

  function bounds(strokes) {
    const rows = (Array.isArray(strokes) ? strokes : []).filter((s) => s && Array.isArray(s.points) && s.points.length);
    const pts = rows.flatMap((s) => s.points.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)));
    if (!pts.length) return { cx: 0.5, cy: 0.5, w: 0.02, h: 0.02 };
    const pad = Math.max(0.002, ...rows.map((s) => (Number(s.width) || 0.01) / 2));
    const x0 = clamp(Math.min(...pts.map((p) => p.x)) - pad, 0, 1);
    const y0 = clamp(Math.min(...pts.map((p) => p.y)) - pad, 0, 1);
    const x1 = clamp(Math.max(...pts.map((p) => p.x)) + pad, 0, 1);
    const y1 = clamp(Math.max(...pts.map((p) => p.y)) + pad, 0, 1);
    return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, w: Math.max(0.01, x1 - x0), h: Math.max(0.01, y1 - y0) };
  }

  function drawStrokes(ctx, strokes, width, height) {
    if (!ctx || typeof ctx.beginPath !== 'function' || typeof ctx.moveTo !== 'function' ||
        typeof ctx.lineTo !== 'function' || typeof ctx.stroke !== 'function') {
      throw new TypeError('A canvas context is required');
    }
    const W = Number(width), H = Number(height);
    if (!(W > 0) || !(H > 0) || !Number.isFinite(W) || !Number.isFinite(H)) throw new TypeError('Canvas dimensions must be positive');
    let count = 0;
    (Array.isArray(strokes) ? strokes : []).forEach((stroke) => {
      const s = makeStroke(stroke && stroke.points, stroke && stroke.color, stroke && stroke.width);
      if (!s) return;
      const pts = s.points.map((p) => ({ x: (p.x - 0.5) * W, y: (p.y - 0.5) * H }));
      const line = Math.max(1, s.width * W);
      if (ctx.save) ctx.save();
      ctx.lineWidth = line; ctx.strokeStyle = s.color; ctx.fillStyle = s.color;
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      if (pts.length === 1) {
        if (typeof ctx.arc === 'function' && typeof ctx.fill === 'function') {
          ctx.arc(pts[0].x, pts[0].y, line / 2, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
        ctx.stroke();
      }
      if (ctx.restore) ctx.restore();
      count++;
    });
    return count;
  }

  const API = { makeStroke, bounds, drawStrokes, colorOf };
  root.EdDoodle = API;
  if (typeof module !== 'undefined') module.exports = API;

  const U = root.EdUI, doc = root.document;
  if (!doc || !U || !U.PANELS || !U.PANELS.sticker || !root.EdEngine || typeof U.h !== 'function') return;
  const panel = U.PANELS.sticker, originalBuild = panel.build;
  if (panel.__s40DoodleInstalled || typeof originalBuild !== 'function') return;
  panel.__s40DoodleInstalled = true;
  const state = { active: false, strokes: [], current: null, surface: null, pointer: null, color: '#ff4a75', width: 0.01 };

  function point(e, rect) {
    return { x: clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1),
      y: clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1) };
  }
  function draftStrokes() {
    const a = state.strokes.slice(), c = state.current && makeStroke(state.current, state.color, state.width);
    if (c) a.push(c); return a;
  }
  function paintDraft() {
    const cv = state.surface; if (!cv) return;
    const x = cv.getContext('2d'); x.clearRect(0, 0, cv.width, cv.height);
    drawStrokes(x, draftStrokes(), cv.width, cv.height);
    cv.dataset.strokes = String(state.strokes.length + (state.current && state.current.length ? 1 : 0));
  }
  function finishPointer() {
    if (!state.current) return;
    const s = makeStroke(state.current, state.color, state.width);
    if (s) state.strokes.push(s);
    state.current = null; state.pointer = null; paintDraft();
  }
  function removeSurface() {
    if (state.surface && state.surface.parentNode) state.surface.parentNode.removeChild(state.surface);
    state.surface = null; state.pointer = null; state.current = null; state.active = false;
  }
  function startDrawing() {
    if (state.active) return;
    const wrap = doc.getElementById('cvWrap');
    if (!wrap) { U.toast('The preview canvas is not available'); return; }
    if (U.S && U.S.eng && U.S.eng.pause) { U.S.eng.pause(); U.updPlay && U.updPlay(); }
    state.strokes = []; state.active = true;
    const rect = wrap.getBoundingClientRect(), dpr = clamp(Number(root.devicePixelRatio) || 1, 1, 2);
    const cv = doc.createElement('canvas'); cv.className = 's40-doodle-overlay';
    cv.width = Math.max(1, Math.round(rect.width * dpr)); cv.height = Math.max(1, Math.round(rect.height * dpr));
    cv.setAttribute('aria-label', 'Draw over the video preview'); cv.setAttribute('role', 'img');
    wrap.append(cv); state.surface = cv;
    const at = (e) => point(e, cv.getBoundingClientRect());
    cv.addEventListener('pointerdown', (e) => {
      if (state.pointer != null) return; e.preventDefault(); state.pointer = e.pointerId;
      try { cv.setPointerCapture(e.pointerId); } catch (_) { /* pointer capture is optional */ }
      state.current = [at(e)]; paintDraft();
    });
    cv.addEventListener('pointermove', (e) => {
      if (state.pointer !== e.pointerId || !state.current) return; e.preventDefault();
      const p = at(e), last = state.current[state.current.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 0.001) state.current.push(p);
      paintDraft();
    });
    cv.addEventListener('pointerup', (e) => { if (state.pointer === e.pointerId) { e.preventDefault(); finishPointer(); } });
    cv.addEventListener('pointercancel', (e) => { if (state.pointer === e.pointerId) finishPointer(); });
    const styleId = 's40-doodle-style';
    if (!doc.getElementById(styleId)) {
      const style = doc.createElement('style'); style.id = styleId;
      style.textContent = '.s40-doodle-overlay{position:absolute;inset:0;display:block;width:100%;height:100%;z-index:20;touch-action:none;cursor:crosshair;pointer-events:auto}'+
        '.s40-doodle-tools{display:flex;flex-direction:column;gap:8px;padding:10px 0}.s40-doodle-tools .row{display:flex;align-items:center;gap:10px}.s40-doodle-tools input[type=color]{width:48px;height:44px;padding:2px}.s40-doodle-tools input[type=range]{flex:1;min-width:0}.s40-doodle-tools .btn{min-height:44px}';
      doc.head.append(style);
    }
    U.renderSheet();
  }
  function cancelDrawing() { removeSurface(); state.strokes = []; U.renderSheet(); U.toast('Drawing discarded'); }
  function saveDrawing() {
    finishPointer();
    if (!state.strokes.length) { U.toast('Draw at least one stroke first'); return; }
    const strokes = state.strokes.map((s) => ({ points: s.points.map((p) => ({ x: p.x, y: p.y })), color: s.color, width: s.width }));
    removeSurface(); state.strokes = [];
    const S = U.S, M = U.M, c = M.stickerClip(S.eng.t, '');
    c.doodle = { version: 1, strokes }; c.tf.x = 0; c.tf.y = 0; c.tf.s = 1;
    U.edit(() => { M.addClip(S.p, c); S.sel = c.id; });
    U.toast('Drawing added as an editable overlay. Undo removes it.');
  }
  panel.build = function (body) {
    const result = originalBuild.apply(this, arguments);
    if (body.querySelector('[data-act="doodle-tools"]')) return result;
    const color = U.h('input', { type: 'color', value: state.color, 'aria-label': 'Doodle colour', 'data-act': 'doodle-color' });
    const width = U.h('input', { type: 'range', min: 0.003, max: 0.04, step: 0.001, value: state.width, 'aria-label': 'Doodle brush width', 'data-act': 'doodle-width' });
    const widthText = U.h('span', { class: 'mut small', 'data-act': 'doodle-width-label' }, Math.round(state.width * 1000) / 10 + '%');
    color.addEventListener('input', () => { state.color = colorOf(color.value); });
    width.addEventListener('input', () => { state.width = clamp(Number(width.value), 0.003, 0.04); widthText.textContent = Math.round(state.width * 1000) / 10 + '%'; });
    const row = U.h('div', { class: 'row' }, color, width, widthText);
    const actions = state.active
      ? U.h('div', { class: 'row' },
          U.h('button', { class: 'btn key', 'data-act': 'doodle-save', onclick: saveDrawing }, 'Add drawing'),
          U.h('button', { class: 'btn', 'data-act': 'doodle-cancel', onclick: cancelDrawing }, 'Cancel'))
      : U.h('button', { class: 'btn', 'data-act': 'doodle-start', onclick: startDrawing }, 'Draw on preview');
    const tools = U.h('div', { class: 's40-doodle-tools', 'data-act': 'doodle-tools' },
      U.h('b', null, 'Draw on canvas'), row, actions,
      U.h('p', { class: 'mut small' }, state.active ? 'Draw with touch or mouse over the preview, then Add drawing.' : 'Create an editable vector drawing directly over the video. It stays in your project and is included in export.'));
    body.prepend(tools);
    return result;
  };

  const proto = root.EdEngine.prototype, originalSticker = proto._sticker;
  if (!proto.__s40DoodleRender && typeof originalSticker === 'function') {
    proto.__s40DoodleRender = true;
    proto._sticker = function (c, t) {
      if (!c || !c.doodle || !Array.isArray(c.doodle.strokes)) return originalSticker.apply(this, arguments);
      const x = this.x, w = this.w, h = this.h, lt = t - c.start, an = this._anim(c, lt);
      const px = this.M ? this.M.propAt(c, 'x', lt) : root.EdModel.propAt(c, 'x', lt);
      const py = root.EdModel.propAt(c, 'y', lt), ps = root.EdModel.propAt(c, 's', lt) * an.s;
      const pr = root.EdModel.propAt(c, 'r', lt), po = root.EdModel.propAt(c, 'o', lt) * an.a;
      const baseX = w / 2 + px * w + an.dx * w, baseY = h / 2 + py * h + an.dy * h;
      const b = bounds(c.doodle.strokes), angle = (pr + an.rot) * Math.PI / 180, cs = Math.cos(angle), sn = Math.sin(angle);
      const dx = (b.cx - 0.5) * w * ps, dy = (b.cy - 0.5) * h * ps;
      const cx = baseX + dx * cs - dy * sn, cy = baseY + dx * sn + dy * cs;
      const bw = (b.w * w * Math.abs(cs) + b.h * h * Math.abs(sn)) * ps;
      const bh = (b.w * w * Math.abs(sn) + b.h * h * Math.abs(cs)) * ps;
      x.save(); x.translate(baseX, baseY); x.rotate(angle); x.scale(ps, ps); x.globalAlpha = clamp(po, 0, 1);
      drawStrokes(x, c.doodle.strokes, w, h); x.restore();
      this.boxes[c.id] = { cx, cy, w: Math.max(24, bw), h: Math.max(24, bh), r: pr + an.rot };
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
