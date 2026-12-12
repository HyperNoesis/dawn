import assert from 'assert';
import { createRequire } from 'module';
import { readFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { toV4, validate, createBus, createMemoryJournal, recover, timelineCommands, produce, applyPatches, valueAt, trimBounds, secToTicks, timeline } from '../../core/index.js';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const M = require(path.join(here, '../../../js/ed/model.js'));
const load = (f) => JSON.parse(readFileSync(path.join(here, '../fixtures', f), 'utf8'));
const clone = (o) => JSON.parse(JSON.stringify(o));
const T = secToTicks;
const mk = (f, opts) => { const st = toV4(load(f)); const bus = createBus(Object.assign({ state: st, commands: timelineCommands }, opts || {})); return { st, bus }; };
const mainItems = (st) => st.sequences.main.tracks.find((t) => t.kind === 'main').items;
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r.error)); return r; };

/* ---------------- patch recorder ---------------- */
{
  const base = { a: [1, 2, 3], o: { x: 1, deep: { y: [ { z: 1 } ] } } };
  const orig = clone(base);
  const { patches, inverse } = produce(base, (d) => { d.a.push(4); d.a.splice(1, 1); d.o.x = 9; d.o.deep.y[0].z = 5; delete d.o.deep; d.o.n = { k: 1 }; d.a.reverse(); });
  assert.notDeepStrictEqual(base, orig);
  applyPatches(base, inverse); assert.deepStrictEqual(base, orig, 'inverse restores');
  applyPatches(base, patches); applyPatches(base, inverse); assert.deepStrictEqual(base, orig, 'forward then inverse restores again');
  const before = clone(base);
  assert.throws(() => produce(base, (d) => { d.a.push(99); d.o.x = 77; throw new Error('boom'); }), /boom/);
  assert.deepStrictEqual(base, before, 'a throwing recipe leaves no trace');
  assert.strictEqual(produce(base, (d) => { d.o.x = base.o.x; }).patches.length, 0, 'setting the same value records nothing');
  const mutateAfter = produce(base, (d) => { d.o.tmp = { v: 1 }; }); base.o.tmp.v = 2; assert.strictEqual(mutateAfter.patches[0].value.v, 1, 'patch values are copies');
}
/* fuzz: 300 random edits, every one undoes to the exact previous state */
{
  let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const base = { list: [], map: {} };
  for (let i = 0; i < 300; i++) {
    const before = clone(base);
    const { patches, inverse } = produce(base, (d) => {
      const r = rnd();
      if (r < 0.25) d.list.push({ id: i, v: rnd() });
      else if (r < 0.4 && d.list.length) d.list.splice(Math.floor(rnd() * d.list.length), 1);
      else if (r < 0.55) d.list.splice(Math.floor(rnd() * (d.list.length + 1)), 0, { id: 'n' + i, v: 1 });
      else if (r < 0.7 && d.list.length) d.list[Math.floor(rnd() * d.list.length)].v = rnd();
      else if (r < 0.8) d.map['k' + Math.floor(rnd() * 5)] = { n: i };
      else if (r < 0.9) delete d.map['k' + Math.floor(rnd() * 5)];
      else if (d.list.length > 1) d.list.reverse();
    });
    const after = clone(base);
    applyPatches(base, inverse); assert.deepStrictEqual(base, before, 'fuzz undo ' + i);
    applyPatches(base, patches); assert.deepStrictEqual(base, after, 'fuzz redo ' + i);
  }
}

/* ---------------- evaluator matches the old editor ---------------- */
{
  const legacy = load('02-keyframes-speed.json'), v4 = toV4(legacy);
  const c = legacy.tracks[0].clips[0], it = v4.sequences.main.tracks[0].items[0];
  for (let i = 0; i <= 60; i++) {
    const lt = (c.dur * i) / 60;
    assert.ok(Math.abs(M.propAt(c, 's', lt) - valueAt(it.transform.scaleX, T(lt))) < 1e-6, 'scale keys agree with the old editor at ' + lt);
    assert.ok(Math.abs(M.propAt(c, 'x', lt) - valueAt(it.transform.x, T(lt))) < 1e-6, 'x keys agree');
  }
}

/* ---------------- split ---------------- */
{
  const { st, bus } = mk('02-keyframes-speed.json');
  const first = mainItems(st)[0], id = first.id, at = first.start + T(3.333) + 0;   // on the middle scale key
  const dur = first.duration, sIn = first.source.in, speed = first.source.timeMap.speed;
  const r = ok(bus.dispatch({ type: 'clip.split', itemId: id, at, newId: 'R1' }));
  assert.strictEqual(r.label, 'Split clip');
  const [L, R] = [mainItems(st)[0], mainItems(st)[1]];
  assert.strictEqual(L.id, id); assert.strictEqual(R.id, 'R1');
  assert.strictEqual(L.duration + R.duration, dur, 'no ticks lost');
  assert.strictEqual(R.start, at); assert.strictEqual(R.start, L.start + L.duration);
  assert.strictEqual(R.source.in, sIn + Math.round(L.duration * speed), 'right half continues in the source');
  assert.ok(Math.abs(valueAt(L.transform.scaleX, L.duration) - valueAt(R.transform.scaleX, 0)) < 1e-9, 'continuous across the cut');
  assert.deepStrictEqual(validate(st), []);
  bus.undo(); assert.strictEqual(mainItems(st).length, 4, 'undo restores'); assert.strictEqual(mainItems(st)[0].duration, dur);
  assert.deepStrictEqual(st, toV4(load('02-keyframes-speed.json')), 'state identical after undo');
  bus.redo(); assert.strictEqual(mainItems(st).length, 5);
  // rejections leave state alone
  const snap = clone(st);
  assert.strictEqual(bus.dispatch({ type: 'clip.split', itemId: id, at: 5, newId: 'R2' }).error.code, 'OUT_OF_RANGE');
  assert.strictEqual(bus.dispatch({ type: 'clip.split', itemId: id, at: first.start + 100000, newId: 'R1' }).error.code, 'DUPLICATE_ID');
  assert.strictEqual(bus.dispatch({ type: 'clip.split', itemId: id, at: first.start + 100000 }).error.code, 'MISSING_ID');
  assert.strictEqual(bus.dispatch({ type: 'clip.split', itemId: 'nope', at: 1, newId: 'Q' }).error.code, 'NOT_FOUND');
  assert.strictEqual(bus.dispatch({ type: 'clip.split', itemId: mainItems(st)[2].id, at: mainItems(st)[2].start + T(1), newId: 'Q' }).error.code, 'UNSUPPORTED', 'speed curve');
  assert.strictEqual(bus.dispatch({ type: 'nope' }).error.code, 'UNKNOWN_COMMAND');
  assert.deepStrictEqual(st, snap);
}
/* reversed clip: halves play the right parts of the source */
{
  const { st, bus } = mk('02-keyframes-speed.json');
  const rev = mainItems(st).find((i) => i.source.timeMap.reverse);
  const in0 = rev.source.in, sp = rev.source.timeMap.speed, d0 = rev.duration;
  ok(bus.dispatch({ type: 'clip.split', itemId: rev.id, at: rev.start + T(1), newId: 'RV' }));
  const L = mainItems(st).find((i) => i.id === rev.id), R = mainItems(st).find((i) => i.id === 'RV');
  assert.strictEqual(R.source.in, in0, 'right half of a reversed clip plays the earlier source');
  assert.strictEqual(L.source.in, in0 + Math.round(R.duration * sp), 'left half plays the later source');
  assert.strictEqual(L.duration + R.duration, d0);
}

/* ---------------- trim ---------------- */
{
  const { st, bus } = mk('01-simple-vlog.json');
  const it = mainItems(st)[1], b = trimBounds(st, it.id);
  assert.ok(b.minStart <= it.start && b.maxEnd >= it.start + it.duration);
  const d0 = it.duration, end0 = it.start + it.duration, in0 = it.source.in;
  ok(bus.dispatch({ type: 'clip.trim', itemId: it.id, edge: 'end', to: end0 - T(0.5) }));
  assert.strictEqual(mainItems(st)[1].duration, d0 - T(0.5));
  ok(bus.dispatch({ type: 'clip.trim', itemId: it.id, edge: 'start', to: it.start + T(0.25) }));
  assert.strictEqual(mainItems(st)[1].source.in, in0 + T(0.25) * 1, 'front trim advances the source');
  assert.strictEqual(bus.dispatch({ type: 'clip.trim', itemId: it.id, edge: 'end', to: it.start }).error.code, 'OUT_OF_RANGE', 'cannot trim to nothing');
  assert.strictEqual(bus.dispatch({ type: 'clip.trim', itemId: it.id, edge: 'end', to: end0 + T(100) }).error.code, 'OUT_OF_RANGE', 'cannot run past the source or a neighbour');
  assert.strictEqual(bus.dispatch({ type: 'clip.trim', itemId: it.id, edge: 'middle', to: 1 }).error.code, 'BAD_EDGE');
  bus.undo(); bus.undo(); assert.deepStrictEqual(st, toV4(load('01-simple-vlog.json')));
}

/* ---------------- delete and move ---------------- */
{
  const { st, bus } = mk('01-simple-vlog.json');
  const ids = mainItems(st).map((i) => i.id), starts = mainItems(st).map((i) => i.start), len = mainItems(st)[1].duration;
  ok(bus.dispatch({ type: 'clip.delete', itemIds: [ids[1]], ripple: true }));
  assert.strictEqual(mainItems(st).length, ids.length - 1);
  assert.strictEqual(mainItems(st)[1].start, starts[2] - len, 'ripple closes the gap');
  bus.undo(); assert.strictEqual(mainItems(st)[2].start, starts[2]);
  ok(bus.dispatch({ type: 'clip.delete', itemIds: [ids[0], ids[2]] }));
  assert.strictEqual(mainItems(st).length, ids.length - 2); assert.strictEqual(bus.history().pop().label, 'Delete 2 clips');
  assert.strictEqual(bus.dispatch({ type: 'clip.delete', itemIds: ['ghost'] }).error.code, 'NOT_FOUND');
}
{
  const { st, bus } = mk('03-multitrack-promo.json');
  const tracks = st.sequences.main.tracks, text = tracks.find((t) => t.kind === 'text').items[0], textTrack = tracks.find((t) => t.kind === 'text');
  ok(bus.dispatch({ type: 'clip.move', itemId: text.id, start: T(10) }));
  assert.strictEqual(timeline.findItem(st, text.id).item.start, T(10));
  const audio = tracks.find((t) => t.kind === 'audio').items[0];
  assert.strictEqual(bus.dispatch({ type: 'clip.move', itemId: audio.id, start: 0, trackId: textTrack.id }).error.code, 'WRONG_TRACK');
  const main = tracks.find((t) => t.kind === 'main');
  assert.strictEqual(bus.dispatch({ type: 'clip.move', itemId: main.items[1].id, start: main.items[0].start + 10 }).error.code, 'OVERLAP');
  assert.strictEqual(bus.dispatch({ type: 'clip.move', itemId: text.id, start: -5 }).error.code, 'BAD_TIME');
  const lockedTrack = tracks.find((t) => t.kind === 'audio'); lockedTrack.flags.lock = true;
  assert.strictEqual(bus.dispatch({ type: 'clip.move', itemId: audio.id, start: T(1) }).error.code, 'LOCKED');
  lockedTrack.flags.lock = false;
  assert.deepStrictEqual(validate(st), []);
}

/* ---------------- item.set, markers, rename, coalescing ---------------- */
{
  let clock = 1000;
  const { st, bus } = mk('01-simple-vlog.json', { now: () => clock });
  const id = mainItems(st)[0].id;
  for (let i = 1; i <= 20; i++) { clock += 30; ok(bus.dispatch({ type: 'item.set', itemId: id, path: ['transform', 'opacity'], value: 1 - i * 0.03, coalesce: 'opacity:' + id })); }
  assert.strictEqual(bus.history().length, 1, 'a 20-step drag is one undo entry');
  assert.ok(Math.abs(mainItems(st)[0].transform.opacity - 0.4) < 1e-9);
  bus.undo(); assert.strictEqual(mainItems(st)[0].transform.opacity, 1, 'one undo reverts the whole drag');
  bus.redo();
  clock += 5000; ok(bus.dispatch({ type: 'item.set', itemId: id, path: ['transform', 'opacity'], value: 0.1, coalesce: 'opacity:' + id }));
  assert.strictEqual(bus.history().length, 2, 'a pause starts a new entry');
  bus.endCoalesce(); ok(bus.dispatch({ type: 'item.set', itemId: id, path: ['transform', 'opacity'], value: 0.2, coalesce: 'opacity:' + id }));
  assert.strictEqual(bus.history().length, 3, 'endCoalesce breaks the run');
  assert.strictEqual(bus.dispatch({ type: 'item.set', itemId: id, path: ['source', 'in'], value: 5 }).error.code, 'BAD_PATH', 'cannot reach timing through item.set');
  assert.strictEqual(bus.dispatch({ type: 'item.set', itemId: id, path: ['transform', '__proto__', 'x'], value: 5 }).error.code, 'BAD_PATH');
  assert.strictEqual(bus.dispatch({ type: 'item.set', itemId: id, path: ['transform', 'nope', 'deeper'], value: 5 }).error.code, 'BAD_PATH');
  assert.strictEqual(({}).x, undefined, 'prototype not polluted');

  ok(bus.dispatch({ type: 'marker.add', t: T(5) })); ok(bus.dispatch({ type: 'marker.add', t: T(2) })); assert.ok(bus.dispatch({ type: 'marker.add', t: T(2) }).noop);
  assert.deepStrictEqual(st.markers.map((m) => m.t), [T(2), T(5)]);
  assert.strictEqual(bus.dispatch({ type: 'marker.remove', t: 1 }).error.code, 'NOT_FOUND');
  ok(bus.dispatch({ type: 'project.rename', name: '  Final cut ' })); assert.strictEqual(st.name, 'Final cut');
  assert.strictEqual(bus.dispatch({ type: 'project.rename', name: '  ' }).error.code, 'BAD_ARGS');
  const h = bus.history(); assert.ok(h.every((e) => e.label) && h[h.length - 1].current);
  bus.undo(); assert.ok(bus.history().pop().undone, 'undone entries stay visible for redo');
}

/* ---------------- subscribe, redo is cleared by a new edit, history limit ---------------- */
{
  const { st, bus } = mk('01-simple-vlog.json', { historyLimit: 3 });
  const seen = []; const off = bus.subscribe((e) => seen.push(e.source));
  for (let i = 0; i < 5; i++) ok(bus.dispatch({ type: 'marker.add', t: T(i + 1) }));
  assert.strictEqual(bus.history().length, 3, 'history is capped');
  bus.undo(); assert.ok(bus.canRedo());
  ok(bus.dispatch({ type: 'marker.add', t: T(50) })); assert.ok(!bus.canRedo(), 'a new edit clears redo');
  off(); bus.undo(); assert.deepStrictEqual(seen.slice(0, 5), ['dispatch', 'dispatch', 'dispatch', 'dispatch', 'dispatch']);
  assert.ok(seen.includes('undo') && seen.length === 7);
  bus.subscribe(() => { throw new Error('bad subscriber'); }); ok(bus.dispatch({ type: 'marker.add', t: T(60) }));
}

/* ---------------- crash journal ---------------- */
{
  const journal = createMemoryJournal();
  const { st, bus } = mk('03-multitrack-promo.json', { journal });
  const m = mainItems(st);
  ok(bus.dispatch({ type: 'clip.split', itemId: m[0].id, at: m[0].start + T(4), newId: 'J1' }));
  ok(bus.dispatch({ type: 'clip.trim', itemId: m[1].id, edge: 'end', to: m[1].start + m[1].duration - T(1) }));
  bus.undo();
  ok(bus.dispatch({ type: 'clip.delete', itemIds: ['J1'], ripple: true }));
  bus.undo(); bus.redo();
  ok(bus.dispatch({ type: 'marker.add', t: T(3) }));
  const live = clone(st);
  const recovered = recover(journal.read());                      // "the tab crashed" - rebuild from checkpoint + journal
  assert.deepStrictEqual(recovered, live, 'journal replay equals the live state');
  bus.checkpoint(); assert.strictEqual(journal.read().entries.length, 0, 'checkpoint empties the journal');
  ok(bus.dispatch({ type: 'marker.add', t: T(9) }));
  assert.deepStrictEqual(recover(journal.read()), clone(st));
  assert.throws(() => recover({ snapshot: null, entries: [] }), /no checkpoint/);
  const broken = { checkpoint() {}, append() { throw new Error('disk full'); }, read() {} };
  const b2 = createBus({ state: toV4(load('01-simple-vlog.json')), commands: timelineCommands, journal: broken });
  ok(b2.dispatch({ type: 'marker.add', t: 1 }));                    // a failing journal never blocks editing
}

/* ---------------- every fixture survives a random edit session with full undo ---------------- */
for (const f of ['01-simple-vlog.json', '03-multitrack-promo.json', '05-stress-many-clips.json']) {
  const { st, bus } = mk(f, { historyLimit: 10000 });
  const start = clone(st); let seed = 99, n = 0, applied = 0;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  for (let i = 0; i < 150; i++) {
    const items = st.sequences.main.tracks.flatMap((t) => t.items); const it = items[Math.floor(rnd() * items.length)];
    const r = rnd(); let cmd;
    if (r < 0.35) cmd = { type: 'clip.split', itemId: it.id, at: it.start + Math.floor(it.duration * (0.2 + rnd() * 0.6)), newId: 'z' + (n++) };
    else if (r < 0.55) cmd = { type: 'clip.trim', itemId: it.id, edge: rnd() < 0.5 ? 'start' : 'end', to: rnd() < 0.5 ? it.start + Math.floor(it.duration * rnd()) : it.start + Math.floor(it.duration * (0.5 + rnd())) };
    else if (r < 0.7) cmd = { type: 'clip.delete', itemIds: [it.id], ripple: rnd() < 0.5 };
    else if (r < 0.9) cmd = { type: 'clip.move', itemId: it.id, start: Math.floor(rnd() * T(60)) };
    else cmd = { type: 'marker.add', t: Math.floor(rnd() * T(30)) };
    const before = JSON.stringify(st), res = bus.dispatch(cmd);
    if (res.ok && !res.noop) { applied++; assert.deepStrictEqual(validate(st), [], f + ' valid after ' + cmd.type); }
    if (!res.ok) assert.strictEqual(JSON.stringify(st), before, f + ': rejected command left state untouched');
  }
  assert.ok(applied > 40, f + ': enough edits applied (' + applied + ')');
  const end = clone(st);
  while (bus.canUndo()) bus.undo();
  assert.deepStrictEqual(st, start, f + ': undo all the way restores the original');
  while (bus.canRedo()) bus.redo();
  assert.deepStrictEqual(st, end, f + ': redo all the way restores the end state');
}

console.log('PASS commands: patches, split/trim/delete/move, history, coalescing, journal replay, random sessions');
