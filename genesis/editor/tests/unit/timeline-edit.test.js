// Step 1.6: timeline editing (F066 F073 F081 F087 F094 F095 F099 F101 F102 F117 F118 F120 F125 F126 F132)
import { test, done, assert } from './_t.js';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { toV4, toLegacy, validate, createBus, timelineCommands, editCommands, copyItems, cutItems, select, shuttleRate, shuttleAdvance, buildLayersOk } from './_edit-helpers.js';
const here = path.dirname(fileURLToPath(import.meta.url));
const load = f => toV4(JSON.parse(readFileSync(path.join(here, '../fixtures', f), 'utf8')));
const mk = (f = '03-multitrack-promo.json') => { const bus = createBus({ state: load(f), commands: { ...timelineCommands, ...editCommands } }); return bus; };
const T = (bus, id) => bus.state.sequences.main.tracks.find(t => t.id === id);
const kind = (bus, k) => bus.state.sequences.main.tracks.find(t => t.kind === k);
const item = (bus, id) => bus.state.sequences.main.tracks.flatMap(t => t.items).find(i => i.id === id);
const ok = r => { assert.ok(r.ok, JSON.stringify(r.error)); return r; };
const bad = (r, code) => { assert.equal(r.ok, false); assert.equal(r.error.code, code); };
const snap = bus => JSON.stringify(bus.state);

test('F066 magnet flag: on by default, toggles, round-trips through the old format', () => {
  const bus = mk(), main = kind(bus, 'main');
  assert.notEqual(main.flags.magnet, false);
  ok(bus.dispatch({ type: 'track.flag', trackId: main.id, flag: 'magnet' }));
  assert.equal(main.flags.magnet, false);
  assert.equal(toLegacy(bus.state).tracks[0].magnet, false);
  assert.equal(toV4(toLegacy(bus.state)).sequences.main.tracks[0].flags.magnet, false);
  bad(bus.dispatch({ type: 'track.flag', trackId: kind(bus, 'text').id, flag: 'magnet' }), 'BAD_FLAG');
  bus.undo(); assert.notEqual(main.flags.magnet, false);
});
test('F073 split all tracks: every unlocked clip under the playhead is cut, links and groups stay together', () => {
  const bus = mk(), before = snap(bus);
  const plan = select.planSplitAll(bus.state, 1560000, (id, n) => 's' + n);
  assert.deepEqual(plan.map(x => x.itemId).sort(), ['x1', 'x5', 'x7']);             // x2 starts later; image x3 ended; fx x6 not yet
  ok(bus.dispatch({ type: 'clip.splitMany', at: 1560000, items: plan }));
  assert.equal(kind(bus, 'main').items.length, 3);
  assert.equal(validate(bus.state).length, 0);
  bus.undo(); assert.equal(snap(bus), before);
  kind(bus, 'audio').flags.lock = true;                                              // locked tracks are left out of the plan
  assert.ok(!select.planSplitAll(bus.state, 1560000, (id, n) => 's' + n).some(x => x.itemId === 'x7'));
  bad(bus.dispatch({ type: 'clip.splitMany', at: 1, items: [{ itemId: 'x1', newId: 'q' }] }), 'NOTHING_TO_SPLIT');
});
test('F102 link: splitting linked clips gives the new halves their own shared link', () => {
  const bus = mk();
  ok(bus.dispatch({ type: 'clip.link', itemIds: ['x1', 'x7'], linkId: 'L1' }));
  assert.deepEqual(select.expandSelection(bus.state, ['x1']), ['x1', 'x7']);
  const ids = select.expandSelection(bus.state, ['x1']).map((id, n) => ({ itemId: id, newId: 'h' + n }));
  ok(bus.dispatch({ type: 'clip.splitMany', at: 960000, items: ids }));
  assert.equal(item(bus, 'x1').linkId, 'L1'); assert.equal(item(bus, 'h0').linkId, 'L1~960000'); assert.equal(item(bus, 'h1').linkId, 'L1~960000');
  assert.deepEqual(select.expandSelection(bus.state, ['h0']).sort(), ['h0', 'h1']);
  ok(bus.dispatch({ type: 'clip.unlink', itemIds: ['h0'] }));
  assert.equal(item(bus, 'h1').linkId, null);
  ok(bus.dispatch({ type: 'clip.split', itemId: 'x2', at: 3840000, newId: 'solo' }));   // a single cut never leaves a stray link
  bad(bus.dispatch({ type: 'clip.link', itemIds: ['x2'], linkId: 'z' }), 'BAD_ARGS');
});
test('F101 group and ungroup; grouped clips move together without overlap or lock violations', () => {
  const bus = mk();
  ok(bus.dispatch({ type: 'clip.group', itemIds: ['x3', 'x4', 'x5'], groupId: 'G' }));
  assert.deepEqual(select.expandSelection(bus.state, ['x4']).sort(), ['x3', 'x4', 'x5']);
  bad(bus.dispatch({ type: 'clip.group', itemIds: ['x6', 'x1'], groupId: 'G' }), 'DUPLICATE_ID');
  ok(bus.dispatch({ type: 'clip.moveMany', itemIds: ['x3', 'x4', 'x5'], delta: 240000 }));
  assert.deepEqual([item(bus, 'x3').start, item(bus, 'x4').start, item(bus, 'x5').start], [720000, 480000, 1680000]);
  bad(bus.dispatch({ type: 'clip.moveMany', itemIds: ['x4'], delta: -9e6 }), 'BAD_TIME');
  bad(bus.dispatch({ type: 'clip.moveMany', itemIds: ['x1'], delta: 10 }), 'MAGNET_ON');
  bad(bus.dispatch({ type: 'clip.moveMany', itemIds: ['x4'], delta: 960000 }), 'OVERLAP');   // lands on x5
  ok(bus.dispatch({ type: 'clip.ungroup', itemIds: ['x5'] }));
  assert.equal(item(bus, 'x3').groupId, null);
  bus.undo(); bus.undo(); bus.undo(); bus.undo(); assert.equal(item(bus, 'x3').groupId, null); assert.equal(item(bus, 'x5').start, 1440000);
});
test('F081 ripple delete works on any track; rippleAll closes the gap everywhere', () => {
  const bus = mk(), text = kind(bus, 'text');
  ok(bus.dispatch({ type: 'clip.delete', itemIds: ['x4'], ripple: true }));
  assert.equal(item(bus, 'x5').start, 1440000 - 720000);                              // text track closed up
  assert.equal(item(bus, 'x6').start, 1920000);                                      // other tracks untouched
  bus.undo();
  ok(bus.dispatch({ type: 'clip.delete', itemIds: ['x4'], rippleAll: true }));
  assert.equal(item(bus, 'x6').start, 1920000 - 720000); assert.equal(item(bus, 'x2').start, 2880000 - 720000); assert.equal(item(bus, 'x3').start, 480000);   // x3 starts before the gap: stays
  bus.undo(); text.flags.lock = true; bad(bus.dispatch({ type: 'clip.delete', itemIds: ['x5'] }), 'LOCKED');
});
test('F087 cut and paste: payload is position independent, paste is undoable, magnet inserts', () => {
  const bus = mk(), before = snap(bus);
  const payload = cutItems(bus, ['x2'], { ripple: true });
  assert.ok(payload && kind(bus, 'main').items.length === 1);
  ok(bus.dispatch({ type: 'clip.paste', payload, at: 0, newIds: ['p1'] }));          // magnet on: goes after the clip under the playhead, packed
  assert.deepEqual(kind(bus, 'main').items.map(i => [i.id, i.start]), [['x1', 0], ['p1', 2880000]]);
  bus.undo(); bus.undo(); assert.equal(snap(bus), before);
  const two = copyItems(bus.state, ['x4', 'x5']);
  ok(bus.dispatch({ type: 'clip.paste', payload: two, at: 5000000, newIds: ['n1', 'n2'] }));
  assert.equal(item(bus, 'n2').start - item(bus, 'n1').start, 1200000);
  bad(bus.dispatch({ type: 'clip.paste', payload: two, at: 5000000, newIds: ['n1', 'n3'] }), 'DUPLICATE_ID');
  bad(bus.dispatch({ type: 'clip.paste', payload: two, at: 240000, newIds: ['m1', 'm2'] }), 'OVERLAP');
  bad(bus.dispatch({ type: 'clip.paste', payload: two, at: 5000000, newIds: ['m1', 'm2'], trackId: kind(bus, 'audio').id }), 'WRONG_TRACK');
});
test('F094 F095 mute and solo: solo wins, disabled and muted clips are silent', () => {
  const bus = mk(), a = kind(bus, 'audio'), m = kind(bus, 'main');
  assert.ok(select.itemAudible(bus.state, 'x7'));
  ok(bus.dispatch({ type: 'track.flag', trackId: a.id, flag: 'mute' })); assert.ok(!select.itemAudible(bus.state, 'x7'));
  ok(bus.dispatch({ type: 'track.flag', trackId: m.id, flag: 'solo' }));
  assert.ok(select.itemAudible(bus.state, 'x1')); assert.ok(!select.itemAudible(bus.state, 'x7'));
  ok(bus.dispatch({ type: 'track.flag', trackId: a.id, flag: 'mute', value: false })); assert.ok(!select.itemAudible(bus.state, 'x7'), 'solo elsewhere silences it');
  ok(bus.dispatch({ type: 'track.flag', trackId: m.id, flag: 'solo', value: false }));
  assert.ok(select.itemAudible(bus.state, 'x7'));
  bad(bus.dispatch({ type: 'track.flag', trackId: 'nope', flag: 'mute' }), 'NOT_FOUND');
  bad(bus.dispatch({ type: 'track.flag', trackId: a.id, flag: 'wat' }), 'BAD_FLAG');
});
test('F099 marquee select picks clips inside the box, never on locked tracks', () => {
  const bus = mk();
  assert.deepEqual(select.itemsInRect(bus.state, { t0: 1000000, t1: 2000000, track0: 0, track1: 4 }).sort(), ['x1', 'x3', 'x5', 'x6', 'x7']);
  assert.deepEqual(select.itemsInRect(bus.state, { t0: 2000000, t1: 1000000, track0: 2, track1: 1 }).sort(), ['x3', 'x5']);   // dragged backwards
  kind(bus, 'text').flags.lock = true;
  assert.deepEqual(select.itemsInRect(bus.state, { t0: 0, t1: 9e6, track0: 2, track1: 2 }), []);
});
test('F125 disable: skipped by the layer planner and audio, back on with undo', () => {
  const bus = mk();
  ok(bus.dispatch({ type: 'clip.disable', itemIds: ['x1', 'x7'] }));
  assert.ok(!buildLayersOk(bus.state, 100).some(l => l.itemId === 'x1'));
  assert.ok(!select.itemAudible(bus.state, 'x7'));
  ok(bus.dispatch({ type: 'clip.disable', itemIds: ['x1'], disabled: false }));
  assert.ok(buildLayersOk(bus.state, 100).some(l => l.itemId === 'x1'));
  assert.equal('disabled' in item(bus, 'x1'), false);
});
test('F126 replace clip: keeps place and look, clamps to the new file, rejects wrong kinds', () => {
  const bus = mk();
  bus.state.assets.b1 = { id: 'b1', kind: 'video', duration: 1000000 };             // shorter than x1 (2880000)
  bus.state.assets.b2 = { id: 'b2', kind: 'video', duration: 9000000 };
  const x = item(bus, 'x1'); x.source.in = 600000; x.transform.opacity = 0.5;
  ok(bus.dispatch({ type: 'clip.replace', itemId: 'x1', assetId: 'b2' }));
  assert.equal(x.source.assetId, 'b2'); assert.equal(x.duration, 2880000); assert.equal(x.source.in, 600000); assert.equal(x.transform.opacity, 0.5);
  ok(bus.dispatch({ type: 'clip.replace', itemId: 'x1', assetId: 'b1' }));
  assert.equal(x.duration, 1000000); assert.equal(x.source.in, 0);
  bus.undo(); assert.equal(x.duration, 2880000);
  bad(bus.dispatch({ type: 'clip.replace', itemId: 'x3', assetId: 'b2' }), 'WRONG_KIND');
  bad(bus.dispatch({ type: 'clip.replace', itemId: 'x1', assetId: 'zzz' }), 'NOT_FOUND');
});
test('F118 range: in, out, clear, rejects an empty range', () => {
  const bus = mk(), dur = select.rangeOf(bus.state, 4800000);
  assert.deepEqual(dur, { in: 0, out: 4800000, active: false });
  ok(bus.dispatch({ type: 'range.set', in: 240000 })); ok(bus.dispatch({ type: 'range.set', out: 960000 }));
  assert.deepEqual(select.rangeOf(bus.state, 4800000), { in: 240000, out: 960000, active: true });
  bad(bus.dispatch({ type: 'range.set', in: 960000 }), 'BAD_RANGE');
  ok(bus.dispatch({ type: 'range.clear' })); assert.equal(bus.state.range, undefined);
  bus.undo(); assert.equal(bus.state.range.out, 960000);
});
test('F120 previous and next cut', () => {
  const bus = mk(), p = bus.state;
  assert.equal(select.nextCut(p, 0), 240000); assert.equal(select.nextCut(p, 240000), 480000);
  assert.equal(select.prevCut(p, 2880000), 2640000);
  assert.equal(select.prevCut(p, 0), 0); assert.equal(select.nextCut(p, 99e7), 4800000);
  assert.deepEqual(select.cutPoints(p, [kind(bus, 'main').id]), [0, 2880000, 4800000]);
});
test('F117 J K L shuttle ladder and playhead stepping', () => {
  let r = 0;
  r = shuttleRate(r, 'l'); assert.equal(r, 1); r = shuttleRate(r, 'l'); assert.equal(r, 2); r = shuttleRate(r, 'l'); r = shuttleRate(r, 'l'); r = shuttleRate(r, 'l'); assert.equal(r, 8);
  r = shuttleRate(r, 'j'); assert.equal(r, -1); r = shuttleRate(r, 'j'); assert.equal(r, -2);
  assert.equal(shuttleRate(r, 'k'), 0); assert.equal(shuttleRate(0, 'l', true), 0.5); assert.equal(shuttleRate(0, 'j', true), -0.5);
  assert.deepEqual(shuttleAdvance(0, 2, 500, 1e6), { t: 240000, rate: 2 });
  assert.deepEqual(shuttleAdvance(100, -1, 1000, 1e6), { t: 0, rate: 0 });
  assert.deepEqual(shuttleAdvance(900000, 4, 1000, 1000000), { t: 1000000, rate: 0 });
});
test('every 1.6 command undoes and redoes exactly (random sessions)', () => {
  let seed = 11; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const bus = mk(), start = snap(bus), states = [start]; let n = 0;
  const ids = () => bus.state.sequences.main.tracks.flatMap(t => t.items.map(i => i.id));
  const pick = () => { const a = ids(); return a[Math.floor(rnd() * a.length)]; };
  const tracks = () => bus.state.sequences.main.tracks;
  for (let k = 0; k < 120; k++) {
    const r = rnd(), id = pick(), c = (cmd) => { const res = bus.dispatch(cmd); if (res.ok && !res.noop) states.push(snap(bus)); };
    if (r < 0.15) c({ type: 'clip.splitMany', at: Math.round(rnd() * 4.8e6 / 8000) * 8000, items: select.planSplitAll(bus.state, Math.round(rnd() * 4.8e6 / 8000) * 8000, () => 'r' + n++) });
    else if (r < 0.3) c({ type: 'track.flag', trackId: tracks()[Math.floor(rnd() * tracks().length)].id, flag: ['mute', 'solo', 'hide', 'lock'][Math.floor(rnd() * 4)] });
    else if (r < 0.4) c({ type: 'clip.disable', itemIds: [id], disabled: rnd() < 0.5 });
    else if (r < 0.5) c({ type: 'clip.delete', itemIds: [id], ripple: rnd() < 0.5, rippleAll: rnd() < 0.3 });
    else if (r < 0.6) { const p = copyItems(bus.state, [id]); c({ type: 'clip.paste', payload: p, at: Math.round(rnd() * 5e6 / 8000) * 8000, newIds: ['p' + n++] }); }
    else if (r < 0.7) c({ type: 'clip.group', itemIds: [id, pick()], groupId: 'g' + n++ });
    else if (r < 0.8) c({ type: 'clip.moveMany', itemIds: [id], delta: Math.round((rnd() - 0.3) * 1e6 / 8000) * 8000 });
    else if (r < 0.9) c({ type: 'range.set', in: Math.round(rnd() * 1e6 / 8000) * 8000 });
    else c({ type: 'clip.ungroup', itemIds: [id] });
    assert.equal(validate(bus.state).length, 0, validate(bus.state).join());
  }
  assert.ok(states.length > 25, 'the session did real work: ' + states.length);
  for (let i = states.length - 2; i >= 0; i--) { bus.undo(); assert.equal(snap(bus), states[i], 'undo ' + i); }
  for (let i = 1; i < states.length; i++) { bus.redo(); assert.equal(snap(bus), states[i], 'redo ' + i); }
});
done('timeline editing 1.6');
