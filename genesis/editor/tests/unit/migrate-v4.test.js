import assert from 'assert';
import { createRequire } from 'module';
import { readFileSync, readdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { toV4, toLegacy, validate, canvasFor } from '../../core/migrate/v4.js';
import { TICKS_PER_SEC, secToTicks, fpsToRational, ticksPerFrame, frameToTicks, ticksToFrame, snapToFrame, isWholeFrame } from '../../core/time/ticks.js';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const M = require(path.join(here, '../../../js/ed/model.js'));
const dir = path.join(here, '../fixtures');
const fixtures = readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => [f, JSON.parse(readFileSync(path.join(dir, f), 'utf8'))]);
assert.strictEqual(fixtures.length, 5, 'five frozen fixtures');

/* deep compare, numbers within eps (1 tick = 4.2 microseconds) */
const EPS = 1 / TICKS_PER_SEC;
function same(a, b, where) {
  if (typeof a === 'number' && typeof b === 'number') { assert.ok(Math.abs(a - b) <= EPS, where + ': ' + a + ' vs ' + b); return; }
  if (Array.isArray(a)) { assert.ok(Array.isArray(b) && a.length === b.length, where + ': array length'); a.forEach((x, i) => same(x, b[i], where + '[' + i + ']')); return; }
  if (a && typeof a === 'object') { assert.ok(b && typeof b === 'object', where + ': object'); assert.deepStrictEqual(Object.keys(a).sort(), Object.keys(b).sort(), where + ': keys'); Object.keys(a).forEach((k) => same(a[k], b[k], where + '.' + k)); return; }
  assert.strictEqual(a, b, where);
}

/* ---- time ---- */
assert.strictEqual(TICKS_PER_SEC, 240000);
[[24, 1], [25, 1], [30, 1], [50, 1], [60, 1], [24000, 1001], [30000, 1001], [60000, 1001]].forEach(([num, den]) => assert.ok(isWholeFrame({ num, den }), num + '/' + den + ' is a whole number of ticks'));
assert.strictEqual(ticksPerFrame({ num: 30000, den: 1001 }), 8008);
assert.deepStrictEqual(fpsToRational(29.97), { num: 30000, den: 1001 });
assert.deepStrictEqual(fpsToRational(23.976), { num: 24000, den: 1001 });
assert.deepStrictEqual(fpsToRational(30), { num: 30, den: 1 });
assert.deepStrictEqual(fpsToRational(12.5), { num: 25, den: 2 });
assert.deepStrictEqual(fpsToRational('bad'), { num: 30, den: 1 });
{ const f = { num: 30000, den: 1001 }; let drift = 0; for (let n = 0; n < 108000; n++) drift = Math.max(drift, Math.abs(frameToTicks(n, f) - n * 8008)); assert.strictEqual(drift, 0, 'one hour of 29.97 has no rounding drift');
  assert.strictEqual(ticksToFrame(8008 * 5 + 3, f), 5); assert.strictEqual(snapToFrame(8008 * 5 + 4100, f), 8008 * 6); }
assert.deepStrictEqual(canvasFor('9:16'), { w: 1080, h: 1920 });
assert.deepStrictEqual(canvasFor('16:9'), { w: 1920, h: 1080 });
assert.deepStrictEqual(canvasFor('21:9'), { w: 2520, h: 1080 });
assert.deepStrictEqual(canvasFor('4:5'), { w: 1080, h: 1350 });

/* ---- every fixture ---- */
const SAMPLES = 40;
for (const [name, p] of fixtures) {
  const before = JSON.stringify(p);
  const v4 = toV4(p);
  assert.strictEqual(JSON.stringify(p), before, name + ': input not mutated');
  assert.strictEqual(v4.v, 4);
  assert.deepStrictEqual(validate(v4), [], name + ': v4 is valid');

  const back = toLegacy(v4);
  same(p, back, name + ' round trip');                             // lossless to one tick

  /* same playback: the editor's own plan() gives the same layers at sampled times */
  const dur = M.duration(p);
  for (let i = 0; i <= SAMPLES; i++) {
    const t = (dur * i) / SAMPLES;
    const a = M.plan(p, t), b = M.plan(back, t);
    assert.strictEqual(a.length, b.length, name + ' plan length at ' + t.toFixed(2));
    a.forEach((la, k) => assert.strictEqual(la.c ? la.c.id : la.id, b[k].c ? b[k].c.id : b[k].id, name + ' layer order at ' + t.toFixed(2)));
  }
  assert.ok(Math.abs(M.duration(back) - dur) <= 1e-5, name + ': same duration');

  /* idempotent, and v4 -> v4 is a copy */
  assert.deepStrictEqual(toV4(v4), v4);
  assert.notStrictEqual(toV4(v4), v4);
  /* round trip twice is stable */
  assert.deepStrictEqual(toV4(back), v4, name + ': v4 -> legacy -> v4 is identical');
}

/* ---- targeted checks ---- */
{
  const v4 = toV4(fixtures[1][1]);                                 // keyframes + 29.97 fps
  assert.deepStrictEqual(v4.fps, { num: 30000, den: 1001 });
  const it = v4.sequences.main.tracks[0].items[0];
  assert.ok(Array.isArray(it.transform.scaleX.keys) && it.transform.scaleX.keys.length === 3, 'scale keys carried');
  assert.deepStrictEqual(it.transform.scaleX, it.transform.scaleY, 'uniform scale animates both axes');
  assert.strictEqual(it.transform.scaleX.keys[1].t, secToTicks(3.333));
  assert.strictEqual(it.transform.scaleX.keys[0].ease, 'back');
  assert.strictEqual(it.transform.scaleX.keys[1].ease, 'bz:0.2,0.9,0.4,1.2');
  assert.strictEqual(it.transform.flipX, true);
  assert.ok(it.source.timeMap.speed === 1.5);
  const rev = v4.sequences.main.tracks[0].items[2]; assert.strictEqual(rev.source.timeMap.reverse, true);
  const curve = v4.sequences.main.tracks[0].items[1]; assert.ok(Array.isArray(curve.source.timeMap.curve));
}
{
  const v4 = toV4(fixtures[2][1]);                                 // multitrack
  const all = v4.sequences.main.tracks.flatMap((t) => t.items);
  const fxItem = all.find((i) => i.type === 'adjustment'); assert.ok(fxItem && fxItem.effects.some((e) => e.pluginId === 'fx.glitch'), 'fx clip becomes an adjustment item');
  assert.deepStrictEqual(v4.markers.map((m) => m.t), [1.5, 4.25, 9.123].map(secToTicks));
  assert.ok(all.some((i) => i.legacy && i.legacy.tr), 'transitions are carried until step 1.17 maps them');
}
{
  const v4 = toV4(fixtures[3][1]);                                 // v3
  assert.strictEqual(v4.meta.from, 3);
  assert.strictEqual(v4.sequences.main.tracks[0].flags.hide, true);
  assert.strictEqual(v4.sequences.main.tracks[0].bus.gain, 0.8);
  assert.strictEqual(v4.legacy.extra.master.targetLufs, -14);
  assert.strictEqual(toLegacy(v4).v, 3, 'v3 comes back as v3');
}

/* ---- validation and bad input ---- */
assert.throws(() => toV4(null), /nothing to migrate/);
assert.throws(() => toV4({ v: 9 }), /unknown version/);
assert.throws(() => toV4([]));
assert.throws(() => toLegacy({ v: 2 }), /expected v4/);
{
  const bad = toV4(fixtures[0][1]);
  bad.sequences.main.tracks[0].items[0].start = 1.5;
  bad.sequences.main.tracks[0].items[1].id = bad.sequences.main.tracks[0].items[0].id;
  bad.fps = { num: 29.97, den: 1 };
  const errs = validate(bad);
  assert.ok(errs.some((e) => /start must be whole ticks/.test(e)));
  assert.ok(errs.some((e) => /duplicate item id/.test(e)));
  assert.ok(errs.some((e) => /fps must be/.test(e)));
}
/* an empty and a minimal project still migrate */
assert.deepStrictEqual(validate(toV4({ v: 2, id: 'e', tracks: [], assets: {} })), []);
assert.deepStrictEqual(validate(toV4(M.newProject('New', '9:16'))), []);

console.log('PASS migrate-v4: ' + fixtures.length + ' fixtures round-trip, plan() identical, ticks exact');
