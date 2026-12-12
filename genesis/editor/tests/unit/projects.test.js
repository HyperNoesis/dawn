import { test, done, assert } from './_t.js';
import { daysLeft, orphans } from '../../ui/projects-logic.js';
test('trash keeps a project for 30 days', () => {
  assert.equal(daysLeft(0, 0), 30);
  assert.equal(daysLeft(0, 29.5 * 864e5), 1);
  assert.equal(daysLeft(0, 31 * 864e5), 0);
});
test('only media no other project uses is deleted', () => {
  assert.deepEqual(orphans({ assets: { a: 1, b: 1 } }, [{ assets: { b: 1 } }, undefined]), ['a']);
  assert.deepEqual(orphans(undefined, []), []);
});
done('projects');
