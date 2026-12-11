/* D11: .cube 3D LUT parser and trilinear apply. Pure; runs in the page, a worker and Node (unit tests). */
(function (root) {
  'use strict';
  function parse(text) {
    let size = 0; const data = [];
    for (const raw of String(text).split(/\r?\n/)) {
      const l = raw.trim(); if (!l || l[0] === '#') continue;
      if (l.startsWith('LUT_3D_SIZE')) { size = parseInt(l.split(/\s+/)[1], 10); continue; }
      if (/^(TITLE|DOMAIN_MIN|DOMAIN_MAX|LUT_1D_SIZE)/.test(l)) continue;
      const p = l.split(/\s+/).map(Number); if (p.length === 3 && p.every(Number.isFinite)) data.push(p[0], p[1], p[2]);
    }
    if (size < 2 || data.length !== size * size * size * 3) throw new Error('Bad .cube file');
    return { size, data: Float32Array.from(data) };
  }
  /* Trilinear lookup. r, g, b in 0..1. Returns [r, g, b]. */
  function lookup(lut, r, g, b) {
    const n = lut.size, d = lut.data, m = n - 1, f = (v) => Math.min(m, Math.max(0, v * m));
    const x = f(r), y = f(g), z = f(b), x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), x1 = Math.min(m, x0 + 1), y1 = Math.min(m, y0 + 1), z1 = Math.min(m, z0 + 1);
    const tx = x - x0, ty = y - y0, tz = z - z0, at = (i, j, k, c) => d[((k * n + j) * n + i) * 3 + c], out = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const c00 = at(x0, y0, z0, c) * (1 - tx) + at(x1, y0, z0, c) * tx, c10 = at(x0, y1, z0, c) * (1 - tx) + at(x1, y1, z0, c) * tx;
      const c01 = at(x0, y0, z1, c) * (1 - tx) + at(x1, y0, z1, c) * tx, c11 = at(x0, y1, z1, c) * (1 - tx) + at(x1, y1, z1, c) * tx;
      out[c] = (c00 * (1 - ty) + c10 * ty) * (1 - tz) + (c01 * (1 - ty) + c11 * ty) * tz;
    }
    return out;
  }
  /* In place on an RGBA Uint8ClampedArray. amount 0..1 blends toward the graded value. */
  function apply(lut, rgba, amount) {
    const a = amount == null ? 1 : Math.min(1, Math.max(0, amount));
    for (let i = 0; i < rgba.length; i += 4) {
      const o = lookup(lut, rgba[i] / 255, rgba[i + 1] / 255, rgba[i + 2] / 255);
      for (let c = 0; c < 3; c++) rgba[i + c] = Math.round((rgba[i + c] / 255 * (1 - a) + o[c] * a) * 255);
    }
    return rgba;
  }
  const api = { parse, lookup, apply };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else { root.VS = root.VS || {}; root.VS.Lut = api; }
})(typeof self !== 'undefined' ? self : this);
