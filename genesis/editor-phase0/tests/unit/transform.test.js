import { test, done, assert } from './_t.js';
import { buildFixtures } from './fixtures.js';
import { migrateToV4, legacyView, validateV4 } from '../../core/migrate/v4.js';
import { createBus, counterIds } from '../../core/commands/bus.js';
import * as T from '../../core/timeline/ops.js';
import * as Anim from '../../core/anim/evaluate.js';
import { TICKS_PER_SECOND as S } from '../../core/time/ticks.js';
import { HANDLES, handlePoints, hitHandle, dragCrop, boxOf, uncropped } from '../../engine/canvas/crop.js';
import { layerCorners, aabb, hitLayer, croppedSize } from '../../engine/canvas/geometry.js';
import { describeFrame } from '../../engine/render/describe.js';
import { renderCPU } from '../../engine/render/cpu.js';

const clone = (o) => JSON.parse(JSON.stringify(o)), fx = buildFixtures().map(migrateToV4);
const mk = (i = 0, o = {}) => createBus({ project: clone(fx[i]), ids: counterIds(), now: () => 1, ...o });
const first = (b) => T.tracksOf(b.state)[0].items[0];
const V = { x: 100, y: 50, w: 400, h: 300 }, Z = { l: 0, t: 0, r: 0, b: 0 }, SZ = { w: 1920, h: 1080 };

/* ---- crop handles ---- */
test('handle points sit on the box corners and edge midpoints', () => {
  const p = handlePoints({ l: 0.25, t: 0.1, r: 0.05, b: 0.2 }, V);
  assert.deepEqual(p.tl, [200, 80]); assert.deepEqual(p.br, [480, 290]); assert.deepEqual(p.t, [340, 80]); assert.deepEqual(p.l, [200, 185]); assert.equal(HANDLES.length, 8);
});
test('hit test: corners beat edges, body inside, null outside; handles never overlap on a tiny box', () => {
  const c = { l: 0.25, t: 0.1, r: 0.05, b: 0.2 }; assert.equal(hitHandle(c, V, 202, 82), 'tl'); assert.equal(hitHandle(c, V, 340, 84), 't'); assert.equal(hitHandle(c, V, 340, 185), 'body'); assert.equal(hitHandle(c, V, 20, 20), null);
  const tiny = { l: 0.45, t: 0.45, r: 0.45, b: 0.45 }, hs = new Set(); for (let x = 280; x < 320; x += 2) for (let y = 175; y < 225; y += 2) hs.add(hitHandle(tiny, V, x, y)); assert.ok(hs.size >= 5, 'several distinct handles still reachable: ' + [...hs]);
});
test('drag edge: left handle moves l only; clamps at 0 and at the minimum size; snaps to the picture edge', () => {
  assert.deepEqual(dragCrop(Z, 'l', 100, 0, V), { l: 0.25, t: 0, r: 0, b: 0 }); assert.equal(dragCrop(Z, 'l', -500, 0, V).l, 0); assert.equal(dragCrop(Z, 'l', 5000, 0, V).l, 0.95);
  assert.equal(dragCrop(Z, 'l', 2, 0, V).l, 0, 'snaps to edge'); assert.equal(dragCrop(Z, 'r', -2, 0, V).r, 0);
  const c = dragCrop(Z, 'tr', -80, 60, V); assert.deepEqual([c.r, c.t, c.l, c.b], [0.2, 0.2, 0, 0]);
});
test('drag body: moves the box without resizing, stays inside, snaps', () => {
  const c0 = { l: 0.2, t: 0.2, r: 0.2, b: 0.2 }, c = dragCrop(c0, 'body', 80, 30, V), b = boxOf(c), b0 = boxOf(c0);
  assert.ok(Math.abs((b.x1 - b.x0) - (b0.x1 - b0.x0)) < 1e-9 && Math.abs((b.y1 - b.y0) - (b0.y1 - b0.y0)) < 1e-9);
  const far = dragCrop(c0, 'body', 9999, 9999, V); assert.deepEqual([far.r, far.b], [0, 0]); assert.equal(far.l, 0.4);
});
test('aspect lock: corner drag keeps the source-pixel ratio; edge drag adjusts the other axis about the centre', () => {
  const c0 = { l: 0.1, t: 0.1, r: 0.1, b: 0.1 }, asp = (c) => ((1 - c.l - c.r) * SZ.w) / ((1 - c.t - c.b) * SZ.h);
  for (const [h, dx, dy] of [['br', -60, -10], ['tl', 40, 90], ['tr', -30, 50], ['bl', 70, -20]]) { const c = dragCrop(c0, h, dx, dy, V, { size: SZ, lockAspect: true }); assert.ok(Math.abs(asp(c) - asp(c0)) < 1e-3, `${h}: ${asp(c)} vs ${asp(c0)}`); assert.ok(c.l >= 0 && c.r >= 0 && c.t >= 0 && c.b >= 0); }
  const e = dragCrop(c0, 'r', -80, 0, V, { size: SZ, lockAspect: true }); assert.ok(Math.abs(asp(e) - asp(c0)) < 1e-3); assert.ok(Math.abs(e.t - e.b) < 1e-6, 'stays centred vertically');
  const big = dragCrop({ l: 0, t: 0, r: 0.5, b: 0.5 }, 'br', 9999, 9999, V, { size: SZ, lockAspect: true }); assert.ok(big.r >= 0 && big.b >= 0 && Math.abs(asp(big) - asp({ l: 0, t: 0, r: 0.5, b: 0.5 })) < 1e-3);
});
test('random drags never produce an invalid crop (fuzz, 2000 runs)', () => {
  let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let i = 0; i < 2000; i++) { const c0 = { l: rnd() * 0.4, t: rnd() * 0.4, r: rnd() * 0.4, b: rnd() * 0.4 }, h = [...HANDLES, 'body'][Math.floor(rnd() * 9)];
    const c = dragCrop(c0, h, (rnd() - 0.5) * 2000, (rnd() - 0.5) * 2000, V, { size: SZ, lockAspect: rnd() < 0.5 });
    for (const k of ['l', 't', 'r', 'b']) assert.ok(c[k] >= 0 && c[k] <= 0.95 && Number.isFinite(c[k]), `${h} ${k}=${c[k]}`); assert.ok(c.l + c.r <= 0.95 + 1e-9 && c.t + c.b <= 0.95 + 1e-9, h + ' leaves too little'); }
});

/* ---- crop on the canvas ---- */
test('cropped layer: visible box is re-fitted (legacy behaviour), hit test uses it, uncropped() shows everything', () => {
  const CV = { w: 1080, h: 1920 }, L = { fit: 'contain', transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }, crop: { l: 0.5, t: 0, r: 0, b: 0 } };
  const b = aabb(layerCorners(CV, L, { w: 400, h: 400 })); assert.ok(Math.abs(b.w - 960) < 1e-6 && Math.abs(b.h - 1920) < 1e-6, `${b.w}x${b.h}`);
  assert.deepEqual(croppedSize({ w: 400, h: 400 }, L.crop), { w: 200, h: 400 }); assert.equal(uncropped(L).crop.l, 0);
  const full = aabb(layerCorners(CV, uncropped(L), { w: 400, h: 400 })); assert.ok(Math.abs(full.w - 1080) < 1e-6 && Math.abs(full.h - 1080) < 1e-6);
});

/* ---- commands ---- */
test('crop.set: stores, validates, coalesces a drag into one undo, undoes', () => {
  let clk = 0; const b = mk(0, { now: () => (clk += 10) }), id = first(b).id; assert.ok(b.dispatch({ type: 'crop.set', itemId: id, crop: { l: 0.1 } }).ok);
  for (let i = 2; i <= 10; i++) b.dispatch({ type: 'crop.set', itemId: id, crop: { l: i / 40, t: 0.05 } }); assert.deepEqual(first(b).crop, { l: 0.25, t: 0.05, r: 0, b: 0 }); assert.equal(b.history().length, 1);
  assert.equal(b.dispatch({ type: 'crop.set', itemId: id, crop: { l: 0.6, r: 0.4 } }).code, 'range'); assert.equal(b.dispatch({ type: 'crop.set', itemId: id, crop: { l: -1 } }).ok, false); assert.equal(b.dispatch({ type: 'crop.set', itemId: id, crop: { l: 'x' } }).ok, false);
  b.undo(); assert.equal(first(b).crop, undefined); assert.equal(validateV4(b.state).length, 0);
});
test('crop.reset and crop.aspect (centred, same maths as the shipped editor); text cannot be cropped', () => {
  const b = mk(2), id = first(b).id, a = b.state.assets[first(b).source.assetId], mkSq = () => b.dispatch({ type: 'crop.aspect', itemId: id, ratio: [1, 1] });
  assert.ok(mkSq().ok); const c = first(b).crop, vis = ((1 - c.l - c.r) * a.w) / ((1 - c.t - c.b) * a.h); assert.ok(Math.abs(vis - 1) < 1e-6, 'square'); assert.ok(Math.abs(c.l - c.r) < 1e-9 && Math.abs(c.t - c.b) < 1e-9);
  assert.ok(b.dispatch({ type: 'crop.reset', itemId: id }).ok); assert.equal(first(b).crop, undefined);
  const tx = T.tracksOf(b.state).find((t) => t.kind === 'text').items[0]; assert.equal(b.dispatch({ type: 'crop.set', itemId: tx.id, crop: { l: 0.1 } }).code, 'incompatible');
  assert.equal(b.dispatch({ type: 'crop.aspect', itemId: id, ratio: [0, 1] }).ok, false);
});
test('style.set: radius, border width and colour validated; text and stickers can have a border; undo', () => {
  const b = mk(2), id = first(b).id;
  assert.ok(b.dispatch({ type: 'style.set', itemId: id, radius: 0.3, borderWidth: 8, borderColor: '#ffcc00' }).ok); assert.deepEqual(first(b).style, { radius: 0.3, borderWidth: 8, borderColor: '#ffcc00' });
  for (const bad of [{ radius: 2 }, { radius: -0.1 }, { borderWidth: 500 }, { borderColor: 'yellow' }]) assert.equal(b.dispatch({ type: 'style.set', itemId: id, ...bad }).ok, false);
  const tx = T.tracksOf(b.state).find((t) => t.kind === 'text').items[0]; assert.ok(b.dispatch({ type: 'style.set', itemId: tx.id, radius: 0.5 }).ok);
  assert.equal(b.dispatch({ type: 'style.set', itemId: 'nope', radius: 0.5 }).code, 'missing'); b.undo(); b.undo(); assert.equal(first(b).style, undefined);
});
test('keyframes on crop and border width; colour is not animatable; split keeps them exact', () => {
  const b = mk(1), id = first(b).id, d = first(b).duration;
  assert.ok(b.dispatch({ type: 'keyframe.set', itemId: id, path: 'crop.l', t: 0, value: 0 }).ok); assert.ok(b.dispatch({ type: 'keyframe.set', itemId: id, path: 'crop.l', t: d, value: 0.4 }).ok);
  b.dispatch({ type: 'style.set', itemId: id, borderWidth: 0 }); assert.ok(b.dispatch({ type: 'keyframe.set', itemId: id, path: 'style.borderWidth', t: d, value: 20 }).ok);
  assert.equal(b.dispatch({ type: 'keyframe.set', itemId: id, path: 'style.borderColor', t: 0, value: 1 }).code, 'forbidden');
  const l = describeFrame(b.state, Math.round(d / 2)).layers.find((x) => x.itemId === id); assert.ok(Math.abs(l.crop.l - 0.2) < 1e-6 || l.crop.l > 0.05, 'animated crop evaluates'); assert.ok(l.style.borderWidth > 0 && l.style.borderWidth < 20);
  const at = Math.round(d / 2), want = Anim.evaluate(first(b).crop.l, at); assert.ok(b.dispatch({ type: 'clip.split', itemId: id, at, newId: 'r1' }).ok);
  assert.ok(Math.abs(Anim.evaluate(T.find(b.state, 'r1').item.crop.l, 0) - want) < 1e-9); assert.ok(Math.abs(Anim.evaluate(T.find(b.state, id).item.crop.l, at) - want) < 1e-9); assert.equal(validateV4(b.state).length, 0);
});
test('validateV4 rejects out-of-range crop and style that bypass the commands', () => {
  const p = clone(fx[0]); first({ state: p }).crop = { l: 0.7, t: 0, r: 0.5, b: 0 }; assert.ok(validateV4(p).some((m) => /crop/.test(m)));
  const q = clone(fx[0]); first({ state: q }).style = { radius: 3 }; assert.ok(validateV4(q).some((m) => /radius/.test(m)));
});

/* ---- migration of existing crop ---- */
test('v2 crop becomes item.crop and round-trips back to the legacy shape', () => {
  const src = buildFixtures()[0], clip = src.tracks.find((t) => t.kind === 'main').clips[0]; clip.crop = { l: 0.1, t: 0.2, r: 0.05, b: 0 }; clip.fit = 'fill';
  const p4 = migrateToV4(src), it = T.tracksOf(p4)[0].items[0]; assert.deepEqual(it.crop, { l: 0.1, t: 0.2, r: 0.05, b: 0 }); assert.equal(it.legacy.crop, undefined);
  const back = legacyView(p4).tracks.find((t) => t.kind === 'main').clips[0]; assert.deepEqual(back.crop, { l: 0.1, t: 0.2, r: 0.05, b: 0 }); assert.equal(back.fit, 'fill');
  assert.equal(describeFrame(p4, 0).layers[0].fit, 'cover', 'legacy fit "fill" means cover'); assert.deepEqual(describeFrame(p4, 0).layers[0].crop, { l: 0.1, t: 0.2, r: 0.05, b: 0 });
});

/* ---- reference renderer really draws the effect ---- */
test('reference render: rounded corners are transparent, border pixels are the border colour, crop shows the right part', () => {
  const W = 100, H = 100, src = { a: { kind: 'solid', color: [0, 0, 1, 1], w: 100, h: 100 } }, base = { canvas: { w: W, h: H }, background: { rgb: [0, 0, 0] } };
  const L = (o) => ({ itemId: 'x', source: { assetId: 'a' }, transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 }, opacity: 1, blend: 'source-over', effects: [], fit: 'contain', crop: Z, style: { radius: 0, borderWidth: 0, borderColor: [1, 1, 1] }, ...o });
  const px = (img, x, y) => [...img.slice((y * W + x) * 4, (y * W + x) * 4 + 3)];
  const r = renderCPU({ ...base, layers: [L({ style: { radius: 1, borderWidth: 6, borderColor: [1, 0, 0] } })] }, src);
  assert.deepEqual(px(r, 1, 1), [0, 0, 0], 'corner cut away'); assert.deepEqual(px(r, 50, 50), [0, 0, 255], 'centre is the picture'); assert.ok(px(r, 50, 2)[0] > 200 && px(r, 50, 2)[2] < 60, 'top edge is border red: ' + px(r, 50, 2));
  const sq = renderCPU({ ...base, layers: [L({ style: { radius: 0, borderWidth: 6, borderColor: [0, 1, 0] } })] }, src); assert.ok(px(sq, 1, 1)[1] > 200, 'square border reaches the corner'); assert.deepEqual(px(sq, 50, 50), [0, 0, 255]);
  const g = new Uint8ClampedArray(2 * 1 * 4); g.set([255, 0, 0, 255, 0, 255, 0, 255]); const two = { a: { kind: 'rgba', w: 2, h: 1, data: g } };
  const left = renderCPU({ ...base, layers: [L({ crop: { l: 0.5, t: 0, r: 0, b: 0 } })] }, two); assert.ok(px(left, 50, 50)[1] > 200 && px(left, 50, 50)[0] < 30, 'cropping the left half leaves the green half');
});
done();
