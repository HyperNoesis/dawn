/* Step 3.19 maths, no browser: link face boxes found at each sample into one track per person (F537), and turn a track into keyframes. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), r5 = (v) => Math.round(v * 1e5) / 1e5, r3 = (v) => Math.round(v * 1e3) / 1e3;
  /* samples: [{ t, faces: [{ x, y, w, h }] }] in sample order, positions as shares of the frame, x y the centre.
     A face joins the nearest open track within maxDist (share of the frame); a track closes after more than `gap` seconds without a match. */
  function linkFaces(samples, o) {
    o = o || {}; const maxDist = o.maxDist || 0.22, gap = o.gap == null ? 0.35 : o.gap, tracks = [];
    samples.forEach((s) => {
      const open = tracks.filter((tr) => s.t - tr.pts[tr.pts.length - 1].t <= gap + 1e-6), used = new Set(), cand = [];
      s.faces.forEach((f, fi) => open.forEach((tr, ti) => { const l = tr.pts[tr.pts.length - 1], d = Math.hypot(f.x - l.x, f.y - l.y); if (d <= maxDist) cand.push([d, fi, ti]); }));
      cand.sort((a, b) => a[0] - b[0]); const doneF = new Set(), doneT = new Set();
      cand.forEach(([d, fi, ti]) => { if (doneF.has(fi) || doneT.has(ti)) return; doneF.add(fi); doneT.add(ti); open[ti].pts.push({ t: s.t, x: s.faces[fi].x, y: s.faces[fi].y, w: s.faces[fi].w, h: s.faces[fi].h }); });
      s.faces.forEach((f, fi) => { if (!doneF.has(fi)) tracks.push({ pts: [{ t: s.t, x: f.x, y: f.y, w: f.w, h: f.h }] }); });
    });
    return tracks.filter((tr) => tr.pts.length >= (o.min || 2));
  }
  function smooth(a) { return a.map((_, i) => (a[Math.max(0, i - 1)] + 2 * a[i] + a[Math.min(a.length - 1, i + 1)]) / 4); }
  /* one blur patch for a track: clip start and length, patch size, and position and scale keyframes in clip time.
     pad: how much bigger than the face the patch is; step: the sample spacing, so the patch is there a little before and after. */
  function patch(tr, o) {
    o = o || {}; const pad = o.pad || 1.5, step = o.step || 0.1, t0 = Math.max(0, tr.pts[0].t - step / 2), t1 = tr.pts[tr.pts.length - 1].t + step / 2, n = tr.pts.length;
    const xs = smooth(tr.pts.map((p) => p.x)), ys = smooth(tr.pts.map((p) => p.y)), ws = smooth(tr.pts.map((p) => p.w)), maxW = Math.max(...ws), ar = tr.pts.reduce((a, p) => a + p.h / p.w, 0) / n * (o.aspect || 1);
    const tol = o.tol == null ? 0.004 : o.tol; const keep = [0]; /* keep a point when straight-line interpolation from the last kept one is off */
    for (let i = 1; i < n - 1; i++) { const a = keep[keep.length - 1], b = i + 1, f = (tr.pts[i].t - tr.pts[a].t) / Math.max(1e-6, tr.pts[b].t - tr.pts[a].t); const ex = xs[a] + (xs[b] - xs[a]) * f, ey = ys[a] + (ys[b] - ys[a]) * f, es = ws[a] + (ws[b] - ws[a]) * f; if (Math.abs(ex - xs[i]) > tol || Math.abs(ey - ys[i]) > tol || Math.abs(es - ws[i]) / maxW > 0.04) keep.push(i); }
    keep.push(n - 1);
    const k = (arr, f) => keep.map((i) => ({ t: r3(Math.max(0, tr.pts[i].t - t0)), v: r5(f(arr[i], i)), e: 'linear' }));
    return { start: t0, dur: Math.max(0.2, t1 - t0), w: r5(maxW * pad), ar: r5(ar), kf: { x: k(xs, (v) => v - 0.5), y: k(ys, (v) => v - 0.5), s: k(ws, (v) => v / maxW) } };
  }
  const api = { linkFaces, patch }; root.EdTrackLogic2 = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
