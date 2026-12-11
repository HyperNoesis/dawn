// Studio pass: manual exposure, temperature and tint sit on top of a look without breaking it.
const assert = require('assert'), path = require('path');
globalThis.self = { VS: {} };
require(path.join(__dirname, '../../js/grade-core.js'));
const G = self.VS.GradeCore, none = { filter: 'none', tint: null };

assert.deepStrictEqual(G.adjust(none, 0, 0, 0), none, 'zero changes nothing');
assert.deepStrictEqual(G.adjust(null, 0, 0, 0), none, 'a missing grade is neutral');
assert.strictEqual(G.adjust(none, 100, 0, 0).filter, 'brightness(1.450)', 'full exposure is +45 percent');
assert.strictEqual(G.adjust(none, -100, 0, 0).filter, 'brightness(0.550)', 'and -45 percent');
assert.strictEqual(G.adjust({ filter: 'contrast(1.1)', tint: null }, 20, 0, 0).filter, 'contrast(1.1) brightness(1.090)', 'it appends to the look, never replaces it');
assert.strictEqual(G.adjust(none, 999, 0, 0).filter, G.adjust(none, 100, 0, 0).filter, 'out of range is clamped');

const warm = G.adjust(none, 0, 100, 0).tint, cool = G.adjust(none, 0, -100, 0).tint;
assert(warm && cool && warm.alpha <= 0.14 && cool.alpha <= 0.14, 'temperature stays a gentle overlay');
const rgb = (t) => /rgb\((\d+),(\d+),(\d+)\)/.exec(t.color).slice(1).map(Number);
assert(rgb(warm)[0] > rgb(warm)[2] && rgb(cool)[2] > rgb(cool)[0], 'warm leans red, cool leans blue');
const mag = G.adjust(none, 0, 0, 100).tint, grn = G.adjust(none, 0, 0, -100).tint;
assert(rgb(mag)[1] < rgb(mag)[0] && rgb(grn)[1] > rgb(grn)[0], 'magenta lowers green, green raises it');

const look = { filter: 'none', tint: { color: 'rgb(255,200,100)', alpha: 0.05 } }, both = G.adjust(look, 0, -50, 0).tint;
assert(both.alpha > 0.05 && both.alpha < 0.05 + 0.07 + 1e-9, 'the look tint and the temperature combine into one overlay');
assert.deepStrictEqual(G.adjust(look, 0, 0, 0).tint, { color: 'rgb(255,200,100)', alpha: 0.05 }, 'the look tint passes through untouched at zero');
console.log('PASS grade-adjust');
