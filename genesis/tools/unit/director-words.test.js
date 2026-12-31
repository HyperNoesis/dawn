'use strict';
/* Say anything: what goes to a model, and how little of its answer is taken on trust. */
const assert = require('assert');
const D = require('../../js/ed/s75-director-logic.js');

const samples = Array.from({ length: 20 }, (_, i) => ({ t: i + 0.5, score: 0.5, x: 0.5, y: 0.5 }));
const media = [
  { assetId: 'a', kind: 'video', dur: 20, samples, cuts: [[9.9, 10.1]], seen: [{ t: 15, q: 9, keep: true, what: 'birthday cake' }] },
  { assetId: 'b', kind: 'image', dur: 3, samples: [{ t: 0, score: 0.5 }] }];
const blind = media.map((m) => Object.assign({}, m, { seen: undefined }));

/* when the sentence is about something in the footage */
assert.ok(D.namesSeen('start with the cake', media));
assert.ok(!D.namesSeen('start with the cake', blind), 'without the eye there is nothing to name');
assert.ok(!D.namesSeen('make it warmer', media));

/* what is sent: words, lengths, notes only when seen */
const q = D.question('joyful, start with the cake', {}, media);
assert.ok(q.includes('joyful, start with the cake') && q.includes('video 20s') && q.includes('birthday cake 9/10') && q.includes('1: photo'));
assert.ok(!D.question('joyful', {}, blind).includes('birthday cake'));
assert.ok(!q.includes('assetId') && !q.includes('samples'));

/* settings are clamped, and unknown or wrongly typed ones ignored */
let a = D.readAnswer({ settings: { style: 'evil', ratio: '2:1', len: 9999, pace: -5, cuts: 'lots', warm: '900', light: null, mono: 'yes', order: 'random', title: 'BUY NOW', extra: 1 } }, 'make it big', {}, media);
assert.deepStrictEqual(a.changed.sort(), ['len', 'pace', 'warm']);
assert.strictEqual(a.settings.len, 180);
assert.strictEqual(a.settings.pace, 0.5);
assert.strictEqual(a.settings.warm, 40);
assert.strictEqual(a.settings.style, 'film');
assert.strictEqual(a.settings.title, '', 'a title the person never typed is not put on screen');
assert.strictEqual(a.settings.extra, undefined);
assert.strictEqual(D.readAnswer({ settings: { title: 'Ada' } }, 'put Ada on it', {}, media).settings.title, 'Ada');
assert.strictEqual(D.readAnswer({ settings: { title: 'love' } }, 'a film full of love', {}, media), null, 'a word in passing is not a title');
assert.strictEqual(D.readAnswer({ settings: { newSong: true } }, 'another tune', {}, media).settings.song, 1);
for (const junk of [null, undefined, 'hello', 42, [], {}, { settings: 'x' }, { plan: { shots: 'x' } }, { plan: { shots: [{ src: 9 }, null, 'x', { src: -1 }, { src: 0.5 }] } }])
  assert.strictEqual(D.readAnswer(junk, 'eh', {}, media), null, JSON.stringify(junk));

/* a model's shots: real files, inside one scene, nothing twice, no longer than asked */
let shots = D.modelShots([{ src: 0, in: -100, dur: 1e9 }, { src: 0, in: 9, dur: 5 }, { src: 0, in: 500 }, { src: 1, dur: 2 }, { src: 1 }, { src: 0, in: 9, dur: 5 }], { len: 60 }, media);
shots.filter((s) => s.src === 0).forEach((s) => assert.ok(s.in >= s.lo - 1e-9 && s.in + s.dur <= s.hi + 1e-9 && s.hi <= 20 && (s.hi <= 9.9 || s.in >= 10.1), JSON.stringify(s)));
assert.strictEqual(shots.filter((s) => s.src === 1).length, 1, 'a photo once');
shots.forEach((x, i) => shots.slice(i + 1).forEach((y) => { if (x.src === 0 && y.src === 0) assert.ok(x.in + x.dur <= y.in + 0.06 || y.in + y.dur <= x.in + 0.06, 'no moment twice'); }));
const many = Array.from({ length: 500 }, (_, i) => ({ src: 0, in: i % 20, dur: 2 }));
assert.ok(D.modelShots(many, { len: 10 }, media).reduce((n, s) => n + s.dur, 0) <= 12.5 + 1e-9);

/* and the plan built from them is a real one, in the model's order */
shots = D.modelShots([{ src: 1, dur: 2 }, { src: 0, in: 14, dur: 3 }], { len: 30 }, media);
const made = D.validate(D.planFrom({ len: 30, style: 'memory' }, shots, media, []), media);
assert.deepStrictEqual(made.shots.map((s) => s.src), [1, 0]);
assert.strictEqual(made.shots[1].in, 14);
assert.strictEqual(made.shots[1].dur, 3);
assert.strictEqual(made.shots[1].tr, 'fade', 'transitions still follow the feel');

/* three takes: what was asked stays, what was left open varies */
assert.strictEqual(new Set(D.variants({ style: 'pulse' }, []).map((s) => s.style)).size, 3);
const same = D.variants({ style: 'film', pace: 1 }, ['style']);
assert.ok(same.every((s) => s.style === 'film'));
assert.strictEqual(new Set(same.map((s) => s.pace)).size, 3);
console.log('PASS director words');
