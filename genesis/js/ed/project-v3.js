/* Genesis Project v3 model and unified local asset/project store.
 * This is an additive service: existing Editor Pro persistence remains untouched
 * until callers are migrated and their compatibility tests pass.
 */
(function (root) {
  'use strict';

  const DB_NAME = 'genesis-project-store-v3';
  const DB_VERSION = 1;
  let dbPromise;

  function clone(value) {
    if (typeof structuredClone === 'function') return structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  function normalizeProject(input, now) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new TypeError('Project must be an object');
    }
    const p = clone(input);
    p.v = 3;
    p.id = String(p.id || ('p_' + Math.random().toString(36).slice(2) + Date.now().toString(36)));
    p.name = typeof p.name === 'string' && p.name.trim() ? p.name : 'Untitled';
    p.ratio = p.ratio || '9:16';
    p.fps = Number.isFinite(Number(p.fps)) && Number(p.fps) > 0 ? Number(p.fps) : 30;
    p.updated = Number.isFinite(Number(p.updated)) ? Number(p.updated) : (now || Date.now());
    p.assets = p.assets && typeof p.assets === 'object' && !Array.isArray(p.assets) ? p.assets : {};
    p.tracks = Array.isArray(p.tracks) ? p.tracks : [];
    p.tracks.forEach((track) => {
      if (!track || typeof track !== 'object') throw new TypeError('Project tracks must contain objects');
      track.id = String(track.id || ('t_' + Math.random().toString(36).slice(2)));
      track.kind = String(track.kind || 'main');
      track.clips = Array.isArray(track.clips) ? track.clips : [];
      track.bus = Object.assign({ gain: 1, pan: 0, chain: [] }, track.bus || {});
      if (!Array.isArray(track.bus.chain)) track.bus.chain = [];
    });
    if (!p.tracks.some((track) => track.kind === 'main')) {
      p.tracks.unshift({ id: 'main_' + p.id, kind: 'main', clips: [], bus: { gain: 1, pan: 0, chain: [] } });
    }
    p.scenes = p.scenes && typeof p.scenes === 'object' && !Array.isArray(p.scenes) ? p.scenes : {};
    p.master = Object.assign({ targetLufs: -16, limiter: { enabled: false, ceilingDb: -1 } }, p.master || {});
    p.markers = Array.isArray(p.markers) ? p.markers : [];
    return p;
  }

  function requestResult(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
    });
  }

  function transactionDone(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    });
  }

  function open() {
    if (dbPromise) return dbPromise;
    if (!root.indexedDB) return Promise.reject(new Error('IndexedDB is unavailable in this browser'));
    dbPromise = new Promise((resolve, reject) => {
      const request = root.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('assets')) {
          const assets = db.createObjectStore('assets', { keyPath: 'id' });
          assets.createIndex('hash', 'hash', { unique: true });
        }
        if (!db.objectStoreNames.contains('migration')) db.createObjectStore('migration', { keyPath: 'key' });
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => request.result.close();
        resolve(request.result);
      };
      request.onerror = () => { dbPromise = null; reject(request.error); };
      request.onblocked = () => { dbPromise = null; reject(new Error('Close older Genesis tabs to finish the storage upgrade')); };
    });
    return dbPromise;
  }

  async function digest(blob) {
    if (!blob || typeof blob.arrayBuffer !== 'function') throw new TypeError('Asset must be a Blob or File');
    if (!root.crypto || !root.crypto.subtle) throw new Error('This browser does not support secure asset hashing');
    const bytes = await root.crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function createStore() {
    return {
      open,
      async putAsset(blob, details) {
        details = details || {};
        const hash = details.hash || await digest(blob);
        const db = await open();
        // A unique hash index makes deduplication atomic across concurrent tabs.
        const tx = db.transaction('assets', 'readwrite');
        const store = tx.objectStore('assets');
        const existing = await requestResult(store.index('hash').get(hash));
        if (existing) { await transactionDone(tx); return Object.assign({}, existing, { reused: true }); }
        const asset = {
          id: String(details.id || ('asset_' + hash)), blob, hash,
          mime: details.mime || blob.type || 'application/octet-stream',
          size: Number.isFinite(blob.size) ? blob.size : 0,
          source: ['studio', 'import', 'call', 'export'].includes(details.source) ? details.source : 'import',
          created: Number.isFinite(details.created) ? details.created : Date.now(),
          name: details.name || '',
        };
        store.add(asset);
        await transactionDone(tx);
        return Object.assign({}, asset, { reused: false });
      },
      async getAsset(id) {
        const db = await open();
        return requestResult(db.transaction('assets', 'readonly').objectStore('assets').get(id));
      },
      async getAssetByHash(hash) {
        const db = await open();
        return requestResult(db.transaction('assets', 'readonly').objectStore('assets').index('hash').get(hash));
      },
      async saveProject(project) {
        const normalized = normalizeProject(project);
        normalized.updated = Date.now();
        const db = await open();
        const tx = db.transaction('projects', 'readwrite');
        tx.objectStore('projects').put(normalized);
        await transactionDone(tx);
        return normalized;
      },
      async getProject(id) {
        const db = await open();
        const project = await requestResult(db.transaction('projects', 'readonly').objectStore('projects').get(id));
        return project ? normalizeProject(project) : null;
      },
      async listProjects() {
        const db = await open();
        const projects = await requestResult(db.transaction('projects', 'readonly').objectStore('projects').getAll());
        return (projects || []).sort((a, b) => b.updated - a.updated).map((p) => normalizeProject(p));
      },
      async deleteProject(id) {
        const db = await open();
        const tx = db.transaction('projects', 'readwrite');
        tx.objectStore('projects').delete(id);
        await transactionDone(tx);
      },
      async requestPersistentStorage() {
        if (!root.navigator || !root.navigator.storage || !root.navigator.storage.persist) return false;
        try { return await root.navigator.storage.persist(); } catch (_) { return false; }
      },
      async estimateStorage() {
        if (!root.navigator || !root.navigator.storage || !root.navigator.storage.estimate) return null;
        try { return await root.navigator.storage.estimate(); } catch (_) { return null; }
      },
    };
  }

  const api = { DB_NAME, normalizeProject, createStore };
  root.EdProjectV3 = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
