/* B15: one edit, many shapes. The project you edit is the master. Each other ratio is a variant: the master with its own layout
   changes (position, size, rotation, fit, text size) kept per clip. Cuts, trims, order and everything else come from the master,
   so changing a cut once changes every variant. Pure logic; the screen is in s42-ui.js. */
(function (g) {
  'use strict';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const key = (c) => c.vk || c.id;
  const RATIOS = ['9:16', '16:9', '1:1', '4:5', '4:3'];
  const eachClip = (p, fn) => p.tracks.forEach((t) => t.clips.forEach((c) => { fn(c, t); if (c.seq && c.seq.tracks) eachClip(c.seq, fn); }));
  /* A split copies the clip, so the copy keeps the same key and shares the same variant layout. */
  function ensureKeys(p) { eachClip(p, (c) => { if (!c.vk) c.vk = c.id; }); return p; }
  function list(p) { return Object.keys(p.variants || {}).map((r) => ({ ratio: r, overrides: Object.keys(p.variants[r].ov || {}).length })); }
  function add(p, ratio) { if (ratio === p.ratio) return false; p.variants = p.variants || {}; if (!p.variants[ratio]) p.variants[ratio] = { ov: {} }; ensureKeys(p); return true; }
  function remove(p, ratio) { if (p.variants) delete p.variants[ratio]; }
  const LAYOUT = ['x', 'y', 's', 'r'];
  /* patch: { tf: { x, y, s, r }, fit, tsize }. null for a field puts it back to the master's. */
  function setLayout(p, ratio, clipKey, patch) {
    add(p, ratio); const ov = p.variants[ratio].ov, o = ov[clipKey] || (ov[clipKey] = {});
    if (patch.tf) { o.tf = o.tf || {}; LAYOUT.forEach((f) => { if (f in patch.tf) { if (patch.tf[f] == null) delete o.tf[f]; else o.tf[f] = patch.tf[f]; } }); if (!Object.keys(o.tf).length) delete o.tf; }
    ['fit', 'tsize'].forEach((f) => { if (f in patch) { if (patch[f] == null) delete o[f]; else o[f] = patch[f]; } });
    if (!Object.keys(o).length) delete ov[clipKey];
  }
  const layoutOf = (p, ratio, c) => (p.variants && p.variants[ratio] && p.variants[ratio].ov[key(c)]) || null;
  /* What the clip looks like in that ratio: master values with the variant's changes on top. */
  function effective(p, ratio, c) { const o = layoutOf(p, ratio, c) || {}, tf = Object.assign({}, c.tf || {}, o.tf || {}); return { tf, fit: o.fit || c.fit, tsize: o.tsize != null ? o.tsize : (c.text && c.text.size) }; }
  /* The project as that ratio exports it. Never changes p. */
  function variantProject(p, ratio) {
    const q = clone(p); delete q.variants; q.ratio = ratio;
    if (g.EdModel) g.EdModel.reaim(q);
    if (ratio === p.ratio || !p.variants || !p.variants[ratio]) return q;
    eachClip(q, (c) => { const o = layoutOf(p, ratio, c); if (!o) return;
      if (o.tf) c.tf = Object.assign({}, c.tf || {}, o.tf); if (o.fit) c.fit = o.fit; if (o.tsize != null && c.text) c.text.size = o.tsize; });
    return q;
  }
  /* Overrides for clips that no longer exist are dropped when you ask. */
  function prune(p) { const keys = new Set(); eachClip(p, (c) => keys.add(key(c))); let n = 0; Object.keys(p.variants || {}).forEach((r) => Object.keys(p.variants[r].ov).forEach((k) => { if (!keys.has(k)) { delete p.variants[r].ov[k]; n++; } })); return n; }
  const api = { RATIOS, key, ensureKeys, list, add, remove, setLayout, layoutOf, effective, variantProject, prune };
  g.Ed42V = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
