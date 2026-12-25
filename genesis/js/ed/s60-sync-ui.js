/* Step 4.1 F024: the "Sync" row on the project list. A button, not automatic: the person decides when projects go to the cloud.
   Needs the shared Supabase client (window.__gsSb) and a signed-in account. Media files are backed up only when the person ticks the box (s60-media.js). */
(function (root) {
  'use strict';
  const KEY = 'gs_sync_v1';
  const load = () => { try { const j = JSON.parse(localStorage.getItem(KEY) || '{}'); return { p: j.p || {}, t: j.t || {}, last: j.last || 0 }; } catch (_) { return { p: {}, t: {}, last: 0 }; } };
  const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) { /* private window: sync still works for this visit */ } };

  /* The same project state the engine asks for, kept in localStorage per device. */
  function makeState() {
    let s = load();
    const w = () => save(s);
    return {
      get: (id) => s.p[id] || null,
      set: (id, v) => { s.p[id] = { syncRev: v.syncRev, syncHash: v.syncHash }; w(); },
      clear: (id) => { delete s.p[id]; w(); },
      tombs: () => Object.keys(s.t).map((id) => ({ id, syncRev: s.t[id] })),
      addTomb: (id, rev) => { s.t[id] = rev; w(); },
      dropTomb: (id) => { delete s.t[id]; w(); },
      stamp: () => { s.last = Date.now(); w(); },
      last: () => s.last,
    };
  }

  /* Called when a project is deleted here: if it was ever synced, remember it so the delete reaches the cloud. */
  function noteDelete(id) { const st = makeState(), v = st.get(id); if (v && v.syncRev) { st.addTomb(id, v.syncRev); st.clear(id); } }

  function client() {
    if (root.__gsSb) return root.__gsSb;
    const c = root.VS && root.VS.config;
    if (root.supabase && c && c.supabaseUrl && c.supabaseAnonKey) return (root.__gsSb = root.supabase.createClient(c.supabaseUrl, c.supabaseAnonKey));
    return null;
  }

  const MKEY = 'gs_sync_media';
  const wantsMedia = () => { try { return localStorage.getItem(MKEY) !== '0'; } catch (_) { return false; } };
  let lastMsg = '';   /* shown again after the list redraws, so the result is not lost */
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  function summary(rep) {
    const bits = [];
    if (rep.uploaded.length) bits.push(plural(rep.uploaded.length, 'project') + ' sent');
    if (rep.downloaded.length) bits.push(plural(rep.downloaded.length, 'project') + ' received');
    if (rep.conflicts.length) bits.push(plural(rep.conflicts.length, 'copy') + ' kept because both sides changed');
    if (rep.removedHere.length) bits.push(plural(rep.removedHere.length, 'project') + ' removed here (deleted elsewhere)');
    if (rep.removedCloud.length) bits.push(plural(rep.removedCloud.length, 'project') + ' removed from the cloud');
    if (rep.errors.length) bits.push(plural(rep.errors.length, 'project') + ' not synced: ' + rep.errors[0].error);
    const m = rep.media;
    if (m) {
      if (m.sent) bits.push(plural(m.sent, 'media file') + ' backed up');
      if (m.received) bits.push(plural(m.received, 'media file') + ' restored');
      if (m.missing) bits.push(plural(m.missing, 'media file') + ' not on this device or in the cloud');
      if (m.errors.length) bits.push(plural(m.errors.length, 'media file') + ' failed: ' + m.errors[0].error);
    }
    return bits.length ? bits.join('. ') + '.' : 'Everything is up to date.';
  }

  async function sync(ctx) {
    const c = client(); if (!c) throw new Error('Cloud sync is not set up on this site.');
    const { Store, M } = ctx;
    const cache = new Map();
    const deps = {
      local: {
        list: async () => { cache.clear(); const l = await Store.listProjects(); l.forEach((p) => cache.set(p.id, p)); return l.map((p) => ({ id: p.id, name: p.name, updated: p.updated })); },
        get: async (id) => cache.get(id) || null,
        put: async (p) => { await Store.putProject(p); },
        del: async (id) => { await Store.delProject(id); try { await Store.delVersionsOf(id); } catch (_) { /* best effort */ } },
      },
      state: makeState(),
      provider: new root.ProjectSyncProvider(c, (navigator.userAgent.match(/Android|iPhone|iPad|Windows|Mac|Linux/) || ['this device'])[0]),
      newId: () => M.uid('p'),
    };
    const rep = await root.EdSync.run(deps, { skip: ctx.skip });
    if (wantsMedia() && root.MediaSyncProvider) {
      const projects = await Store.listProjects();   /* saved versions reuse the project's assets */
      rep.media = await root.EdMediaSync.run({
        projects, get: Store.getMedia, put: Store.putMedia, provider: new root.MediaSyncProvider(c),
        clean: !rep.errors.length, onStep: ctx.onStep,
      });
    }
    if (!rep.errors.length && !(rep.media && rep.media.errors.length)) deps.state.stamp();
    return rep;
  }

  /* Adds the row at the top of the project list. Shows one of: not set up, sign in, Sync. */
  async function mount(ctx, body) {
    if (!body || !root.ProjectSyncProvider) return;
    const { h } = ctx, old = body.querySelector('[data-ctl="sync-row"]'); if (old) old.remove();
    const c = client(); if (!c) return;
    const status = h('small', { class: 'mut', 'data-ctl': 'sync-status', role: 'status' }), btn = h('button', { class: 'btn sm', 'data-act': 'sync-now' }, 'Sync');
    const row = h('div', { class: 'mbtns', 'data-ctl': 'sync-row', style: 'align-items:center;gap:10px;margin-bottom:8px' }, btn, status);
    const box = h('input', { type: 'checkbox', 'data-ctl': 'sync-media' });
    box.checked = wantsMedia();
    box.onchange = () => { try { localStorage.setItem(MKEY, box.checked ? '1' : '0'); } catch (_) { /* private window */ } };
    row.append(h('label', { class: 'mut', style: 'display:flex;align-items:center;gap:6px;min-height:44px' }, box, 'Back up media (uses data)'));
    row.style.flexWrap = 'wrap';
    body.prepend(row);
    let signedIn = false;
    try { const r = await c.auth.getSession(); signedIn = !!(r && r.data && r.data.session); } catch (_) { /* offline */ }
    const last = makeState().last();
    const idle = () => { status.textContent = signedIn && lastMsg ? lastMsg : signedIn ? (last ? 'Last synced ' + new Date(last).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Not synced yet.') : 'Sign in to keep your projects on every device.'; btn.textContent = signedIn ? 'Sync' : 'Sign in'; };
    idle();
    btn.onclick = async () => {
      if (!signedIn) { location.href = 'auth.html'; return; }
      if (btn.disabled) return;
      btn.disabled = true; status.textContent = 'Syncing…';
      try {
        const rep = await sync(Object.assign({}, ctx, { onStep: (n, t) => { status.textContent = 'Media ' + n + ' of ' + t + '…'; } })); lastMsg = summary(rep); status.textContent = lastMsg; ctx.toast(lastMsg);
        if ((rep.media && rep.media.received) || rep.downloaded.length || rep.conflicts.length || rep.removedHere.length) ctx.refresh();
      } catch (e) { status.textContent = 'Could not sync: ' + (e && e.message || e); }
      btn.disabled = false;
    };
  }

  root.EdSyncUI = { mount, noteDelete, summary, makeState, sync, client };
})(typeof window !== 'undefined' ? window : globalThis);
