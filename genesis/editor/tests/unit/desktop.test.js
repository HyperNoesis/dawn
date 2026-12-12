import { test, done, assert } from './_t.js';
import { commandFor, clipIndexAt, cutFrom } from '../../ui/desktop-keys.js';
test('shortcuts map to commands', () => {
  assert.equal(commandFor({ key: 'b', ctrlKey: true }), 'split');
  assert.equal(commandFor({ key: 'Z', metaKey: true, shiftKey: true }), 'redo');
  assert.equal(commandFor({ key: 'q' }), 'trimStart');
  assert.equal(commandFor({ key: 'Z', shiftKey: true }), 'fit');
  assert.equal(commandFor({ key: 'ArrowLeft', altKey: true }), 'moveLeft');
  assert.equal(commandFor({ key: 'r', ctrlKey: true }), null);
});
test('cuts and the clip under the playhead', () => {
  const spans = [{ left: 0, width: 96 }, { left: 96, width: 144 }];
  assert.equal(clipIndexAt(spans, 96), 1);
  assert.equal(clipIndexAt(spans, 500), -1);
  assert.equal(cutFrom(spans, 0, 1), 96);
  assert.equal(cutFrom(spans, 96, -1), 0);
  assert.equal(cutFrom(spans, Infinity, -1), 240);
  assert.equal(cutFrom([], 0, 1), 0);
});
test('1.6 shortcuts: J K L, I O, P, E and clipboard', () => {
  const map = { j: 'shuttleBack', k: 'stop', l: 'shuttleFwd', i: 'markIn', o: 'markOut', p: 'magnet', e: 'disable' };
  for (const [key, id] of Object.entries(map)) assert.equal(commandFor({ key }), id);
  assert.equal(commandFor({ key: 'c', ctrlKey: true }), 'copy');
  assert.equal(commandFor({ key: 'x', metaKey: true }), 'cut');
  assert.equal(commandFor({ key: 'v', ctrlKey: true }), 'paste');
  assert.equal(commandFor({ key: 'B', ctrlKey: true, shiftKey: true }), 'splitAll');
  assert.equal(commandFor({ key: 'e', ctrlKey: true }), 'export');
});
done('desktop shell');
