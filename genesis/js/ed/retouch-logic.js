/* Step 3.18 pure logic (Node-tested): which face-mesh points are kept, the regions built from them, interpolation over time, and the maths
   that maps source pictures to the canvas. Landmark numbers are MediaPipe FaceMesh (468 points). */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const DEG = Math.PI / 180;
  const IDX = {
    oval: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109],
    eyeL: [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
    eyeR: [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398],
    browL: [70, 63, 105, 66, 107, 55, 65, 52, 53, 46], browR: [300, 293, 334, 296, 336, 285, 295, 282, 283, 276],
    lipsOut: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185],
    lipsIn: [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191]
  };
  const KEEP = Array.from(new Set([].concat(IDX.oval, IDX.eyeL, IDX.eyeR, IDX.browL, IDX.browR, IDX.lipsOut, IDX.lipsIn))).sort((a, b) => a - b);
  const SLOT = {}; KEEP.forEach((k, i) => { SLOT[k] = i; });
  const Q = 2000; /* stored precision: 1/2000 of the picture */

  /* a MediaPipe face (array of {x,y}) -> flat integer array of the kept points */
  const pack = (lm) => { const o = new Array(KEEP.length * 2); KEEP.forEach((k, i) => { const p = lm[k] || { x: 0, y: 0 }; o[i * 2] = Math.round(p.x * Q); o[i * 2 + 1] = Math.round(p.y * Q); }); return o; };
  const pt = (f, k) => [f[SLOT[k] * 2] / Q, f[SLOT[k] * 2 + 1] / Q];
  const loop = (f, list) => list.map((k) => pt(f, k));
  const centroid = (poly) => { let x = 0, y = 0; poly.forEach((p) => { x += p[0]; y += p[1]; }); return [x / poly.length, y / poly.length]; };
  /* grow or shrink a polygon about its centre; aspect corrects for a non-square picture so the change is even on screen */
  const scale = (poly, k) => { const c = centroid(poly); return poly.map((p) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]); };

  /* regions of one packed face, in 0..1 picture coordinates. sw/sh = source pixel size (for even offsets). */
  function regions(f, sw, sh) {
    const asp = sw / sh, oval = loop(f, IDX.oval), eyeL = loop(f, IDX.eyeL), eyeR = loop(f, IDX.eyeR);
    const eyeCorner = (a, b) => [pt(f, a), pt(f, b)];
    const [oL, iL] = eyeCorner(33, 133), [iR, oR] = eyeCorner(362, 263);
    const roll = Math.atan2((oR[1] - oL[1]), (oR[0] - oL[0]) * asp);
    const down = [-Math.sin(roll) / asp, Math.cos(roll)]; /* the face's own "down", in picture units */
    const under = (lower, a, b) => {
      const w = Math.hypot((b[0] - a[0]) * asp, b[1] - a[1]) * 1, off = w * 0.42, pts = lower.map((k) => pt(f, k));
      const low = pts.map((p) => [p[0] + down[0] * off * 0.1, p[1] + down[1] * off * 0.1]), far = pts.map((p) => [p[0] + down[0] * off, p[1] + down[1] * off]);
      return low.concat(far.reverse());
    };
    const xs = oval.map((p) => p[0]), ys = oval.map((p) => p[1]);
    return {
      bbox: { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) },
      skin: oval,
      holes: [scale(eyeL, 1.35), scale(eyeR, 1.35), scale(loop(f, IDX.browL), 1.2), scale(loop(f, IDX.browR), 1.2), scale(loop(f, IDX.lipsOut), 1.12)],
      eyes: [scale(eyeL, 0.8), scale(eyeR, 0.8)],
      teeth: scale(loop(f, IDX.lipsIn), 0.88),
      lips: loop(f, IDX.lipsOut), mouth: loop(f, IDX.lipsIn),
      brows: [loop(f, IDX.browL), loop(f, IDX.browR)],
      /* cheeks come from points already stored, so faces found earlier work too */
      cheeks: [[33, 61, 234], [263, 291, 454]].map((tri) => centroid(tri.map((k) => pt(f, k)))),
      under: [under([133, 155, 154, 153, 145, 144, 163, 7, 33], oL, iL), under([362, 382, 381, 380, 374, 373, 390, 249, 263], iR, oR)],
      roll: roll / DEG
    };
  }

  /* T = { step, faces: [ [packedFace, ...] per sample ] }. Faces are paired by position in the list. */
  function faceAt(T, lt) {
    if (!T || !T.faces || !T.faces.length) return [];
    const n = T.faces.length, u = clamp(lt / T.step, 0, n - 1), i = Math.floor(u), j = Math.min(n - 1, i + 1), a = T.faces[i], b = T.faces[j], k = u - i, out = [];
    const near = k < 0.5 ? a : b;
    for (let q = 0; q < Math.max(a.length, b.length); q++) {
      if (a[q] && b[q] && i !== j) out.push(a[q].map((v, m) => v + (b[q][m] - v) * k));
      else if (near[q]) out.push(near[q]);
      else if (a[q] || b[q]) { /* seen on one side only: hold it for up to half a step */ const hold = a[q] || b[q]; if (Math.abs((a[q] ? i : j) - u) <= 0.6) out.push(hold); }
    }
    return out;
  }
  /* F529: 'left' or 'right' keeps one person. A lone face is judged against the line between the two people.
     Assumes they do not swap sides. */
  const midX = (face) => centroid(loop(face, IDX.oval))[0];
  function middle(T) {
    let sum = 0, n = 0;
    ((T && T.faces) || []).forEach((s) => { if (s.length === 2) { sum += (midX(s[0]) + midX(s[1])) / 2; n++; } });
    return n ? sum / n : null;
  }
  function pick(faces, who, mid) {
    if (who !== 'left' && who !== 'right') return faces;
    if (mid == null) return faces;
    return faces.filter((f) => (midX(f) < mid) === (who === 'left'));
  }
  const coverage = (T) => (T && T.faces && T.faces.length ? T.faces.filter((s) => s.length).length / T.faces.length : 0);

  /* source picture point (u,v) -> canvas pixel; the inverse of EdMaskGeom.canvasToSource */
  function sourceToCanvas(box, tf, crop, u, v) {
    const c = Object.assign({ l: 0, t: 0, r: 0, b: 0 }, crop || {}), nx = (u - c.l) / (1 - c.l - c.r), ny = (v - c.t) / (1 - c.t - c.b);
    let lx = (nx - 0.5) * box.w, ly = (ny - 0.5) * box.h; if (tf && tf.fx) lx = -lx; if (tf && tf.fy) ly = -ly;
    const a = (box.r || 0) * DEG; return [box.cx + lx * Math.cos(a) - ly * Math.sin(a), box.cy + lx * Math.sin(a) + ly * Math.cos(a)];
  }

  const DEFAULT = { on: true, skin: 0.4, tone: 0.3, teeth: 0.3, eyes: 0.2, under: 0.3, label: { on: false, text: 'Retouched', pos: 'br' } };
  const LABELS = ['Retouched', 'Beauty filter applied', 'Retouched with Genesis'];

  /* a made-up face for tests: every kept point placed on ellipses of the right shape */
  function syntheticFace(cx, cy, size) {
    const lm = [], put = (k, x, y) => { lm[k] = { x, y }; }, a = size / 2, b = size * 0.62;
    IDX.oval.forEach((k, i) => { const p = 2 * Math.PI * i / IDX.oval.length; put(k, cx + a * Math.sin(p), cy - b * Math.cos(p)); });
    const ring = (list, ex, ey, rx, ry, fromLeft) => list.forEach((k, i) => { const p = Math.PI - 2 * Math.PI * i / list.length; put(k, ex + rx * Math.cos(p), ey + ry * Math.sin(p)); });
    ring(IDX.eyeL, cx - a * 0.42, cy - b * 0.12, a * 0.2, a * 0.08); ring(IDX.eyeR, cx + a * 0.42, cy - b * 0.12, a * 0.2, a * 0.08);
    const brow = (list, ex) => list.forEach((k, i) => { const p = 2 * Math.PI * i / list.length; put(k, ex + a * 0.24 * Math.cos(p), cy - b * 0.3 + a * 0.03 * Math.sin(p)); });
    brow(IDX.browL, cx - a * 0.42); brow(IDX.browR, cx + a * 0.42);
    ring(IDX.lipsOut, cx, cy + b * 0.45, a * 0.32, a * 0.14); ring(IDX.lipsIn, cx, cy + b * 0.45, a * 0.26, a * 0.06);
    return lm;
  }
  const api = { IDX, KEEP, pack, regions, middle, pick, faceAt, coverage, sourceToCanvas, scale, centroid, DEFAULT, LABELS, syntheticFace, Q };
  root.EdRetouchLogic = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
