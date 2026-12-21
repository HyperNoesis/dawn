/* Step 4.1 F024: cloud project sync, decision logic (pure, Node-tested). Engine: s60-sync.js. Provider: js/providers/project-sync-provider.js.
   Rule that matters: a project is never overwritten silently. If both this device and the cloud changed since the last sync,
   the result is a conflict and BOTH versions are kept. */
(function (root) {
  'use strict';
  const MAX_BYTES = 5 * 1024 * 1024;      /* same as the database check */

  /* Stable text for hashing: object keys sorted, Blobs/Files/functions dropped (media is not synced in this step). */
  function canon(v) {
    if (v == null || typeof v === 'function') return 'null';
    if (typeof Blob !== 'undefined' && v instanceof Blob) return 'null';
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (typeof v === 'object') return '{' + Object.keys(v).sort().filter((k) => typeof v[k] !== 'function' && !(typeof Blob !== 'undefined' && v[k] instanceof Blob) && v[k] !== undefined).map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    return JSON.stringify(v);
  }
  function hash(doc) {                     /* FNV-1a, 32 bit: enough to see "did it change", not for security */
    const s = canon(doc); let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, '0');
  }
  /* Project file to send. Fails with a plain reason instead of sending something too big. */
  function prepare(project) {
    if (!project || !project.id) return { error: 'This project has no id.' };
    const text = canon(project);
    const size = new TextEncoder().encode(text).length;
    if (size > MAX_BYTES) return { error: 'This project file is ' + (size / 1048576).toFixed(1) + ' MB. The limit is 5 MB.' };
    return { doc: JSON.parse(text), size, hash: hash(project) };
  }

  /* What to do for one project.
     local  : { exists, dirty, syncRev, tomb }   exists=false with tomb=true means "deleted on this device"
     remote : null | { rev, deleted }
     returns one of: noop | upload | download | conflict | remove-remote | remove-local | forget */
  function decide(local, remote) {
    const L = local || {}, R = remote || null, base = L.syncRev || 0;
    if (L.tomb && !L.exists) {                              /* deleted on this device */
      if (!R || R.deleted) return 'forget';
      return R.rev === base ? 'remove-remote' : 'download';  /* changed elsewhere after we last synced: bring it back, never delete someone's newer work */
    }
    if (!R) return 'upload';                                /* never synced, or the cloud row is gone: put ours up */
    if (R.deleted) return L.dirty ? 'conflict' : 'remove-local';
    if (!L.exists) return 'download';
    if (R.rev === base) return L.dirty ? 'upload' : 'noop';
    if (R.rev > base) return L.dirty ? 'conflict' : 'download';
    return 'conflict';                                      /* cloud is older than what we last saw: something was restored; do not guess */
  }

  /* Plan for everything. locals: [{id, exists, dirty, syncRev, tomb}], remotes: [{id, rev, deleted}] */
  function plan(locals, remotes) {
    const R = {}; (remotes || []).forEach((r) => { R[r.id] = r; });
    const seen = {}, out = [];
    (locals || []).forEach((l) => { seen[l.id] = 1; out.push({ id: l.id, action: decide(l, R[l.id]) }); });
    (remotes || []).forEach((r) => { if (!seen[r.id]) out.push({ id: r.id, action: r.deleted ? 'noop' : 'download' }); });
    return out;
  }

  /* The copy that keeps this device's version when there is a conflict. It is a new project, never synced yet. */
  function conflictCopy(project, newId, when) {
    const c = JSON.parse(canon(project));
    c.id = newId; c.name = (project.name || 'Untitled') + ' (conflict copy)'; c.updated = when || Date.now();
    return c;
  }

  root.EdSyncLogic = { MAX_BYTES, canon, hash, prepare, decide, plan, conflictCopy };
  if (typeof module !== 'undefined') module.exports = root.EdSyncLogic;
})(typeof window !== 'undefined' ? window : globalThis);
