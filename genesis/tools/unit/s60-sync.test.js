/* Step 4.1 F024: sync decisions, provider and engine, against a fake Supabase client and two simulated devices.
   NOT run against the real database. */
const assert = require('assert');
const L = require('../../js/ed/s60-sync-logic.js');
const Provider = require('../../js/providers/project-sync-provider.js');
const { run } = require('../../js/ed/s60-sync.js');

/* ---------- logic ---------- */
assert.strictEqual(L.hash({ a: 1, b: [1, 2] }), L.hash({ b: [1, 2], a: 1 }), 'key order must not matter');
assert.notStrictEqual(L.hash({ a: 1 }), L.hash({ a: 2 }));
assert.strictEqual(L.hash({ a: 1, f() {} , u: undefined }), L.hash({ a: 1 }), 'functions and undefined are ignored');
assert.ok(L.prepare({ name: 'x' }).error, 'no id is refused');
assert.ok(L.prepare({ id: 'p', big: 'x'.repeat(L.MAX_BYTES + 1) }).error, 'over 5 MB is refused with a reason');
assert.ok(/5 MB/.test(L.prepare({ id: 'p', big: 'x'.repeat(L.MAX_BYTES + 1) }).error));

const D = L.decide;
assert.strictEqual(D({ exists: true, dirty: true, syncRev: 0 }, null), 'upload');
assert.strictEqual(D({ exists: true, dirty: false, syncRev: 3 }, { rev: 3 }), 'noop');
assert.strictEqual(D({ exists: true, dirty: true, syncRev: 3 }, { rev: 3 }), 'upload');
assert.strictEqual(D({ exists: true, dirty: false, syncRev: 3 }, { rev: 5 }), 'download');
assert.strictEqual(D({ exists: true, dirty: true, syncRev: 3 }, { rev: 5 }), 'conflict', 'both changed: never overwrite');
assert.strictEqual(D({ exists: false }, { rev: 2 }), 'download');
assert.strictEqual(D({ exists: true, dirty: false, syncRev: 3 }, { rev: 4, deleted: true }), 'remove-local');
assert.strictEqual(D({ exists: true, dirty: true, syncRev: 3 }, { rev: 4, deleted: true }), 'conflict', 'edited here, deleted there: keep my work');
assert.strictEqual(D({ exists: false, tomb: true, syncRev: 3 }, { rev: 3 }), 'remove-remote');
assert.strictEqual(D({ exists: false, tomb: true, syncRev: 3 }, { rev: 6 }), 'download', 'never delete newer work from another device');
assert.strictEqual(D({ exists: false, tomb: true, syncRev: 3 }, null), 'forget');
assert.strictEqual(D({ exists: true, dirty: false, syncRev: 5 }, { rev: 2 }), 'conflict', 'cloud older than last seen: do not guess');
assert.deepStrictEqual(L.plan([], [{ id: 'z', rev: 1 }, { id: 'y', rev: 2, deleted: true }]).map((s) => s.action), ['download', 'noop']);
const cc = L.conflictCopy({ id: 'a', name: 'Trip', clips: [1] }, 'b', 5);
assert.deepStrictEqual([cc.id, cc.name, cc.updated], ['b', 'Trip (conflict copy)', 5]);

/* ---------- fake supabase client ---------- */
function fakeSupabase(uid) {
  const rows = [];          /* the shared "database" */
  const client = (u) => ({
    auth: { getSession: async () => (u ? { data: { session: { user: { id: u } } }, error: null } : { data: { session: null }, error: null }) },
    from(table) {
      assert.strictEqual(table, 'editor_projects');
      const q = { op: 'select', filters: [], patch: null, cols: null };
      const b = {
        select(c) { q.cols = c; return b; }, insert(r) { q.op = 'insert'; q.row = r; return b; }, update(p) { q.op = 'update'; q.patch = p; return b; },
        eq(k, v) { q.filters.push([k, v]); return b; }, maybeSingle() { q.single = true; return b; },
        then(res, rej) { return Promise.resolve(exec()).then(res, rej); },
      };
      function match(r) { return q.filters.every(([k, v]) => r[k] === v); }
      function exec() {
        if (q.op === 'insert') {
          if (rows.some((r) => r.user_id === q.row.user_id && r.project_id === q.row.project_id)) return { data: null, error: { code: '23505', message: 'duplicate' } };
          rows.push(JSON.parse(JSON.stringify(q.row))); return { data: [{ rev: q.row.rev }], error: null };
        }
        const hit = rows.filter(match);
        if (q.op === 'update') { hit.forEach((r) => Object.assign(r, JSON.parse(JSON.stringify(q.patch)))); return { data: hit.map((r) => ({ rev: r.rev })), error: null }; }
        const out = hit.map((r) => JSON.parse(JSON.stringify(r)));
        return { data: q.single ? (out[0] || null) : out, error: null };
      }
      return b;
    },
  });
  return { rows, as: client };
}

/* ---------- a simulated device ---------- */
function device(db, name, user) {
  const projects = {}, st = {}, tombs = {};
  let n = 0;
  const d = {
    projects, st, tombs,
    provider: new Provider(db.as(user), name),
    deps: null,
    save(p) { projects[p.id] = structuredClone(p); },
    remove(id) { const s = st[id]; delete projects[id]; if (s) tombs[id] = s.syncRev; },
    sync() { return run(d.deps); },
  };
  d.deps = {
    local: { list: async () => Object.values(projects).map((p) => ({ id: p.id, name: p.name, updated: p.updated })), get: async (id) => (projects[id] ? structuredClone(projects[id]) : null), put: async (p) => { projects[p.id] = structuredClone(p); }, del: async (id) => { delete projects[id]; } },
    state: { get: (id) => st[id] || null, set: (id, s) => { st[id] = s; }, clear: (id) => { delete st[id]; }, tombs: () => Object.keys(tombs).map((id) => ({ id, syncRev: tombs[id] })), addTomb: (id, r) => { tombs[id] = r; }, dropTomb: (id) => { delete tombs[id]; } },
    provider: d.provider, newId: () => name + '-copy-' + (++n),
  };
  return d;
}

(async () => {
  const db = fakeSupabase();
  const A = device(db, 'phone', 'u1'), B = device(db, 'laptop', 'u1'), other = device(db, 'stranger', 'u2');

  /* not signed in */
  const anon = new Provider(db.as(null), 'x');
  await assert.rejects(() => anon.list(), /Sign in/);

  /* upload from A, download on B */
  A.save({ id: 'p1', name: 'Trip', updated: 1, clips: [1, 2, 3], blob: new Blob(['x']) });
  let r = await A.sync();
  assert.deepStrictEqual(r.uploaded, ['p1']);
  assert.strictEqual(db.rows.length, 1);
  assert.strictEqual(db.rows[0].rev, 1);
  assert.strictEqual(db.rows[0].doc.blob, undefined, 'media blobs are not sent');
  r = await B.sync();
  assert.deepStrictEqual(r.downloaded, ['p1']);
  assert.deepStrictEqual(B.projects.p1.clips, [1, 2, 3]);

  /* nothing changed: nothing happens */
  r = await A.sync(); assert.strictEqual(r.unchanged, 1); assert.strictEqual(r.uploaded.length, 0);
  r = await B.sync(); assert.strictEqual(r.unchanged, 1);

  /* edit on B, sync, A picks it up */
  B.projects.p1.clips = [1, 2, 3, 4]; B.projects.p1.name = 'Trip v2';
  r = await B.sync(); assert.deepStrictEqual(r.uploaded, ['p1']); assert.strictEqual(db.rows[0].rev, 2);
  r = await A.sync(); assert.deepStrictEqual(r.downloaded, ['p1']); assert.strictEqual(A.projects.p1.name, 'Trip v2');

  /* conflict: both edit, B syncs first, A then gets a conflict and keeps both */
  A.projects.p1.clips = ['a-edit']; B.projects.p1.clips = ['b-edit'];
  await B.sync();
  r = await A.sync();
  assert.strictEqual(r.conflicts.length, 1);
  assert.deepStrictEqual(A.projects.p1.clips, ['b-edit'], 'cloud version replaces the original');
  const copyId = r.conflicts[0].copyId;
  assert.deepStrictEqual(A.projects[copyId].clips, ['a-edit'], 'my version is kept as a copy');
  assert.ok(/conflict copy/.test(A.projects[copyId].name));
  r = await A.sync(); assert.deepStrictEqual(r.uploaded, [copyId], 'the copy then syncs as a normal project');

  /* a stale save can never overwrite: push with an old revision reports a conflict */
  const stale = await A.provider.push('p1', 'x', { id: 'p1' }, 5, 1);
  assert.strictEqual(stale.conflict, true);
  assert.deepStrictEqual(db.rows.find((x) => x.project_id === 'p1').doc.clips, ['b-edit']);
  const dup = await A.provider.push('p1', 'x', { id: 'p1' }, 5, 0);
  assert.strictEqual(dup.conflict, true, 'creating an id that exists is a conflict');

  /* delete on A is passed on to B */
  await B.sync();                       /* B has p1 and the copy */
  A.remove('p1');
  r = await A.sync(); assert.deepStrictEqual(r.removedCloud, ['p1']);
  assert.strictEqual(db.rows.find((x) => x.project_id === 'p1').deleted, true);
  assert.strictEqual(db.rows.find((x) => x.project_id === 'p1').doc, null, 'deleted projects keep no content');
  r = await B.sync(); assert.deepStrictEqual(r.removedHere, ['p1']); assert.ok(B.projects.p1.trashedAt, 'deleted elsewhere goes to Trash here, never wiped');
  r = await B.sync(); assert.deepStrictEqual([r.removedHere, r.conflicts, r.uploaded], [[], [], []], 'and it stays quietly in Trash'); assert.ok(B.projects.p1);

  /* delete here but edited elsewhere: the newer work comes back */
  A.save({ id: 'p2', name: 'Two', updated: 1, v: 1 }); await A.sync(); await B.sync();
  B.projects.p2.v = 2; await B.sync();
  A.remove('p2');
  r = await A.sync(); assert.deepStrictEqual(r.downloaded, ['p2']); assert.strictEqual(A.projects.p2.v, 2);

  /* edited here, deleted elsewhere: my work is kept as a copy */
  B.remove('p2'); await B.sync();
  A.projects.p2.v = 99;
  r = await A.sync();
  assert.strictEqual(r.conflicts.length, 1);
  assert.strictEqual(A.projects.p2, undefined);
  assert.strictEqual(A.projects[r.conflicts[0].copyId].v, 99);

  /* too big: reported, nothing sent, others still sync */
  A.save({ id: 'huge', name: 'Huge', updated: 1, big: 'x'.repeat(L.MAX_BYTES + 10) });
  A.save({ id: 'ok', name: 'Fine', updated: 1 });
  r = await A.sync();
  assert.strictEqual(r.errors.length, 1); assert.strictEqual(r.errors[0].id, 'huge'); assert.ok(r.uploaded.includes('ok'));
  assert.ok(!db.rows.some((x) => x.project_id === 'huge'));

  /* people only see their own projects */
  const rs = await other.provider.list(); assert.deepStrictEqual(rs, []);
  assert.strictEqual(await other.provider.pull('ok'), null);

  console.log('s60-sync: all checks passed');
})().catch((e) => { console.error(e); process.exit(1); });
