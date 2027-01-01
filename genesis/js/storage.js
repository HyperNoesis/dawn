/**
 * Picks the real recording-storage backend based on js/config.js — same
 * pattern as js/auth.js: local IndexedDB by default, or Supabase-backed
 * cloud sync once supabaseUrl/supabaseAnonKey are filled in. Every page
 * calls window.VS.storage.* the same way regardless of which is active,
 * so nothing else in the app needs to know or care.
 *
 * Drafts (crash-safe in-progress-recording autosave) always use IndexedDB
 * directly, cloud or not — see the note in providers/storage-provider.js.
 */
(function () {
  const DB_NAME = 'virtual-studio';
  const STORE = 'recordings';
  const DRAFT_STORE = 'drafts';
  const CHUNK_STORE = 'draft_chunks';
  const DB_VERSION = 3; // v1: recordings only. v2: + drafts. v3: + draft_chunks (append-only chunk autosave, no full rewrite).
  const DRAFT_ID = 'draft_current';

  function openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(DRAFT_STORE)) {
          db.createObjectStore(DRAFT_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(CHUNK_STORE)) {
          db.createObjectStore(CHUNK_STORE, { keyPath: 'k' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  // ============================================================
  // Crash-safe draft autosave — while a recording is in progress, the
  // Studio periodically writes what's captured so far here. If the tab
  // crashes or closes before Stop is pressed, the partial clip survives
  // and can be recovered on next load instead of being silently lost.
  // Always local — never synced, see providers/storage-provider.js.
  // ============================================================
  async function saveDraft(blob, meta) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(DRAFT_STORE, 'readwrite');
      tx.objectStore(DRAFT_STORE).put({ id: DRAFT_ID, blob, meta, updatedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // v0.13 append-only drafts: each recorder chunk is stored on its own as it arrives (small write, no growing re-copy),
  // and the draft is rebuilt from the chunks on recovery. Old single-blob drafts (v2) are still recoverable.
  function idbDone(tx) { return new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); }); }
  async function startDraft(meta, mime) {
    await clearDraft();
    const session = 's' + Date.now();
    const db = await openDB();
    const tx = db.transaction(DRAFT_STORE, 'readwrite');
    tx.objectStore(DRAFT_STORE).put({ id: DRAFT_ID, session, meta, mime: mime || 'video/webm', updatedAt: Date.now() });
    await idbDone(tx);
    return session;
  }
  async function appendDraftChunk(session, index, blob) {
    const db = await openDB();
    const tx = db.transaction(CHUNK_STORE, 'readwrite');
    tx.objectStore(CHUNK_STORE).put({ k: session + ':' + String(index).padStart(7, '0'), blob, t: Date.now() });
    return idbDone(tx);
  }
  async function getDraft() {
    const db = await openDB();
    const meta = await new Promise((resolve, reject) => {
      const req = db.transaction(DRAFT_STORE, 'readonly').objectStore(DRAFT_STORE).get(DRAFT_ID);
      req.onsuccess = () => resolve(req.result || null); req.onerror = () => reject(req.error);
    });
    if (!meta) return null;
    if (!meta.session) return meta;                                   // legacy v2 draft: already has .blob
    const chunks = await new Promise((resolve, reject) => {
      const range = IDBKeyRange.bound(meta.session + ':', meta.session + ':\uffff');
      const req = db.transaction(CHUNK_STORE, 'readonly').objectStore(CHUNK_STORE).getAll(range);
      req.onsuccess = () => resolve(req.result || []); req.onerror = () => reject(req.error);
    });
    if (!chunks.length) return null;                                  // recording never got its first chunk: nothing to recover
    chunks.sort((a, b) => (a.k < b.k ? -1 : 1));
    return { id: meta.id, meta: meta.meta || {}, blob: new Blob(chunks.map((c) => c.blob), { type: meta.mime || 'video/webm' }), updatedAt: chunks[chunks.length - 1].t };
  }
  async function clearDraft() {
    const db = await openDB();
    const tx = db.transaction([DRAFT_STORE, CHUNK_STORE], 'readwrite');
    tx.objectStore(DRAFT_STORE).delete(DRAFT_ID);
    tx.objectStore(CHUNK_STORE).clear();
    return idbDone(tx);
  }

  // Which recording format this browser can really make (VP9 webm is NOT available everywhere, e.g. iPhone Safari).
  function pickRecorderMime(MR) {
    MR = MR || (typeof MediaRecorder !== 'undefined' ? MediaRecorder : null);
    if (!MR || !MR.isTypeSupported) return '';
    const list = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4'];
    return list.find((t) => { try { return MR.isTypeSupported(t); } catch (e) { return false; } }) || '';
  }
  const extForMime = (m) => (/mp4/.test(m || '') ? 'mp4' : 'webm');
  window.VS = window.VS || {};
  window.VS.pickRecorderMime = pickRecorderMime; window.VS.extForMime = extForMime;

  const cfg = window.VS && window.VS.config;
  const useSupabase = cfg && cfg.supabaseUrl && cfg.supabaseAnonKey;
  // Load the one-store scripts only when needed, so pages do not have to list them.
  const addScript = (src) => new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s);
  });
  let storeP = null;
  const loadStore = () => storeP || (storeP = (async () => {
    if (!window.GenesisProject) await addScript('js/model/project-v3.js');
    if (!window.GenesisStore) await addScript('js/services/store.js');
    const s = window.GenesisStore.shared(); await s.ready(); return s;
  })().catch((e) => { storeP = null; throw e; }));
  window.VS = window.VS || {}; window.VS.loadStore = loadStore;
  // W4: keep the clean camera copy + scene recipe with each Studio take (hook lives in its own file so app.js stays untouched).
  if (document.getElementById('keepRawToggle')) addScript('js/model/scene-recipe.js').then(() => addScript('js/studio-clean-take.js')).catch(() => undefined);
  const local = window.VS.StoreStorageProvider ? new window.VS.StoreStorageProvider(loadStore) : new window.VS.LocalStorageProvider(openDB);
  const cloud = useSupabase ? new window.VS.SupabaseStorageProvider(cfg.supabaseUrl, cfg.supabaseAnonKey) : null;
  // Guests have no account, so their recordings live on this device (the cloud provider needs a session).
  // The guest flag is cleared on sign-in / sign-up / sign-out (js/auth.js), so signed-in users always use the cloud.
  const isGuest = () => { try { return localStorage.getItem('vs_guest') === '1'; } catch (e) { return false; } };

  /* A take is ALWAYS kept on this device first. A signed-in person also gets a copy in their account, in the background.
     So a failed upload, no network, signing in or out can never make a recording disappear. */
  const signedIn = () => !!cloud && !isGuest();
  const uidNow = async () => { if (!signedIn()) return ''; try { const r = await cloud.client.auth.getSession(); return (r.data && r.data.session && r.data.session.user.id) || ''; } catch (e) { return ''; } };
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* full or private */ } };
  const GONE = 'genesis.takes.gone', BIG = 50 * 1024 * 1024;   // the account's limit for one file
  const plain = (m) => { const o = Object.assign({}, m); delete o.owner; delete o.backup; delete o.cloudId; delete o.localId; delete o.tries; delete o.removed; return o; };
  const uploading = new Set();
  async function backUp(id) {
    const uid = await uidNow(); if (!uid || uploading.has(id)) return; uploading.add(id);
    try {
      const r = await local.getRecording(id); if (!r || r.meta.backup !== 'pending' || (r.meta.owner && r.meta.owner !== uid)) return;
      if (r.blob.size > BIG) { await local.updateRecordingMeta(id, { backup: 'too-big' }); return; }
      try { const cloudId = await cloud.saveRecording(r.blob, Object.assign(plain(r.meta), { localId: id })); await local.updateRecordingMeta(id, { backup: 'done', cloudId }); }
      catch (e) { const tries = (r.meta.tries || 0) + 1; await local.updateRecordingMeta(id, { tries, backup: tries >= 5 || /exceeded|too large|413/i.test(String(e && e.message)) ? 'failed' : 'pending' }); }
    } finally { uploading.delete(id); }
  }
  async function saveRecording(blob, meta) {
    if (!signedIn()) return local.saveRecording(blob, meta);
    const owner = await uidNow();
    let id; try { id = await local.saveRecording(blob, Object.assign({}, meta, { owner: owner || undefined, backup: 'pending' })); }
    catch (e) { return cloud.saveRecording(blob, meta); }   // the device is full: the account is the only place left
    backUp(id).catch(() => {});
    return id;
  }
  async function listRecordings() {
    const uid = await uidNow();
    const here = (await local.listRecordings()).filter((r) => !uid || !r.meta.owner || r.meta.owner === uid);
    if (!uid) return here;
    const kept = 'genesis.takes.cloud.' + uid;
    let rows;
    try {
      rows = await cloud.listRecordings();
      write(kept, rows.slice(0, 80).map((r) => ({ id: r.id, createdAt: r.createdAt, blob: null, meta: r.meta })));
    } catch (e) { rows = read(kept, null); if (!rows) { if (!here.length) throw e; rows = []; } }
    const gone = read(GONE, []); gone.forEach((id) => cloud.deleteRecording(id).then(() => write(GONE, read(GONE, []).filter((x) => x !== id)), () => {}));
    const ids = new Set(here.map((r) => r.id)), twins = new Set(here.map((r) => r.meta.cloudId).filter(Boolean));
    here.filter((r) => r.meta.backup === 'pending' && !rows.some((c) => c.meta && c.meta.localId === r.id)).slice(0, 3).reduce((p, r) => p.then(() => backUp(r.id)), Promise.resolve()).catch(() => {});
    return here.concat(rows.filter((c) => !twins.has(c.id) && !ids.has(c.meta && c.meta.localId) && !gone.includes(c.id))).sort((a, b) => b.createdAt - a.createdAt);
  }
  const onDevice = (id) => local.getRecording(id).catch(() => null);
  async function getRecording(id) { return (await onDevice(id)) || (signedIn() ? cloud.getRecording(id) : null); }
  async function updateRecordingMeta(id, patch) {
    const r = await onDevice(id);
    if (!r) return signedIn() ? cloud.updateRecordingMeta(id, patch) : null;
    const out = await local.updateRecordingMeta(id, patch);
    if (r.meta.cloudId && signedIn()) cloud.updateRecordingMeta(r.meta.cloudId, patch).catch(() => {});
    return out;
  }
  async function duplicateRecording(id) {
    const r = await onDevice(id);
    if (!r) return signedIn() ? cloud.duplicateRecording(id) : local.duplicateRecording(id);
    return saveRecording(r.blob, Object.assign(plain(r.meta), { title: (r.meta.title || r.meta.environment || 'Recording') + ' copy' }));
  }
  async function deleteRecording(id) {   // only ever because the person asked
    const r = await onDevice(id);
    if (!r) {
      if (!signedIn()) return;
      await cloud.deleteRecording(id);
      for (const t of await local.listRecordings()) if (t.meta.cloudId === id) await local.deleteRecording(t.id);
      return;
    }
    await local.deleteRecording(id);
    const cid = r.meta.cloudId;
    if (cid && signedIn()) await cloud.deleteRecording(cid).catch(() => write(GONE, read(GONE, []).concat(cid)));   // offline: finished later
  }
  /* A take whose save failed is still in the draft. Starting a new one must not throw it away. */
  async function rescueDraft() {
    const old = await getDraft();
    if (old && old.blob && old.blob.size) await saveRecording(old.blob, Object.assign({}, old.meta, { title: 'Recovered recording', createdAt: new Date().toLocaleString() }));
  }
  const startSafely = async (meta, mime) => { await rescueDraft(); return startDraft(meta, mime); };

  window.VS = window.VS || {};
  window.VS.storage = {
    saveRecording,
    listRecordings,
    deleteRecording,
    getRecording,
    getRecordingUrl: async (id) => ((await onDevice(id)) || !signedIn() ? '' : cloud.getRecordingUrl(id)),
    updateRecordingMeta,
    duplicateRecording,
    saveDraft, startDraft: startSafely, appendDraftChunk, getDraft, clearDraft,
    get mode() { return signedIn() ? 'supabase' : 'local'; },
  };
})();
