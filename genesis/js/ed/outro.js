/* Genesis end card: the animated ending after the video. On by default, one tap turns it off.
   Arranged like a sign-off: the Genesis logo and name side by side, then the person's name, then a small line. */
(function (g) {
  'use strict';
  const S = 2.4, ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3), seg = (t, a, b) => ease((t - a) / (b - a));
  /* three looks: background top, background bottom, accent, words */
  const STYLES = { gold: ['#000000', '#000000', '#e8c48a', '#ffffff'], night: ['#0a0c24', '#2a1b5c', '#9d8cff', '#ffffff'], light: ['#fbf7ee', '#eadfc6', '#a9772f', '#17130c'] };
  /* The G is two strokes. Each one reshapes into one arm of a pair of scissors (finger ring, then a sharp blade),
     the scissors snip once, and the arms fold back into the G. Nothing zooms. Points are in a -1..1 box. */
  const N = 48;
  function resample(pts) {
    const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const out = []; let j = 1;
    for (let k = 0; k < N; k++) { const at = d[d.length - 1] * k / (N - 1); while (j < pts.length - 1 && d[j] < at) j++; const u = (at - d[j - 1]) / ((d[j] - d[j - 1]) || 1); out.push([pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * u, pts[j - 1][1] + (pts[j][1] - pts[j - 1][1]) * u]); }
    return out;
  }
  const arc = (cx, cy, r, a0, a1) => { const o = []; for (let i = 0; i <= 24; i++) { const a = (a0 + (a1 - a0) * i / 24) * Math.PI / 180; o.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } return o; };
  const G_TOP = resample(arc(0, 0, 0.85, -40, -180));
  const G_LOW = resample(arc(0, 0, 0.85, -180, -360).concat([[0.12, 0]]));
  /* arm: once round the ring, then straight through the pivot to the point. side 1 = ring below, blade up */
  const arm = (side) => resample(arc(-0.66, side * 0.44, 0.27, -side * 34, side * 326).concat([[0, 0], [0.95, -side * 0.55]]));
  const ARM_A = arm(1), ARM_B = arm(-1);
  const inOut = (t, a, b) => { const x = Math.max(0, Math.min(1, (t - a) / (b - a))); return x * x * (3 - 2 * x); };
  function mark(x, t, cx, cy, R, colour) {
    const m = inOut(t, 0.35, 0.85) * (1 - inOut(t, 1.35, 1.85));
    const snip = Math.sin(Math.PI * Math.max(0, Math.min(1, (t - 0.9) / 0.4))) * 0.45, shown = inOut(t, 0, 0.35);
    [[G_TOP, ARM_A, 1], [G_LOW, ARM_B, -1]].forEach(([from, to, side]) => {
      const turn = side * snip * m, c = Math.cos(turn), s = Math.sin(turn);
      x.beginPath();
      for (let i = 0; i < Math.max(2, Math.round(N * shown)); i++) {
        const px = from[i][0] + (to[i][0] - from[i][0]) * m, py = from[i][1] + (to[i][1] - from[i][1]) * m, X = cx + (px * c - py * s) * R, Y = cy + (px * s + py * c) * R;
        if (i) x.lineTo(X, Y); else x.moveTo(X, Y);
      }
      x.lineWidth = R * (0.22 - 0.09 * m); x.lineCap = m > 0.5 ? 'round' : 'butt'; x.lineJoin = 'round'; x.strokeStyle = colour; x.stroke();
    });
  }
  /* break long words of the person's own ending into lines that fit */
  function lines(x, text, max) {
    const out = [];
    String(text).split('\n').forEach((para) => { let line = ''; para.split(/\s+/).filter(Boolean).forEach((w) => { const t = line ? line + ' ' + w : w; if (line && x.measureText(t).width > max) { out.push(line); line = w; } else line = t; }); if (line) out.push(line); });
    return out.slice(0, 4);
  }
  function draw(x, o, t, w, h) {
    const [top, bottom, accent, ink] = STYLES[o && o.style] || STYLES.gold, u = Math.min(w, h), cx = w / 2, cy = h / 2;
    x.save(); x.textBaseline = 'middle'; x.textAlign = 'center';
    x.globalAlpha = seg(t, 0, 0.3);
    const bg = x.createLinearGradient(0, 0, w, h); bg.addColorStop(0, top); bg.addColorStop(1, bottom); x.fillStyle = bg; x.fillRect(0, 0, w, h);
    if (o && o.kind === 'text') {   /* the person's own ending: only their words */
      const size = Math.round(u * 0.085), gap = size * 1.3; x.font = '700 ' + size + 'px system-ui,sans-serif'; x.fillStyle = ink;
      lines(x, o.text || '', w * 0.84).forEach((l, i, all) => { const a = seg(t, 0.15 + i * 0.15, 0.7 + i * 0.15); x.globalAlpha = a; x.fillText(l, cx, cy + (i - (all.length - 1) / 2) * gap + (1 - a) * u * 0.05, w * 0.9); });
      x.restore(); return;
    }
    x.globalAlpha = 1; mark(x, t, cx, cy - u * 0.09, u * 0.14, accent);
    const name = String((o && o.name) || '').trim().slice(0, 32), wy = cy + u * 0.16;
    x.globalAlpha = seg(t, 1.5, 1.95); x.fillStyle = ink; x.font = '700 ' + Math.round(u * 0.09) + 'px system-ui,sans-serif'; x.fillText('Genesis', cx, wy);
    if (name) { x.globalAlpha = seg(t, 1.7, 2.1); x.font = '600 ' + Math.round(u * 0.045) + 'px system-ui,sans-serif'; x.fillText(name, cx, wy + u * 0.09, w * 0.86); }
    x.restore();
  }
  const api = { SECONDS: S, STYLES, draw }; g.EdOutro = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
