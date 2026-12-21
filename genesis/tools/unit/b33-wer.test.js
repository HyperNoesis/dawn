// B33 word error rate maths. Known answers worked out by hand.
const assert = require('assert');
const { normalise, wer, cer, score } = require('../wer/wer');

// Normalisation
assert.strictEqual(normalise('Hello,   WORLD!'), 'hello world');
assert.strictEqual(normalise("Don't stop"), "don't stop");
assert.strictEqual(normalise(''), '');
assert.strictEqual(normalise(null), '');

// Exact match, and the three error kinds one at a time
assert.strictEqual(wer('a b c', 'a b c').wer, 0);
let r = wer('the cat sat', 'the dog sat');            // 1 substitution of 3
assert.deepStrictEqual([r.S, r.D, r.I, r.errors], [1, 0, 0, 1]);
assert.ok(Math.abs(r.wer - 1 / 3) < 1e-12);
r = wer('the cat sat', 'the sat');                    // 1 deletion
assert.deepStrictEqual([r.S, r.D, r.I], [0, 1, 0]);
r = wer('the cat', 'the big cat');                    // 1 insertion
assert.deepStrictEqual([r.S, r.D, r.I], [0, 0, 1]);
assert.strictEqual(wer('a b', 'a b').words, 2);

// Empty cases: no reference means no rate, not a made-up one
assert.strictEqual(wer('', 'anything').wer, null);
assert.strictEqual(wer('a b c', '').wer, 1);

// Case and punctuation do not count as errors
assert.strictEqual(wer('Hello, World.', 'hello world').errors, 0);

// Yoruba tone marks: strict sees an error, folded does not
const ref = 'ẹ káàbọ̀ sí ilé';
const hyp = 'e kaabo si ile';
assert.ok(wer(ref, hyp).wer > 0, 'strict must count missing marks');
assert.strictEqual(wer(ref, hyp, { fold: true }).wer, 0, 'folded must ignore marks');

// CER
assert.strictEqual(cer('abc', 'abc').cer, 0);
assert.ok(Math.abs(cer('abcd', 'abxd').cer - 0.25) < 1e-12);

// Pooled scoring: a long clip counts for more than a short one
const s = score([
  { id: 'a', language: 'pidgin', ref: 'one two three four five six seven eight nine ten', hyp: 'one two three four five six seven eight nine ten' },
  { id: 'b', language: 'pidgin', ref: 'x y', hyp: 'z w' },
], { minWords: 1, threshold: 0.25 });
assert.strictEqual(s.pidgin.words, 12);
assert.strictEqual(s.pidgin.strictErrors, 2);
assert.ok(Math.abs(s.pidgin.strictWer - 2 / 12) < 1e-12);
assert.strictEqual(s.pidgin.verdict, 'WITHIN TARGET');
assert.strictEqual(s.ALL.clips, 2);

// Too little data is never a pass
const few = score([{ language: 'igbo', ref: 'a b c', hyp: 'a b c' }]);
assert.strictEqual(few.igbo.verdict, 'NOT ENOUGH DATA');

// Poor result is flagged
const bad = score([{ language: 'hausa', ref: 'a b c d', hyp: 'w x y z' }], { minWords: 1 });
assert.ok(/POOR/.test(bad.hausa.verdict));

console.log('b33-wer: all checks passed');
