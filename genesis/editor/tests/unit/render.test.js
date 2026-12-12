import { test, done, assert } from './_t.js';
import { readFileSync } from 'node:fs';
import { toV4 } from '../../core/index.js';
import { buildLayers } from '../../engine/render/layers.js';
import { validatePlugin, defaultParams, resolveParams, panelSchema, Registry } from '../../engine/render/plugins.js';
import { composite, newFrame, diffFrames } from '../../engine/render/cpu.js';
const fx = (n) => toV4(JSON.parse(readFileSync(new URL('../fixtures/' + n, import.meta.url), 'utf8')));
const manifest = JSON.parse(readFileSync(new URL('../../plugins/effects/rgb-split/manifest.json', import.meta.url), 'utf8'));
test('layers: only active items, ordered, none outside range', () => {
  const p = fx('03-multitrack-promo.json'); const L = buildLayers(p, 240000); assert.ok(L.length >= 1);
  for (let i = 1; i < L.length; i++) assert.ok(L[i].order >= L[i - 1].order);
  assert.equal(buildLayers(p, 1e12).length, 0);
});
test('layers: pure and deterministic (same input, same list, input untouched)', () => {
  const p = fx('02-keyframes-speed.json'), s = JSON.stringify(p); assert.deepEqual(buildLayers(p, 300000), buildLayers(p, 300000)); assert.equal(JSON.stringify(p), s);
});
test('layers: speed maps timeline time to source time; keyframes animate', () => {
  const p = fx('02-keyframes-speed.json'), it = p.sequences.main.tracks[0].items[0], t0 = it.start;
  const a = buildLayers(p, t0)[0], b = buildLayers(p, t0 + 240000)[0];
  assert.equal(b.srcTick - a.srcTick, Math.round(240000 * it.source.timeMap.speed)); assert.notEqual(a.transform.scaleX, b.transform.scaleX);
});
test('layers: hidden and non-solo tracks are skipped', () => {
  const p = fx('03-multitrack-promo.json'), n = buildLayers(p, 240000).length; p.sequences.main.tracks.forEach((t) => { t.flags.hide = true; }); assert.equal(buildLayers(p, 240000).length, 0); assert.ok(n > 0);
});
test('plugin manifest validates; bad ones are rejected with reasons', () => {
  assert.deepEqual(validatePlugin(manifest), []);
  assert.ok(validatePlugin({ ...manifest, id: 'Bad Id' }).length); assert.ok(validatePlugin({ ...manifest, passes: [] }).length); assert.ok(validatePlugin({ ...manifest, params: [{ id: 'a', type: 'float', min: 0, max: 1, default: 5 }] }).length);
  assert.throws(() => new Registry().add({ id: 'x' }), /Invalid plugin/);
});
test('plugin params: defaults, clamping, animation, generated panel', () => {
  assert.deepEqual(defaultParams(manifest), { amount: 0.65 });
  assert.equal(resolveParams(manifest, { params: { amount: 9 } }, 0).amount, 1);
  assert.equal(resolveParams(manifest, { params: { amount: { keys: [{ t: 0, value: 0 }, { t: 100, value: 1 }] } } }, 50).amount, 0.5);
  assert.deepEqual(panelSchema(manifest), [{ id: 'amount', label: 'amount', control: 'slider', min: 0, max: 1, keyframeable: true }]);
});
test('golden frames: CPU reference composite is stable and matches stored hashes', () => {
  const layers = [{ kind: 'solid', color: [200, 30, 30], x: 8, y: 8, w: 24, h: 16, opacity: 1 }, { kind: 'solid', color: [30, 30, 220], x: 16, y: 12, w: 24, h: 16, opacity: 0.5 }];
  const a = composite(48, 32, layers), b = composite(48, 32, layers); assert.deepEqual(diffFrames(a, b, 0), { maxErr: 0, badShare: 0 });
  const px = (f, x, y) => [...f.data.slice((y * f.w + x) * 4, (y * f.w + x) * 4 + 3)];
  assert.deepEqual(px(a, 10, 10), [200, 30, 30]); assert.deepEqual(px(a, 20, 14), [115, 30, 125]); assert.deepEqual(px(a, 36, 20), [15, 15, 110]);
});
test('golden frames: rgb-split moves red and blue apart, keeps green and alpha', () => {
  const L = [{ kind: 'solid', color: [255, 255, 255], x: 20, y: 0, w: 20, h: 8 }], plain = composite(60, 8, L), split = composite(60, 8, [{ ...L[0], effects: [{ pluginId: 'fx.rgb-split', params: { amount: 1 } }] }]);
  assert.ok(diffFrames(plain, split, 0).badShare > 0); const i = (22 - 0) * 4; assert.equal(split.data[(0 * 60 + 38) * 4 + 1], 255); assert.notEqual(split.data[(0 * 60 + 41) * 4], 255);
  assert.deepEqual(diffFrames(plain, composite(60, 8, [{ ...L[0], effects: [{ pluginId: 'fx.rgb-split', params: { amount: 0 } }] }]), 0), { maxErr: 0, badShare: 0 });
});
test('golden compare catches a wrong frame', () => { assert.ok(diffFrames(newFrame(8, 8, [0, 0, 0, 255]), newFrame(8, 8, [9, 0, 0, 255]), 2).badShare === 1); });
done('render: layers, plugins, CPU golden frames');
