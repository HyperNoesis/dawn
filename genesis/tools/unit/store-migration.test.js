/* Needs the dev dependency fake-indexeddb (npm i -D fake-indexeddb). Skips itself if it is missing. */
let FDB; try { FDB = require('fake-indexeddb'); } catch (e) { try { FDB = require('/tmp/fi/node_modules/fake-indexeddb'); } catch (e2) { console.log('store-migration: SKIPPED (fake-indexeddb not installed)'); process.exit(0); } }
const assert = require('assert'), path = require('path');
const { IDBFactory } = FDB;
const M = require(path.join(__dirname, '..', '..', 'js', 'ed', 'model.js'));
const { createStore } = require(path.join(__dirname, '..', '..', 'js', 'services', 'store.js'));
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const mk = (idb, name, stores) => new Promise((res, rej) => { const r = idb.open(name, 1); r.onupgradeneeded = () => stores.forEach(([n, kp]) => r.result.createObjectStore(n, kp ? { keyPath: kp } : undefined)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const put = async (db, s, v, k) => { const t = db.transaction(s, 'readwrite'); t.objectStore(s).put(v, k); await new Promise((r) => { t.oncomplete = r; }); };
const dbNames = async (idb) => (await idb.databases()).map((d) => d.name);

(async () => {
  // 1. nothing legacy exists: migrate is a harmless no-op and creates no legacy DBs
  let idb = new IDBFactory(); let s = createStore({ idb });
  let r = await s.migrate();
  assert.deepStrictEqual(r.missingLegacy.sort(), ['genesis-editor-pro', 'virtual-studio']);
  assert.ok(!(await dbNames(idb)).includes('virtual-studio'), 'must not create an empty legacy db');
  await s._close();

  // 2. realistic legacy data
  idb = new IDBFactory();
  const vs = await mk(idb, 'virtual-studio', [['recordings', 'id']]);
  await put(vs, 'recordings', { id: 'rec_1', blob: new Blob(['take-one'], { type: 'video/webm' }), meta: { dur: 4 }, createdAt: 111 });
  vs.close();
  const ed = await mk(idb, 'genesis-editor-pro', [['projects', 'id'], ['media']]);
  await put(ed, 'media', { blob: new Blob(['clipclip'], { type: 'video/mp4' }), meta: { n: 'a.mp4' } }, 'a_1');
  const p = M.newProject('Old', '9:16'); p.assets.a_1 = { id: 'a_1', kind: 'video', dur: 8 };
  M.addClip(p, M.baseClip({ type: 'video', assetId: 'a_1', dur: 8 }));
  await put(ed, 'projects', p);
  ed.close();

  s = createStore({ idb });
  r = await s.migrate();
  assert.strictEqual(r.failed.length, 0, JSON.stringify(r.failed));
  assert.strictEqual(r.copied, 2); assert.strictEqual(r.projects, 1);
  const take = await s.getAsset('rec_1'); assert.strictEqual(take.source, 'studio'); assert.strictEqual(take.size, 8); assert.strictEqual(take.meta.dur, 4);
  assert.strictEqual(await take.blob.text(), 'take-one');
  const med = await s.getAsset('a_1'); assert.strictEqual(med.source, 'import');
  const pr = await s.loadProject(p.id); assert.strictEqual(pr.v, 3); assert.strictEqual(pr.tracks[0].clips[0].assetId, 'a_1');

  // 3. originals are kept
  const names = await dbNames(idb); assert.ok(names.includes('virtual-studio') && names.includes('genesis-editor-pro'));
  const vs2 = await new Promise((res) => { const q = idb.open('virtual-studio'); q.onsuccess = () => res(q.result); });
  assert.strictEqual((await req(vs2.transaction('recordings').objectStore('recordings').getAll())).length, 1); vs2.close();

  // 4. re-run is idempotent: nothing copied twice
  r = await s.migrate(); assert.strictEqual(r.copied, 0); assert.strictEqual(r.projects, 0); assert.strictEqual(r.skipped, 3);
  assert.strictEqual((await s.listAssets()).length, 2);

  // 5. interrupted migration: a failing item does not lose the others, and a re-run finishes it
  idb = new IDBFactory();
  const ed3 = await mk(idb, 'genesis-editor-pro', [['projects', 'id'], ['media']]);
  await put(ed3, 'media', { blob: new Blob(['ok'], { type: 'video/mp4' }), meta: {} }, 'good');
  await put(ed3, 'media', { meta: {} }, 'bad');           // no blob
  ed3.close();
  s = createStore({ idb }); r = await s.migrate();
  assert.strictEqual(r.copied, 1); assert.strictEqual(r.failed.length, 1);
  assert.ok(await s.getAsset('good')); assert.strictEqual(await s.getAsset('bad'), null);

  // 6. assets stored once: same id and same hash dedupe
  const b = new Blob(['xyz']);
  assert.strictEqual(await s.putAsset({ id: 'x1', blob: b, source: 'import', hash: 'h' }), 'x1');
  assert.strictEqual(await s.putAsset({ id: 'x2', blob: b, source: 'import', hash: 'h' }), 'x1', 'same content, no second copy');
  assert.strictEqual(await s.putAsset({ id: 'x1', blob: new Blob(['other']), source: 'import' }), 'x1');
  assert.strictEqual((await s.getAsset('x1')).size, 3, 'first copy kept');

  // 7. saving an invalid project is refused
  const badp = require(path.join(__dirname, '..', '..', 'js', 'model', 'project-v3.js')).create({ name: 'b' });
  badp.tracks = [{ id: 't', clips: [{ id: 'c', assetId: 'nope', type: 'video' }], bus: { gain: 1, pan: 0, chain: [] } }];
  await assert.rejects(() => s.saveProject(badp), /project invalid/);
  console.log('store-migration: ok');
})().catch((e) => { console.error(e); process.exit(1); });
