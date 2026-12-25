/* Recordings stay visible on a weak network: retry quietly, and keep the last good list for this account on the device.
   Also: give each new take its own cover straight from the file we already hold, so no later download is needed. */
(function (root) {
  'use strict';
  const st = root.VS && root.VS.storage; if (!st) return;
  const list = st.listRecordings, save = st.saveRecording, wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function key() {
    if (st.mode !== 'supabase' || !root.__gsSb) return '';
    try { const r = await root.__gsSb.auth.getSession(); const u = r.data.session && r.data.session.user.id; return u ? 'genesis.takes.' + u : ''; } catch (_) { return ''; }
  }
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || null; } catch (_) { return null; } };
  st.listRecordings = async function () {
    const k = await key(); let error;
    for (const pause of [0, 600, 1800]) {
      if (pause) await wait(pause);
      try {
        const rows = await list.apply(st);
        if (k) { try { localStorage.setItem(k, JSON.stringify(rows.slice(0, 40).map((r) => ({ id: r.id, createdAt: r.createdAt, blob: null, meta: r.meta })))); } catch (_) { /* device storage full */ } }
        return rows;
      } catch (e) { error = e; }
    }
    const kept = k && read(k); if (kept) return kept;
    throw error;
  };
  st.saveRecording = async function (blob, meta) {
    const id = await save.call(st, blob, meta);
    if (root.GenesisCover) root.GenesisCover.best(blob).then((thumb) => thumb && st.updateRecordingMeta(id, { thumb })).catch(() => {});
    return id;
  };
})(window);
