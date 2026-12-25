/**
 * StorageProvider — interface contract, both implementations return
 * Promises so the app works identically whether recordings live on this
 * device only or synced to the cloud:
 *
 *   async saveRecording(blob, meta) -> id
 *   async listRecordings() -> [{ id, meta, createdAt, blob? }]  (blob omitted
 *     from list results for the cloud provider — fetched lazily by
 *     getRecording() so the list itself stays fast even with many/large
 *     recordings)
 *   async getRecording(id) -> { id, blob, meta, createdAt } | null
 *   async updateRecordingMeta(id, patch) -> updated record | null
 *   async duplicateRecording(id) -> new id
 *   async deleteRecording(id) -> void
 *
 * Drafts (crash-safe in-progress-recording autosave) are NOT part of this
 * interface — they're an inherently per-device safety net (recovering from
 * a crashed tab before a recording even finished), not something worth
 * syncing, so js/storage.js always routes those straight to IndexedDB
 * regardless of which provider is active here.
 */

class LocalStorageProvider {
  constructor(db) {
    this._db = db; // shared IndexedDB handle opener from js/storage.js
  }

  async saveRecording(blob, meta) {
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('recordings', 'readwrite');
      const record = { id: `rec_${Date.now()}`, blob, meta, createdAt: Date.now() };
      tx.objectStore('recordings').put(record);
      tx.oncomplete = () => resolve(record.id);
      tx.onerror = () => reject(tx.error);
    });
  }

  async getRecording(id) {
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('recordings', 'readonly');
      const req = tx.objectStore('recordings').get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async updateRecordingMeta(id, patch) {
    const existing = await this.getRecording(id);
    if (!existing) return null;
    existing.meta = { ...existing.meta, ...patch };
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('recordings', 'readwrite');
      tx.objectStore('recordings').put(existing);
      tx.oncomplete = () => resolve(existing);
      tx.onerror = () => reject(tx.error);
    });
  }

  async duplicateRecording(id) {
    const existing = await this.getRecording(id);
    if (!existing) throw new Error('Recording not found');
    const db = await this._db();
    const copy = {
      id: `rec_${Date.now()}`,
      blob: existing.blob,
      meta: { ...existing.meta, title: (existing.meta.title || existing.meta.environment || 'Recording') + ' copy' },
      createdAt: Date.now(),
    };
    return new Promise((resolve, reject) => {
      const tx = db.transaction('recordings', 'readwrite');
      tx.objectStore('recordings').put(copy);
      tx.oncomplete = () => resolve(copy.id);
      tx.onerror = () => reject(tx.error);
    });
  }

  async listRecordings() {
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('recordings', 'readonly');
      const req = tx.objectStore('recordings').getAll();
      req.onsuccess = () => resolve(req.result.sort((a, b) => b.createdAt - a.createdAt));
      req.onerror = () => reject(req.error);
    });
  }

  async deleteRecording(id) {
    const db = await this._db();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('recordings', 'readwrite');
      tx.objectStore('recordings').delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }
}

/**
 * On-device recordings kept as assets in the one Genesis store (source 'studio'), so the Editor, Library and Mix read the
 * same file by id. Older takes are copied in once by the store's migration; the old database is left as it was.
 */
class StoreStorageProvider {
  constructor(load) { this._load = load; }            // load() -> Promise<GenesisStore instance>
  _out(a) { return a && a.source === 'studio' ? { id: a.id, blob: a.blob, meta: a.meta || {}, createdAt: a.created } : null; }
  async _write(id, blob, meta, created) {
    const s = await this._load();
    await s._put({ id, blob, mime: blob.type || '', size: blob.size || 0, hash: null, source: 'studio', created, meta: meta || {} });
    return id;
  }
  async saveRecording(blob, meta) { const t = Date.now(); return this._write(`rec_${t}_${Math.random().toString(36).slice(2, 6)}`, blob, meta, t); }
  async getRecording(id) { const s = await this._load(); return this._out(await s.getAsset(id)); }
  async listRecordings() {
    const s = await this._load();
    return (await s.listAssets()).filter((a) => a.source === 'studio' && !(a.meta && a.meta.removed)).map((a) => this._out(a)).sort((a, b) => b.createdAt - a.createdAt);
  }
  async updateRecordingMeta(id, patch) {
    const r = await this.getRecording(id); if (!r) return null;
    r.meta = { ...r.meta, ...patch }; await this._write(id, r.blob, r.meta, r.createdAt); return r;
  }
  async duplicateRecording(id) {
    const r = await this.getRecording(id); if (!r) throw new Error('Recording not found');
    return this.saveRecording(r.blob, { ...r.meta, title: (r.meta.title || r.meta.environment || 'Recording') + ' copy' });
  }
  async deleteRecording(id) {
    const s = await this._load(), a = await s.getAsset(id); if (!a) return;
    const used = await window.GenesisStore.usedAssetIds(s);
    if (used.has(id)) await s._put({ ...a, meta: { ...(a.meta || {}), removed: true } });   // a project still uses it: hide, keep the file
    else await s.deleteAsset(id);
  }
}

/**
 * Real, cross-device recording sync via Supabase Storage (blob) + Postgres
 * (metadata). Requires the Supabase JS CDN script and a filled-in
 * js/config.js (see docs/DEPLOY.md) — same switch that enables
 * SupabaseAuthProvider.
 */
class SupabaseStorageProvider {
  constructor(url, anonKey) {
    if (typeof window.supabase === 'undefined') {
      throw new Error('Supabase JS client not loaded — check the script tag in <head>.');
    }
    this.client = window.__gsSb || (window.__gsSb = window.supabase.createClient(url, anonKey));   // ONE client per page: two clients refresh the same session token and race, which signs people out
  }

  async _userId() {
    const { data: { session }, error } = await this.client.auth.getSession();
    if (error) throw new Error('Could not verify your cloud session: ' + error.message);
    if (!session) throw new Error('You must be signed in to save recordings to the cloud.');
    return session.user.id;
  }

  _recordingPath(userId, id, mime) {
    const type = String(mime || '').toLowerCase();
    const extension = type.includes('mp4') || type.includes('quicktime') ? 'mp4' : 'webm';
    return userId + '/' + id + '.' + extension;
  }

  async saveRecording(blob, meta) {
    const userId = await this._userId();
    const id = crypto.randomUUID();
    const path = this._recordingPath(userId, id, blob && blob.type);
    const { error: upErr } = await this.client.storage.from('recordings').upload(path, blob, {
      contentType: blob.type || 'video/webm',
    });
    if (upErr) throw new Error('Upload failed: ' + upErr.message);
    const { error: dbErr } = await this.client.from('recordings').insert({
      id, user_id: userId, storage_path: path,
      title: meta.title || null, environment: meta.environment || null, quality: meta.quality || null,
      meta,
    });
    if (dbErr) {
      // Don't leave an orphaned blob if the metadata row failed.
      await this.client.storage.from('recordings').remove([path]).catch(() => {});
      throw new Error('Save failed: ' + dbErr.message);
    }
    return id;
  }

  _rowToRecord(row, blob) {
    return { id: row.id, blob: blob || null, meta: { ...row.meta, title: row.title, environment: row.environment, quality: row.quality }, createdAt: new Date(row.created_at).getTime() };
  }

  async getRecording(id) {
    const { data: row, error } = await this.client.from('recordings').select('*').eq('id', id).single();
    if (error || !row) return null;
    const { data: signed, error: urlErr } = await this.client.storage.from('recordings').createSignedUrl(row.storage_path, 3600);
    if (urlErr) throw new Error('Could not access recording file: ' + urlErr.message);
    const res = await fetch(signed.signedUrl);
    if (!res.ok) throw new Error('Could not download recording (HTTP ' + res.status + ').');
    const blob = await res.blob();
    return this._rowToRecord(row, blob);
  }

  async getRecordingUrl(id) {
    const { data: row } = await this.client.from('recordings').select('storage_path').eq('id', id).single();
    if (!row) return '';
    const { data } = await this.client.storage.from('recordings').createSignedUrl(row.storage_path, 600);
    return (data && data.signedUrl) || '';
  }

  async updateRecordingMeta(id, patch) {
    const { data: row, error } = await this.client.from('recordings').select('*').eq('id', id).single();
    if (error || !row) return null;
    const mergedMeta = { ...row.meta, ...patch };
    const { data: updated, error: updErr } = await this.client.from('recordings')
      .update({ meta: mergedMeta, title: patch.title !== undefined ? patch.title : row.title })
      .eq('id', id).select().single();
    if (updErr) throw new Error(updErr.message);
    return this._rowToRecord(updated);
  }

  async duplicateRecording(id) {
    const userId = await this._userId();
    const { data: row, error } = await this.client.from('recordings').select('*').eq('id', id).single();
    if (error || !row) throw new Error('Recording not found');
    const newId = crypto.randomUUID();
    const extension = String(row.storage_path || '').split('.').pop().toLowerCase();
    const safeExtension = extension === 'mp4' ? 'mp4' : 'webm';
    const newPath = userId + '/' + newId + '.' + safeExtension;
    const { error: copyErr } = await this.client.storage.from('recordings').copy(row.storage_path, newPath);
    if (copyErr) throw new Error('Duplicate failed: ' + copyErr.message);
    const newTitle = (row.title || row.environment || 'Recording') + ' copy';
    const { error: dbErr } = await this.client.from('recordings').insert({
      id: newId, user_id: userId, storage_path: newPath,
      title: newTitle, environment: row.environment, quality: row.quality,
      meta: { ...row.meta, title: newTitle },
    });
    if (dbErr) {
      const cleanup = await this.client.storage.from('recordings').remove([newPath]);
      if (cleanup && cleanup.error) {
        throw new Error('Duplicate metadata failed (' + dbErr.message + ') and temporary file cleanup failed (' + cleanup.error.message + ').');
      }
      throw new Error('Duplicate metadata failed: ' + dbErr.message);
    }
    return newId;
  }

  async listRecordings() {
    const userId = await this._userId();
    const { data: rows, error } = await this.client.from('recordings').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    return rows.map((row) => this._rowToRecord(row, null));
  }

  async deleteRecording(id) {
    const { data: row, error: readError } = await this.client.from('recordings').select('storage_path').eq('id', id).single();
    if (readError) throw new Error('Could not locate recording: ' + readError.message);
    if (!row || !row.storage_path) throw new Error('Recording file reference is missing; nothing was deleted.');
    const { error: storageError } = await this.client.storage.from('recordings').remove([row.storage_path]);
    if (storageError) {
      // Keep the metadata row when blob deletion fails so the user can retry.
      throw new Error('Could not delete recording file: ' + storageError.message);
    }
    const { error } = await this.client.from('recordings').delete().eq('id', id);
    if (error) throw new Error('File deleted, but recording metadata could not be removed: ' + error.message);
  }
}

window.VS = window.VS || {};
window.VS.LocalStorageProvider = LocalStorageProvider;
window.VS.StoreStorageProvider = StoreStorageProvider;
window.VS.SupabaseStorageProvider = SupabaseStorageProvider;
