/* Step 4.17 F610/F611: media backup for synced projects. Opt-in. Runs after project sync (s60-sync.js).
   Files are stored once per account as <user>/<assetId>. Nothing is ever overwritten.
   A cloud file is removed only after an error-free sync, when no project here uses it and it is over a day old
   (the age gap protects a file another device is uploading right now). */
(function (root) {
  'use strict';
  const MAX_FILE = 50 * 1024 * 1024;       /* same as the bucket limit */
  const GRACE = 24 * 3600 * 1000;
  const okId = (id) => /^[A-Za-z0-9_-]{1,80}$/.test(id);

  /* used: Set of asset ids the projects need. have: Set of ids on this device. remote: [{id, size, created}] */
  function plan(used, have, remote, now, clean) {
    const R = new Set(remote.map((r) => r.id)), out = { upload: [], download: [], remove: [], missing: [] };
    used.forEach((id) => {
      if (have.has(id)) { if (!R.has(id)) out.upload.push(id); }
      else if (R.has(id)) out.download.push(id);
      else out.missing.push(id);
    });
    if (clean) remote.forEach((r) => { if (!used.has(r.id) && r.created && now - r.created > GRACE) out.remove.push(r.id); });
    return out;
  }

  /* deps: { projects: [project], get(id) -> {blob}|undefined, put(id, blob, meta), provider, clean, onStep(n, total), now() } */
  async function run(deps) {
    const rep = { sent: 0, received: 0, removed: 0, missing: 0, errors: [] };
    const used = new Set(), names = {}, have = new Set();
    deps.projects.forEach((p) => Object.keys((p && p.assets) || {}).forEach((id) => { used.add(id); names[id] = names[id] || (p.assets[id] || {}).name; }));
    for (const id of used) { const r = await deps.get(id); if (r && r.blob) have.add(id); }
    const s = plan(used, have, await deps.provider.list(), deps.now ? deps.now() : Date.now(), deps.clean);
    rep.missing = s.missing.length;
    const total = s.upload.length + s.download.length; let n = 0;
    const each = async (ids, fn) => {
      for (const id of ids) {
        if (deps.onStep) deps.onStep(++n, total);
        try { if (!okId(id)) throw new Error('A file has an id the cloud cannot store.'); await fn(id); }
        catch (e) { rep.errors.push({ id, error: String((e && e.message) || e) }); }
      }
    };
    await each(s.upload, async (id) => {
      const { blob } = await deps.get(id);
      if (blob.size > MAX_FILE) throw new Error((names[id] || 'A file') + ' is over 50 MB and stays on this device.');
      await deps.provider.upload(id, blob); rep.sent++;
    });
    await each(s.download, async (id) => { await deps.put(id, await deps.provider.download(id), { name: names[id] || '' }); rep.received++; });
    if (s.remove.length) {
      try { await deps.provider.remove(s.remove); rep.removed = s.remove.length; }
      catch (e) { rep.errors.push({ id: '', error: String((e && e.message) || e) }); }
    }
    return rep;
  }

  root.EdMediaSync = { MAX_FILE, plan, run };
  if (typeof module !== 'undefined') module.exports = root.EdMediaSync;
})(typeof window !== 'undefined' ? window : globalThis);
