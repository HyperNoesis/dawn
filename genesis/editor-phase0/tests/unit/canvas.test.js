import { test, done, assert } from './_t.js';
import { buildFixtures } from './fixtures.js';
import { migrateToV4, validateV4 } from '../../core/migrate/v4.js';
import { createBus, counterIds } from '../../core/commands/bus.js';
import * as T from '../../core/timeline/ops.js';
import { TICKS_PER_SECOND as S } from '../../core/time/ticks.js';
import { layerCorners, aabb, hitLayer, pickLayer, fitRect } from '../../engine/canvas/geometry.js';
import { snapMove, snapRotation } from '../../engine/canvas/guides.js';
import { previewSize, createAutoQuality } from '../../engine/preview/quality.js';
import { createFrameMonitor } from '../../engine/preview/monitor.js';
import { describeFrame } from '../../engine/render/describe.js';
import { describeOriginal, createCompare, composeSplit } from '../../engine/preview/compare.js';

const fx = buildFixtures().map(migrateToV4), clone = (o) => JSON.parse(JSON.stringify(o));
const mk = (i = 0) => createBus({ project: clone(fx[i]), ids: counterIds(), now: () => 1 });
const CV = { w: 1080, h: 1920 }, ID = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 };
const L = (o = {}) => ({ itemId: 'a', fit: 'contain', transform: { ...ID, ...o } });

/* ---- geometry ---- */
test('layer corners: centred square fits the canvas width; rotation 90 swaps extents; scale and move apply', () => {
  const b = aabb(layerCorners(CV, L(), { w: 100, h: 100 })); assert.ok(Math.abs(b.w - 1080) < 1e-6 && Math.abs(b.cx - 540) < 1e-6 && Math.abs(b.cy - 960) < 1e-6);
  const r = aabb(layerCorners(CV, L({ rotation: 90, scaleY: 0.5 }), { w: 200, h: 100 })); assert.ok(Math.abs(r.w - 270) < 1e-6 && Math.abs(r.h - 1080) < 1e-6, `${r.w}x${r.h}`);
  const m = aabb(layerCorners(CV, L({ x: 0.1, y: -0.1, scaleX: 0.5, scaleY: 0.5 }), { w: 100, h: 100 })); assert.ok(Math.abs(m.cx - 648) < 1e-6 && Math.abs(m.cy - 768) < 1e-6);
  assert.deepEqual([fitRect(CV, { w: 100, h: 100 }, 'cover').w, fitRect(CV, { w: 100, h: 100 }).w], [1920, 1080]);
});
test('hit test follows rotation and flip; pickLayer returns the topmost', () => {
  const l = L({ rotation: 45 }), sz = { w: 400, h: 100 }; assert.equal(hitLayer(CV, l, sz, 540, 960), true);
  const c = layerCorners(CV, l, sz), tl = c[0]; assert.equal(hitLayer(CV, l, sz, tl[0] + (540 - tl[0]) * 0.02, tl[1] + (960 - tl[1]) * 0.02), true); assert.equal(hitLayer(CV, l, sz, 5, 5), false);
  const desc = { canvas: CV, layers: [{ ...L(), itemId: 'bottom' }, { ...L({ scaleX: 0.5, scaleY: 0.5 }), itemId: 'top' }, { ...L(), itemId: 'adj', adjustment: true }] };
  const sizes = { bottom: { w: 100, h: 100 }, top: { w: 100, h: 100 }, adj: { w: 100, h: 100 } };
  assert.equal(pickLayer(desc, sizes, 540, 960), 'top'); assert.equal(pickLayer(desc, sizes, 100, 960), 'bottom'); assert.equal(pickLayer(desc, sizes, 540, 960, ['top']), 'bottom');
});

/* ---- F141 guides ---- */
const box = (l, t, w, h) => ({ l, t, r: l + w, b: t + h, cx: l + w / 2, cy: t + h / 2, w, h });
test('guides: snaps centre to canvas centre within threshold, not outside it', () => {
  const s = snapMove(box(440, 860, 200, 200), CV, [], 6); assert.equal(s.dx, 0); assert.deepEqual(s.guides.map((g) => g.kind), ['centre', 'centre']);
  const a = snapMove(box(444, 865, 200, 200), CV, [], 6); assert.equal(a.dx, -4); assert.equal(a.dy, -5);
  const far = snapMove(box(400, 700, 200, 200), CV, [], 6); assert.deepEqual([far.dx, far.dy, far.guides.length], [0, 0, 0]);
});
test('guides: edges, other layers, and centre wins ties; layers can be switched off', () => {
  const e = snapMove(box(-4, 100, 200, 200), CV, [], 6); assert.equal(e.dx, 4); assert.equal(e.guides[0].kind, 'edge');
  const o = snapMove(box(303, 100, 100, 100), CV, [box(100, 500, 200, 200)], 6); assert.equal(o.dx, -3); assert.equal(o.guides.find((g) => g.axis === 'x').kind, 'layer');
  assert.equal(snapMove(box(303, 100, 100, 100), CV, [box(100, 500, 200, 200)], 6, { layers: false }).dx, 0);
  const tie = snapMove(box(540 - 50 + 2, 0, 100, 100), CV, [box(540 - 2 - 100, 0, 100, 100)], 6); assert.equal(tie.guides.find((g) => g.axis === 'x').kind, 'centre');
});

/* ---- F142 rotation snap ---- */
test('rotation snap: engages near 0/90/180/-90, sticks, releases, haptic only on engage', () => {
  const a = snapRotation(2.5); assert.deepEqual([a.value, a.snapped, a.haptic], [0, true, true]);
  const b = snapRotation(6, a); assert.deepEqual([b.value, b.snapped, b.haptic], [0, true, false], 'sticks inside the release zone');
  const c = snapRotation(9, b); assert.deepEqual([c.snapped, c.value], [false, 9]);
  assert.equal(snapRotation(88).value, 90); assert.equal(snapRotation(-91).value, -90); assert.equal(snapRotation(358).value, 0); assert.equal(snapRotation(179).value, 180); assert.equal(snapRotation(-179).value, 180);
  assert.equal(snapRotation(45).snapped, false);
});

/* ---- F146 preview quality ---- */
test('preview size: full/half/quarter, even numbers, pixel cap, unknown level rejected', () => {
  assert.deepEqual(previewSize(CV, 'full'), { w: 1080, h: 1920, scale: 1 }); assert.deepEqual(previewSize(CV, 'half'), { w: 540, h: 960, scale: 0.5 }); assert.deepEqual(previewSize(CV, 'quarter'), { w: 270, h: 480, scale: 0.25 });
  assert.equal(previewSize({ w: 1001, h: 563 }, 'half').w % 2, 0); const c = previewSize({ w: 3840, h: 2160 }, 'full', { maxPixels: 1e6 }); assert.ok(c.w * c.h <= 1.05e6);
  assert.throws(() => previewSize(CV, 'ultra'), RangeError);
});
test('auto quality: steps down after sustained drops, up after a long clean spell, respects cooldown and the user ceiling', () => {
  const q = createAutoQuality({ ceiling: 'full' }); let r;
  r = q.report(0.2); assert.equal(r.level, 'full'); r = q.report(0.2); assert.deepEqual([r.level, r.changed], ['half', 'down']);
  r = q.report(0.3); r = q.report(0.3); assert.equal(r.level, 'half', 'cooldown stops a second step straight away');
  for (let i = 0; i < 6; i++) r = q.report(0.3); assert.equal(r.level, 'quarter');
  for (let i = 0; i < 40; i++) r = q.report(0); assert.ok(['half', 'full'].includes(r.level)); for (let i = 0; i < 40; i++) r = q.report(0); assert.equal(r.level, 'full');
  const c = createAutoQuality({ ceiling: 'half' }); for (let i = 0; i < 60; i++) c.report(0); assert.equal(c.level, 'half', 'never above what the user picked');
  const m = createAutoQuality(); for (let i = 0; i < 20; i++) m.report(i % 2 ? 0.2 : 0); assert.equal(m.level, 'full', 'alternating good/bad does not flap');
});

/* ---- F147 monitor ---- */
const feed = (m, times) => times.forEach((t) => m.frame(t));
test('dropped frames: smooth 30fps = ok; skipped frames are counted; a hidden-tab gap is not', () => {
  const m = createFrameMonitor({ fps: 30 }); feed(m, Array.from({ length: 90 }, (_, i) => i * 33.333)); assert.equal(m.stats().state, 'ok'); assert.equal(m.stats().totalDropped, 0);
  const d = createFrameMonitor({ fps: 30 }), t = []; let x = 0; for (let i = 0; i < 60; i++) { t.push(x); x += i % 5 === 4 ? 100 : 33.333; } feed(d, t);
  assert.equal(d.stats().totalDropped, 11 * 2); assert.equal(d.stats().state, 'bad'); assert.ok(/preview quality/.test(d.stats().advice));
  const h = createFrameMonitor({ fps: 30 }); feed(h, [0, 33, 66, 20000, 20033]); assert.equal(h.stats().totalDropped, 0);
});
test('dropped frames: warn band, reset on seek, old drops age out of the window', () => {
  const m = createFrameMonitor({ fps: 30, windowSeconds: 2 }); let x = 0; for (let i = 0; i < 100; i++) { m.frame(x); x += i === 50 ? 100 : 33.333; } assert.equal(m.stats().state, 'warn');
  for (let i = 0; i < 100; i++) { m.frame(x); x += 33.333; } assert.equal(m.stats().state, 'ok', 'recovers'); assert.ok(m.stats().totalDropped > 0);
  m.reset(); m.frame(0); m.frame(5000); assert.equal(m.stats().totalDropped, 2 + 0 * 1, 'only the earlier two, no phantom drop after reset gap');
});

/* ---- F149 text on canvas ---- */
test('text.set edits the text, coalesces typing, undoes, and rejects non-text', () => {
  let clk = 0; const b = createBus({ project: clone(fx[2]), ids: counterIds(), now: () => (clk += 10) }), tx = T.tracksOf(b.state).find((t) => t.kind === 'text').items[0];
  assert.ok(b.dispatch({ type: 'text.set', itemId: tx.id, text: 'H' }).ok); for (const s of ['He', 'Hel', 'Hello w']) b.dispatch({ type: 'text.set', itemId: tx.id, text: s });
  assert.equal(T.find(b.state, tx.id).item.legacy.text.str, 'Hello w'); assert.equal(b.history().length, 1); b.undo(); assert.equal(T.find(b.state, tx.id).item.legacy.text.str, tx.legacy.text.str);
  assert.equal(b.dispatch({ type: 'text.set', itemId: 'c1', text: 'x' }).code, 'incompatible');
  assert.equal(T.find(b.state, tx.id).item.legacy.text.str.length > 0, true); const long = b.dispatch({ type: 'text.set', itemId: tx.id, text: 'a'.repeat(5000) }); assert.equal(T.find(b.state, tx.id).item.legacy.text.str.length, 2000); assert.ok(long.ok);
});

/* ---- F150 layer order ---- */
function layered() {
  const b = mk(0), base = T.tracksOf(b.state)[0].items[0], mkc = (id, st, d) => ({ ...clone(base), id, start: st, duration: d });
  b.dispatch({ type: 'track.add', kind: 'overlay', trackId: 'L1' }); b.dispatch({ type: 'track.add', kind: 'overlay', trackId: 'L2' }); b.dispatch({ type: 'track.add', kind: 'overlay', trackId: 'L3' });
  b.dispatch({ type: 'clip.add', trackId: 'L1', item: mkc('A', 0, 3 * S) }); b.dispatch({ type: 'clip.add', trackId: 'L2', item: mkc('B', S, 3 * S) }); b.dispatch({ type: 'clip.add', trackId: 'L3', item: mkc('C', 2 * S, 3 * S) });
  return b;
}
const laneOf = (b, id) => T.find(b.state, id).track.id, order = (b) => T.tracksOf(b.state).filter((t) => t.kind === 'overlay').map((t) => t.id);
test('layer order: forward hops over the nearest overlapping clip into a free lane, or makes one', () => {
  const b = layered(); assert.ok(b.dispatch({ type: 'layer.order', itemId: 'A', op: 'forward' }).ok);
  assert.ok(order(b).indexOf(laneOf(b, 'A')) > order(b).indexOf('L2'), 'A is now in front of B');
  assert.equal(validateV4(b.state).length, 0);
});
test('layer order: front puts the clip above everything that overlaps it; back below; noop reported', () => {
  const b = layered(); assert.ok(b.dispatch({ type: 'layer.order', itemId: 'A', op: 'front' }).ok); const o = order(b), la = o.indexOf(laneOf(b, 'A'));
  for (const id of ['B', 'C']) assert.ok(la > o.indexOf(laneOf(b, id)), 'A above ' + id);
  assert.equal(b.dispatch({ type: 'layer.order', itemId: 'A', op: 'front' }).code, 'noop');
  assert.ok(b.dispatch({ type: 'layer.order', itemId: 'C', op: 'back' }).ok); const o2 = order(b), lc = o2.indexOf(laneOf(b, 'C'));
  for (const id of ['A', 'B']) assert.ok(lc < o2.indexOf(laneOf(b, id)), 'C below ' + id);
});
test('layer order: describeFrame draws in that order, undo restores, non-overlapping clips ignored, main refused', () => {
  const b = layered(), s0 = JSON.stringify(b.state, (k, v) => (k === 'updated' ? undefined : v)); const at = Math.round(2.5 * S);
  const ids = () => describeFrame(b.state, at).layers.filter((l) => ['A', 'B', 'C'].includes(l.itemId)).map((l) => l.itemId).join('');
  const before = ids(); b.dispatch({ type: 'layer.order', itemId: 'A', op: 'front' }); assert.equal(ids().at(-1), 'A'); assert.notEqual(ids(), before);
  b.undo(); assert.equal(JSON.stringify(b.state, (k, v) => (k === 'updated' ? undefined : v)), s0);
  assert.equal(b.dispatch({ type: 'layer.order', itemId: T.tracksOf(b.state)[0].items[0].id, op: 'front' }).code, 'incompatible');
  const c = mk(0); c.dispatch({ type: 'track.add', kind: 'overlay', trackId: 'X' }); c.dispatch({ type: 'clip.add', trackId: 'X', item: { ...clone(T.tracksOf(c.state)[0].items[0]), id: 'solo', start: 0, duration: S } });
  assert.equal(c.dispatch({ type: 'layer.order', itemId: 'solo', op: 'forward' }).code, 'noop');
});

/* ---- F152 compare ---- */
test('compare: "before" is the bottom picture only, untouched; "after" differs', () => {
  const b = mk(1), id = T.tracksOf(b.state)[0].items[0].id;
  b.dispatch({ type: 'item.set', itemId: id, path: 'transform.rotation', value: 20 }); b.dispatch({ type: 'effect.add', itemId: id, effect: { pluginId: 'fx.adjust', params: { brightness: 0.3 } } }); b.dispatch({ type: 'item.set', itemId: id, path: 'transform.opacity', value: 0.5 });
  const after = describeFrame(b.state, S), before = describeOriginal(b.state, S);
  assert.equal(before.layers.length, 1); const l = before.layers[0]; assert.deepEqual([l.transform.rotation, l.opacity, l.effects.length, l.blend], [0, 1, 0, 'source-over']);
  assert.equal(l.source.assetId, after.layers.find((x) => x.itemId === id).source.assetId); assert.equal(l.source.tick, after.layers.find((x) => x.itemId === id).source.tick, 'same moment of the footage');
  assert.ok(after.layers.some((x) => x.effects.length)); const o = describeOriginal(fx[2], S); assert.ok(o.layers.every((x) => x.type === 'video' || x.type === 'image'));
});
test('compare state and split composition', () => {
  const c = createCompare(); assert.equal(c.view(), 'after'); c.toggleHold(true); assert.equal(c.view(), 'before'); c.toggleHold(false); c.set('split'); assert.equal(c.view(), 'split'); c.setPos(5); assert.equal(c.pos, 0.98); assert.throws(() => c.set('x'));
  const w = 10, h = 2, A = new Uint8ClampedArray(w * h * 4).fill(200), B = new Uint8ClampedArray(w * h * 4).fill(10), out = composeSplit(B, A, w, h, 0.5, { divider: false });
  assert.equal(out[0], 10); assert.equal(out[(w - 1) * 4], 200); assert.equal(out[(4) * 4], 10); assert.equal(out[(5) * 4], 200);
  assert.equal(composeSplit(B, A, w, h, 0.5, { vertical: true, divider: false })[0], 10);
});

/* ---- F159 / F160 background ---- */
test('background: colour, blur and image are set via commands and validated; undo works', () => {
  const b = mk(1); assert.equal(b.dispatch({ type: 'project.setBackground', background: { type: 'color', color: 'red' } }).ok, false);
  assert.ok(b.dispatch({ type: 'project.setBackground', background: { type: 'color', color: '#112233' } }).ok); assert.deepEqual(describeFrame(b.state, 0).background.rgb.map((v) => Math.round(v * 255)), [17, 34, 51]);
  assert.equal(b.dispatch({ type: 'project.setBackground', background: { type: 'blur', blur: 2 } }).ok, false); assert.ok(b.dispatch({ type: 'project.setBackground', background: { type: 'blur', blur: 0.8 } }).ok);
  const d = describeFrame(b.state, S), bg = d.layers[0]; assert.deepEqual([bg.type, bg.fit, bg.effects[0].pluginId, bg.transform.scaleX], ['background', 'cover', 'fx.blur', 1]); assert.ok(Math.abs(bg.effects[0].params.radius - 0.08) < 1e-9);
  assert.equal(bg.source.assetId, d.layers[1].source.assetId); assert.deepEqual(d.layers.map((l) => l.z), d.layers.map((_, i) => i));
  assert.equal(b.dispatch({ type: 'project.setBackground', background: { type: 'image', assetId: 'a1' } }).code, 'missing', 'a1 is a video');
  b.dispatch({ type: 'asset.add', id: 'bgimg', asset: { kind: 'image', hash: null, name: 'b', duration: 0, w: 800, h: 600, fps: null, audio: null, proxy: null, words: null, legacy: {} } });
  assert.ok(b.dispatch({ type: 'project.setBackground', background: { type: 'image', assetId: 'bgimg' } }).ok); assert.equal(describeFrame(b.state, S).layers[0].source.assetId, 'bgimg');
  assert.equal(validateV4(b.state).length, 0); b.undo(); b.undo(); assert.equal(b.state.background.type, 'blur');
});
test('background blur 0 draws a plain cover copy; no picture under the playhead = no blur layer', () => {
  const b = mk(1); b.dispatch({ type: 'project.setBackground', background: { type: 'blur', blur: 0 } }); assert.equal(describeFrame(b.state, S).layers[0].effects.length, 0);
  assert.equal(describeFrame(b.state, 500 * S).layers.length, 0);
});
done();
