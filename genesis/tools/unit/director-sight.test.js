'use strict';
/* The Director's sight: which moments are shown to the model, what its answer may contain, and how it changes a cut. */
const assert = require('assert');
const D = require('../../js/ed/s75-director-logic.js');

const half = (a, b) => Array.from({ length: 16 }, (_, i) => ({ t: i * 0.75 + 0.375, score: i < 8 ? a : b, x: 0.2, y: 0.5 }));
/* one 12 s video: a sharp empty wall, then a softer cake */
const room = (seen) => [{ assetId: 'a', kind: 'video', dur: 12, cuts: [[5.95, 6.05]], samples: half(0.9, 0.5), seen }];
const wall = { t: 3, q: 2, keep: true, x: null, y: null, what: 'empty wall' };
const cake = { t: 9, q: 9, keep: true, x: 0.8, y: 0.6, what: 'birthday cake candles' };
const one = (seen) => D.plan({ style: 'clean', len: 3 }, room(seen), []).shots[0];

assert.ok(one().in < 6, 'without sight the sharper wall wins');
assert.ok(one([wall, cake]).in >= 6, 'seen, the cake wins');
assert.deepStrictEqual(one([wall, cake]).aim, { x: 0.8, y: 0.6 }, 'framed where the model saw the subject, not where the detail is');
assert.strictEqual(one([wall, Object.assign({}, cake, { x: null, y: null })]).aim.x, 0.2, 'no point given: the detail decides');
/* even against a perfectly sharp wall, a second look at something good comes before something dull */
const sharp = [{ assetId: 'a', kind: 'video', dur: 12, cuts: [[5.95, 6.05]], samples: half(0.95, 0.33), seen: [wall, { t: 7.4, q: 9, keep: true, what: 'cake' }, { t: 10.2, q: 9, keep: true, what: 'cake' }] }];
assert.ok(D.plan({ style: 'clean', len: 5 }, sharp, []).shots.every((s) => s.in >= 6), 'both shots are cake');
assert.strictEqual(D.weigh({ samples: [{ t: 0, score: 0 }], seen: [{ t: 0, q: 10, keep: true }] }, 1)[0].score, 0, 'black stays black');
assert.strictEqual(D.noteAt(room([cake])[0], 5.8, 1.3), null, 'a note does not speak across a cut');

/* unusable moments are left out when there is enough else, and used when there is not */
const photo = (id, q, keep) => ({ assetId: id, kind: 'image', dur: 3, samples: [{ t: 0, score: 0.6 }], seen: [{ t: 0, q, keep, what: id }] });
const many = ['a', 'b', 'c', 'd', 'e'].map((id) => photo(id, 7, true)).concat(photo('pocket', 0, false));
assert.ok(!D.plan({ style: 'clean', len: 15 }, many, []).shots.some((s) => s.src === 5), 'the pocket shot is left out');
assert.strictEqual(D.plan({ style: 'clean', len: 15 }, [many[0], many[5]], []).shots.length, 2, 'two files only: both are used');

/* the same thing again counts for less */
assert.ok(D.alike('cake with candles', 'birthday cake candles') && !D.alike('cake with candles', 'people dancing') && !D.alike('', ''));
const clip = (seen) => ({ assetId: 'v', kind: 'video', dur: 30, samples: Array.from({ length: 40 }, (_, i) => ({ t: i * 0.75 + 0.375, score: 0.6 })), seen });
const party = clip([{ t: 3, q: 9, keep: true, what: 'cake candles' }, { t: 9, q: 9, keep: true, what: 'cake candles' }, { t: 21, q: 8, keep: true, what: 'people dancing' }]);
const two = D.plan({ style: 'clean', len: 5 }, [party], []).shots.map((s) => s.in);
assert.ok(two.some((t) => t > 17), 'the dancing beats a second look at the cake ' + two);

/* however often it has been picked already, more of a good thing still beats something dull */
const floor = clip([3, 9, 15, 21].map((t) => ({ t, q: 9, keep: true, what: 'people dancing' })).concat({ t: 27, q: 2, keep: true, what: 'empty floor' }));
assert.ok(D.plan({ style: 'clean', len: 15 }, [floor], []).shots.every((s) => s.in < 25), 'no floor shot');

/* choosing what to show: at most 24, every file, spread out, and nothing twice */
const long = (id) => ({ assetId: id, kind: 'video', dur: 60, samples: Array.from({ length: 40 }, (_, i) => ({ t: i * 1.5 + 0.75, score: i < 5 ? 0.9 : 0.3 })) });
const media = [long('a'), long('b'), { assetId: 'c', kind: 'image', dur: 3, samples: [{ t: 0, score: 0.2 }] }];
const picks = D.choose(media, 2.6);
assert.strictEqual(picks.length, D.SHEET * D.SHEETS);
assert.deepStrictEqual(Array.from(new Set(picks.map((p) => p.src))), [0, 1, 2]);
assert.ok(picks.some((p) => p.src === 0 && p.t > 45), 'a dull-looking end still gets looked at');
picks.forEach((p) => (media[p.src].seen = media[p.src].seen || []).push({ t: p.t, q: 5, keep: true }));
assert.strictEqual(D.choose(media, 2.6).length, 0, 'a second pass sends nothing');
assert.strictEqual(D.choose(media, 3.2).length, 0, 'nor does another feel');
const crowd = Array.from({ length: 40 }, (_, i) => ({ assetId: 'p' + i, kind: 'image', dur: 3, samples: [{ t: 0, score: (i + 1) / 41 }] }));
assert.strictEqual(D.choose(crowd, 2.6).length, 24);
assert.strictEqual(D.choose(crowd, 2.6)[0].src, 16, 'too many files: the better ones are shown');

/* the answer is cut down to what can be used */
const got = D.notes({ moments: [{ n: 1, q: 14, what: 'A Cake!\n<b>', x: 0.5, y: '0.25' }, { n: 1, q: 3 }, { n: 2, q: null }, { n: 9, q: 5 },
  { n: 3, q: '6', keep: 'false', x: 7, y: -1 }, null, 'no'] }, 8);
assert.deepStrictEqual(got, [{ n: 1, q: 10, keep: true, x: 0.5, y: 0.25, what: 'a cake b' }, { n: 3, q: 6, keep: false, x: null, y: null, what: '' }]);
for (const junk of [null, 'text', 5, {}, { moments: 'x' }]) assert.deepStrictEqual(D.notes(junk, 8), []);
assert.strictEqual(D.onPicture(0.5, 0.21875, 0.5625), 0.5);
assert.strictEqual(D.onPicture(0.05, 0.21875, 0.5625), 0, 'a point in the black bar is moved to the edge');
assert.strictEqual(D.onPicture(null, 0, 1), null);
console.log('PASS director sight');
