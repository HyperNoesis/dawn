/* Step 4.1 F024: sync engine. No UI yet (see PROGRESS.md): call EdSync.run(deps) from a "Sync now" button.
   deps.local    : { list() -> [{id,name,updated}], get(id) -> project|null, put(project), del(id) }       (GenesisStore)
   deps.state    : { get(id) -> {syncRev, syncHash}|null, set(id, s), clear(id), tombs() -> [{id, syncRev}], addTomb(id, rev), dropTomb(id) }
   deps.provider : ProjectSyncProvider
   deps.newId()  : id for a conflict copy
   Never deletes or overwrites anything on either side without the rules in s60-sync-logic.js. Every project is handled alone, so one failure does not stop the rest. */
(function (root) {
  'use strict';
  const L = root.EdSyncLogic || (typeof require !== 'undefined' ? require('./s60-sync-logic.js') : null);

  async function run(deps, opts) {
    const rep = { uploaded: [], downloaded: [], conflicts: [], removedHere: [], removedCloud: [], errors: [], unchanged: 0 };
    const { local, state, provider } = deps;
    const remotes = await provider.list();
    const metas = await local.list();
    const tombs = state.tombs();
    const locals = [];
    for (const m of metas) {
      const p = await local.get(m.id);
      if (!p) continue;
      const st = state.get(m.id) || {};
      const pr = L.prepare(p);
      locals.push({ id: m.id, exists: true, dirty: pr.error ? true : pr.hash !== st.syncHash, syncRev: st.syncRev || 0, tomb: false, _p: p, _pr: pr });
    }
    const have = {}; locals.forEach((l) => { have[l.id] = 1; });
    tombs.forEach((t) => { if (!have[t.id]) locals.push({ id: t.id, exists: false, dirty: false, syncRev: t.syncRev || 0, tomb: true }); });

    const steps = L.plan(locals, remotes);
    const byId = {}; locals.forEach((l) => { byId[l.id] = l; });
    for (const s of steps) {
      const l = byId[s.id];
      const held = !!(opts && opts.skip && opts.skip(s.id));   /* open in the editor: send it, never replace it */
      try {
        if (held && s.action !== 'upload' && s.action !== 'noop') continue;
        if (s.action === 'noop') { rep.unchanged++; continue; }
        if (s.action === 'forget') { state.dropTomb(s.id); state.clear(s.id); continue; }
        if (s.action === 'upload') {
          if (l._pr.error) { rep.errors.push({ id: s.id, error: l._pr.error }); continue; }
          const r = await provider.push(s.id, l._p.name, l._pr.doc, l._pr.size, l.syncRev);
          if (r.conflict) { if (!held) await keepBoth(deps, l, rep); continue; }
          state.set(s.id, { syncRev: r.rev, syncHash: l._pr.hash }); rep.uploaded.push(s.id); continue;
        }
        if (s.action === 'download') {
          const r = await provider.pull(s.id);
          if (!r || r.deleted || !r.doc) { rep.errors.push({ id: s.id, error: 'The cloud copy could not be read.' }); continue; }
          await local.put(Object.assign({}, r.doc, { id: s.id }));
          state.set(s.id, { syncRev: r.rev, syncHash: L.prepare(r.doc).hash }); state.dropTomb(s.id); rep.downloaded.push(s.id); continue;
        }
        if (s.action === 'conflict') { await keepBoth(deps, l, rep); continue; }
        if (s.action === 'remove-remote') {
          const r = await provider.remove(s.id, l.syncRev);
          if (r.conflict) { const re = await provider.pull(s.id); if (re && re.doc) { await local.put(Object.assign({}, re.doc, { id: s.id })); state.set(s.id, { syncRev: re.rev, syncHash: L.prepare(re.doc).hash }); rep.downloaded.push(s.id); } state.dropTomb(s.id); continue; }
          state.dropTomb(s.id); state.clear(s.id); rep.removedCloud.push(s.id); continue;
        }
        if (s.action === 'remove-local') {
          /* Deleted on another device: into Trash here, never wiped. The person decides. */
          if (!l._p.trashedAt) {
            await local.put(Object.assign({}, l._p, { trashedAt: Date.now(), removedElsewhere: true }));
            const remote = remotes.find((r) => r.id === s.id);
            state.set(s.id, { syncRev: remote.rev, syncHash: L.prepare(await local.get(s.id)).hash }); rep.removedHere.push(s.id);
          }
          continue;
        }
      } catch (e) { rep.errors.push({ id: s.id, error: String(e && e.message || e) }); }
    }
    return rep;
  }

  /* Both sides changed: this device's version becomes a new project, the cloud's version replaces the original. */
  async function keepBoth(deps, l, rep) {
    const { local, state, provider } = deps;
    const remote = await provider.pull(l.id);
    const copy = L.conflictCopy(l._p, deps.newId());
    await local.put(copy);                                   /* kept first: nothing is lost if the next step fails */
    if (remote && !remote.deleted && remote.doc) {
      await local.put(Object.assign({}, remote.doc, { id: l.id }));
      state.set(l.id, { syncRev: remote.rev, syncHash: L.prepare(remote.doc).hash });
    } else {
      await local.del(l.id); state.clear(l.id);              /* deleted elsewhere: the copy is all that is left here */
    }
    rep.conflicts.push({ id: l.id, copyId: copy.id });
  }

  root.EdSync = { run };
  if (typeof module !== 'undefined') module.exports = root.EdSync;
})(typeof window !== 'undefined' ? window : globalThis);
