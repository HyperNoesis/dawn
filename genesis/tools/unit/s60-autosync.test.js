const assert = require('assert');
const Sync = require('../../js/ed/s60-sync.js');
(async () => {
  const calls = { put: [] };
  const deps = {
    local: { list: async () => [], get: async () => null, put: async (p) => calls.put.push(p.id), del: async () => {} },
    state: { get: () => null, set: () => {}, clear: () => {}, tombs: () => [], addTomb: () => {}, dropTomb: () => {} },
    provider: { list: async () => [{ id: 'open', rev: 2, deleted: false }, { id: 'other', rev: 1, deleted: false }], pull: async (id) => ({ id, rev: 1, doc: { id, name: id, tracks: [] } }) },
    newId: () => 'n',
  };
  await Sync.run(deps, { skip: (id) => id === 'open' });
  assert.deepStrictEqual(calls.put, ['other'], 'the open project must not be replaced');
  console.log('s60-autosync: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
