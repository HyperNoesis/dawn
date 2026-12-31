/* The Director's ear: what counts as a word, where sentences break, and that no cut ever lands inside a word. */
const assert = require('assert');
const D = require('../../js/ed/s75-director-logic.js');
const w = (text, start, end) => ({ text, start, end });

/* sounds written as words are not speech; overlaps and words past the end are tidied */
const clean = D.spoken([w('[Music]', 0, 1), w('(crowd', 1, 2), w('cheers)', 2, 3), w('♪', 3, 4), w('Hello', 4, 5), w('there', 4.8, 6), w('late', 9.5, 12), w('gone', 11, 12)], 10);
assert.deepStrictEqual(clean.map((x) => x.text), ['Hello', 'there', 'late']);
assert.strictEqual(clean[0].end, 4.8); assert.strictEqual(clean[2].end, 10);

/* a full stop or a pause ends a sentence; a run-on one is broken between words */
assert.strictEqual(D.phrases([w('One', 0, 0.4), w('two.', 0.4, 0.8), w('Three', 0.9, 1.3), w('four', 2.5, 3)]).length, 3);
const long = Array.from({ length: 60 }, (_, i) => w('go', i * 0.5, i * 0.5 + 0.5)), parts = D.phrases(long);
assert.ok(parts.length > 2 && parts.every((p) => p.end - p.start <= 9 && Number.isInteger(p.start * 2) && Number.isInteger(p.end * 2)));

assert.ok(!D.talking([w('wow', 3, 3.5)], 20));                      // a shout over the action
assert.ok(D.talking(long, 30));
assert.deepStrictEqual(D.quiet([w('word', 2, 3)], 2.5, 2.7), [2, 3]);
assert.deepStrictEqual(D.quiet([w('word', 2, 3)], 3, 4), [3, 4]);    // an edge of a word is fine

/* any plan that reaches validate() is held to the same rule */
const one = [{ assetId: 'a', kind: 'video', dur: 10, words: [w('alpha', 1, 2), w('beta', 2.2, 3), w('gamma', 3.1, 4)] }];
const fixed = D.validate({ v: 1, shots: [{ src: 0, in: 1.5, dur: 2 }] }, one).shots[0];
assert.ok(Math.abs(fixed.in - 1) < 1e-9 && Math.abs(fixed.in + fixed.dur - 4) < 1e-9);

assert.strictEqual(D.readBrief('no captions').settings.captions, false);
assert.ok(D.readBrief('no subtitles').restyleOnly);
assert.strictEqual(D.readBrief('add captions', { captions: false }).settings.captions, true);

/* random speech, random wishes, scene cuts and beats: never inside a word, never the same words twice */
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
let talkShots = 0;
for (let run = 0; run < 600; run++) {
  const media = Array.from({ length: 1 + Math.floor(rnd() * 3) }, (_, i) => {
    const dur = 4 + rnd() * 60, words = [];
    if (rnd() < 0.8) for (let t = rnd() * 2; t < dur;) {
      const len = 0.1 + rnd() * 0.8;
      words.push(w(rnd() < 0.12 ? 'end.' : 'go', t, Math.min(dur, t + len)));
      t += len + (rnd() < 0.5 ? 0 : rnd() < 0.9 ? rnd() * 0.3 : rnd() * (run % 2 ? 6 : 15));
    }
    const at = rnd() * dur;
    return { assetId: 'm' + i, kind: 'video', dur, w: 640, h: 360, words, cuts: rnd() < 0.4 ? [[at, Math.min(dur, at + 0.1)]] : [], samples: Array.from({ length: 12 }, (_, k) => ({ t: k * dur / 12, score: rnd(), x: 0.5, y: 0.5 })) };
  });
  const settings = { style: ['film', 'pulse', 'memory', 'clean'][run % 4], len: [15, 30, 60][run % 3], slow: rnd() < 0.3, tail: rnd() < 0.3 ? 1.8 : 1, order: rnd() < 0.5 ? 'hook' : 'time' };
  const beats = rnd() < 0.5 ? Array.from({ length: 150 }, (_, k) => k * 0.47) : [];
  const planned = D.plan(settings, media, beats), made = D.validate(planned, media);
  assert.ok(made, 'run ' + run);
  made.shots.forEach((s, i) => {
    const from = s.in, to = s.in + s.dur * s.speed, words = D.spoken(media[s.src].words, media[s.src].dur);
    assert.ok(from >= -1e-9 && to <= media[s.src].dur + 1e-6, 'run ' + run + ' outside the file');
    words.forEach((x) => [from, to].forEach((t) => assert.ok(!(t > x.start + 0.003 && t < x.end - 0.003), 'run ' + run + ': ' + t + ' inside ' + x.start + '-' + x.end)));
    const twice = made.shots.slice(0, i).some((o) => o.src === s.src && words.some((x) => [o, s].every((q) => q.in <= x.start + 0.003 && q.in + q.dur * q.speed >= x.end - 0.003)));
    assert.ok(!twice, 'run ' + run + ' repeats a word');
    if (D.talking(words, media[s.src].dur)) talkShots++;
  });
}
assert.ok(talkShots > 500);
console.log('PASS director listen');
