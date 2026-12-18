/* Step 2.12: HSL per colour, 8 bands (F422), RGB curves (F423), colour wheels lift/gamma/gain/offset (F424).
   One grade object per clip (c.grade) is baked into a 17-point 3D LUT and applied through EdGpu, so preview and export share it. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const BANDS = [['red', 0], ['orange', 30], ['yellow', 60], ['green', 120], ['aqua', 180], ['blue', 240], ['purple', 270], ['magenta', 300]];
  const WHEELS = ['lift', 'gamma', 'gain', 'offset'], CHANS = ['m', 'r', 'g', 'b'];

  function normalise(g) {
    g = g || {}; const o = { hsl: {}, curves: {}, wheels: {} };
    BANDS.forEach(([k]) => { const v = (g.hsl && g.hsl[k]) || {}; o.hsl[k] = { h: clamp(+v.h || 0, -100, 100), s: clamp(+v.s || 0, -100, 100), l: clamp(+v.l || 0, -100, 100) }; });
    CHANS.forEach((k) => { const p = g.curves && g.curves[k]; o.curves[k] = Array.isArray(p) && p.length >= 2 ? p.map((q) => [clamp(+q[0] || 0, 0, 1), clamp(+q[1] || 0, 0, 1)]).sort((a, b) => a[0] - b[0]) : [[0, 0], [1, 1]]; });
    WHEELS.forEach((k) => { const v = (g.wheels && g.wheels[k]) || {}; o.wheels[k] = { r: clamp(+v.r || 0, -1, 1), g: clamp(+v.g || 0, -1, 1), b: clamp(+v.b || 0, -1, 1), y: clamp(+v.y || 0, -1, 1) }; });
    if (root.EdColourPro) root.EdColourPro.attach(g, o); /* step 3.13: qualifiers, skin protect, log input */
    return o;
  }
  const isLine = (p) => p.length === 2 && p[0][0] === 0 && p[0][1] === 0 && p[1][0] === 1 && p[1][1] === 1;
  function isIdentity(g) {
    if (!g) return true; const n = normalise(g); if (n.pro) return false;
    return BANDS.every(([k]) => !n.hsl[k].h && !n.hsl[k].s && !n.hsl[k].l) && CHANS.every((k) => isLine(n.curves[k])) && WHEELS.every((k) => !n.wheels[k].r && !n.wheels[k].g && !n.wheels[k].b && !n.wheels[k].y);
  }
  /* monotone cubic through the points (no overshoot, so a curve never folds back); returns f(x) */
  function spline(pts) {
    const n = pts.length, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), d = [], m = [];
    for (let i = 0; i < n - 1; i++) d[i] = (ys[i + 1] - ys[i]) / Math.max(1e-6, xs[i + 1] - xs[i]);
    m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
    for (let i = 0; i < n - 1; i++) { if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; } const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b; if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
    return (x) => {
      if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1]; let i = 0; while (x > xs[i + 1]) i++;
      const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
    };
  }
  function rgb2hsl(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0, s = 0;
    if (d > 1e-9) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d + (g < b ? 6 : 0)) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
    return [h, clamp(s, 0, 1), l];
  }
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360; const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2; let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return [r + m, g + m, b + m];
  }
  const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  const bandW = (h, c) => { const d = hueDist(h, c); return d >= 45 ? 0 : 0.5 + 0.5 * Math.cos(d / 45 * Math.PI); };

  /* returns f(r,g,b) -> [r,g,b] in 0..1 for a normalised grade */
  function build(g) {
    g = normalise(g);
    const sp = {}; CHANS.forEach((k) => { sp[k] = isLine(g.curves[k]) ? null : spline(g.curves[k]); });
    const W = g.wheels, hasW = WHEELS.some((k) => W[k].r || W[k].g || W[k].b || W[k].y), hasH = BANDS.some(([k]) => g.hsl[k].h || g.hsl[k].s || g.hsl[k].l);
    const ch = (k, i) => W[k][['r', 'g', 'b'][i]] + W[k].y;
    const base = (r, gr, b) => {
      let c = [r, gr, b];
      if (hasW) c = c.map((v, i) => {
        const gain = 1 + ch('gain', i) * 0.5, lift = ch('lift', i) * 0.25, gam = Math.pow(2, -ch('gamma', i)), off = ch('offset', i) * 0.15;
        return clamp(Math.pow(clamp(v * gain + lift * (1 - v), 0, 1), gam) + off, 0, 1);
      });
      if (hasH) {
        const q = rgb2hsl(c[0], c[1], c[2]); let dh = 0, ds = 0, dl = 0, tw = 0;
        BANDS.forEach(([k, ctr]) => { const w = bandW(q[0], ctr); if (w > 0) { const v = g.hsl[k]; dh += w * v.h; ds += w * v.s; dl += w * v.l; tw += w; } });
        if (tw > 0) { const vis = Math.min(1, q[1] * 3); c = hsl2rgb(q[0] + dh / 100 * 30, clamp(q[1] * (1 + ds / 100 * vis), 0, 1), clamp(q[2] + dl / 100 * 0.25 * vis * (1 - Math.abs(2 * q[2] - 1)), 0, 1)); }
      }
      return c.map((v, i) => { let o = v; if (sp.m) o = sp.m(o); const k = ['r', 'g', 'b'][i]; if (sp[k]) o = sp[k](o); return clamp(o, 0, 1); });
    };
    return g.pro && root.EdColourPro ? root.EdColourPro.wrap(g.pro, base) : base;
  }
  const cache = new Map();
  function lutOf(g) {
    const n = normalise(g), key = JSON.stringify(n); let l = cache.get(key); if (l) return l;
    const f = build(n), size = n.pro ? 33 : 17, d = new Uint8Array(size ** 3 * 4), q = size - 1;
    for (let b = 0; b < size; b++) for (let gg = 0; gg < size; gg++) for (let r = 0; r < size; r++) { const o = f(r / q, gg / q, b / q), i = (b * size * size + gg * size + r) * 4; d[i] = Math.round(o[0] * 255); d[i + 1] = Math.round(o[1] * 255); d[i + 2] = Math.round(o[2] * 255); d[i + 3] = 255; }
    l = { name: 'Grade', size, d }; if (cache.size > 24) cache.delete(cache.keys().next().value); cache.set(key, l); return l;
  }
  function apply(x, g, G) { if (isIdentity(g) || !G) return 'none'; try { return G.applyToContext(x, lutOf(g), 1); } catch (e) { return 'error'; } }

  const api = { BANDS, WHEELS, normalise, isIdentity, spline, build, lutOf, apply };

  /* ---------- panel section (browser only): wheels, HSL bands and a curve editor, shown under Adjust ---------- */
  function buildUI(body, c, k) {
    const h = k.h, slider = k.slider, edit = k.edit, sec = (t) => h('p', { class: 'mut small', style: 'margin:12px 0 4px;font-weight:600' }, t);
    const G = () => (c.grade = c.grade || {}); const sub = (o, key) => (o[key] = o[key] || {});
    body.append(sec('Colour wheels'));
    const wl = { lift: 'Lift (shadows)', gamma: 'Gamma (midtones)', gain: 'Gain (highlights)', offset: 'Offset (all)' };
    WHEELS.forEach((w) => { [['y', 'Brightness'], ['r', 'Red'], ['g', 'Green'], ['b', 'Blue']].forEach(([ch, n]) => body.append(slider(wl[w] + ': ' + n, -100, 100, 1, () => Math.round((((c.grade || {}).wheels || {})[w] || {})[ch] * 100) || 0, (v) => { sub(sub(G(), 'wheels'), w)[ch] = v / 100; }, (v) => Math.round(v)))); });
    body.append(sec('Hue, saturation, brightness per colour'));
    BANDS.forEach(([b]) => [['h', 'Hue'], ['s', 'Saturation'], ['l', 'Brightness']].forEach(([ch, n]) => body.append(slider(b[0].toUpperCase() + b.slice(1) + ' ' + n.toLowerCase(), -100, 100, 1, () => ((((c.grade || {}).hsl || {})[b]) || {})[ch] || 0, (v) => { sub(sub(G(), 'hsl'), b)[ch] = v; }, (v) => Math.round(v)))));
    body.append(sec('RGB curves'));
    let cur = 'm'; const cv = h('canvas', { width: 240, height: 240, class: 'curvecv', 'aria-label': 'Curve editor. Tap to add a point, drag to move it, double-tap a point to remove it.', style: 'width:100%;max-width:260px;aspect-ratio:1;touch-action:none;background:#14161b;border-radius:10px' });
    const pts = () => { const g = normalise(c.grade); return g.curves[cur]; };
    const col = { m: '#e8e8ee', r: '#ff5a5a', g: '#5ad17a', b: '#5a8cff' };
    const draw = () => { const x = cv.getContext('2d'), W = cv.width; x.clearRect(0, 0, W, W); x.strokeStyle = 'rgba(255,255,255,.12)'; x.lineWidth = 1; for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(i * W / 4, 0); x.lineTo(i * W / 4, W); x.moveTo(0, i * W / 4); x.lineTo(W, i * W / 4); x.stroke(); }
      const p = pts(), f = spline(p); x.strokeStyle = col[cur]; x.lineWidth = 2; x.beginPath(); for (let i = 0; i <= 64; i++) { const u = i / 64, X = u * W, Y = (1 - f(u)) * W; i ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke();
      x.fillStyle = col[cur]; p.forEach((q) => { x.beginPath(); x.arc(q[0] * W, (1 - q[1]) * W, 7, 0, 7); x.fill(); }); };
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp(1 - (e.clientY - r.top) / r.height, 0, 1)]; };
    const setp = (np) => k.live(() => { sub(G(), 'curves')[cur] = np; });
    let drag = -1, last = 0;
    const near = (p, q) => p.findIndex((a) => Math.hypot(a[0] - q[0], a[1] - q[1]) < 0.06);
    cv.addEventListener('pointerdown', (e) => { const q = pos(e), p = pts().map((a) => a.slice()), i = near(p, q), now = Date.now();
      if (i > 0 && i < p.length - 1 && now - last < 350) { p.splice(i, 1); last = 0; edit(() => { sub(G(), 'curves')[cur] = p; }); return; } last = now;
      k.beginLive(); if (i >= 0) drag = i; else { p.push(q); p.sort((a, b) => a[0] - b[0]); drag = p.indexOf(q); setp(p); }
      cv.setPointerCapture(e.pointerId); draw(); });
    cv.addEventListener('pointermove', (e) => { if (drag < 0) return; const p = pts().map((a) => a.slice()), q = pos(e), lo = drag > 0 ? p[drag - 1][0] + 0.01 : 0, hi = drag < p.length - 1 ? p[drag + 1][0] - 0.01 : 1;
      p[drag] = [drag === 0 ? 0 : drag === p.length - 1 ? 1 : clamp(q[0], lo, hi), q[1]]; setp(p); draw(); });
    const up = () => { if (drag >= 0) { drag = -1; k.endLive(); draw(); } };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    const chips = h('div', { class: 'row' }, [['m', 'All'], ['r', 'Red'], ['g', 'Green'], ['b', 'Blue']].map(([id, n]) => h('button', { class: 'chip', 'data-act': 'curve-' + id, onclick: () => { cur = id; draw(); } }, n)));
    body.append(chips, cv, h('button', { class: 'btn', 'data-act': 'reset-grade', onclick: () => edit(() => { delete c.grade; }) }, 'Reset colour grade')); draw();
  }
  api.buildUI = buildUI;
  root.EdColour = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
