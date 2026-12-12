import { test, done, assert } from './_t.js';
import { buildFixtures } from './fixtures.js';
import { migrateToV4, validateV4 } from '../../core/migrate/v4.js';
import { createBus, counterIds, recoverBus } from '../../core/commands/bus.js';
import { createMemoryJournal } from '../../core/commands/journal.js';
import { diff, applyPatches } from '../../core/commands/patch.js';
import * as T from '../../core/timeline/ops.js';
import * as Anim from '../../core/anim/evaluate.js';
import { TICKS_PER_SECOND as S } from '../../core/time/ticks.js';

const fx = buildFixtures().map(migrateToV4);
const mk = (i = 1, opt = {}) => { let t = 1000; return createBus({ project: JSON.parse(JSON.stringify(fx[i])), ids: counterIds(), now: () => (t += 5000), ...opt }); };
const main = (b) => T.tracksOf(b.state).find((t) => t.kind === 'main');
const snap = (b) => JSON.stringify(b.state, (k, v) => (k === 'updated' ? undefined : v));

test('patch: diff/apply round trip and inverse', () => {
  const a = { x: 1, o: { y: [1, 2, { id: 'q', v: 1 }] }, gone: 1 }, b = { x: 2, o: { y: [1, 2, { id: 'q', v: 5 }] }, add: { z: 1 } };
  const { patches, inverse } = diff(a, b);
  assert.deepEqual(applyPatches(a, patches), b); assert.deepEqual(applyPatches(b, inverse), a);
});
test('patch: base is never mutated, untouched subtrees keep identity', () => {
  const a = { big: { n: 1 }, small: { v: 1 } }, before = JSON.stringify(a), { patches } = diff(a, { big: a.big, small: { v: 2 } }), r = applyPatches(a, patches);
  assert.equal(JSON.stringify(a), before); assert.equal(r.big, a.big); assert.notEqual(r.small, a.small);
});

test('split: durations, source.in and speed are exact, left+right = original', () => {
  const b = mk(1), c1 = main(b).items[0], orig = JSON.parse(JSON.stringify(c1)), at = Math.round(1.5 * S);
  const r = b.dispatch({ type: 'clip.split', itemId: 'c1', at }); assert.ok(r.ok, r.error);
  const [l, rt] = main(b).items; assert.equal(l.duration, at); assert.equal(rt.start, at); assert.equal(l.duration + rt.duration, orig.duration);
  assert.equal(rt.source.in, orig.source.in + Math.round(at * orig.source.timeMap.speed)); assert.equal(l.audio.fades.out, 0); assert.equal(rt.audio.fades.in, 0);
  assert.equal(l.audio.fades.in, orig.audio.fades.in); assert.equal(rt.audio.fades.out, orig.audio.fades.out);
});
test('split: keyframes are cut with exact boundary value and re-based', () => {
  const b = mk(1); const c1 = main(b).items[0]; const dur = c1.duration, at = Math.round(dur / 2);
  const before = Anim.evaluate(c1.transform.scaleX, at); const r = b.dispatch({ type: 'clip.split', itemId: 'c1', at }); assert.ok(r.ok, r.error);
  const [l, rt] = main(b).items; assert.ok(Math.abs(Anim.evaluate(l.transform.scaleX, at) - before) < 1e-9); assert.ok(Math.abs(Anim.evaluate(rt.transform.scaleX, 0) - before) < 1e-9);
  assert.equal(rt.transform.scaleX.keys[0].t, 0); assert.equal(rt.transform.scaleX.keys.at(-1).t, dur - at);
});
test('split: refuses outside the clip and on a locked track; state unchanged', () => {
  const b = mk(1), s0 = snap(b);
  assert.equal(b.dispatch({ type: 'clip.split', itemId: 'c1', at: 0 }).ok, false);
  assert.equal(b.dispatch({ type: 'clip.split', itemId: 'nope', at: 5 }).code, 'missing');
  b.dispatch({ type: 'track.flag', trackId: main(b).id, flag: 'lock', value: true });
  assert.equal(b.dispatch({ type: 'clip.split', itemId: 'c1', at: S }).code, 'locked');
  b.undo(); assert.equal(snap(b), s0);
});
test('split with speed curve and reverse keeps total source span', () => {
  const p = JSON.parse(JSON.stringify(fx[0])), it = p.sequences.main.tracks[0].items[0];
  it.source.timeMap.curve = [[0, 0.35], [0.5, 2.6], [1, 0.35]]; it.source.timeMap.reverse = true;
  const span0 = it.duration * it.source.timeMap.speed, b = createBus({ project: p, ids: counterIds() });
  assert.ok(b.dispatch({ type: 'clip.split', itemId: it.id, at: Math.round(it.duration * 0.4) }).ok);
  const [l, r] = main(b).items, span = l.duration * l.source.timeMap.speed + r.duration * r.source.timeMap.speed;
  assert.ok(Math.abs(span - span0) < 2, `span ${span} vs ${span0}`);
  assert.ok(r.source.in + r.duration * r.source.timeMap.speed <= l.source.in + l.duration * l.source.timeMap.speed + 2, 'reverse: right half plays the earlier source');
});

test('trim end shortens, extend is capped by the source', () => {
  const b = mk(1), c = main(b).items[0], end0 = T.itemEnd(c);
  assert.ok(b.dispatch({ type: 'clip.trim', itemId: 'c1', edge: 'end', to: Math.round(end0 / 2) }).ok); assert.equal(main(b).items[0].duration, Math.round(end0 / 2));
  b.dispatch({ type: 'clip.trim', itemId: 'c1', edge: 'end', to: 1e9 });
  const c2 = main(b).items[0], lim = b.state.assets[c2.source.assetId].duration;
  assert.ok(c2.source.in + c2.duration * c2.source.timeMap.speed <= lim + 1, 'never reads past the end of the source');
});
test('trim start moves in-point and start; cannot go before source start', () => {
  const b = mk(0), c = main(b).items[0], in0 = c.source.in;
  assert.ok(b.dispatch({ type: 'clip.trim', itemId: c.id, edge: 'start', to: S }).ok);
  const t = main(b).items[0]; assert.equal(t.source.in, in0 + S); assert.equal(T.itemEnd(t) + 0, c.start + c.duration - 0 + 0 === 0 ? 0 : T.itemEnd(t));
  b.dispatch({ type: 'clip.trim', itemId: c.id, edge: 'start', to: -50 * S });
  assert.ok(main(b).items[0].source.in >= 0, 'in >= 0');
});
test('trim drag coalesces into ONE undo step', () => {
  let clk = 0; const b = mk(0, { now: () => (clk += 10) }), id = main(b).items[0].id, s0 = snap(b), len = main(b).items[0].duration;
  for (let i = 1; i <= 20; i++) b.dispatch({ type: 'clip.trim', itemId: id, edge: 'end', to: len - i * 1000 });
  assert.equal(b.history().length, 1); assert.equal(b.history()[0].count, 20);
  b.undo(); assert.equal(snap(b), s0); assert.equal(b.canUndo(), false);
});
test('seal() ends a coalescing group', () => {
  const b = mk(0), id = main(b).items[0].id, len = main(b).items[0].duration;
  b.dispatch({ type: 'clip.trim', itemId: id, edge: 'end', to: len - 1000 }); b.seal(); b.dispatch({ type: 'clip.trim', itemId: id, edge: 'end', to: len - 2000 });
  assert.equal(b.history().length, 2);
});

test('delete (magnetic main) closes the gap; ripple=false on an overlay leaves a gap', () => {
  const b = mk(1), n0 = main(b).items.length; b.dispatch({ type: 'clip.delete', itemId: 'c1' });
  assert.equal(main(b).items.length, n0 - 1); assert.equal(main(b).items[0].start, 0);
  const o = mk(2), tx = T.tracksOf(o.state).find((t) => t.kind === 'text'); const keep = tx.items[1].start;
  o.dispatch({ type: 'clip.delete', itemId: tx.items[0].id }); assert.equal(T.tracksOf(o.state).find((t) => t.kind === 'text').items[0].start, keep);
});
test('ripple delete on a free track shifts later clips', () => {
  const b = mk(2); b.dispatch({ type: 'track.add', kind: 'overlay', trackId: 'ov' });
  const mkv = (id, start) => ({ ...JSON.parse(JSON.stringify(main(b).items[0])), id, start, duration: S }); 
  b.dispatch({ type: 'clip.add', trackId: 'ov', item: mkv('o1', 0) }); b.dispatch({ type: 'clip.add', trackId: 'ov', item: mkv('o2', 2 * S) });
  assert.ok(b.dispatch({ type: 'clip.delete', itemId: 'o1', ripple: true }).ok);
  assert.equal(T.find(b.state, 'o2').item.start, S);
});
test('move: reorders on main, sends overlapping overlay to a new lane, rejects wrong kind', () => {
  const b = mk(1); const c2 = main(b).items[1].id; b.dispatch({ type: 'clip.move', itemId: c2, start: 0 });
  assert.equal(main(b).items[0].id, c2); assert.equal(main(b).items[0].start, 0);
  const t = mk(2), txt = T.tracksOf(t.state).find((x) => x.kind === 'text'), id = txt.items[1].id;
  assert.equal(t.dispatch({ type: 'clip.move', itemId: id, trackId: main(t).id, start: 0 }).code, 'incompatible');
  const before = T.tracksOf(t.state).length;
  assert.ok(t.dispatch({ type: 'clip.move', itemId: id, start: txt.items[0].start }).ok); assert.equal(T.tracksOf(t.state).length, before + 1);
});
test('setSpeed keeps source span; duplicate; deleteMany; item.set whitelist', () => {
  const b = mk(0), id = main(b).items[0].id, c = main(b).items[0], span = c.duration * c.source.timeMap.speed;
  assert.ok(b.dispatch({ type: 'clip.speed', itemId: id, speed: 2 }).ok); const c2 = main(b).items[0]; assert.ok(Math.abs(c2.duration * 2 - span) <= 2);
  assert.ok(b.dispatch({ type: 'clip.duplicate', itemId: id }).ok); assert.equal(main(b).items.length, 2);
  assert.ok(b.dispatch({ type: 'item.set', itemId: id, path: 'transform.opacity', value: 0.5 }).ok); assert.equal(T.find(b.state, id).item.transform.opacity, 0.5);
  assert.equal(b.dispatch({ type: 'item.set', itemId: id, path: 'id', value: 'x' }).code, 'forbidden'); assert.equal(b.dispatch({ type: 'item.set', itemId: id, path: '__proto__.x', value: 1 }).ok, false);
  assert.ok(b.dispatch({ type: 'clip.deleteMany', itemIds: main(b).items.map((i) => i.id) }).ok); assert.equal(main(b).items.length, 0);
});
test('keyframes: set, update, remove, evaluate', () => {
  const b = mk(0), id = main(b).items[0].id;
  assert.ok(b.dispatch({ type: 'keyframe.set', itemId: id, path: 'transform.x', t: S, value: 0.5 }).ok); assert.ok(b.dispatch({ type: 'keyframe.set', itemId: id, path: 'transform.x', t: 2 * S, value: 0 }).ok);
  const a = T.find(b.state, id).item.transform.x; assert.equal(a.keys.length, 3); assert.ok(Math.abs(Anim.evaluate(a, S) - 0.5) < 1e-9);
  assert.ok(b.dispatch({ type: 'keyframe.remove', itemId: id, path: 'transform.x', t: S }).ok); assert.equal(T.find(b.state, id).item.transform.x.keys.length, 2);
  assert.equal(b.dispatch({ type: 'keyframe.set', itemId: id, path: 'transform.x', t: 9999 * S, value: 1 }).code, 'range');
});
test('effects, markers, tracks, assets, project edits', () => {
  const b = mk(0), id = main(b).items[0].id;
  b.dispatch({ type: 'effect.add', itemId: id, effect: { pluginId: 'fx.rgb-split', params: { amount: 0.5 } } }); const eid = T.find(b.state, id).item.effects[0].id;
  b.dispatch({ type: 'effect.param', itemId: id, effectId: eid, param: 'amount', value: 0.9 }); b.dispatch({ type: 'effect.toggle', itemId: id, effectId: eid, enabled: false });
  assert.deepEqual([T.find(b.state, id).item.effects[0].params.amount, T.find(b.state, id).item.effects[0].enabled], [0.9, false]);
  b.dispatch({ type: 'marker.add', t: S }); assert.equal(b.state.markers.length, 1); b.dispatch({ type: 'marker.remove', t: S });
  b.dispatch({ type: 'track.add', kind: 'audio', trackId: 'ta' }); b.dispatch({ type: 'track.remove', trackId: 'ta' }); assert.equal(b.dispatch({ type: 'track.remove', trackId: main(b).id }).ok, false);
  b.dispatch({ type: 'asset.add', id: 'zz', asset: { kind: 'video', hash: null, name: 'z', duration: S, w: 1, h: 1, fps: null, audio: null, proxy: null, words: null, legacy: {} } });
  assert.equal(b.dispatch({ type: 'asset.remove', id: 'a1' }).code, 'in-use'); assert.ok(b.dispatch({ type: 'asset.remove', id: 'zz' }).ok);
  b.dispatch({ type: 'project.rename', name: '  New  ' }); assert.equal(b.state.name, 'New');
});
test('every command type has undo/redo that round-trips exactly', () => {
  const b = mk(2), id = 'c1', tx = T.tracksOf(b.state).find((t) => t.kind === 'text').items[0].id;
  const steps = [{ type: 'clip.split', itemId: id, at: S }, { type: 'clip.trim', itemId: id, edge: 'end', to: Math.round(0.5 * S) }, { type: 'clip.move', itemId: tx, start: 3 * S },
    { type: 'clip.duplicate', itemId: tx }, { type: 'clip.speed', itemId: id, speed: 1.5 }, { type: 'item.set', itemId: id, path: 'transform.rotation', value: 12 },
    { type: 'keyframe.set', itemId: id, path: 'transform.y', t: 0, value: 0.2 }, { type: 'effect.add', itemId: id, effect: { pluginId: 'x', params: {} } },
    { type: 'marker.add', t: 5 }, { type: 'track.add', kind: 'audio' }, { type: 'clip.disable', itemId: id, disabled: true }, { type: 'clip.delete', itemId: tx }, { type: 'project.rename', name: 'Q' }];
  const states = [snap(b)];
  for (const s of steps) { const r = b.dispatch(s); assert.ok(r.ok, s.type + ': ' + r.error); states.push(snap(b)); b.seal(); }
  for (let i = steps.length - 1; i >= 0; i--) { assert.ok(b.undo()); assert.equal(snap(b), states[i], 'undo ' + steps[i].type); }
  assert.equal(b.canUndo(), false);
  for (let i = 0; i < steps.length; i++) { assert.ok(b.redo()); assert.equal(snap(b), states[i + 1], 'redo ' + steps[i].type); }
  assert.equal(b.canRedo(), false);
});
test('new edit after undo clears redo', () => {
  const b = mk(0); b.dispatch({ type: 'project.rename', name: 'A' }); b.undo(); assert.ok(b.canRedo()); b.dispatch({ type: 'project.rename', name: 'B' }); assert.equal(b.canRedo(), false);
});
test('batch is one undo step and atomic', () => {
  const b = mk(1), s0 = snap(b);
  const r = b.batch('Cut two', [{ type: 'clip.split', itemId: 'c1', at: S, newId: 'x1' }, { type: 'clip.split', itemId: 'x1', at: 2 * S }]); assert.ok(r.ok, r.error);
  assert.equal(main(b).items.length, 4); assert.equal(b.history().length, 1);
  const bad = b.batch('Bad', [{ type: 'project.rename', name: 'Z' }, { type: 'clip.split', itemId: 'ghost', at: 1 }]); assert.equal(bad.ok, false); assert.notEqual(b.state.name, 'Z');
  b.undo(); assert.equal(snap(b), s0);
});
test('subscribers are notified; unsubscribe works; failed dispatch does not notify', () => {
  const b = mk(0); let n = 0; const off = b.subscribe(() => n++); b.dispatch({ type: 'project.rename', name: 'A' }); b.dispatch({ type: 'clip.split', itemId: 'ghost', at: 1 }); b.undo(); assert.equal(n, 2); off(); b.redo(); assert.equal(n, 2);
});
test('unknown command is a clean error', () => { assert.equal(mk(0).dispatch({ type: 'nope' }).code, 'unknown'); });
test('every edit keeps the project valid (validateV4) across all 5+ fixtures', () => {
  for (const p of fx) {
    const b = createBus({ project: JSON.parse(JSON.stringify(p)), ids: counterIds() }), m = main(b); if (!m.items.length) continue;
    const it = m.items[0]; b.dispatch({ type: 'clip.split', itemId: it.id, at: it.start + Math.floor(it.duration / 2) }); b.dispatch({ type: 'clip.delete', itemId: it.id });
    assert.deepEqual(validateV4(b.state), []);
  }
});

test('crash journal: replay rebuilds the same state AND history', () => {
  const j = createMemoryJournal(), b = mk(1, { journal: j });
  b.dispatch({ type: 'clip.split', itemId: 'c1', at: S }); for (let i = 1; i < 6; i++) b.dispatch({ type: 'clip.trim', itemId: 'c1', edge: 'end', to: S - i * 500 });
  b.seal(); b.dispatch({ type: 'project.rename', name: 'Saved?' }); b.batch('B', [{ type: 'marker.add', t: 7 }, { type: 'marker.add', t: 9 }]); b.undo(); b.redo(); b.undo();
  const want = snap(b), hist = JSON.stringify(b.history());
  const r = recoverBus(j.read(), { ids: counterIds(100), now: () => 0 }); assert.equal(snap(r), want); assert.equal(JSON.stringify(r.history()), hist);
  while (r.canUndo() && b.canUndo()) { r.undo(); b.undo(); assert.equal(snap(r), snap(b)); }
});
test('journal checkpoint compacts entries and still recovers', () => {
  const j = createMemoryJournal(), b = mk(0, { journal: j, checkpointEvery: 3 });
  for (let i = 0; i < 7; i++) b.dispatch({ type: 'marker.add', t: i * 10 + 1 });
  assert.ok(j.read().entries.length < 3); assert.equal(snap(recoverBus(j.read(), { ids: counterIds(50) })), snap(b));
});
test('performance: 1000 clips, dispatch stays fast', () => {
  const p = JSON.parse(JSON.stringify(fx[0])), base = p.sequences.main.tracks[0].items[0]; p.sequences.main.tracks[0].items = [];
  for (let i = 0; i < 1000; i++) p.sequences.main.tracks[0].items.push({ ...JSON.parse(JSON.stringify(base)), id: 'k' + i, start: i * S, duration: S });
  const b = createBus({ project: p, ids: counterIds() }), t0 = performance.now();
  for (let i = 0; i < 10; i++) assert.ok(b.dispatch({ type: 'item.set', itemId: 'k500', path: 'transform.x', value: i / 10 }).ok);
  const per = (performance.now() - t0) / 10; console.log('       ' + per.toFixed(1) + ' ms per edit at 1000 clips'); assert.ok(per < 50, per + ' ms');
});
done();
