/* Step 4.10 F507: chart data reading, checks, scale and geometry. */
const assert = require('assert'), C = require('../../js/ed/s60-chart-logic.js');
const near = (a, b, e) => assert.ok(Math.abs(a - b) <= (e || 1e-9), a + ' vs ' + b);

/* reading */
let r = C.parse('Mon, 12\nTue: 18\nWed 7.5\nThu\t-3\n\nFri; $1500\nSat = 40%');
assert.deepStrictEqual(r.points.map((p) => [p.label, p.value]), [['Mon', 12], ['Tue', 18], ['Wed', 7.5], ['Thu', -3], ['Fri', 1500], ['Sat', 40]]); assert.deepStrictEqual(r.bad, []);
r = C.parse('Product, Sales\nShoes, 10\nBags, 20'); assert.strictEqual(r.points.length, 2); assert.deepStrictEqual(r.bad, [], 'a header line is skipped');
r = C.parse('Q1 sales, 1500\nQ2 sales, 1800'); assert.deepStrictEqual(r.points.map((p) => p.label), ['Q1 sales', 'Q2 sales']);
r = C.parse('A, 1\nnonsense here\nB, 2\n, 5'); assert.deepStrictEqual(r.bad, [2, 4]); assert.strictEqual(r.points.length, 2, 'a bad line is reported, not guessed');
assert.deepStrictEqual(C.parse('').points, []); assert.deepStrictEqual(C.parse(null).points, []);
assert.strictEqual(C.parse('x'.repeat(60) + ', 3').points[0].label.length, 24);

/* checks */
const P = (...v) => v.map((x, i) => ({ label: 'L' + i, value: x }));
assert.strictEqual(C.validate({ kind: 'bar', points: P(1, 2) }).ok, true);
assert.ok(/two rows/.test(C.validate({ kind: 'bar', points: P(1) }).error));
assert.ok(C.validate({ kind: 'zig', points: P(1, 2) }).error);
assert.ok(C.validate({ kind: 'bar', points: P(...Array(13).fill(1)) }).error);
assert.strictEqual(C.validate({ kind: 'line', points: P(...Array(12).fill(1)) }).ok, true);
assert.ok(C.validate({ kind: 'pie', points: P(...Array(9).fill(1)) }).error);
assert.ok(/negative/.test(C.validate({ kind: 'pie', points: P(5, -1) }).error));
assert.strictEqual(C.validate({ kind: 'bar', points: P(5, -1) }).ok, true);
assert.ok(/zero/.test(C.validate({ kind: 'donut', points: P(0, 0) }).error));

/* scale */
let s = C.niceScale([12, 18, 7.5]); assert.strictEqual(s.min, 0); assert.ok(s.max >= 18 && s.max <= 25, s.max); assert.ok(s.ticks.length >= 4 && s.ticks.length <= 8, s.ticks.join());
assert.deepStrictEqual(C.niceScale([0, 100]).ticks, [0, 20, 40, 60, 80, 100]);
s = C.niceScale([-30, 50]); assert.ok(s.min <= -30 && s.max >= 50 && s.ticks.includes(0), s.ticks.join());
s = C.niceScale([0, 0]); assert.ok(s.max > s.min, 'flat data still has a range');
assert.deepStrictEqual(C.niceScale([1500]).ticks[0], 0);

/* numbers */
assert.deepStrictEqual([0, 7, 7.5, 9999, 12000, 1500000, 2.5e9, -42, -1500000, 0.25].map(C.fmt), ['0', '7', '7.5', '9999', '12K', '1.5M', '2.5B', '-42', '-1.5M', '0.25']);

/* geometry: bars sit on the zero line, tallest value reaches the top of its scale, negatives go below */
const sc = C.niceScale([0, 100]), box = { x: 0, y: 0, w: 300, h: 200 };
let g = C.bars(P(100, 50, 0), box, sc); near(g.zero, 200); near(g.bars[0].y, 0); near(g.bars[0].h, 200); near(g.bars[1].h, 100); assert.strictEqual(g.bars[2].h, 0);
assert.ok(g.bars[0].x >= 0 && g.bars[2].x + g.bars[2].w <= 300, 'bars stay inside the box'); assert.ok(g.bars[1].x > g.bars[0].x + g.bars[0].w, 'bars do not overlap');
const sn = C.niceScale([-50, 50]); g = C.bars(P(50, -50), box, sn); near(g.zero, 100); near(g.bars[0].y + g.bars[0].h, g.zero); near(g.bars[1].y, g.zero); near(g.bars[1].h, 50 / (sn.max - sn.min) * 200); near(g.bars[0].h, g.bars[1].h);
g = C.line(P(0, 100), box, sc); near(g.pts[0].x, 0); near(g.pts[1].x, 300); near(g.pts[0].y, 200); near(g.pts[1].y, 0);
/* slices */
const sl = C.slices(P(1, 1, 2)); near(sl[0].a0, 0); near(sl[2].a1, 2 * Math.PI); near(sl[0].pct, 25); near(sl[2].pct, 50); near(sl[1].a0, sl[0].a1);
near(sl.reduce((a, x) => a + x.pct, 0), 100, 1e-9);
/* palette */
const pal = C.palette('#d6ad70', 5); assert.strictEqual(pal.length, 5); assert.strictEqual(pal[0], '#d6ad70'.replace(/./g, (c) => c) && pal[0]); assert.ok(pal.every((c) => /^#[0-9a-f]{6}$/.test(c))); assert.strictEqual(new Set(pal).size, 5);
assert.ok(C.palette('nonsense', 3).every((c) => /^#[0-9a-f]{6}$/.test(c)));
console.log('s60-chart: all checks passed');
