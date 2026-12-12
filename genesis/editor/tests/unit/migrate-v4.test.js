import { test, done, assert, close } from './_t.js';
import { buildFixtures } from './fixtures.js';
import { migrateToV4, legacyView, validateV4, canvasFor, SCHEMA_VERSION } from '../../core/migrate/v4.js';

const fx = buildFixtures();

test('schema version is 4 and there are at least 5 fixtures', () => { assert.equal(SCHEMA_VERSION, 4); assert.ok(fx.length >= 5); });
test('every fixture migrates to a valid v4 project', () => {
  for (const p of fx) { const m = migrateToV4(p); assert.equal(m.v, 4); assert.deepEqual(validateV4(m), [], p.name); }
});
test('migration is pure: input untouched, output deterministic', () => {
  for (const p of fx) { const before = JSON.stringify(p); const a = migrateToV4(p), b = migrateToV4(p); assert.equal(JSON.stringify(p), before); assert.deepEqual(a, b); }
});
test('all fixtures open identically (v4 -> legacy view equals the original)', () => {
  for (const p of fx) close(legacyView(migrateToV4(p)), p, p.name);
});
test('migrating twice is a no-op', () => { for (const p of fx) { const m = migrateToV4(p); assert.deepEqual(migrateToV4(m), m); } });
test('times become integer ticks (240000/s)', () => {
  const m = migrateToV4(fx[0]); const it = m.sequences.main.tracks[0].items[0];
  assert.equal(it.duration, 5 * 240000); assert.equal(it.source.in, 1.25 * 240000); assert.equal(m.assets.a1.duration, 12.5 * 240000);
});
test('29.97 project: exact rational fps, clips land on whole 8008-tick frames (100 frames each)', () => {
  const m = migrateToV4(fx[4]); assert.deepEqual(m.fps, { num: 30000, den: 1001 });
  for (const it of m.sequences.main.tracks[0].items) assert.equal(it.duration, 8008 * 100);
});
test('keyframes become tick offsets inside the clip; scale fans out to X/Y', () => {
  const it = migrateToV4(fx[1]).sequences.main.tracks[0].items[0];
  assert.equal(it.transform.scaleX.keys.length, 2); assert.equal(it.transform.scaleX.keys[1].t, it.duration);
  assert.deepEqual(it.transform.scaleY.keys.map((k) => k.value), [1, 1.3]);
  assert.equal(it.transform.opacity, 0.9); assert.ok(it.transform.scaleX.keys[0].ease.length === 4);
});
test('mirror becomes negative scale; speed lives in source.timeMap', () => {
  const m = migrateToV4(fx[1]); const it = m.sequences.main.tracks[0].items[0];
  assert.equal(it.source.timeMap.speed, 2); assert.equal(it.audio.fades.in, 0.5 * 240000);
  const flat = migrateToV4({ ...fx[1], tracks: [{ ...fx[1].tracks[0], clips: [{ ...fx[1].tracks[0].clips[0], kf: {} }] }] }).sequences.main.tracks[0].items[0];
  assert.equal(flat.transform.scaleX, -1.2); assert.equal(flat.transform.scaleY, 1.2);
});
test('canvas sizes from ratio ids', () => {
  assert.deepEqual(canvasFor('9:16'), { w: 1080, h: 1920 }); assert.deepEqual(canvasFor('16:9'), { w: 1920, h: 1080 });
  assert.deepEqual(canvasFor('4:5'), { w: 1080, h: 1350 }); assert.deepEqual(canvasFor('21:9'), { w: 2520, h: 1080 });
});
test('text/sticker/fx clips keep their payload; fx clips become adjustment items', () => {
  const m = migrateToV4(fx[2]); const [, txt, fxt] = m.sequences.main.tracks;
  assert.equal(txt.items[0].legacy.text.str, 'Hello'); assert.equal(txt.items[1].legacy.sticker, '🔥'); assert.equal(fxt.items[0].type, 'adjustment'); assert.equal(fxt.items[0].legacy.fx, 'glitch');
});
test('v3 extras survive: audio bus, master, scenes, markers', () => {
  const m = migrateToV4(fx[3]); assert.equal(m.sequences.main.tracks[1].bus.gain, 0.8); assert.equal(m.master.targetLufs, -14);
  assert.deepEqual(m.markers, [{ label: 'beat', t: 480000 }, { t: 960000 }]); assert.equal(m.legacy.fromVersion, 3);
});
test('bad input is rejected', () => { for (const b of [null, [], 'x', 5]) assert.throws(() => migrateToV4(b), TypeError); });
test('missing/odd fields do not crash (empty project, no tracks)', () => {
  const m = migrateToV4({ v: 2 }); assert.equal(m.v, 4); assert.equal(m.name, 'Untitled'); assert.deepEqual(m.sequences.main.tracks, []);
});
done();
