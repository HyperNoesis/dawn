/* F512 (photos): deblur by Richardson-Lucy deconvolution of the brightness, assuming a soft (Gaussian) blur. Pure; tests in tools/unit/s65.test.js. */
(function (root) {
  'use strict';
  function kernel(s) { const r = Math.max(1, Math.ceil(s * 2.5)), k = new Float32Array(2 * r + 1); let t = 0; for (let i = -r; i <= r; i++) t += k[i + r] = Math.exp(-i * i / (2 * s * s)); return k.map((v) => v / t); }
  function blur(src, w, h, k) {
    const r = (k.length - 1) / 2, a = new Float32Array(w * h), b = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += k[i + r] * src[y * w + Math.min(w - 1, Math.max(0, x + i))]; a[y * w + x] = s; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += k[i + r] * a[Math.min(h - 1, Math.max(0, y + i)) * w + x]; b[y * w + x] = s; }
    return b;
  }
  /* rgba is changed in place. Each pixel's brightness gain is applied to its colour, limited so noise cannot explode. */
  function deblur(rgba, w, h, sigma, rounds) {
    const k = kernel(sigma), seen = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) seen[i] = 1 + 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2];
    const est = Float32Array.from(seen);
    for (let n = 0; n < rounds; n++) {
      const re = blur(est, w, h, k); for (let i = 0; i < w * h; i++) re[i] = seen[i] / (re[i] || 1);
      const fix = blur(re, w, h, k); for (let i = 0; i < w * h; i++) est[i] *= fix[i];
    }
    for (let i = 0; i < w * h; i++) { const g = Math.min(1.8, Math.max(0.55, est[i] / seen[i])); for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.min(255, Math.max(0, Math.round(rgba[i * 4 + c] * g))); }
    return rgba;
  }
  const api = { kernel, blur, deblur };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.EdDeblur = api;
})(typeof window !== 'undefined' ? window : globalThis);
