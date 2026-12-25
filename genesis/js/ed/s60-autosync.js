/* Automatic backup: a signed-in person's projects (and media) go to their account without pressing Sync.
   Runs on open, on coming online, on leaving the page and every 30 seconds. An unchanged project is not sent again.
   A device that already backs up to one account never sends its projects to a different one. */
(function (root) {
  'use strict';
  const OWNER = 'gs_sync_owner', EVERY = 30000;
  let busy = false;
  async function run() {
    const U = root.EdUI, Sync = root.EdSyncUI, Store = root.EdStore;
    if (busy || !U || !Sync || !Store || navigator.onLine === false) return null;
    busy = true;
    try {
      const c = Sync.client(); if (!c) return null;
      const r = await c.auth.getSession();
      const uid = r && r.data && r.data.session && r.data.session.user.id; if (!uid) return null;
      const owner = localStorage.getItem(OWNER);
      if (owner && owner !== uid) return null;
      if (!owner) localStorage.setItem(OWNER, uid);
      const S = U.S;
      return await Sync.sync({ Store, M: U.M, skip: (id) => !!(S && S.p && S.p.id === id) });
    } catch (e) { console.warn('Automatic backup failed, will retry', e); return null; } finally { busy = false; }
  }
  root.EdAutoSync = { run };
  if (!root.document) return;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  setTimeout(run, 3000);
  setInterval(run, EVERY);
  root.addEventListener('online', run);
  root.document.addEventListener('visibilitychange', run);
})(typeof window !== 'undefined' ? window : globalThis);
