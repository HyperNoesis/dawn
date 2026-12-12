import { test, done, assert } from './_t.js';
import { itemAt, sourceSec, projectFromClips } from '../../ui/shell-logic.js';
import { createBus, timelineCommands } from '../../core/index.js';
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
done('phone shell');
