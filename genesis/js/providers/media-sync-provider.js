/* Step 4.17: talks to the private 'editor-media' bucket (supabase/migrations/20261224_editor_media.sql). Uses the shared supabase-js client. */
(function (root) {
  'use strict';
  const B = 'editor-media', PAGE = 500;

  class MediaSyncProvider {
    constructor(client) { this.c = client; }
    async _uid() {
      const { data, error } = await this.c.auth.getSession();
      if (error || !data || !data.session) throw new Error('Sign in to back up media.');
      return data.session.user.id;
    }
    async list() {
      const uid = await this._uid(), out = [];
      for (let offset = 0; ; offset += PAGE) {
        const { data, error } = await this.c.storage.from(B).list(uid, { limit: PAGE, offset, sortBy: { column: 'name', order: 'asc' } });
        if (error) throw new Error(error.message);
        (data || []).forEach((o) => out.push({ id: o.name, size: (o.metadata && o.metadata.size) || 0, created: Date.parse(o.created_at) || 0 }));
        if (!data || data.length < PAGE) return out;
      }
    }
    async upload(id, blob) {
      const uid = await this._uid();
      const { error } = await this.c.storage.from(B).upload(uid + '/' + id, blob, { upsert: false, contentType: blob.type || 'application/octet-stream' });
      if (!error || /exists|duplicate/i.test(error.message)) return;
      throw new Error(/row-level security/i.test(error.message) ? 'Your cloud media space is full (500 MB).' : error.message);
    }
    async download(id) {
      const uid = await this._uid();
      const { data, error } = await this.c.storage.from(B).download(uid + '/' + id);
      if (error) throw new Error(error.message);
      return data;
    }
    async remove(ids) {
      const uid = await this._uid();
      for (let i = 0; i < ids.length; i += 100) {
        const { error } = await this.c.storage.from(B).remove(ids.slice(i, i + 100).map((id) => uid + '/' + id));
        if (error) throw new Error(error.message);
      }
    }
  }

  root.MediaSyncProvider = MediaSyncProvider;
  if (typeof module !== 'undefined') module.exports = MediaSyncProvider;
})(typeof window !== 'undefined' ? window : globalThis);
