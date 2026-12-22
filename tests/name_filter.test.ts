import test from 'node:test';
import assert from 'node:assert';
import { isNameAllowed } from '../src/shared/nameFilter';

test('name filter', () => {
  for (const ok of ['Aria', 'Tunde 7', 'Chioma', 'Cassandra']) assert.ok(isNameAllowed(ok), ok);
  for (const bad of ['Adm1n', 'F.u.c.k', 'sh1t', 'Moderator Joe']) assert.ok(!isNameAllowed(bad), bad);
});
