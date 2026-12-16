/* Genesis Editor, Step 1.9: mask geometry, mask rendering and colour sampling (F193 F194 F198 F200 F205).
   Pure logic: no DOM and no globals needed, so Node can test it. js/ed/masktools.js wires it into the editor. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const DEG = Math.PI / 180;
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);

  /* shapes this step adds to M.MASKS (F193 linear, F194 mirror band) */
  const NEW_SHAPES = [['linear', 'Linear'], ['mirror', 'Mirror band']];

  /* Full mask description. Same defaults as EdModel.maskOf, plus the position and rotation of F198:
     mx, my = where the mask sits, as a fraction of the clip's drawn width and height from its centre; rot = degrees.
     A project saved before this step has none of them, which reads as centred and unrotated. */
  function maskOf(c) {
    const m = Object.assign({ shape: 'none', feather: 0, size: 1, inv: false }, (c && c.mask) || {});
    m.mx = num(m.mx); m.my = num(m.my); m.rot = num(m.rot); return m;
  }
  const moved = (ms) => !!(ms.mx || ms.my || ms.rot);
  /* Classic shapes that are centred and unrotated keep running through the original code in engine.js, untouched.
     Everything else (the two new shapes, or any moved or rotated mask) goes through applyMask below. */
  const DRAWN = { pen: 1, brush: 1 }; /* F196, F197: shapes the person draws */
  /* a drawn mask with nothing drawn yet leaves the clip as it is */
  const ready = (ms) => (ms.shape === 'pen' ? !!ms.pts && ms.pts.length >= 3 : ms.shape === 'brush' ? !!ms.strokes && ms.strokes.length > 0 : true);
  const needsExt = (ms) => !!ms && ms.shape !== 'none' && (DRAWN[ms.shape] ? ready(ms) : ms.shape === 'linear' || ms.shape === 'mirror' || moved(ms));

  /* Mask outline around (0,0). hw, hh = half width and height of the shape; ext = how far a half-plane or band reaches.
     The five classic outlines are the same as maskPath in engine.js. */
  function path(x, shape, hw, hh, ext) {
    const m = Math.min(hw, hh); x.beginPath();
    if (shape === 'circle') x.arc(0, 0, m, 0, Math.PI * 2);
    else if (shape === 'rect') { const r = m * 0.22; x.moveTo(-hw + r, -hh); x.arcTo(hw, -hh, hw, hh, r); x.arcTo(hw, hh, -hw, hh, r); x.arcTo(-hw, hh, -hw, -hh, r); x.arcTo(-hw, -hh, hw, -hh, r); x.closePath(); }
    else if (shape === 'diamond') { x.moveTo(0, -hh); x.lineTo(hw, 0); x.lineTo(0, hh); x.lineTo(-hw, 0); x.closePath(); }
    else if (shape === 'star') { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? m * 0.42 : m; if (i) x.lineTo(Math.cos(a) * r, Math.sin(a) * r); else x.moveTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); }
    else if (shape === 'heart') { const k = m / 16.5; for (let i = 0; i <= 64; i++) { const t = i / 64 * Math.PI * 2, px = 16 * Math.pow(Math.sin(t), 3) * k, py = (-(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) - 2.5) * k; if (i) x.lineTo(px, py); else x.moveTo(px, py); } x.closePath(); }
    else if (shape === 'linear') x.rect(-ext, -ext, ext * 2, ext); /* everything above the line, which is y = 0 */
    else if (shape === 'mirror') x.rect(-ext, -hh, ext * 2, hh * 2); /* a strip through the middle, 2 x hh thick */
    else x.rect(-hw, -hh, hw * 2, hh * 2);
  }

  /* Pen outline. pts = [[u, v], ...] in clip units (-0.5..0.5 across the clip); smooth bends it through every point. */
  function penPath(x, pts, smooth, w, h) {
    const n = pts.length, p = (i) => { const q = pts[(i + n) % n]; return [q[0] * w, q[1] * h]; };
    x.beginPath(); x.moveTo(p(0)[0], p(0)[1]);
    for (let i = 0; i < n; i++) {
      const a = p(i - 1), b = p(i), c = p(i + 1), d = p(i + 2);
      if (smooth) x.bezierCurveTo(b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (d[0] - b[0]) / 6, c[1] - (d[1] - b[1]) / 6, c[0], c[1]);
      else x.lineTo(c[0], c[1]);
    }
    x.closePath();
  }
  /* Brush strokes, in order. A stroke is { e: 1 to rub out, r: radius as a fraction of the shorter side, p: [u, v, u, v, ...] }. */
  function paintStrokes(x, strokes, w, h) {
    const side = Math.min(Math.abs(w), Math.abs(h));
    (strokes || []).forEach((s) => {
      const n = s.p.length; if (n < 2) return;
      x.globalCompositeOperation = s.e ? 'destination-out' : 'source-over';
      x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = Math.max(1, s.r * side * 2); x.strokeStyle = '#000';
      x.beginPath(); x.moveTo(s.p[0] * w, s.p[1] * h);
      if (n === 2) x.lineTo(s.p[0] * w + 0.01, s.p[1] * h);
      for (let i = 2; i < n; i += 2) x.lineTo(s.p[i] * w, s.p[i + 1] * h);
      x.stroke();
    });
    x.globalCompositeOperation = 'source-over';
  }
  let paintCv = null; /* brush strokes are painted here first, so rubbing out only affects the mask */

  /* Cut a finished layer with the mask. x = the layer's 2D context, ms = maskOf(clip),
     box = { cx, cy, w, h, r }: where the clip was drawn (engine.boxes), tf = { fx, fy } flips, W and H = canvas size.
     The mask follows the clip: it moves, turns and flips with it, then ms.mx / ms.my / ms.rot place it on the clip. */
  function applyMask(x, ms, box, tf, W, H) {
    const k = ms.shape === 'linear' ? 1 : ms.size, hw = box.w / 2 * k, hh = box.h / 2 * k, ext = (Math.hypot(W, H) + Math.hypot(box.w, box.h)) * 2.5;
    const fe = ms.feather / 100 * Math.min(hw, hh) * 0.5;
    const place = (c) => {
      c.setTransform(1, 0, 0, 1, 0, 0); c.translate(box.cx, box.cy); c.rotate((box.r || 0) * DEG); c.scale(tf && tf.fx ? -1 : 1, tf && tf.fy ? -1 : 1);
      c.translate(ms.mx * box.w, ms.my * box.h); c.rotate(ms.rot * DEG);
    };
    if (ms.shape === 'brush') {
      if (!paintCv) paintCv = root.document.createElement('canvas');
      if (paintCv.width !== W || paintCv.height !== H) { paintCv.width = W; paintCv.height = H; }
      const p = paintCv.getContext('2d'); p.setTransform(1, 0, 0, 1, 0, 0); p.clearRect(0, 0, W, H); place(p); paintStrokes(p, ms.strokes, hw * 2, hh * 2);
    }
    x.save(); x.globalAlpha = 1; place(x);
    x.globalCompositeOperation = ms.inv ? 'destination-out' : 'destination-in'; /* F200: invert keeps what the mask would have cut */
    x.filter = fe >= 0.5 ? 'blur(' + fe.toFixed(1) + 'px)' : 'none';
    x.fillStyle = '#000';
    if (ms.shape === 'brush') { x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(paintCv, 0, 0); }
    else { if (ms.shape === 'pen') penPath(x, ms.pts, ms.smooth, hw * 2, hh * 2); else path(x, ms.shape, hw, hh, ext); x.fill(); }
    x.restore();
  }

  /* Teach the editor's engine the new masks. Layers that need it are drawn by the original code with the mask left off,
     then cut here, so preview and export (which both go through _layer) always agree. */
  function wrapEngine(Engine, M) {
    const orig = Engine.prototype._layer; if (orig.__mask19) return false;
    const fn = function (c, t, L) {
      const ms = maskOf(c); if (!needsExt(ms)) return orig.call(this, c, t, L);
      if (!orig.call(this, Object.assign({}, c, { mask: null }), t, L)) return false;
      const b = this.boxes[c.id]; if (b) applyMask(L.x, ms, b, c.tf, this.w, this.h);
      return true;
    };
    fn.__mask19 = true; Engine.prototype._layer = fn;
    M.maskOf = maskOf;
    [['pen', 'Pen'], ['brush', 'Brush']].forEach((s) => { if (!M.MASKS.some((q) => q[0] === s[0])) M.MASKS.push(s); });
    NEW_SHAPES.forEach((s) => { if (!M.MASKS.some((q) => q[0] === s[0])) M.MASKS.push(s); });
    return true;
  }

  /* ---------- F205 chroma eyedropper ---------- */
  /* A point on the canvas (px, py) -> where it falls in the source picture, 0..1 each way, or null outside the clip.
     box = { cx, cy, w, h, r } as drawn, tf = { fx, fy }, crop = { l, t, r, b } (fraction cut off each side). */
  function canvasToSource(box, tf, crop, px, py) {
    if (!box || !(box.w > 0) || !(box.h > 0)) return null;
    const a = -(box.r || 0) * DEG, dx = px - box.cx, dy = py - box.cy;
    let lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (tf && tf.fx) lx = -lx; if (tf && tf.fy) ly = -ly;
    const nx = lx / box.w + 0.5, ny = ly / box.h + 0.5; if (nx < 0 || nx > 1 || ny < 0 || ny > 1) return null;
    const c = Object.assign({ l: 0, t: 0, r: 0, b: 0 }, crop || {});
    return { u: c.l + nx * (1 - c.l - c.r), v: c.t + ny * (1 - c.t - c.b) };
  }
  const hexOf = (c) => '#' + [c.r, c.g, c.b].map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  /* average colour of RGBA pixels, skipping see-through ones; null when nothing solid is there */
  function averageColor(data) {
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i + 3 < data.length; i += 4) if (data[i + 3] > 24) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
    return n ? hexOf({ r: r / n, g: g / n, b: b / n }) : null;
  }
  /* colour around (u, v) of a picture src (sw x sh), averaged over a small patch so video noise does not pick a stray pixel.
     make(w, h) returns a canvas; the patch is read at source resolution. */
  function sampleColor(src, sw, sh, uv, make, rad) {
    rad = rad || 4; const n = rad * 2 + 1, cv = make(n, n), x = cv.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, clamp(uv.u * sw, 0, sw) - rad, clamp(uv.v * sh, 0, sh) - rad, n, n, 0, 0, n, n);
    return averageColor(x.getImageData(0, 0, n, n).data);
  }

  /* A point on the canvas -> the drawn mask's own units (0, 0 is its middle, 1 is its full width or height). */
  function canvasToMask(box, tf, ms, px, py) {
    if (!box || !(box.w > 0) || !(box.h > 0)) return null;
    const turn = (x, y, deg) => { const a = deg * DEG; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };
    let p = turn(px - box.cx, py - box.cy, -(box.r || 0));
    if (tf && tf.fx) p[0] = -p[0]; if (tf && tf.fy) p[1] = -p[1];
    p = turn(p[0] - ms.mx * box.w, p[1] - ms.my * box.h, -ms.rot);
    return [p[0] / (box.w * ms.size), p[1] / (box.h * ms.size)];
  }

  root.EdMaskGeom = { penPath, paintStrokes, canvasToMask, NEW_SHAPES, maskOf, needsExt, path, applyMask, wrapEngine, canvasToSource, hexOf, averageColor, sampleColor };
  if (typeof module !== 'undefined') module.exports = root.EdMaskGeom;
})(typeof window !== 'undefined' ? window : globalThis);
