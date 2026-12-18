/* Step 3.16 F503: follow a subject in footage. Pure logic, no DOM, so it runs in Node tests.
   A frame is { w, h, d } with d a grey Uint8Array. track() follows a square patch from frame to frame by block matching:
   the patch is compared with every nearby position and the best match wins (zero-mean sum of absolute differences, so a
   change in brightness does not fool it). The result is turned into a short list of ordinary position keyframes. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  /* patch size as a share of the frame width */
  const SIZES = { s: 0.08, m: 0.14, l: 0.22 };

  function gray(rgba, w, h) {
    const d = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < d.length; i++, j += 4) d[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
    return { w, h, d };
  }
  /* copy of a box, edges repeated when the box leaves the frame */
  function cut(f, x0, y0, bw, bh) {
    const o = new Float32Array(bw * bh);
    for (let y = 0; y < bh; y++) {
      const yy = clamp(y0 + y, 0, f.h - 1) * f.w;
      for (let x = 0; x < bw; x++) o[y * bw + x] = f.d[yy + clamp(x0 + x, 0, f.w - 1)];
    }
    return o;
  }
  function stats(t, bw, bh, step) {
    let s = 0, n = 0;
    for (let y = 0; y < bh; y += step) for (let x = 0; x < bw; x += step) { s += t[y * bw + x]; n++; }
    const m = s / n; let e = 0;
    for (let y = 0; y < bh; y += step) for (let x = 0; x < bw; x += step) e += Math.abs(t[y * bw + x] - m);
    return { mean: m, tex: e / n, n };
  }
  /* mean absolute difference between the template and the frame at (x0, y0), both with their means removed */
  function cost(f, t, tmean, bw, bh, x0, y0, step, limit) {
    let s = 0, n = 0;
    for (let y = 0; y < bh; y += step) { const r = (y0 + y) * f.w + x0; for (let x = 0; x < bw; x += step) { s += f.d[r + x]; n++; } }
    const m = s / n, cap = limit * n; let c = 0;
    for (let y = 0; y < bh; y += step) {
      const r = (y0 + y) * f.w + x0, q = y * bw;
      for (let x = 0; x < bw; x += step) { const d = (f.d[r + x] - m) - (t[q + x] - tmean); c += d < 0 ? -d : d; }
      if (c >= cap) return limit;
    }
    return c / n;
  }
  /* best top-left position near (px, py): coarse pass on every second pixel, then a full pass around the winner, then a sub-pixel nudge */
  function search(f, t, bw, bh, px, py, R) {
    const maxX = f.w - bw, maxY = f.h - bh; if (maxX < 0 || maxY < 0) return null;
    const s2 = stats(t, bw, bh, 2), s1 = stats(t, bw, bh, 1);
    const x0 = clamp(Math.round(px) - R, 0, maxX), x1 = clamp(Math.round(px) + R, 0, maxX), y0 = clamp(Math.round(py) - R, 0, maxY), y1 = clamp(Math.round(py) + R, 0, maxY);
    let bx = x0, by = y0, bc = 1e9;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = cost(f, t, s2.mean, bw, bh, x, y, 2, bc); if (c < bc) { bc = c; bx = x; by = y; } }
    const cx = bx, cy = by; bc = 1e9;
    const at = (x, y) => (x < 0 || y < 0 || x > maxX || y > maxY ? 1e9 : cost(f, t, s1.mean, bw, bh, x, y, 1, 1e9));
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) { if (x < 0 || y < 0 || x > maxX || y > maxY) continue; const c = at(x, y); if (c < bc) { bc = c; bx = x; by = y; } }
    const sub = (a, b, c) => { const d = a - 2 * b + c; return d > 1e-9 ? clamp(0.5 * (a - c) / d, -0.5, 0.5) : 0; };
    const ox = bx > 0 && bx < maxX ? sub(at(bx - 1, by), bc, at(bx + 1, by)) : 0, oy = by > 0 && by < maxY ? sub(at(bx, by - 1), bc, at(bx, by + 1)) : 0;
    return { x: bx + ox, y: by + oy, cost: bc, conf: clamp(1 - bc / (s1.tex + 1e-6), 0, 1), tex: s1.tex };
  }

  /* frames: [{ t, g }] in time order; start: centre in frame pixels; opt.box: patch side in pixels */
  function track(frames, start, opt) {
    opt = opt || {};
    const bw = Math.max(8, Math.round(opt.box || 24)), bh = bw, R = opt.radius || Math.max(8, Math.round(bw * 0.9)), minConf = opt.minConf == null ? 0.3 : opt.minConf;
    const f0 = frames[0].g;
    let tx = Math.round(start.x - bw / 2), ty = Math.round(start.y - bh / 2);
    const anchor = cut(f0, tx, ty, bw, bh); let tpl = Float32Array.from(anchor);
    const texture = stats(anchor, bw, bh, 1).tex;
    const pts = [{ t: frames[0].t, x: tx + bw / 2, y: ty + bh / 2, conf: 1 }];
    let lx = tx, ly = ty, vx = 0, vy = 0, miss = 0, lostAt = null, good = 0;
    for (let i = 1; i < frames.length; i++) {
      const f = frames[i].g, grow = 1 + miss;
      const px = clamp(lx + vx, -bw, f.w), py = clamp(ly + vy, -bh, f.h);
      let m = search(f, tpl, bw, bh, px, py, R * grow);
      if (!m || m.conf < minConf) { const a = search(f, anchor, bw, bh, px, py, R * grow); if (a && (!m || a.conf > m.conf)) m = a; }
      if (m && m.conf >= minConf) {
        vx = 0.5 * vx + 0.5 * (m.x - lx); vy = 0.5 * vy + 0.5 * (m.y - ly); lx = m.x; ly = m.y; miss = 0;
        pts.push({ t: frames[i].t, x: lx + bw / 2, y: ly + bh / 2, conf: m.conf }); good = pts.length - 1;
        if (m.conf > 0.7 && opt.adapt !== false) { /* follow slow changes in how the subject looks, never far from the first look */
          const cur = cut(f, Math.round(lx), Math.round(ly), bw, bh);
          for (let k = 0; k < tpl.length; k++) tpl[k] = clamp(0.92 * tpl[k] + 0.08 * cur[k], anchor[k] - 40, anchor[k] + 40);
        }
      } else {
        miss++;
        if (miss >= 3) { pts.length = good + 1; lostAt = pts[good].t; break; }
        pts.push({ t: frames[i].t, x: lx + bw / 2, y: ly + bh / 2, conf: m ? m.conf : 0 });
      }
    }
    return { pts, lostAt, texture, flat: texture < 3, box: bw };
  }

  /* light smoothing that keeps the ends where they are */
  function smooth(a) {
    if (a.length < 3) return a.slice();
    const o = a.slice(); for (let i = 1; i < a.length - 1; i++) o[i] = 0.25 * a[i - 1] + 0.5 * a[i] + 0.25 * a[i + 1];
    return o;
  }
  /* Ramer-Douglas-Peucker on (time, x, y): keeps the points that matter, drops the ones a straight line already explains */
  function simplify(ts, xs, ys, tol) {
    const keep = new Set([0, ts.length - 1]), stack = [[0, ts.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop(); let worst = -1, wd = tol;
      for (let i = a + 1; i < b; i++) {
        const u = (ts[i] - ts[a]) / ((ts[b] - ts[a]) || 1), d = Math.max(Math.abs(xs[a] + (xs[b] - xs[a]) * u - xs[i]), Math.abs(ys[a] + (ys[b] - ys[a]) * u - ys[i]));
        if (d > wd) { wd = d; worst = i; }
      }
      if (worst >= 0) { keep.add(worst); stack.push([a, worst], [worst, b]); }
    }
    return Array.from(keep).sort((p, q) => p - q);
  }
  const r3 = (v) => Math.round(v * 1000) / 1000, r5 = (v) => Math.round(v * 1e5) / 1e5;
  /* pts in frame pixels; the clip keeps its starting place and moves by the subject's movement.
     clipStart: timeline start of the clip, so key times are clip-local. base: the clip's x and y at the first point. */
  function toKeyframes(pts, o) {
    const w = o.w, h = o.h, tol = o.tol == null ? 0.006 : o.tol, ox = pts[0].x, oy = pts[0].y;
    const ts = pts.map((p) => p.t - o.clipStart);
    const dx = smooth(pts.map((p) => (p.x - ox) / w)), dy = smooth(pts.map((p) => (p.y - oy) / h));
    const idx = pts.length > 2 ? simplify(ts, dx, dy, tol) : pts.map((_, i) => i);
    const mk = (arr, base) => idx.map((i) => ({ t: r3(Math.max(0, ts[i])), v: r5(base + arr[i]), e: 'linear' }));
    return { x: mk(dx, o.base.x), y: mk(dy, o.base.y) };
  }
  /* times to sample from a to b inclusive, at about fps, never more than max */
  function sampleTimes(a, b, fps, max) {
    const span = Math.max(0, b - a), n = Math.min(max || 240, Math.max(1, Math.round(span * fps)));
    const out = []; for (let i = 0; i <= n; i++) out.push(a + span * i / n);
    return out;
  }

  const api = { SIZES, gray, cut, search, track, smooth, simplify, toKeyframes, sampleTimes };
  root.EdTrackLogic = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
