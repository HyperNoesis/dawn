'use strict';
const assert = require('assert');
globalThis.window = globalThis;
const M = require('../../js/ed/model.js');
require('../../js/ed/text.js');
const T = globalThis.EdText, C = require('../../js/ed/captions.js'), O = require('../../js/ed/caption-ops.js');
const mk = (str, extra) => Object.assign(M.textClip(0, str, {}), extra);

/* F294 */
assert.strictEqual(T.inkCount('ab cd'), 4);
assert.strictEqual(T.styleAt([{ a: 0, b: 2, color: 'red' }, { a: 1, b: 2, bold: true }], 1).color, 'red');
assert.strictEqual(T.styleAt([{ a: 0, b: 2 }], 2), null);
/* a style never carries another clip's words, and keeps the target's */
const a = mk('one'); a.text.spans = [{ a: 0, b: 1 }]; a.text.str2 = 'un';
const b = mk('two'); b.text.str2 = 'deux'; T.applyStyle(b, T.styleOf(a));
assert.deepStrictEqual([b.text.str, b.text.str2, b.text.spans], ['two', 'deux', undefined]);
/* F307 */
const cd = mk('x', { dur: 10 }); cd.text.gfx = { type: 'countdown', from: 90 };
assert.deepStrictEqual([T.gfxText(cd, 0), T.gfxText(cd, 0.5), T.gfxText(cd, 31), T.gfxText(cd, 200)], ['1:30', '1:30', '0:59', '0:00']);
cd.text.gfx.up = true; assert.strictEqual(T.gfxText(cd, 61.2), '1:01');
const sb = mk('x'); sb.text.gfx = { type: 'scoreboard', a: 'A', b: 'B', as: 2, bs: 1 }; assert.strictEqual(T.gfxText(sb, 0), 'A  2 - 1  B');
/* F317: word timing from captions, else spread by length */
assert.deepStrictEqual(T.wordTimes(mk('aa bb', { dur: 10 }), 'aa bb').map((w) => w.map((v) => +v.toFixed(2))), [[0, 4.6], [4.6, 9.2]]);
const clip = M.baseClip({ type: 'video', start: 5, dur: 10, in: 0 });
const lines = C.group([{ text: 'hello', start: 1, end: 1.4 }, { text: 'world', start: 1.5, end: 2 }]);
const cap = C.place(clip, lines, 'karaoke')[0];
assert.strictEqual(cap.text.kara, '#FFD400');
assert.deepStrictEqual(cap.words.map((w) => w.map((v) => +v.toFixed(2))), [[0, 0.4], [0.5, 1]]);
C.applyStyle(cap, C.styleOf('classic')); assert.strictEqual(cap.text.kara, '', 'another look turns the sweep off');
/* F316 */
assert.deepStrictEqual(O.keywords('we made 500 dollars today'), [2]);
assert.deepStrictEqual(O.keywords('the elephant was there'), [1]);
assert.deepStrictEqual(O.keywords('it is so'), []);
assert.deepStrictEqual(O.wordSpan('ab cde f', 1), { a: 2, b: 5 });
const k = mk('the elephant ran'); k.text.spans = [{ a: 0, b: 3, color: 'red' }]; O.highlight(k, 'gold'); O.highlight(k, 'gold');
assert.strictEqual(k.text.spans.length, 2, 'running twice does not stack'); O.highlight(k, ''); assert.strictEqual(k.text.spans.length, 1, 'hand styles stay');
/* F328 + split / merge keep the fields */
const p = M.newProject('t', '9:16');
const c1 = mk('alpha beta gamma delta', { dur: 4, cap: 'v', words: [[0, 1], [1, 2], [2, 3], [3, 4]] }); c1.text.spans = [{ a: 9, b: 14, color: 'red' }]; M.addClip(p, c1);
assert.strictEqual(O.pairSecond(p, [{ start: 0.2, end: 1, text: 'uno' }, { start: 2, end: 3, text: 'dos' }]), 1);
assert.strictEqual(c1.text.str2, 'uno dos');
assert(O.split(p, c1.id)); let [x, y] = O.list(p).map((q) => q.c);
assert.deepStrictEqual([x.words.length, y.words.length, x.text.spans.length, y.text.spans[0].a, y.text.spans[0].b], [2, 2, 0, 0, 5]);
assert(y.words[0][0] >= 0 && y.words[1][1] <= y.dur + 0.3);
assert(O.merge(p, x.id)); x = O.list(p)[0].c;
assert.deepStrictEqual([x.words.length, x.text.spans[0].a, x.text.str2], [4, 9, 'uno dos']);
/* trimming the front shifts word timing with the clip */
const t = mk('a b', { start: 2, dur: 4, words: [[1, 2], [2, 3]] });
assert.deepStrictEqual(M.trimL(p, t, 1).words, [[0, 1], [1, 2]]);
console.log('s29 text and captions: ok');
