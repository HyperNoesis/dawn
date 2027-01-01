/* Genesis store service (spec section 11, work package W1). ONE database, assets stored once, referenced by id.
   Legacy databases are copied in, verified, and KEPT (never deleted here):
     'virtual-studio'      store 'recordings'  (Studio takes)        -> assets, id unchanged, source 'studio'
     'genesis-editor-pro'  store 'media'       (Editor imports)      -> assets, id unchanged, source 'import'
     'genesis-editor-pro'  store 'projects'    (Editor v2 projects)  -> projects, migrated to Project v3
   Migration is idempotent and interruption-safe: every item is committed on its own and recorded in a ledger,
   so a re-run skips what is already verified and continues with the rest.
   Used by Studio recordings (js/storage.js), the Editor (js/ed/store.js), Library, After record and Mix. */
(function (root) {
  'use strict';
  const NAME = 'genesis-store', VER = 1;
  const P = (typeof require === 'function' && typeof module !== 'undefined') ? require('../model/project-v3.js') : root.GenesisProject;

  const wrap = (req) => new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); });
  const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error || new Error('aborted')); });

  function createStore(opts) {
    opts = opts || {};
    const idb = opts.idb || root.indexedDB;
    let dbp = null;
    /* Without this the browser may wipe the app's data when the phone runs low on space. */
    let asked = false;
    const keepForever = () => { if (asked) return; asked = true; const s = root.navigator && root.navigator.storage; if (s && s.persist) s.persist().catch(() => {}); };
    const open = () => dbp || (dbp = new Promise((res, rej) => {
      const r = idb.open(NAME, VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        ['assets', 'projects', 'ledger'].forEach((n) => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n, { keyPath: 'id' }); });
      };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }));
    async function tx(store, mode, fn) {
      const d = await open(), t = d.transaction(store, mode), out = fn(t.objectStore(store));
      const v = out && typeof out.onsuccess !== 'undefined' ? wrap(out) : Promise.resolve(out);
      await done(t); return v;
    }

    /* ---- assets: stored once. Same id keeps the first copy; same hash returns the existing id. ---- */
    async function putAsset(a) {
      keepForever();
      const rec = P.assetRecord(a); if (a.meta) rec.meta = a.meta;
      const existing = await tx('assets', 'readonly', (s) => s.get(rec.id));
      if (existing) return existing.id;
      if (rec.hash) {
        const all = await tx('assets', 'readonly', (s) => s.getAll());
        const twin = all.find((x) => x.hash === rec.hash && x.size === rec.size);
        if (twin) return twin.id;
      }
      await tx('assets', 'readwrite', (s) => s.put(rec));
      return rec.id;
    }
    const getAsset = (id) => tx('assets', 'readonly', (s) => s.get(id)).then((r) => r || null);
    const listAssets = () => tx('assets', 'readonly', (s) => s.getAll());
    const deleteAsset = (id) => tx('assets', 'readwrite', (s) => s.delete(id));

    /* ---- projects: the document only, never media. Older projects are upgraded on save/load. ---- */
    async function saveProject(p) {
      keepForever();
      const v3 = P.migrate(p); v3.updated = Date.now();
      const errs = P.validate(v3); if (errs.length) throw new Error('project invalid: ' + errs[0]);
      await tx('projects', 'readwrite', (s) => s.put(v3));
      return v3;
    }
    const loadProject = (id) => tx('projects', 'readonly', (s) => s.get(id)).then((r) => (r ? P.migrate(r) : null));
    const listProjects = async () => ((await tx('projects', 'readonly', (s) => s.getAll())) || []).sort((a, b) => (b.updated || 0) - (a.updated || 0));

    /* Autosave path: upgrades and writes the document as given. Never refuses, so work is never lost to validation. */
    async function putProject(p) { keepForever(); const v3 = P.migrate(p); await tx('projects', 'readwrite', (s) => s.put(v3)); return v3; }
    const delProject = (id) => tx('projects', 'readwrite', (s) => s.delete(id));

    /* ---- legacy readers: never create a database that does not exist ---- */
    function openLegacy(name) {
      return new Promise((res) => {
        let created = false;
        const r = idb.open(name);
        r.onupgradeneeded = () => { created = true; r.transaction.abort(); };   // it did not exist: do not leave an empty one behind
        r.onsuccess = () => res(created ? null : r.result);
        r.onerror = () => res(null); r.onblocked = () => res(null);
      });
    }
    async function readAll(db, store, withKeys) {
      if (!db || !db.objectStoreNames.contains(store)) return [];
      return new Promise((res, rej) => {
        const out = [], t = db.transaction(store, 'readonly'), c = t.objectStore(store).openCursor();
        c.onsuccess = () => { const cur = c.result; if (!cur) return; out.push(withKeys ? { key: cur.key, value: cur.value } : cur.value); cur.continue(); };
        t.oncomplete = () => res(out); t.onerror = () => rej(t.error);
      });
    }
    const ledgerGet = (id) => tx('ledger', 'readonly', (s) => s.get(id));
    const ledgerPut = (id, status, extra) => tx('ledger', 'readwrite', (s) => s.put(Object.assign({ id, status, t: Date.now() }, extra || {})));

    /* migrate(): copy, verify, keep originals. Returns a report; never throws for one bad item. */
    async function migrate(progress) {
      const report = { copied: 0, skipped: 0, failed: [], projects: 0, missingLegacy: [] };
      const tick = (m) => { try { progress && progress(m); } catch (e) { /* ignore */ } };
      async function copyAsset(lid, rec, tag) {
        const led = await ledgerGet(lid);
        if (led && led.status === 'verified') { report.skipped++; return; }
        try {
          const clash = await getAsset(rec.id);
          if (clash && clash.source !== rec.source) throw new Error('id already used by another asset');
          if (!clash) await tx('assets', 'readwrite', (s) => s.put(rec));
          const back = await getAsset(rec.id);                                   // verify by reading back
          if (!back || !back.blob || back.size !== rec.size) throw new Error('verify failed');
          await ledgerPut(lid, 'verified'); report.copied++; tick(tag + ' ' + rec.id);
        } catch (e) { await ledgerPut(lid, 'failed', { error: String(e.message || e) }).catch(() => undefined); report.failed.push({ id: lid, error: String(e.message || e) }); }
      }
      const vs = await openLegacy('virtual-studio');
      if (!vs) report.missingLegacy.push('virtual-studio');
      for (const r of await readAll(vs, 'recordings', false)) {
        if (!r || !r.id || !r.blob) { report.failed.push({ id: r && r.id, error: 'recording has no blob' }); continue; }
        await copyAsset('rec:' + r.id, { id: r.id, blob: r.blob, mime: r.blob.type || '', size: r.blob.size || 0, hash: null, source: 'studio', created: r.createdAt || Date.now(), meta: r.meta || {} }, 'take');
      }
      if (vs) vs.close();
      const ed = await openLegacy('genesis-editor-pro');
      if (!ed) report.missingLegacy.push('genesis-editor-pro');
      for (const m of await readAll(ed, 'media', true)) {
        const v = m.value; if (!v || !v.blob) { report.failed.push({ id: String(m.key), error: 'media has no blob' }); continue; }
        await copyAsset('med:' + m.key, { id: String(m.key), blob: v.blob, mime: v.blob.type || '', size: v.blob.size || 0, hash: null, source: 'import', created: Date.now(), meta: v.meta || {} }, 'media');
      }
      for (const p of await readAll(ed, 'projects', false)) {
        const lid = 'prj:' + p.id, led = await ledgerGet(lid);
        if (led && led.status === 'verified') {
          const cur = await loadProject(p.id);          // deleted here stays deleted; edited in an older build is copied again
          if (!cur || !((p.updated || 0) > (cur.updated || 0))) { report.skipped++; continue; }
        }
        try {
          const v3 = P.migrate(p); const errs = P.validate(v3).filter((e) => !/missing asset/.test(e));  // missing media is reported by the app, not a blocker
          if (errs.length) throw new Error(errs[0]);
          await tx('projects', 'readwrite', (s) => s.put(v3));
          const back = await loadProject(p.id); if (!back || back.v !== 3 || back.tracks.length !== (p.tracks || []).length) throw new Error('verify failed');
          await ledgerPut(lid, 'verified'); report.projects++; tick('project ' + p.id);
        } catch (e) { await ledgerPut(lid, 'failed', { error: String(e.message || e) }).catch(() => undefined); report.failed.push({ id: lid, error: String(e.message || e) }); }
      }
      if (ed) ed.close();
      return report;
    }

    const _put = (rec) => keepForever() || tx('assets', 'readwrite', (st) => st.put(rec));
    const _delProject = (id) => tx('projects', 'readwrite', (st) => st.delete(id));
    let readyP = null;
    const ready = () => readyP || (readyP = migrate().catch((e) => ({ copied: 0, skipped: 0, projects: 0, failed: [{ id: '*', error: String(e && e.message || e) }], missingLegacy: [] })));

    return { putAsset, getAsset, listAssets, deleteAsset, _put, _delProject, putProject, delProject, ready, saveProject, loadProject, listProjects, migrate, _close: async () => { (await open()).close(); } };
  }

  let one = null;
  const shared = () => one || (one = createStore());

  /* Asset ids that any project still points at. Used so deleting a take never breaks an edit. */
  async function usedAssetIds(store) {
    const used = new Set();
    for (const p of await store.listProjects()) Object.keys(p.assets || {}).forEach((id) => used.add(id));
    return used;
  }

  root.GenesisStore = { createStore, shared, usedAssetIds, NAME };
  if (typeof module !== 'undefined') module.exports = root.GenesisStore;
})(typeof window !== 'undefined' ? window : globalThis);
