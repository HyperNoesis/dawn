/* Step 1.12: wrapping, case, colours, direction, styles and the bundled font list. */
const assert = require('assert'), path = require('path'), fs = require('fs');
globalThis.window = globalThis; const M = require(path.join(__dirname, '../../js/ed/model.js'));
require(path.join(__dirname, '../../js/ed/fonts-data.js')); require(path.join(__dirname, '../../js/ed/text.js')); const T = globalThis.EdText;
const m = (s) => T.graphemes(s).length * 10, w = (s, n) => T.wrap(m, s, n).map((l) => l.s);
assert.deepStrictEqual(w('one two three', 70), ['one two', 'three']);
assert.deepStrictEqual(w('a\n\nb', 100), ['a', '', 'b']);
assert.deepStrictEqual(w('abcdefghij', 40), ['abcd', 'efgh', 'ij']);
assert.deepStrictEqual(w('👨‍👩‍👧👨‍👩‍👧', 10), ['👨‍👩‍👧', '👨‍👩‍👧'], 'emoji are never split');
assert.deepStrictEqual(T.wrap(m, 'one two three', 70).map((l) => l.end), [false, true]);
assert.strictEqual(T.applyCase('hELLO wORLD-wide', 'title'), 'Hello World-Wide'); assert.strictEqual(T.applyCase('Ab', 'upper'), 'AB'); assert.strictEqual(T.applyCase('Ab', 'lower'), 'ab');
assert.strictEqual(T.parseHex('f80'), '#ff8800'); assert.strictEqual(T.parseHex('#AbCdEf'), '#abcdef'); assert.strictEqual(T.parseHex('red'), null);
assert.ok(T.isRTL('مرحبا Ali') && T.isRTL('123 שלום') && !T.isRTL('Hello مرحبا')); assert.ok(T.isComplex('नमस्ते') && !T.isComplex('héllo'));

const p = M.newProject('t', '9:16'), a = M.textClip(0, 'First'), b = M.textClip(3, 'Second'); M.addClip(p, a); M.addClip(p, b);
Object.assign(a.text, { color: '#ff0000', underline: true, shadow: { blur: 4 } }); a.aIn = 'fade'; b.tf.y = 0.3;
assert.strictEqual(T.applyToAll(p, a), 1); assert.strictEqual(b.text.str, 'Second'); assert.strictEqual(b.text.color, '#ff0000'); assert.strictEqual(b.aIn, 'fade'); assert.strictEqual(b.tf.y, 0.3, 'position is not part of a style');
b.text.shadow.blur = 9; assert.strictEqual(a.text.shadow.blur, 4, 'styles are copies');
const mem = {}; globalThis.localStorage = { getItem: (k) => mem[k] || null, setItem: (k, v) => { mem[k] = v; } };
T.saveStyle(a, 'Style 1'); assert.strictEqual(T.saved()[0].text.str, undefined); T.removeStyle('Style 1'); assert.deepStrictEqual(T.saved(), []);

const fonts = T.list(); assert.ok(fonts.length >= 100, fonts.length + ' fonts'); assert.strictEqual(new Set(fonts.map((f) => f[0])).size, fonts.length);
const dir = path.join(__dirname, '../../assets/textfonts');
fonts.forEach((f) => f[2].forEach((r) => assert.ok(fs.statSync(path.join(dir, r[1])).size > 1000, r[1])));
assert.strictEqual(fs.readdirSync(path.join(dir, 'licenses')).length, fonts.length);
assert.strictEqual(T.bundledName(T.cssFor('Anton')), 'Anton'); assert.strictEqual(T.bundledName('Georgia, serif'), null);
console.log('s112 text: all assertions passed');
