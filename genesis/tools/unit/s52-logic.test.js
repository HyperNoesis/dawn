const assert = require('assert'), L = require('../../js/ed/s52-logic.js');
/* shift: a textured picture moved by (3, -2) plus a tenth of a pixel is found */
const W = 96, H = 64, pic = (ox, oy) => { const g = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x - ox, v = y - oy; g[y * W + x] = 128 + 70 * Math.sin(u * 0.31) * Math.cos(v * 0.27) + 40 * Math.sin((u + v) * 0.13); } return g; };
const d = L.shift(pic(0, 0), pic(3, -2), W, H, 8); assert(Math.abs(d[0] - 3) < 0.3 && Math.abs(d[1] + 2) < 0.3, d);
/* shake: a shaky path is much steadier once corrected, and the zoom is only as big as needed */
const steps = [[0, 0]]; let t = 0; const raw = [0]; for (let i = 1; i < 120; i++) { const x = 6 * Math.sin(i * 0.9) + 3 * Math.sin(i * 2.3) + i * 0.05; steps.push([x - t, 0]); t = x; raw.push(x); }
const corr = L.corrections(steps, 8), fixed = raw.map((v, i) => v + corr[i][0]); assert(L.jitter(fixed) < L.jitter(raw) * 0.25, [L.jitter(fixed), L.jitter(raw)]);
const z = L.fitZoom(corr, 480, 854, 1.3); assert(z.zoom > 1 && z.zoom < 1.3, z.zoom); const tight = L.fitZoom([[400, 0]], 480, 854, 1.1); assert(tight.zoom === 1.1 && Math.abs(tight.corr[0][0]) < 480 * 0.06);
/* flicker: a steady level with fast swings becomes steady; a slow fade stays a fade */
const lum = Array.from({ length: 90 }, (_, i) => 100 + i * 0.5 + 25 * Math.sin(i * 1.7)), g = L.flickerGains(lum, 6), after = lum.map((v, i) => v * g[i]);
const spread = (a) => Math.max(...a.slice(10, 80)) - Math.min(...a.slice(10, 80)); assert(L.jitter(after) < L.jitter(lum) * 0.3 && after[85] > after[5] + 30, [L.jitter(after), L.jitter(lum)]);
/* noise: a flat patch with noise gets closer to flat, an edge stays sharp */
let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
const N = 40, mk = () => { const a = new Uint8ClampedArray(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, v = (x < 20 ? 60 : 190) + rnd() * 40; a[i] = a[i + 1] = a[i + 2] = v; a[i + 3] = 255; } return a; };
const f1 = mk(), f2 = mk(), o1 = new Uint8ClampedArray(N * N * 4), o2 = new Uint8ClampedArray(N * N * 4); L.denoise(f1, null, o1, N, N, 12); L.denoise(f2, o1, o2, N, N, 12);
const sd = (a) => { const v = []; for (let y = 5; y < 35; y++) for (let x = 3; x < 17; x++) v.push(a[(y * N + x) * 4]); const m = v.reduce((p, q) => p + q) / v.length; return Math.sqrt(v.reduce((p, q) => p + (q - m) * (q - m), 0) / v.length); };
assert(sd(o2) < sd(f2) * 0.5, [sd(o2), sd(f2)]); assert(Math.abs(o2[(20 * N + 24) * 4] - o2[(20 * N + 15) * 4]) > 100, 'edge kept');
/* low light */
const gm = L.gammaFor(30, 100); assert(gm < 0.7 && gm >= 0.4); assert(L.gammaFor(200, 100) === 1); const lut = L.liftCurve(gm); assert(lut[30] > 70 && lut[255] === 255 && Math.abs(lut[240] - 240) < 8);
console.log('s52 logic OK');
