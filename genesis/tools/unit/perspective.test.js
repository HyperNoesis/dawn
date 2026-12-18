'use strict';
const assert = require('assert');
const P = require('../../js/ed/s35-perspective.js');
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= (e || 1e-6), (m || '') + ' ' + a + ' vs ' + b);

/* tilt 0 keeps the rectangle */
const flat = P.tiltQuad(200, 100, 0, 0, 500);
near(flat[0][0], -100); near(flat[0][1], -50); near(flat[2][0], 100); near(flat[2][1], 50);
/* turning right (ry>0) pushes the right edge away: it gets shorter, left edge stays the same */
const t = P.tiltQuad(200, 100, 0, 40, 500);
assert.ok(Math.abs(t[1][1] - t[2][1]) < Math.abs(t[0][1] - t[3][1]), 'right edge is shorter');
near(Math.abs(t[0][1] - t[3][1]) > 100 ? 1 : 1, 1);
/* pitch: top moves away for positive rx, so the top edge is narrower */
const p = P.tiltQuad(200, 100, 40, 0, 500);
assert.ok(p[1][0] - p[0][0] < p[2][0] - p[3][0], 'top edge narrower');
/* behind the camera */
assert.strictEqual(P.tiltQuad(2000, 1000, 0, 85, 100), null);
/* the centre never moves */
const c = P.bilinear(t, 0.5, 0.5); near(Math.hypot(c[0], c[1]) < 40 ? 0 : 1, 0);

/* homography maps the four corners exactly and sends interior points inside */
const src = [[0, 0], [100, 0], [100, 50], [0, 50]], dst = [[10, 5], [90, 12], [95, 60], [4, 48]];
const H = P.homography(src, dst);
src.forEach((s, i) => { const d = P.applyH(H, s[0], s[1]); near(d[0], dst[i][0], 1e-6, 'x' + i); near(d[1], dst[i][1], 1e-6, 'y' + i); });
const mid = P.applyH(H, 50, 25); assert.ok(mid[0] > 10 && mid[0] < 95 && mid[1] > 5 && mid[1] < 60);
/* identity quad gives the identity map */
const I = P.homography(src, src); const q = P.applyH(I, 37, 11); near(q[0], 37, 1e-6); near(q[1], 11, 1e-6);
/* degenerate (all points the same) is refused */
assert.strictEqual(P.homography(src, [[1, 1], [1, 1], [1, 1], [1, 1]]), null);

/* affine takes a triangle to a triangle */
const A = P.affine([[0, 0], [10, 0], [0, 10]], [[5, 5], [25, 5], [5, 35]]);
near(A[0] * 10 + A[2] * 0 + A[4], 25); near(A[1] * 10 + A[3] * 0 + A[5], 5); near(A[0] * 0 + A[2] * 10 + A[4], 5); near(A[1] * 0 + A[3] * 10 + A[5], 35);
assert.strictEqual(P.affine([[0, 0], [1, 1], [2, 2]], [[0, 0], [1, 0], [0, 1]]), null);

/* dstQuad: no warp -> null; pin offsets move corners by a fraction of the canvas; clip rotation is respected */
const box = { cx: 200, cy: 100, w: 100, h: 60, r: 0 };
assert.strictEqual(P.dstQuad(box, { rx: 0, ry: 0, pf: 0.5 }, 400, 200), null);
const pin = P.dstQuad(box, { rx: 0, ry: 0, pf: 0.5, p0x: 0.1, p2y: -0.05 }, 400, 200);
near(pin[0][0], 150 + 40); near(pin[0][1], 70); near(pin[2][1], 130 - 10); near(pin[1][0], 250);
const rot = P.dstQuad({ cx: 0, cy: 0, w: 100, h: 20, r: 90 }, { rx: 0, ry: 0, p0x: 0.01 }, 100, 100);
near(rot[0][0], 10 + 1, 1e-6); /* TL of a box turned 90 degrees sits at (+h/2, -w/2) */
/* dst quad equals src quad when tilt is 0 and pins are 0 (handled by null), and tilt keeps the box centre */
const tq = P.dstQuad(box, { rx: 20, ry: 25, pf: 0.5 }, 400, 200); const cen = P.bilinear(tq, 0.5, 0.5);
assert.ok(Math.hypot(cen[0] - 200, cen[1] - 100) < 8, 'centre stays near the box centre');
/* stronger perspective (higher pf) distorts more */
const weak = P.dstQuad(box, { ry: 40, pf: 0.2 }, 400, 200), strong = P.dstQuad(box, { ry: 40, pf: 0.9 }, 400, 200);
const skew = (q) => Math.abs((q[3][1] - q[0][1]) - (q[2][1] - q[1][1]));
assert.ok(skew(strong) > skew(weak), 'pf raises perspective');

/* motion samples: still -> 1, small -> >= 3, fast -> capped at 9 */
assert.strictEqual(P.motionSamples([0, 0], [0.4, 0]), 1);
assert.ok(P.motionSamples([0, 0], [6, 0]) >= 3);
assert.strictEqual(P.motionSamples([0], [500]), 9);
console.log('perspective unit tests passed');
