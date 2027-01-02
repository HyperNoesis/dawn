/* Genesis Live: paging, grid columns and mute-on-entry. */
'use strict';
const assert = require('assert');
const L = require('../../js/live/layout.js');
const ids = Array.from({ length: 100 }, (_, i) => 'p' + i);
assert.strictEqual(L.paginate(ids, 0, L.PHONE_PAGE).pages, 12);
assert.deepStrictEqual(L.paginate(ids, 11, 9).visible, ['p99']);
assert.strictEqual(L.paginate(ids, 99, 9).page, 11, 'a page that no longer exists is clamped');
assert.strictEqual(L.paginate(ids, -1, 25).page, 0);
assert.strictEqual(L.paginate([], 3, 9).pages, 1);
const seen = [];
for (let p = 0; p < 12; p++) seen.push(...L.paginate(ids, p, 9).visible);
assert.deepStrictEqual(seen, ids, 'every person is on exactly one page');
assert.deepStrictEqual([1, 2, 4, 9].map((n) => L.columns(n, false)), [1, 1, 2, 3]);
assert.deepStrictEqual([2, 9, 16, 25].map((n) => L.columns(n, true)), [2, 3, 4, 5]);
assert.ok(!L.startMuted(5) && L.startMuted(6));
console.log('PASS live layout');
