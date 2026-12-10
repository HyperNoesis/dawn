/* ITU-R BS.1770-4 integrated loudness (LUFS) with K-weighting and the two gates. Pure, no DOM.
   measure(channels[], sampleRate) -> LUFS (or -Infinity for silence). Channels are Float32Arrays, equal weight (mono/stereo). */
(function (root) {
  'use strict';
  function coeffs(fs) {
    // Shelving + high-pass stages, computed for any sample rate (BS.1770 reference values are for 48 kHz).
    const f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
    let K = Math.tan(Math.PI * f0 / fs), Vh = Math.pow(10, G / 20), Vb = Math.pow(Vh, 0.4996667741545416);
    let a0 = 1 + K / Q + K * K;
    const s1 = { b: [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0], a: [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0] };
    const f1 = 38.13547087602444, Q1 = 0.5003270373238773; K = Math.tan(Math.PI * f1 / fs);
    a0 = 1 + K / Q1 + K * K;
    const s2 = { b: [1, -2, 1], a: [1, 2 * (K * K - 1) / a0, (1 - K / Q1 + K * K) / a0] };
    return [s1, s2];
  }
  function kweight(x, fs) {
    let y = x;
    coeffs(fs).forEach((c) => { const o = new Float32Array(y.length); let z1 = 0, z2 = 0;
      for (let i = 0; i < y.length; i++) { const v = y[i], r = c.b[0] * v + z1; z1 = c.b[1] * v - c.a[1] * r + z2; z2 = c.b[2] * v - c.a[2] * r; o[i] = r; }
      y = o; });
    return y;
  }
  function measure(channels, fs) {
    const w = channels.map((c) => kweight(c, fs)), N = w[0].length, blk = Math.round(0.4 * fs), hop = Math.round(0.1 * fs);
    if (N < blk) return -Infinity;
    const ms = [];
    for (let s = 0; s + blk <= N; s += hop) { let sum = 0; for (let c = 0; c < w.length; c++) { let e = 0; const x = w[c]; for (let i = s; i < s + blk; i++) e += x[i] * x[i]; sum += e / blk; } ms.push(sum); }
    const L = (z) => -0.691 + 10 * Math.log10(z);
    const abs = ms.filter((z) => L(z) > -70); if (!abs.length) return -Infinity;
    const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
    const g = abs.filter((z) => L(z) > rel); if (!g.length) return -Infinity;
    return L(g.reduce((a, b) => a + b, 0) / g.length);
  }
  root.GenesisLoudness = { measure };
  if (typeof module !== 'undefined') module.exports = root.GenesisLoudness;
})(typeof window !== 'undefined' ? window : globalThis);
