/* Step 3.6 core (no DOM, Node-tested): everything the mask tools compute.
   F202 mask tracking      -> trackBox (template matching, translation + scale)
   F212 object cutout      -> wandSegment (tap anything: colour region growing with edge stop)
   F213 brush cutout       -> seededSegment (paint inside / outside, colour models + smoothing)
   F214 sky replacement    -> skyMask (colour, brightness, texture and "connected to the top" rules)
   Honest limits: these are classical image methods that run on any phone with no model download. They are good on clear subjects and
   plain skies and are not a substitute for a trained matting model on hair, glass or busy scenes. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ---------- small helpers ---------- */
  function gray(rgba, w, h) { const g = new Uint8Array(w * h); for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8; return g; }
  /* box blur of a 0..255 field, radius r, in place via temp */
  function blur(src, w, h, r) {
    if (r < 1) return src; const tmp = new Float32Array(w * h), out = new Uint8Array(w * h), k = 2 * r + 1;
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += src[y * w + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { tmp[y * w + x] = s / k; s += src[y * w + clamp(x + r + 1, 0, w - 1)] - src[y * w + clamp(x - r, 0, w - 1)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = Math.round(s / k); s += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x]; } }
    return out;
  }
  /* keep only the 4-connected region of mask (0/255) that contains any seed; seeds = [[x,y],...] */
  function keepConnected(mask, w, h, seeds) {
    const out = new Uint8Array(w * h), st = [];
    seeds.forEach(([sx, sy]) => { sx = clamp(Math.round(sx), 0, w - 1); sy = clamp(Math.round(sy), 0, h - 1); if (mask[sy * w + sx] && !out[sy * w + sx]) { out[sy * w + sx] = 255; st.push(sy * w + sx); } });
    while (st.length) { const p = st.pop(), x = p % w, y = (p / w) | 0;
      if (x > 0 && mask[p - 1] && !out[p - 1]) { out[p - 1] = 255; st.push(p - 1); } if (x < w - 1 && mask[p + 1] && !out[p + 1]) { out[p + 1] = 255; st.push(p + 1); }
      if (y > 0 && mask[p - w] && !out[p - w]) { out[p - w] = 255; st.push(p - w); } if (y < h - 1 && mask[p + w] && !out[p + w]) { out[p + w] = 255; st.push(p + w); } }
    return out;
  }
  /* fill enclosed holes (background regions not connected to the border) that are smaller than maxFrac of the picture, so an object
     inside a tapped background is not swallowed by it */
  function fillHoles(mask, w, h, maxFrac) {
    maxFrac = maxFrac == null ? 0.12 : maxFrac;
    const inv = new Uint8Array(w * h); for (let i = 0; i < inv.length; i++) inv[i] = mask[i] ? 0 : 255;
    const seen = new Uint8Array(w * h), out = Uint8Array.from(mask), limit = maxFrac * w * h;
    for (let s0 = 0; s0 < inv.length; s0++) {
      if (!inv[s0] || seen[s0]) continue; const st = [s0], reg = []; let border = false; seen[s0] = 1;
      while (st.length) { const p = st.pop(); reg.push(p); const x = p % w, y = (p / w) | 0; if (x === 0 || y === 0 || x === w - 1 || y === h - 1) border = true;
        if (x > 0 && inv[p - 1] && !seen[p - 1]) { seen[p - 1] = 1; st.push(p - 1); } if (x < w - 1 && inv[p + 1] && !seen[p + 1]) { seen[p + 1] = 1; st.push(p + 1); }
        if (y > 0 && inv[p - w] && !seen[p - w]) { seen[p - w] = 1; st.push(p - w); } if (y < h - 1 && inv[p + w] && !seen[p + w]) { seen[p + w] = 1; st.push(p + w); } }
      if (!border && reg.length <= limit) for (const p of reg) out[p] = 255;
    }
    return out;
  }
  function majority(mask, w, h, passes) {
    let a = mask; for (let n = 0; n < (passes || 1); n++) { const b = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < w && yy < h && a[yy * w + xx]) c++; } b[y * w + x] = c >= 5 ? 255 : 0; } a = b; }
    return a;
  }
  const coverage = (m) => { let n = 0; for (let i = 0; i < m.length; i++) if (m[i]) n++; return n / m.length; };
  function bounds(m, w, h) { let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }; }

  /* ---------- F212 tap anything ---------- */
  /* Grow a region from (sx, sy) over pixels whose colour stays close to the running average of the region.
     tol 0..1 (0.25 is a good start). Edges (strong local gradient) stop the growth so a subject does not leak into a similar background. */
  function wandSegment(rgba, w, h, sx, sy, tol) {
    tol = clamp(tol == null ? 0.25 : tol, 0.02, 1); sx = clamp(Math.round(sx), 0, w - 1); sy = clamp(Math.round(sy), 0, h - 1);
    const lim = tol * 160, g = gray(rgba, w, h), mask = new Uint8Array(w * h), st = [sy * w + sx];
    /* seed colour = average of a 5x5 patch so video noise does not pick a stray pixel */
    let r = 0, gg = 0, b = 0, n = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = clamp(sx + dx, 0, w - 1), y = clamp(sy + dy, 0, h - 1), i = (y * w + x) * 4; r += rgba[i]; gg += rgba[i + 1]; b += rgba[i + 2]; n++; }
    let mr = r / n, mg = gg / n, mb = b / n, cnt = 1; mask[st[0]] = 255;
    const edge = (p, q) => Math.abs(g[p] - g[q]) > 28 + tol * 60;
    while (st.length) {
      const p = st.pop(), x = p % w, y = (p / w) | 0, nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb) { if (q < 0 || mask[q]) continue; const i = q * 4, d = Math.hypot(rgba[i] - mr, rgba[i + 1] - mg, rgba[i + 2] - mb);
        if (d <= lim && !edge(p, q)) { mask[q] = 255; st.push(q); cnt++; mr += (rgba[i] - mr) / Math.min(cnt, 400); mg += (rgba[i + 1] - mg) / Math.min(cnt, 400); mb += (rgba[i + 2] - mb) / Math.min(cnt, 400); } }
    }
    return fillHoles(majority(mask, w, h, 1), w, h);
  }

  /* ---------- F213 paint to cut out ---------- */
  /* fg / bg = arrays of [x, y] points the person painted (inside / outside). Pixels are scored by how much more their colour
     (and distance to the strokes) looks like the inside strokes than the outside strokes. Returns a 0/255 mask of the region that
     is connected to the inside strokes. */
  function seededSegment(rgba, w, h, fg, bg, opts) {
    opts = opts || {}; if (!fg.length) return new Uint8Array(w * h);
    const Q = 5, H = new Float32Array(32 * 32 * 32 * 2), key = (i) => ((rgba[i] >> Q) << 10) | ((rgba[i + 1] >> Q) << 5) | (rgba[i + 2] >> Q);
    const spread = (pts, off) => pts.forEach(([x, y]) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = clamp(Math.round(x) + dx, 0, w - 1), yy = clamp(Math.round(y) + dy, 0, h - 1), k = key((yy * w + xx) * 4); H[k * 2 + off] += 1; } });
    spread(fg, 0); spread(bg, 1);
    let nf = 0, nb = 0; for (let k = 0; k < H.length; k += 2) { nf += H[k]; nb += H[k + 1]; } nf = Math.max(1, nf); nb = Math.max(1, nb);
    /* distance to the nearest stroke point (coarse, via bucketed grid) breaks ties between similar colours */
    const dist = (pts, x, y) => { let m = 1e9; for (let i = 0; i < pts.length; i += Math.max(1, (pts.length / 64) | 0)) { const d = Math.hypot(pts[i][0] - x, pts[i][1] - y); if (d < m) m = d; } return m; };
    const score = new Float32Array(w * h), diag = Math.hypot(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, k = key(p * 4), pf = (H[k * 2] + 0.02) / nf, pb = (H[k * 2 + 1] + 0.02) / nb;
      let s = Math.log(pf / pb); if (bg.length) s += (dist(bg, x, y) - dist(fg, x, y)) / diag * 3; score[p] = s;
    }
    /* smooth the score so single noisy pixels do not punch holes, then threshold at 0 */
    const sc = new Uint8Array(w * h); for (let i = 0; i < sc.length; i++) sc[i] = clamp(128 + score[i] * 20, 0, 255);
    const sm = blur(sc, w, h, opts.smooth == null ? 2 : opts.smooth), mask = new Uint8Array(w * h); for (let i = 0; i < mask.length; i++) mask[i] = sm[i] > 128 ? 255 : 0;
    const out = fillHoles(majority(keepConnected(mask, w, h, fg), w, h, 1), w, h);
    /* the person's own strokes are certain, so they win over the smoothing: paint them in (inside) or out (outside) */
    const force = (pts, v) => pts.forEach(([x, y]) => { for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = clamp(Math.round(x) + dx, 0, w - 1), yy = clamp(Math.round(y) + dy, 0, h - 1); out[yy * w + xx] = v; } });
    force(bg, 0); force(fg, 255); return out;
  }

  /* ---------- F214 sky ---------- */
  /* Soft sky matte 0..255. A pixel counts as sky when it is blue, or bright and nearly colourless (cloud / overcast), is smooth (little texture),
     and is connected to the top of the picture through such pixels. sens 0..1 widens the rules. */
  function skyMask(rgba, w, h, sens) {
    sens = clamp(sens == null ? 0.5 : sens, 0, 1); const g = gray(rgba, w, h), cand = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x, i = p * 4, r = rgba[i], gg = rgba[i + 1], b = rgba[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = mx ? (mx - mn) / mx : 0;
      const blue = b >= r + 8 - sens * 8 && b >= gg - 6 && mx > 90 - sens * 30, cloud = mx > 170 - sens * 40 && sat < 0.18 + sens * 0.12, sunset = r > 150 && r > b + 20 && y < h * 0.45 && sens > 0.6;
      const tex = Math.abs(g[p] - g[x < w - 1 ? p + 1 : p]) + Math.abs(g[p] - g[y < h - 1 ? p + w : p]);
      cand[p] = (blue || cloud || sunset) && tex < 14 + sens * 22 && y < h * (0.55 + sens * 0.35) ? 255 : 0;
    }
    const seeds = []; for (let x = 0; x < w; x++) seeds.push([x, 0], [x, 1]);
    const conn = keepConnected(majority(cand, w, h, 1), w, h, seeds); return blur(conn, w, h, Math.max(1, Math.round(Math.min(w, h) / 60)));
  }

  /* ---------- F202 mask tracking ---------- */
  /* frames = array of gray Uint8Array (w x h). box = { x, y, w, h } in pixels on frame 0. Returns one entry per frame:
     { dx, dy, s } = movement of the box centre in pixels and scale relative to frame 0, plus conf (0..1, lower = the match got poor).
     The template is refreshed slowly so lighting and pose changes do not make it drift or lose the subject. */
  function sad(a, w, tx, ty, tpl, tw, th, step) {
    let s = 0, n = 0; for (let y = 0; y < th; y += step) for (let x = 0; x < tw; x += step) { s += Math.abs(a[(ty + y) * w + tx + x] - tpl[y * tw + x]); n++; } return s / Math.max(1, n);
  }
  function cropGray(a, w, x, y, cw, ch) { const t = new Uint8Array(cw * ch); for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) t[j * cw + i] = a[(y + j) * w + x + i]; return t; }
  function resizeGray(t, tw, th, nw, nh) { const o = new Uint8Array(nw * nh); for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) o[j * nw + i] = t[Math.min(th - 1, Math.floor(j * th / nh)) * tw + Math.min(tw - 1, Math.floor(i * tw / nw))]; return o; }
  function trackBox(frames, w, h, box, opts) {
    opts = opts || {}; const R = opts.radius || Math.max(6, Math.round(Math.min(w, h) * 0.12)), out = [{ dx: 0, dy: 0, s: 1, conf: 1 }];
    let cx = box.x + box.w / 2, cy = box.y + box.h / 2, sc = 1, tw = Math.max(8, Math.round(box.w)), th = Math.max(8, Math.round(box.h));
    tw = Math.min(tw, w - 2); th = Math.min(th, h - 2);
    let tpl = cropGray(frames[0], w, clamp(Math.round(cx - tw / 2), 0, w - tw), clamp(Math.round(cy - th / 2), 0, h - th), tw, th), baseCx = cx, baseCy = cy;
    for (let f = 1; f < frames.length; f++) {
      const a = frames[f]; let best = { d: 1e9, x: cx, y: cy, k: 1 };
      for (const k of [1, 0.96, 1.04]) {
        const kw = clamp(Math.round(tw * k), 8, w - 2), kh = clamp(Math.round(th * k), 8, h - 2), t = k === 1 ? tpl : resizeGray(tpl, tw, th, kw, kh);
        const coarse = Math.max(1, Math.round(R / 6));
        for (let dy = -R; dy <= R; dy += coarse) for (let dx = -R; dx <= R; dx += coarse) {
          const x0 = Math.round(cx + dx - kw / 2), y0 = Math.round(cy + dy - kh / 2); if (x0 < 0 || y0 < 0 || x0 + kw > w || y0 + kh > h) continue;
          const d = sad(a, w, x0, y0, t, kw, kh, 2) * (1 + Math.abs(k - 1) * 0.6); if (d < best.d) best = { d, x: cx + dx, y: cy + dy, k, kw, kh, t };
        }
        if (best.t && best.k === k && coarse > 1) { /* refine around the coarse winner */
          for (let dy = -coarse; dy <= coarse; dy++) for (let dx = -coarse; dx <= coarse; dx++) { const px = best.x + dx, py = best.y + dy, x0 = Math.round(px - kw / 2), y0 = Math.round(py - kh / 2); if (x0 < 0 || y0 < 0 || x0 + kw > w || y0 + kh > h) continue;
            const d = sad(a, w, x0, y0, t, kw, kh, 1) * (1 + Math.abs(k - 1) * 0.6); if (d < best.d) best = { d, x: px, y: py, k, kw, kh, t }; }
        }
      }
      cx = best.x; cy = best.y; if (best.k !== 1) sc = clamp(sc * (1 + (best.k - 1) * 0.5), 0.3, 3);
      const conf = clamp(1 - best.d / 60, 0, 1); out.push({ dx: cx - baseCx, dy: cy - baseCy, s: sc, conf });
      if (conf > 0.6) { const x0 = clamp(Math.round(cx - tw / 2), 0, w - tw), y0 = clamp(Math.round(cy - th / 2), 0, h - th), fresh = cropGray(a, w, x0, y0, tw, th); for (let i = 0; i < tpl.length; i++) tpl[i] = (tpl[i] * 0.8 + fresh[i] * 0.2) | 0; }
    }
    return out;
  }

  /* ---------- compact storage of a mask inside the project file ---------- */
  function rleEncode(mask) { const out = []; let v = 0, n = 0; for (let i = 0; i < mask.length; i++) { const b = mask[i] ? 1 : 0; if (b === v) n++; else { out.push(n); v = b; n = 1; } } out.push(n); return out.join(','); }
  function rleDecode(str, len) { const m = new Uint8Array(len), a = String(str).split(',').map(Number); let v = 0, p = 0; for (const n of a) { if (v) m.fill(255, p, Math.min(len, p + n)); p += n; v ^= 1; } return m; }
  /* mask bitmap record: low-resolution (<= 192 px) copy of the mask over the SOURCE picture */
  const packBitmap = (mask, w, h) => ({ w, h, rle: rleEncode(mask) });
  const unpackBitmap = (b) => rleDecode(b.rle, b.w * b.h);

  /* ---------- keyframe-like interpolation of a tracked path ---------- */
  function trackAt(track, lt) {
    if (!track || !track.length) return { dx: 0, dy: 0, s: 1 };
    if (lt <= track[0].t) return track[0]; const L = track[track.length - 1]; if (lt >= L.t) return L;
    for (let i = 1; i < track.length; i++) if (lt <= track[i].t) { const a = track[i - 1], b = track[i], u = (lt - a.t) / Math.max(1e-6, b.t - a.t); return { dx: a.dx + (b.dx - a.dx) * u, dy: a.dy + (b.dy - a.dy) * u, s: a.s + (b.s - a.s) * u }; }
    return L;
  }

  const api = { gray, blur, keepConnected, fillHoles, majority, coverage, bounds, wandSegment, seededSegment, skyMask, trackBox, rleEncode, rleDecode, packBitmap, unpackBitmap, trackAt };
  root.EdM36Core = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
