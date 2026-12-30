'use strict';
const assert = require('assert');
const M = require('../../js/ed/model.js');
const D = require('../../js/ed/s75-director-logic.js');

/* the wish */
let r = D.readBrief("45 second cinematic 16:9 travel film, start with the most breathtaking moment, warm, emotional ending, call it 'x' \"Lagos Days\"");
assert.strictEqual(r.settings.len, 45);
assert.strictEqual(r.settings.ratio, '16:9');
assert.strictEqual(r.settings.style, 'film', 'the first feel named wins');
assert.strictEqual(r.settings.order, 'hook');
assert.strictEqual(r.settings.title, 'Lagos Days');
assert.ok(r.settings.warm > 0);
assert.ok(D.readBrief('warmer', r.settings).restyleOnly);
assert.ok(D.readBrief('the transitions are too frequent', r.settings).settings.cuts < 1);
assert.ok(!D.readBrief('faster', r.settings).restyleOnly);
assert.strictEqual(D.readBrief('another song', r.settings).settings.song, 1);
assert.strictEqual(D.readBrief('make the ending longer', r.settings).settings.len, 45);
assert.ok(D.readBrief('make the ending longer', r.settings).settings.tail > 1);
assert.strictEqual(D.readBrief('blah', r.settings).hit.length, 0);

/* frames: a sharp mid-grey checker beats black */
const px = (f) => { const a = new Uint8ClampedArray(16 * 16 * 4); for (let i = 0; i < 256; i++) { const v = f(i % 16, i >> 4); a.set([v, v, v, 255], i * 4); } return a; };
assert.strictEqual(D.score(D.frame(px(() => 0), 16, 16)), 0);
assert.ok(D.score(D.frame(px((x, y) => ((x + y) % 2 ? 200 : 60)), 16, 16)) > D.score(D.frame(px(() => 128), 16, 16)));

/* the best moment is the one picked, and windows never overlap */
const samples = Array.from({ length: 20 }, (_, i) => ({ t: i + 0.5, score: i >= 12 && i < 15 ? 0.9 : 0.2 }));
const w = D.windows(samples, 20, 3, 4);
assert.ok(w[0].in >= 11 && w[0].in <= 13, JSON.stringify(w[0]));
w.forEach((a, i) => w.slice(i + 1).forEach((b) => assert.ok(a.in + a.dur <= b.in + 0.01 || b.in + b.dur <= a.in + 0.01)));

/* a plan: every file used, inside its footage, cuts on the hits */
const media = [{ assetId: 'a', kind: 'video', dur: 20, samples }, { assetId: 'b', kind: 'image', dur: 3, samples: [{ t: 0, score: 0.5 }] },
  { assetId: 'c', kind: 'video', dur: 2, samples: [{ t: 1, score: 0.4 }] }];
const beats = Array.from({ length: 60 }, (_, i) => i * 0.5);
for (const style of Object.keys(D.STYLES)) for (const ratio of D.RATIOS) {
  const made = D.validate(D.plan({ style, ratio, len: 15 }, media, beats), media);
  assert.ok(made && made.ratio === ratio);
  assert.deepStrictEqual(Array.from(new Set(made.shots.map((s) => s.src))).sort(), [0, 1, 2], style);
  made.shots.forEach((s) => assert.ok(s.dur >= 0.3 && (media[s.src].kind === 'image' || s.in + s.dur * s.speed <= media[s.src].dur + 0.01), style));
}
const cut = D.plan({ style: 'clean', len: 10 }, media, beats);
let at = 0; cut.shots.slice(0, 2).forEach((s) => { at += s.dur; assert.ok(Math.abs(at * 2 - Math.round(at * 2)) < 0.01, 'cut on a beat ' + at); });

/* a made-up plan is cut down to what is real */
const bad = D.validate({ v: 1, ratio: '2:1', look: { filter: 'hologram' }, shots: [{ src: 9, dur: 1 }, { src: 0, in: 500, dur: 99, motion: 'explode', tr: 'teleport' }] }, media);
assert.strictEqual(bad.shots.length, 1);
assert.strictEqual(bad.ratio, '9:16');
assert.strictEqual(bad.look.filter, 'none');
assert.ok(bad.shots[0].motion === null && bad.shots[0].tr === null && bad.shots[0].in + bad.shots[0].dur <= 20.01);

/* building it, rebuilding it, restyling it */
const p = M.newProject('t', '9:16');
const made = D.validate(D.plan({ title: 'Hi', len: 12 }, media, beats), media);
const total = D.build(M, p, made, media, { assetId: 'm', dur: 60, duck: true });
const main = () => M.mainTrack(p).clips, all = () => p.tracks.flatMap((t) => t.clips);
assert.strictEqual(main().length, made.shots.length);
assert.ok(main().every((c) => c.fit === 'fill' && c.directed));
assert.ok(Math.abs(main()[main().length - 1].start + main()[main().length - 1].dur - total) < 0.01, 'no gaps');
D.build(M, p, made, media, { assetId: 'm', dur: 60 });
assert.strictEqual(all().filter((c) => c.type === 'audio').length, 1, 'rebuilding does not stack music');
assert.strictEqual(all().filter((c) => c.type === 'text').length, 1, 'or titles');
const ids = main().map((c) => c.id);
D.restyle(M, p, { style: 'film', warm: 20, cuts: 0 });
assert.deepStrictEqual(main().map((c) => c.id), ids);
assert.ok(main().every((c) => c.adj.te === 20 && !c.tr));
/* many videos share a frame budget, a few keep the full detail */
assert.strictEqual(D.sampleCount(60, 1), 40);
assert.strictEqual(D.sampleCount(60, 6), 40);
assert.strictEqual(D.sampleCount(60, 20), 12);
assert.strictEqual(D.sampleCount(60, 100), 8);
assert.strictEqual(D.sampleCount(1, 20), 4);

/* no window, and no stretched shot, crosses a scene boundary */
const flat = Array.from({ length: 20 }, (_, i) => ({ t: i + 0.5, score: 0.5, x: 0.5, y: 0.5 }));
const cuts = [[6, 6.1], [13, 13.1]];
const inside = (from, to) => cuts.every(([a, b]) => to <= a + 0.001 || from >= b - 0.001);
for (const length of [1.4, 3.2, 8]) D.windows(flat, 20, length, 20, cuts).forEach((c) => assert.ok(inside(c.in, c.in + c.dur), JSON.stringify(c)));
const oneFile = [{ assetId: 'a', kind: 'video', dur: 20, samples: flat, cuts }];
for (const style of Object.keys(D.STYLES)) for (const slow of [false, true]) {
  const made = D.validate(D.plan({ style, len: 60, slow, tail: 1.8 }, oneFile, beats), oneFile);
  made.shots.forEach((s) => assert.ok(inside(s.in, s.in + s.dur * s.speed), style + ' ' + JSON.stringify(s)));
}

/* an off-centre subject stays in a 9:16 frame cut from 16:9 footage */
const scene = (cx) => { const a = new Uint8ClampedArray(48 * 48 * 4); for (let i = 0; i < 48 * 48; i++) { const x = i % 48, y = Math.floor(i / 48); const on = Math.abs(x / 48 - cx) < 0.07 && y > 12 && y < 36; const v = on ? ((x + y) % 2 ? 230 : 20) : 110; a.set([v, v, v, 255], i * 4); } return D.frame(a, 48, 48); };
for (const cx of [0.15, 0.5, 0.82]) {
  const f = scene(cx);
  assert.ok(Math.abs(f.x - cx) < 0.06, 'detail at ' + cx + ' read as ' + f.x);
  const media1 = [{ assetId: 'a', kind: 'video', dur: 20, w: 1920, h: 1080, samples: flat.map((q) => Object.assign({}, q, { x: f.x })) }];
  for (const style of Object.keys(D.STYLES)) {
    const q = M.newProject('t', '9:16');
    D.build(M, q, D.validate(D.plan({ style, len: 15 }, media1, []), media1), media1);
    for (const c of M.mainTrack(q).clips) for (const lt of [0, c.dur / 2, c.dur]) {
      const over = (1920 / 1080) / (9 / 16) * M.propAt(c, 's', lt), shift = M.propAt(c, 'x', lt);
      const seen = 0.5 - shift / over;                       // source position in the middle of the screen
      assert.ok(Math.abs(seen - cx) < 0.5 / over, style + ': subject at ' + cx + ' left the frame');
      assert.ok(Math.abs(shift) <= (over - 1) / 2 + 1e-9, 'no black edge');
    }
  }
}

/* changing the shape re-frames, and going back restores it */
const s9 = M.newProject('t', '9:16');
const wide = [{ assetId: 'a', kind: 'video', dur: 20, w: 1920, h: 1080, samples: flat.map((q) => Object.assign({}, q, { x: 0.8 })) }];
D.build(M, s9, D.validate(D.plan({ style: 'clean', len: 6 }, wide, []), wide), wide);
const first = () => M.mainTrack(s9).clips[0], before9 = first().tf.x;
assert.ok(before9 < -0.5);
s9.ratio = '16:9'; M.tidy(s9);
assert.ok(Math.abs(first().tf.x) < 1e-9, 'same shape as the footage needs no shift');
s9.ratio = '9:16'; M.tidy(s9);
assert.ok(Math.abs(first().tf.x - before9) < 1e-9);

/* a jump that stays when the gap is halved is a cut; one that fades is movement */
(async () => {
  const solid = (v) => new Float32Array(16).fill(v);
  const hard = await D.findCut(0, solid(0.2), 4, solid(0.7), async (t) => solid(t < 2.3 ? 0.2 : 0.7));
  assert.ok(hard && hard[0] < 2.3 && hard[1] >= 2.3 && hard[1] - hard[0] <= 0.15, JSON.stringify(hard));
  assert.strictEqual(await D.findCut(0, solid(0.2), 4, solid(0.7), async (t) => solid(0.2 + t * 0.125)), null);
  console.log('PASS director logic');
})().catch((e) => { console.error(e); process.exit(1); });
