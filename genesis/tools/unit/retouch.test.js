const assert = require('assert'), L = require('../../js/ed/retouch-logic.js');
const inPoly = (p, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const f = L.pack(L.syntheticFace(0.5, 0.4, 0.3)), R = L.regions(f, 1000, 800);
assert(L.KEEP.length > 100 && L.KEEP.length < 200); assert.strictEqual(f.length, L.KEEP.length * 2);
assert(Math.abs((R.bbox.x0 + R.bbox.x1) / 2 - 0.5) < 0.01); assert(R.bbox.x1 - R.bbox.x0 > 0.25);
assert(inPoly(L.centroid(R.teeth), R.skin), 'mouth inside the face'); R.eyes.forEach((e) => assert(inPoly(L.centroid(e), R.skin)));
assert(R.holes.length === 5); R.holes.forEach((h) => assert(inPoly(L.centroid(h), R.skin), 'holes lie inside the skin'));
// under-eye band sits below its eye
R.under.forEach((u, i) => { assert(L.centroid(u)[1] > L.centroid(R.eyes[i])[1], 'band below the eye'); assert(inPoly(L.centroid(u), R.skin)); });
// teeth are smaller than the outer lips hole
const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2);
assert(area(R.teeth) < area(R.holes[4])); assert(area(R.eyes[0]) < area(R.holes[0]));
assert(Math.abs(R.roll) < 2, 'level face has no roll');
const tilted = L.regions(L.pack(L.syntheticFace(0.5, 0.5, 0.3)), 800, 800); assert(Math.abs(tilted.roll) < 2);
// time interpolation
const g = L.pack(L.syntheticFace(0.6, 0.4, 0.3)), T = { step: 1, faces: [[f], [g]] };
let m = L.faceAt(T, 0.5); assert.strictEqual(m.length, 1); assert(Math.abs(m[0][0] - (f[0] + g[0]) / 2) < 1e-9);
assert.deepStrictEqual(L.faceAt(T, 0), [f]); assert.deepStrictEqual(L.faceAt(T, 9), [g]); assert.deepStrictEqual(L.faceAt(null, 1), []);
assert.strictEqual(L.faceAt({ step: 1, faces: [[], []] }, 0.5).length, 0);
assert.strictEqual(L.faceAt({ step: 1, faces: [[f], []] }, 0.2).length, 1, 'a face lost for a moment is held briefly');
assert.strictEqual(L.coverage({ faces: [[f], [], [f], [f]] }), 0.75);
// mapping inverse
let MG; try { global.window = undefined; MG = require('../../js/ed/maskgeom.js'); } catch (e) { MG = global.EdMaskGeom; }
const box = { cx: 300, cy: 500, w: 400, h: 600, r: 25 }, tf = { fx: true, fy: false }, crop = { l: 0.1, t: 0.05, r: 0.2, b: 0 };
const c = L.sourceToCanvas(box, tf, crop, 0.4, 0.7); assert(isFinite(c[0]) && isFinite(c[1]));
const G = MG || global.EdMaskGeom; if (G && G.canvasToSource) { const uv = G.canvasToSource(box, tf, crop, c[0], c[1]); assert(Math.abs(uv.u - 0.4) < 1e-9 && Math.abs(uv.v - 0.7) < 1e-9, 'round trip'); }
console.log('retouch unit tests passed');

{ /* F529 */
  const assert = require('assert'), L = require('../../js/ed/retouch-logic.js');
  const a = L.pack(L.syntheticFace(0.25, 0.5, 0.2)), b = L.pack(L.syntheticFace(0.75, 0.5, 0.2)), T = { step: 1, faces: [[b, a], [a]] };
  const mid = L.middle(T);
  assert.ok(Math.abs(mid - 0.5) < 0.01);
  assert.deepStrictEqual(L.pick([b, a], 'left', mid), [a]);
  assert.deepStrictEqual(L.pick([a], 'right', mid), [], 'the other person alone is left untouched');
  assert.strictEqual(L.pick([b, a], 'all', mid).length, 2);
  console.log('retouch: one chosen person ok');
}
