const assert = require('assert');
const M = require('../../js/ed/s60-media.js');
(async () => {
  const now = 10 * 86400000, old = 1, fresh = now - 1000;
  const remote = [{ id: 'b', created: old }, { id: 'gone', created: old }, { id: 'new', created: fresh }];
  const s = M.plan(new Set(['a', 'b', 'c']), new Set(['a']), remote, now, true);
  assert.deepStrictEqual(s, { upload: ['a'], download: ['b'], remove: ['gone'], missing: ['c'] });
  assert.deepStrictEqual(M.plan(new Set(), new Set(), remote, now, false).remove, [], 'no cleanup after a failed sync');

  const cloud = {}, local = { a: { blob: { size: 5 } }, big: { blob: { size: M.MAX_FILE + 1 } } };
  const provider = { list: async () => Object.keys(cloud).map((id) => ({ id, created: now })), upload: async (id, b) => { cloud[id] = b; }, download: async (id) => cloud[id], remove: async () => {} };
  const deps = (l) => ({ projects: [{ assets: { a: {}, big: { name: 'long.mp4' }, 'x/y': {} } }], get: async (id) => l[id], put: async (id, blob) => { l[id] = { blob }; }, provider, now: () => now, clean: true });
  local['x/y'] = { blob: { size: 1 } };
  const r = await M.run(deps(local));
  assert.strictEqual(r.sent, 1); assert.strictEqual(r.errors.length, 2); assert.ok(r.errors.some((e) => /50 MB/.test(e.error)));
  const other = {}; const r2 = await M.run(deps(other));
  assert.strictEqual(r2.received, 1); assert.ok(other.a);
  console.log('s60-media: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
