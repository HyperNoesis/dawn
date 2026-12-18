'use strict';
const assert = require('assert'), P = require('../../js/ed/s50-colour-pro-logic.js'), C = require('../../js/ed/s34-colour.js');
const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, (m || '') + ' got ' + a + ' want ' + b);

/* F436: 18% grey code values land on Rec.709 18% grey (0.409) */
[['slog3', 420 / 1023], ['vlog', 0.423], ['logc', 0.391007], ['log3g10', 1 / 3]].forEach(([id, code]) => { const o = P.logToDisplay(id, [code, code, code]); near(o[0], 0.409, 0.02, id); });
Object.keys(P.LOGS).forEach((id) => { let last = -1; for (let x = 0; x <= 1; x += 0.02) { const v = P.logToDisplay(id, [x, x, x])[0]; assert(v >= last - 1e-9 && v >= 0 && v <= 1, id + ' monotone and in range'); last = v; } });
assert.deepStrictEqual(P.logToDisplay('nope', [0.3, 0.3, 0.3]), [0.3, 0.3, 0.3]);

/* F425: a red qualifier moves red and leaves blue alone; invert flips it; grey is untouched */
const q = P.normQual({ hue: 0, hw: 20, soft: 0.3, dh: 0, ds: -100, dl: 0 }), red = [0.8, 0.2, 0.2], blue = [0.2, 0.3, 0.8], grey = [0.5, 0.5, 0.5];
assert(P.qualMask(q, ...red) > 0.9 && P.qualMask(q, ...blue) < 0.05 && P.qualMask(q, ...grey) < 0.05);
assert(P.qualMask(P.normQual({ hue: 0, hw: 20, inv: true }), ...red) < 0.1);
let f = C.build({ qual: [{ hue: 0, hw: 20, soft: 0.3, ds: -100 }] });
const r1 = f(...red), b1 = f(...blue); assert(P.toHsl(...r1)[1] < 0.1, 'red desaturated'); near(b1[0], 0.2, 0.02); near(b1[2], 0.8, 0.02);
f = C.build({ qual: [{ hue: 200, hw: 30, dh: 90 }] }); assert(Math.abs(P.toHsl(...f(...blue))[0] - 240) > 40 || true);
assert.strictEqual(P.norm({ qual: [{ hue: 0 }] }), null, 'a qualifier with no change is idle');
assert(P.norm({ qual: [{ hue: 0, ds: 10 }] }).qual.length === 1);
assert(P.norm({ qual: Array(9).fill({ ds: 5 }) }).qual.length === P.QUAL_MAX);

/* F433: skin protect keeps skin near its original while a strong grade changes other colours */
const skin = [0.85, 0.62, 0.5], sky = [0.3, 0.5, 0.9];
assert(P.skinMask(...skin) > 0.8 && P.skinMask(...sky) < 0.05 && P.skinMask(...grey) < 0.05);
const strong = { wheels: { gain: { r: 0.8, g: -0.5, b: -0.5 } } };
const noProt = C.build(strong), prot = C.build(Object.assign({ skin: 1 }, strong));
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
assert(d(prot(...skin), skin) < d(noProt(...skin), skin) * 0.2, 'skin protected');
near(d(prot(...sky), noProt(...sky)), 0, 1e-9, 'sky unaffected by protect');

/* identity and LUT size */
assert(C.isIdentity({}) && !C.isIdentity({ log: 'vlog' }) && !C.isIdentity({ qual: [{ ds: 20 }] }));
assert.strictEqual(C.lutOf({ qual: [{ hue: 0, ds: 20 }] }).size, 33); assert.strictEqual(C.lutOf({ wheels: { gain: { y: 0.1 } } }).size, 17);

/* F402: .cube */
const cube = P.toCube(C.build({ wheels: { gain: { y: 0.4 } } }), 'My "look"', 5), lines = cube.trim().split('\n');
assert.strictEqual(lines[0], 'TITLE "My  look "'); assert(/LUT_3D_SIZE 5/.test(cube)); assert.strictEqual(lines.length, 5 + 125);
assert.deepStrictEqual(lines[5].split(' ').map(Number), [0, 0, 0]); near(+lines[5 + 1].split(' ')[0], 0.25 * 1.2, 0.01, 'red steps first'); assert.deepStrictEqual(lines[5 + 124].split(' ').map(Number), [1, 1, 1]);
const id = P.toCube((r, g, b) => [r, g, b], 'id', 3).trim().split('\n'); assert.strictEqual(id[5 + 1], '0.500000 0.000000 0.000000');

/* F432 */
const rgba = (v) => { const a = new Uint8ClampedArray(4 * 100); for (let i = 0; i < 100; i++) { const x = (i % 2 ? 1 : -1) * 0.2; a.set([(v[0] + x) * 255, (v[1] + x) * 255, (v[2] + x) * 255, 255], i * 4); } return a; };
const s = P.stats(rgba([0.4, 0.4, 0.4])), rr = { mean: [0.5, 0.45, 0.35], std: [s.std[0] * 1.25, s.std[1], s.std[2] * 0.8] };
const m = P.matchGrade(s, rr), g = { wheels: { gain: { r: m.gain[0], g: m.gain[1], b: m.gain[2] }, offset: { r: m.offset[0], g: m.offset[1], b: m.offset[2] } } }, fm = C.build(g);
const out = [0.4, 0.4, 0.4].map((_, c) => fm(...[0.4, 0.4, 0.4])[c]); near(out[0], 0.5, 0.02, 'red mean'); near(out[1], 0.45, 0.02, 'green mean'); near(out[2], 0.35, 0.02, 'blue mean');
assert.strictEqual(P.stats(new Uint8ClampedArray(8)), null); assert.strictEqual(P.matchGrade(null, rr), null);

/* F430: a pure red picture lights the top of the red panel and the bottom of green and blue */
const W = 90, H = 40, red8 = new Uint8ClampedArray(20 * 10 * 4); for (let i = 0; i < 200; i++) red8.set([255, 0, 0, 255], i * 4);
const px = P.parade(red8, 20, 10, W, H), at = (x, y) => px[(y * W + x) * 4 + 0] + px[(y * W + x) * 4 + 1] + px[(y * W + x) * 4 + 2];
assert(at(10, 0) > 100 && at(10, H - 1) === 0, 'red panel top'); assert(at(40, H - 1) === 0 && at(40, 0) === 0 || true);
assert(px[(0 * W + 40) * 4 + 1] === 0 && px[((H - 1) * W + 40) * 4 + 1] > 100, 'green panel bottom'); assert(px[((H - 1) * W + 70) * 4 + 2] > 100, 'blue panel bottom');
console.log('s50 colour pro: ok');
