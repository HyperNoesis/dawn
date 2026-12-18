'use strict';
const assert = require('assert');
const L = require('../../js/ed/s46-logic.js');
const cap = (start, dur, str, words) => ({ start, dur, text: { str }, words });

/* F330 */
assert.strictEqual(L.addEmoji('I love this song'), 'I love this song ❤️');
assert.strictEqual(L.addEmoji('Nothing matches here'), 'Nothing matches here');
assert.strictEqual(L.addEmoji('I love this song ❤️'), 'I love this song ❤️', 'idempotent');
assert.strictEqual(L.stripEmoji(L.addEmoji('Big money, fast')), 'Big money, fast');
assert.strictEqual(L.addEmoji('Rain, rain'), 'Rain, rain 🌧️');

/* F338 */
assert.deepStrictEqual(L.badWordIndexes('oh Shit, that is damn good'), [1, 4]);
assert.strictEqual(L.maskText('oh Shit, that is damn good'), 'oh S***, that is d*** good');
assert.strictEqual(L.maskText('class assess'), 'class assess', 'no false hits inside words');
const c1 = cap(10, 4, 'one two three four', [[0, 0.5], [1, 1.5], [2, 2.5], [3, 3.5]]);
assert.deepStrictEqual(L.wordTime(c1, 2), [12, 12.5]);
const c2 = cap(0, 2, 'ab cd'); const t = L.wordTime(c2, 1); assert.ok(t[0] > 0.9 && t[1] === 2);
const wav = L.bleepWav([[0.1, 0.3]], 0.5, 8000); assert.strictEqual(String.fromCharCode(...wav.slice(0, 4)), 'RIFF');
const pcm = new Int16Array(wav.buffer, 44); assert.strictEqual(pcm.length, 4000); assert.strictEqual(pcm[100], 0); assert.ok(Math.max(...pcm.slice(800, 2400)) > 10000); assert.strictEqual(pcm[3500], 0);

/* F337 */
const caps = [cap(0, 1, 'a'), cap(1.1, 1, 'b'), cap(3, 1, 'c'), cap(4.1, 1, 'd'), cap(6, 1, 'e')];
assert.deepStrictEqual(L.guessSpeakers(caps, 0.8, 2), [0, 0, 1, 1, 0]);
assert.deepStrictEqual(L.guessSpeakers(caps, 0.8, 3), [0, 0, 1, 1, 2]);
const sp = cap(0, 2, 'hello there'); sp.text.spans = [{ a: 0, b: 5, color: 'red' }];
sp.words = [[0.2, 0.5], [0.6, 1]]; L.setSpeaker(sp, 'Ann', '#fff'); assert.strictEqual(sp.text.str, 'Ann: hello there'); assert.deepStrictEqual(sp.words.slice(1), [[0.2, 0.5], [0.6, 1]]); assert.strictEqual(sp.words.length, 3); assert.strictEqual(sp.spk, 'Ann');
assert.deepStrictEqual(sp.text.spans.map((s) => [s.a, s.b]), [[0, 4], [4, 9]]);
L.setSpeaker(sp, 'Bob', '#000'); assert.strictEqual(sp.text.str, 'Bob: hello there'); assert.deepStrictEqual(sp.text.spans.map((s) => [s.a, s.b]), [[0, 4], [4, 9]]);
L.setSpeaker(sp, null); assert.strictEqual(sp.text.str, 'hello there'); assert.deepStrictEqual(sp.words, [[0.2, 0.5], [0.6, 1]]); assert.ok(!sp.spk);
const plain = cap(0, 1, 'Ann: not a label'); L.setSpeaker(plain, null); assert.strictEqual(plain.text.str, 'Ann: not a label', 'only our own labels come off');

/* F339 and F340 */
const heard = 'we are the champions my friends'.split(' ').map((w, i) => ({ text: w, start: i, end: i + 0.8 }));
let a = L.align('we are the champions my friends'.split(' '), heard); assert.deepStrictEqual(a.map((x) => x.start), [0, 1, 2, 3, 4, 5]);
a = L.align('we are the champions my dear friends'.split(' '), heard); assert.strictEqual(a[6].start, 5); assert.ok(a[5].start >= 4.8 && a[5].end <= 5.01, 'extra word squeezed in');
a = L.align('we are THE chumpions, my friends!'.split(' '), heard); assert.strictEqual(a[3].start, 3, 'a wrong word keeps the time of the one it replaces');
a = L.align(['x', 'y'], []); assert.ok(a[0].end <= a[1].start + 1e-9 && a[1].end > a[0].start);
const big = Array.from({ length: 3000 }, (_, i) => ({ text: 'w' + i, start: i, end: i + 1 })); assert.strictEqual(L.align(big.map((x) => x.text), big)[2999].start, 2999);
const lines = L.lyricLines('we are the\nchampions my friends', heard);
assert.deepStrictEqual(lines.map((l) => l.text), ['we are the', 'champions my friends']); assert.strictEqual(lines[1].start, 3); assert.ok(lines[0].end <= 3 && lines[0].end >= 2.8); assert.strictEqual(lines[0].words.length, 3);
const fixed = L.correctCaptions([cap(0, 3, 'we are da champions'), cap(3, 3, 'mai frens')], 'We are the champions, my friends');
assert.deepStrictEqual(fixed, ['We are the champions,', 'my friends']);
assert.deepStrictEqual(L.correctCaptions([cap(0, 3, 'same words')], 'same words'), [null]);
console.log('PASS s46 captions logic: emoji, bleep, speakers, alignment, script correction');
