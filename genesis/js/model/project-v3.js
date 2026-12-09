/* Genesis Project v3: the one saved-arrangement shape for the whole app (spec section 11).
   Pure functions, no DOM, no storage. Extends the Editor's v2 project; it never mutates its input.
   Status: model + migration only. The Editor still reads and writes v2 until work package W1 wires the store. */
(function (root) {
  'use strict';
  const VERSION = 3;
  const TARGET_LUFS = -16;
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const bus = () => ({ gain: 1, pan: 0, chain: [] });

  function create(opts) {
    opts = opts || {};
    const now = Date.now();
    return { v: VERSION, id: opts.id || 'p_' + now.toString(36) + Math.random().toString(36).slice(2, 7),
      name: opts.name || 'Untitled', ratio: opts.ratio || '9:16', fps: opts.fps || 30, updated: now, created: now,
      assets: {}, tracks: [], scenes: {}, master: { targetLufs: TARGET_LUFS, limiter: true }, markers: [] };
  }

  /* v2 (Editor Pro) to v3. Keeps every v2 field (bg, clips, keyframes...) so the Editor still understands it. */
  function migrate(p) {
    if (!p || typeof p !== 'object') throw new Error('project: nothing to migrate');
    if (p.v === VERSION) return clone(p);
    if (p.v !== 2 && p.v !== undefined) throw new Error('project: unknown version ' + p.v);
    const o = clone(p);
    o.v = VERSION;
    o.assets = o.assets || {};
    Object.keys(o.assets).forEach((id) => {
      const a = o.assets[id];
      if (a.duration == null && a.dur != null) a.duration = a.dur;   // keep dur: the Editor still reads it
      if (!a.kind) a.kind = 'video';
    });
    o.tracks = (o.tracks || []).map((t) => Object.assign({ clips: [] }, t, { bus: t.bus || bus() }));
    o.scenes = o.scenes || {};
    o.master = Object.assign({ targetLufs: TARGET_LUFS, limiter: true }, o.master || {});
    o.markers = o.markers || [];
    o.updated = o.updated || Date.now();
    return o;
  }

  /* Returns a list of problems (empty = valid). */
  function validate(p) {
    const e = [];
    if (!p || typeof p !== 'object') return ['not an object'];
    if (p.v !== VERSION) e.push('v must be ' + VERSION);
    if (!p.id) e.push('missing id');
    if (!Array.isArray(p.tracks)) e.push('tracks must be a list');
    if (!p.assets || typeof p.assets !== 'object') e.push('assets must be an object');
    if (!p.master || typeof p.master.targetLufs !== 'number') e.push('master.targetLufs must be a number');
    (p.tracks || []).forEach((t, i) => {
      if (!t.bus) e.push('track ' + i + ' has no bus');
      (t.clips || []).forEach((c) => {
        if (c.assetId && p.assets && !p.assets[c.assetId] && c.type !== 'text') e.push('clip ' + c.id + ' points at missing asset ' + c.assetId);
        if (c.sceneId && !(p.scenes && p.scenes[c.sceneId])) e.push('clip ' + c.id + ' points at missing scene ' + c.sceneId);
      });
    });
    return e;
  }

  /* An Asset is an original file stored once and referenced by id. */
  const SOURCES = ['studio', 'import', 'call', 'export'];
  function assetRecord(a) {
    if (!a || !a.id || !a.blob) throw new Error('asset: id and blob are required');
    if (SOURCES.indexOf(a.source) < 0) throw new Error('asset: source must be one of ' + SOURCES.join(', '));
    return { id: a.id, blob: a.blob, mime: a.mime || a.blob.type || '', size: a.size != null ? a.size : (a.blob.size || 0),
      hash: a.hash || null, source: a.source, created: a.created || Date.now() };
  }

  root.GenesisProject = { VERSION, TARGET_LUFS, SOURCES, create, migrate, validate, assetRecord };
  if (typeof module !== 'undefined') module.exports = root.GenesisProject;
})(typeof window !== 'undefined' ? window : globalThis);
