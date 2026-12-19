/* Step 3.17 maths, with no screen or browser in it so it can be tested on its own:
   camera shake (F509), noise (F510), flicker (F511), low light (F515). */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- F509 ---------- */
  function shiftIn(a, b, w, h, reach, r) {
    const cost = [], N = 2 * reach + 1; let best = Infinity, bi = 0;
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) {
      let s = 0, n = 0;
      for (let y = r[1]; y < r[3]; y += 2) for (let x = r[0]; x < r[2]; x += 2) { s += Math.abs(a[y * w + x] - b[(y + dy) * w + x + dx]); n++; }
      s = s / n + 0.1 * (Math.abs(dx) + Math.abs(dy)); /* where the picture offers nothing to hold on to, prefer the smaller move */
      cost.push(s); if (s < best) { best = s; bi = cost.length - 1; }
    }
    const bx = bi % N, by = (bi / N) | 0, at = (x, y) => cost[clamp(y, 0, N - 1) * N + clamp(x, 0, N - 1)];
    const sub = (l, c, r2) => { const d = l - 2 * c + r2; return d > 1e-6 ? clamp(0.5 * (l - r2) / d, -0.5, 0.5) : 0; };
    return [bx - reach + sub(at(bx - 1, by), best, at(bx + 1, by)), by - reach + sub(at(bx, by - 1), best, at(bx, by + 1))];
  }
  /* how far the picture moved from grey frame a to grey frame b (w x h), in pixels, with a sub-pixel step. The whole picture counts,
     which holds up best against a moving subject; where it offers nothing to hold on to, the smaller move wins. */
  function shift(a, b, w, h, reach) { const m = reach + 2; return shiftIn(a, b, w, h, reach, [m, m, w - m, h - m]); }
  function gaussian(path, sigma) {
    const r = Math.max(1, Math.ceil(sigma * 3)), k = [], out = []; let tot = 0;
    for (let i = -r; i <= r; i++) { const g = Math.exp(-i * i / (2 * sigma * sigma)); k.push(g); tot += g; }
    for (let i = 0; i < path.length; i++) { let s = 0; for (let j = -r; j <= r; j++) s += path[clamp(i + j, 0, path.length - 1)] * k[j + r]; out.push(s / tot); }
    return out;
  }
  /* steps[i] = [dx, dy] from frame i-1 to i (steps[0] = [0, 0]). -> how far to move each frame to take the shake out */
  function corrections(steps, sigma) {
    let x = 0, y = 0; const tx = [], ty = [];
    steps.forEach((s) => { x += s[0]; y += s[1]; tx.push(x); ty.push(y); });
    const sx = gaussian(tx, sigma), sy = gaussian(ty, sigma);
    return tx.map((_, i) => [sx[i] - tx[i], sy[i] - ty[i]]);
  }
  /* zoom that hides the moved edges; a correction that would need more than `cap` is trimmed to what the zoom can hide */
  function fitZoom(corr, w, h, cap) {
    let mx = 0, my = 0; corr.forEach((c) => { mx = Math.max(mx, Math.abs(c[0]) / w); my = Math.max(my, Math.abs(c[1]) / h); });
    const need = 1 + 2 * Math.max(mx, my) * 1.02, zoom = Math.min(need, cap), room = (zoom - 1) / 2 / 1.02;
    return { zoom, corr: corr.map((c) => [clamp(c[0], -room * w, room * w), clamp(c[1], -room * h, room * h)]) };
  }
  /* how jumpy a path is: the spread of its frame-to-frame changes, in pixels */
  const jitter = (path) => { const d = path.slice(1).map((p, i) => p - path[i]), m = d.reduce((a, b) => a + b, 0) / d.length; return Math.sqrt(d.reduce((a, b) => a + (b - m) * (b - m), 0) / d.length); };

  /* ---------- F511 ---------- */
  /* gain for each frame that brings its brightness to the local median: fast ups and downs go, slow changes (a sunset) stay */
  function flickerGains(luma, win) {
    const med = luma.map((_, i) => { const s = luma.slice(Math.max(0, i - win), i + win + 1).sort((p, q) => p - q); return s[s.length >> 1]; });
    const sm = gaussian(med, Math.max(1, win / 2));
    return luma.map((v, i) => clamp(sm[i] / Math.max(1, v), 0.65, 1.5));
  }

  /* ---------- F510 ---------- */
  /* cur, prev (the last cleaned frame, or null), out: RGBA bytes. `level` is how big the noise is, in brightness steps (about 8 to 16).
     Neighbours that look alike are averaged (3x3); where the last frame matches closely over the whole 3x3 patch it is mixed in too,
     and wherever something moved it is left out, so moving things do not smear. */
  const tabs = new Map();
  function tables(level) {
    let t = tabs.get(level); if (t) return t; t = { sp: new Float32Array(256), tm: new Float32Array(256) };
    const ss = 1 / (2 * (1.6 * level) ** 2), st = 1 / (2 * (1.1 * level) ** 2);
    for (let d = 0; d < 256; d++) { t.sp[d] = Math.exp(-d * d * ss); t.tm[d] = 0.8 * Math.exp(-d * d * st); } tabs.set(level, t); return t;
  }
  function denoise(cur, prev, out, w, h, level) {
    const T = tables(level), sp = T.sp, tm = T.tm; let dd = null;
    if (prev) { dd = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) { const i = k * 4; dd[k] = (Math.abs(cur[i] - prev[i]) + Math.abs(cur[i + 1] - prev[i + 1]) + Math.abs(cur[i + 2] - prev[i + 2])) / 3; } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4; let r = 0, g = 0, b = 0, t = 0, md = 0, mn = 0;
      const lc = cur[i] + cur[i + 1] + cur[i + 2];
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx; if (xx < 0 || xx >= w) continue; const j = (yy * w + xx) * 4, d = Math.abs(cur[j] + cur[j + 1] + cur[j + 2] - lc) / 3, wt = sp[d | 0] * (dx || dy ? 1 : 1.5);
          r += cur[j] * wt; g += cur[j + 1] * wt; b += cur[j + 2] * wt; t += wt; if (dd) { md += dd[yy * w + xx]; mn++; }
        }
      }
      r /= t; g /= t; b /= t;
      if (dd) { const a = tm[(md / mn) | 0]; r += (prev[i] - r) * a; g += (prev[i + 1] - g) * a; b += (prev[i + 2] - b) * a; }
      out[i] = r; out[i + 1] = g; out[i + 2] = b; out[i + 3] = 255;
    }
    return out;
  }

  /* ---------- F515 ---------- */
  /* exponent that moves a frame of mean brightness `mean` (0..255) towards `target` (0..255); never darkens */
  const gammaFor = (mean, target) => clamp(Math.log(target / 255) / Math.log(Math.max(4, mean) / 255), 0.4, 1);
  /* 256-entry curve: shadows lifted by x^gamma, highlights left alone */
  function liftCurve(gamma) {
    const lut = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) { const x = i / 255, s = clamp((x - 0.55) / 0.4, 0, 1), k = s * s * (3 - 2 * s); lut[i] = Math.round(255 * ((1 - k) * Math.pow(x, gamma) + k * x)); }
    return lut;
  }

  const api = { shift, gaussian, corrections, fitZoom, jitter, flickerGains, denoise, gammaFor, liftCurve };
  root.EdEnhanceLogic = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
