const assert = require('assert'), fs = require('fs'), L = require('../../js/ed/text39-logic.js');
// vertical columns
let c = L.columns('AB\nCD'); assert.strictEqual(c.length, 2); assert.strictEqual(c[0].str, 'A\nB'); assert.deepStrictEqual(c.map((q) => q.off), [-0.5, 0.5]);
c = L.columns('縦書き\n二'); assert.deepStrictEqual(c.map((q) => q.off), [0.5, -0.5], 'CJK runs right to left');
assert.strictEqual(L.columns('A B')[0].str, 'A\n\u00A0\nB'); assert.strictEqual(L.columns('X', 'rtl')[0].off, 0);
assert(L.columnPitch(30, 1.25) > 30);
// tracking
const tr = [{ t: 0, dx: 0, dy: 0, s: 1 }, { t: 2, dx: 0.2, dy: -0.1, s: 1.5 }];
assert.deepStrictEqual(L.trackAt(tr, -1), { dx: 0, dy: 0, s: 1 }); assert.deepStrictEqual(L.trackAt(tr, 5), { dx: 0.2, dy: -0.1, s: 1.5 });
const m = L.trackAt(tr, 1); assert(Math.abs(m.dx - 0.1) < 1e-9 && Math.abs(m.s - 1.25) < 1e-9); assert.deepStrictEqual(L.trackAt([], 1), { dx: 0, dy: 0, s: 1 });
const cv = L.toCanvas({ dx: 16, dy: 0, s: 1 }, 160, 90, { w: 360, h: 640 }, { l: 0, t: 0, r: 0, b: 0 }, false, false, 360, 640); assert(Math.abs(cv.dx - 0.1) < 1e-9);
assert(L.toCanvas({ dx: 16, dy: 0 }, 160, 90, { w: 360, h: 640 }, null, true, false, 360, 640).dx < 0);
// template pack
const t = L.templates(); assert(t.length >= 500, 'at least 500 templates, got ' + t.length);
assert.strictEqual(new Set(t.map((x) => x.id)).size, t.length, 'unique ids'); assert.strictEqual(new Set(t.map((x) => x.n)).size, t.length, 'unique names');
const fonts = new Set([...fs.readFileSync(__dirname + '/../../js/ed/fonts-data.js', 'utf8').matchAll(/\["([^"]+)","[a-z-]+"/g)].map((m) => m[1]));
const IN = ['fade', 'pop', 'slide', 'type', 'bounce', 'glitch', 'rise', 'cascade', 'words', 'none'], OUT = ['fade', 'pop', 'none'], LOOP = ['none', 'pulse', 'rainbow', 'wave'];
t.forEach((x) => { const f = /"GF ([^"]+)"/.exec(x.t.font); assert(f && fonts.has(f[1]), 'bundled font ' + x.n); assert(IN.includes(x.aIn) && OUT.includes(x.aOut) && LOOP.includes(x.aLoop), x.n); assert(/^#[0-9A-F]{6}$/i.test(x.t.color), x.n); assert(x.str && x.cat); });
assert(new Set(t.map((x) => x.cat)).size >= 12);
console.log('text39 unit tests passed (' + t.length + ' templates)');
