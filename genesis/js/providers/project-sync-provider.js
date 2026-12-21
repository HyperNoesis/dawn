/* Step 4.1 F024: talks to the editor_projects table (supabase/migrations/20261221_project_sync.sql).
   `client` is the one shared supabase-js client (window.__gsSb), so the session token is never refreshed by two clients at once.
   Saves are guarded by the revision number: an update only succeeds if the row still has the revision this device last saw.
   Returns { conflict: true } instead of throwing for that case. Not tested against the live database (see tools/unit/s60-sync.test.js: fake client). */
(function (root) {
  'use strict';
  const T = 'editor_projects';

  class ProjectSyncProvider {
    constructor(client, device) { this.c = client; this.device = device || 'this device'; }

    async _uid() {
      const { data, error } = await this.c.auth.getSession();
      if (error) throw new Error('Could not verify your cloud session: ' + error.message);
      if (!data || !data.session) throw new Error('Sign in to sync projects.');
      return data.session.user.id;
    }

    /* [{ id, name, rev, deleted, updated, size }] without the project files */
    async list() {
      const uid = await this._uid();
      const { data, error } = await this.c.from(T).select('project_id,name,rev,deleted,updated_at,size').eq('user_id', uid);
      if (error) throw new Error(error.message);
      return (data || []).map((r) => ({ id: r.project_id, name: r.name, rev: r.rev, deleted: !!r.deleted, updated: Date.parse(r.updated_at) || 0, size: r.size }));
    }

    /* { id, name, rev, deleted, doc } or null */
    async pull(id) {
      const uid = await this._uid();
      const { data, error } = await this.c.from(T).select('project_id,name,rev,deleted,doc').eq('user_id', uid).eq('project_id', id).maybeSingle();
      if (error) throw new Error(error.message);
      return data ? { id: data.project_id, name: data.name, rev: data.rev, deleted: !!data.deleted, doc: data.doc } : null;
    }

    /* expectedRev 0 means "create". Returns { rev } on success or { conflict: true }. */
    async push(id, name, doc, size, expectedRev) {
      const uid = await this._uid();
      const now = new Date().toISOString();
      if (!expectedRev) {
        const { data, error } = await this.c.from(T).insert({ user_id: uid, project_id: id, name: name || '', rev: 1, doc, size, deleted: false, device: this.device, updated_at: now }).select('rev');
        if (error) { if (error.code === '23505') return { conflict: true }; throw new Error(error.message); }
        return { rev: data && data[0] ? data[0].rev : 1 };
      }
      const next = expectedRev + 1;
      const { data, error } = await this.c.from(T).update({ name: name || '', rev: next, doc, size, deleted: false, device: this.device, updated_at: now })
        .eq('user_id', uid).eq('project_id', id).eq('rev', expectedRev).select('rev');
      if (error) throw new Error(error.message);
      return data && data.length ? { rev: next } : { conflict: true };
    }

    /* Soft delete so other devices find out. Only if nobody changed it since expectedRev. */
    async remove(id, expectedRev) {
      const uid = await this._uid();
      const next = expectedRev + 1;
      const { data, error } = await this.c.from(T).update({ deleted: true, doc: null, size: 0, rev: next, device: this.device, updated_at: new Date().toISOString() })
        .eq('user_id', uid).eq('project_id', id).eq('rev', expectedRev).select('rev');
      if (error) throw new Error(error.message);
      return data && data.length ? { rev: next } : { conflict: true };
    }
  }

  root.ProjectSyncProvider = ProjectSyncProvider;
  if (typeof module !== 'undefined') module.exports = ProjectSyncProvider;
})(typeof window !== 'undefined' ? window : globalThis);
