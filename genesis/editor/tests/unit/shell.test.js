import { test, done, assert } from './_t.js';
import { itemAt, sourceSec, projectFromClips, shellCommands, appendCommand } from '../../ui/shell-logic.js';
import { createBus, timelineCommands, editCommands } from '../../core/index.js';
test('imported clips sit end to end and can be split, then undone', () => {
  const bus = createBus({ state: projectFromClips([{ name: 'a', dur: 2, w: 9, h: 16 }, { name: 'b', dur: 3, w: 9, h: 16 }]), commands: timelineCommands });
  const items = () => bus.state.sequences.main.tracks[0].items;
  assert.deepEqual(items().map(i => [i.start, i.duration]), [[0, 480000], [480000, 720000]]);
  assert.equal(itemAt(items(), 480000).id, 'c1');
  assert.ok(bus.dispatch({ type: 'clip.split', itemId: 'c1', at: 720000, newId: 'x' }).ok);
  assert.equal(sourceSec(items()[2], 720000), 1);
  assert.ok(bus.dispatch({ type: 'item.set', itemId: 'x', path: ['audio', 'gain'], value: 0.5 }).ok);
  bus.undo(); bus.undo(); assert.equal(items().length, 2);
});
test('magnet trim closes gaps, can extend back, and append is undoable', () => {
  const bus = createBus({ state: projectFromClips([]), commands: { ...timelineCommands, ...shellCommands } });
  bus.dispatch(appendCommand([{ name: 'a', dur: 2, w: 9, h: 16 }, { name: 'b', dur: 3, w: 9, h: 16 }], 'z'));
  const spans = () => bus.state.sequences.main.tracks[0].items.map(i => [i.start, i.duration]);
  const trim = delta => bus.dispatch({ type: 'main.trim', itemId: 'cz-0', edge: 'end', delta });
  assert.ok(trim(-240000).ok); assert.deepEqual(spans(), [[0, 240000], [240000, 720000]]);
  trim(9e9); assert.deepEqual(spans(), [[0, 480000], [480000, 720000]]);
  bus.undo(); bus.undo(); bus.undo(); assert.deepEqual(spans(), []);
});
test('reorder keeps clips end to end', () => {
  const bus = createBus({ state: projectFromClips([]), commands: { ...timelineCommands, ...shellCommands } });
  bus.dispatch(appendCommand([{ name: 'a', dur: 2, w: 9, h: 16 }, { name: 'b', dur: 3, w: 9, h: 16 }], 'm'));
  bus.dispatch({ type: 'main.move', itemId: 'cm-1', to: 0 });
  assert.deepEqual(bus.state.sequences.main.tracks[0].items.map(i => [i.id, i.start]), [['cm-1', 0], ['cm-0', 720000]]);
});
test('magnet off: import stacks after the last clip, trim leaves neighbours, reorder is refused, disabled clips are not under the playhead', () => {
  const bus = createBus({ state: projectFromClips([]), commands: { ...timelineCommands, ...editCommands, ...shellCommands } });
  bus.dispatch(appendCommand([{ name: 'a', dur: 2, w: 9, h: 16 }, { name: 'b', dur: 3, w: 9, h: 16 }], 'g'));
  const tr = bus.state.sequences.main.tracks[0], spans = () => tr.items.map(i => [i.start, i.duration]);
  bus.dispatch({ type: 'track.flag', trackId: tr.id, flag: 'magnet', value: false });
  assert.ok(bus.dispatch({ type: 'main.trim', itemId: 'cg-0', edge: 'end', delta: -240000 }).ok);
  assert.deepEqual(spans(), [[0, 240000], [480000, 720000]]);                      // second clip did not move
  assert.equal(bus.dispatch({ type: 'main.move', itemId: 'cg-1', to: 0 }).error.code, 'MAGNET_OFF');
  bus.dispatch(appendCommand([{ name: 'c', dur: 1, w: 9, h: 16 }], 'h'));
  assert.equal(tr.items[2].start, 1200000);                                         // after the last clip, not packed into the gap
  bus.dispatch({ type: 'clip.disable', itemIds: ['cg-1'] });
  assert.equal(itemAt(tr.items, 600000), null);
});
done('phone shell');
