'use strict';
const assert = require('assert');
const L = require('../../js/ed/s25-layouts.js');
const near = (a, b, e, m) => assert(Math.abs(a - b) <= (e || 1e-6), m + ': ' + a + ' vs ' + b);

/* every layout: cells inside the canvas, no overlaps, and (with no gap) they cover the canvas exactly */
L.LAYOUTS.forEach((l) => {
  const cs = L.cellsFor(l.id, 1080, 1920, 0, false); let area = 0;
  cs.forEach((c, i) => { assert(c.x >= -1e-9 && c.y >= -1e-9 && c.x + c.w <= 1 + 1e-9 && c.y + c.h <= 1 + 1e-9, l.id + ' cell ' + i + ' inside'); area += c.w * c.h;
    cs.slice(i + 1).forEach((d) => assert(c.x + c.w <= d.x + 1e-9 || d.x + d.w <= c.x + 1e-9 || c.y + c.h <= d.y + 1e-9 || d.y + d.h <= c.y + 1e-9, l.id + ' cells overlap')); });
  near(area, 1, 1e-6, l.id + ' covers the canvas');
  const g = L.cellsFor(l.id, 1080, 1920, 0.01, true); g.forEach((c) => assert(c.x >= 0 && c.y >= 0 && c.x + c.w <= 1 && c.y + c.h <= 1 && c.w > 0 && c.h > 0, l.id + ' gapped cell valid'));
  assert(g.reduce((s, c) => s + c.w * c.h, 0) < 1, l.id + ' gaps leave some canvas free');
});
assert(L.LAYOUTS.filter((l) => l.kind === 'split').length >= 6 && L.LAYOUTS.filter((l) => l.kind === 'collage').length >= 5, 'enough layouts');
assert.deepStrictEqual(L.byId('nope'), null);

/* placing: simulate the engine's own drawing maths and check the clip lands exactly in its cell */
function drawn(sw, sh, W, H, p) { /* engine: k = min(W/cw, H/ch); dw = cw*k*s; centre = W/2 + x*W */
  const cw = sw * (1 - p.crop.l - p.crop.r), ch = sh * (1 - p.crop.t - p.crop.b), k = Math.min(W / cw, H / ch), dw = cw * k * p.tf.s, dh = ch * k * p.tf.s;
  return { l: W / 2 + p.tf.x * W - dw / 2, t: H / 2 + p.tf.y * H - dh / 2, w: dw, h: dh };
}
[[1920, 1080], [1080, 1920], [1000, 1000], [4000, 3000]].forEach(([sw, sh]) => [[1080, 1920], [1920, 1080], [1080, 1080]].forEach(([W, H]) => {
  L.cellsFor('g2x3', W, H, 0.01, true).concat(L.cellsFor('big-l', W, H, 0, false)).forEach((cell) => {
    const p = L.place(sw, sh, W, H, cell, 'fill'), d = drawn(sw, sh, W, H, p);
    near(d.l, cell.x * W, 0.01, 'fill left'); near(d.t, cell.y * H, 0.01, 'fill top'); near(d.w, cell.w * W, 0.01, 'fill width'); near(d.h, cell.h * H, 0.01, 'fill height');
    const f = L.place(sw, sh, W, H, cell, 'fit'), e = drawn(sw, sh, W, H, f);
    assert(e.l >= cell.x * W - 0.01 && e.t >= cell.y * H - 0.01 && e.l + e.w <= (cell.x + cell.w) * W + 0.01 && e.t + e.h <= (cell.y + cell.h) * H + 0.01, 'fit stays inside the cell');
    assert(Math.abs(e.w - cell.w * W) < 0.02 || Math.abs(e.h - cell.h * H) < 0.02, 'fit touches the cell on one axis');
    near(e.w / e.h, sw / sh, 1e-6, 'fit keeps the picture shape');
  });
}));
/* a source with unknown size still places (treated as the cell's own shape) */
const u = L.place(0, 0, 1080, 1920, { x: 0, y: 0, w: 0.5, h: 0.5 }, 'fill'); assert(u.tf.s > 0 && isFinite(u.tf.s));
/* plan: extra clips are dropped, fewer clips leave empty cells */
assert.strictEqual(L.plan('lr', [[1, 1], [1, 1], [1, 1]], 1080, 1920).length, 2);
assert.strictEqual(L.plan('g2x2', [[1, 1]], 1080, 1920).length, 1);
console.log('s25 layouts: ok');
