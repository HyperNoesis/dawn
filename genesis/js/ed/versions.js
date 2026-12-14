/* Genesis Editor Pro: project versions + templates (pure logic; storage lives in store.js, UI in extras.js).
   Version = a full snapshot of the edit (tracks, markers, canvas, background). Media is never copied, assets stay in the project.
   Template = the look of a project without its media: canvas, background, text/sticker/effect layers, and per-slot settings
   for each video/photo on the main track. Applying a template gives a new project whose slots are filled by the clips you add. */
(function (root) {
  'use strict';
  const M = root.EdModel || (typeof require !== 'undefined' ? require('./model.js') : null);
  const MAX_AUTO = 20, MAX_ALL = 60;

  const countClips = (p) => p.tracks.reduce((n, t) => n + t.clips.length, 0);
  function make(p, label, auto) {
    return { id: M.uid('v'), pid: p.id, t: Date.now(), label: label || '', auto: !!auto, snap: M.snap(p), dur: M.duration(p), n: countClips(p) };
  }
  /* A new auto version is worthless when nothing changed since the last one. */
  const isDuplicate = (list, snap) => !!(list[0] && list[0].snap === snap);
  /* newest first in; drops the oldest automatic versions beyond MAX_AUTO and the oldest of anything beyond MAX_ALL. Named versions are kept longest. */
  function prune(list) {
    const sorted = list.slice().sort((a, b) => b.t - a.t); let autos = 0;
    const kept = sorted.filter((v) => { if (!v.auto) return true; autos++; return autos <= MAX_AUTO; });
    return kept.slice(0, MAX_ALL);
  }
  function ago(t, now) {
    const s = Math.max(0, Math.round(((now || Date.now()) - t) / 1000));
    if (s < 45) return 'just now'; if (s < 3600) return Math.round(s / 60) + ' min ago'; if (s < 86400) return Math.round(s / 3600) + ' h ago';
    return new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  /* Put a version back into the live project. Assets the version needs must still exist; clips pointing at missing assets are reported, not silently dropped. */
  function restore(p, v) {
    const o = JSON.parse(v.snap), missing = [];
    o.tracks.forEach((tr) => tr.clips.forEach((c) => { if (c.assetId && !p.assets[c.assetId]) missing.push(c.id); }));
    M.restore(p, v.snap); return { missing };
  }

  /* ---------- templates ---------- */
  const SLOT_KEYS = ['fit', 'tf', 'adj', 'filter', 'mask', 'crop', 'tr', 'lut', 'blend', 'deco', 'luma', 'tmask', 'textBehind', 'fblend', 'speed', 'vol', 'ck', 'eq', 'voice', 'denoise', 'duck', 'kf'];
  function toTemplate(p, name) {
    const main = M.mainTrack(p), slots = [], layers = []; let skipped = 0;
    main.clips.forEach((c) => {
      if (c.type !== 'video' && c.type !== 'image') { skipped++; return; }
      const s = { type: c.type, dur: c.dur }; SLOT_KEYS.forEach((k) => { if (c[k] !== undefined && c[k] !== null) s[k] = M.clone(c[k]); }); slots.push(s);
    });
    p.tracks.forEach((tr) => { if (tr.kind === 'main') return; tr.clips.forEach((c) => { if (c.type === 'text' || c.type === 'sticker' || c.type === 'fx') { if (c.cap) return; const l = M.clone(c); delete l.id; layers.push(l); } else skipped++; }); });
    return { id: M.uid('tpl'), name: name || p.name || 'Template', ratio: p.ratio, fps: p.fps || 30, bg: M.clone(p.bg), slots, layers, skipped, created: Date.now() };
  }
  /* new project from a template; the slots wait in p.tplSlots until media arrives */
  function fromTemplate(tpl, name) {
    const p = M.newProject(name || tpl.name, tpl.ratio); p.fps = tpl.fps || 30; p.bg = M.clone(tpl.bg || p.bg); p.tplSlots = M.clone(tpl.slots || []);
    (tpl.layers || []).forEach((l) => { const c = M.clone(l); c.id = M.uid('c'); M.addClip(p, c); });
    return p;
  }
  /* Apply pending slot settings to the main-track clips that were just added (in timeline order). */
  function fillSlots(p, ids) {
    const slots = p.tplSlots; if (!slots || !slots.length) return 0;
    const main = M.mainTrack(p); let n = 0;
    const targets = ids && ids.length ? ids.map((id) => main.clips.find((c) => c.id === id)).filter(Boolean) : main.clips.filter((c) => !c._filled);
    targets.forEach((c) => {
      const s = slots.shift(); if (!s) return;
      SLOT_KEYS.forEach((k) => { if (s[k] !== undefined) c[k] = M.clone(s[k]); });
      if (c.type === 'image') c.dur = s.dur; else c.dur = Math.max(0.2, Math.min(c.dur, s.dur));
      n++;
    });
    if (!slots.length) delete p.tplSlots;
    M.tidy(p); return n;
  }
  const slotsLeft = (p) => (p.tplSlots ? p.tplSlots.length : 0);

  /* Built-in starters. Layers are authored against the 9:16 / 16:9 / 1:1 canvases and timed to the slot lengths. */
  function layer(c, start, dur) { c.start = start; c.dur = dur; const o = M.clone(c); delete o.id; return o; }
  const T = M.TEXT_TEMPLATES;
  const BUILTIN = [
    { id: 'b-vlog', name: 'Vlog opener', ratio: '9:16', fps: 30, bg: { type: 'blur', color: '#000000' }, skipped: 0, created: 0,
      slots: [{ type: 'video', dur: 4, fit: 'fill', filter: { id: 'warm', k: 70 } }, { type: 'video', dur: 4, fit: 'fill', filter: { id: 'warm', k: 70 }, tr: { type: 'slideL', dur: 0.4 } }],
      layers: [layer(M.templateClip(0, T[0]), 0.3, 2.6), layer(M.templateClip(0, T[1]), 4.4, 2.6)] },
    { id: 'b-cinema', name: 'Cinematic 16:9', ratio: '16:9', fps: 30, bg: { type: 'color', color: '#000000' }, skipped: 0, created: 0,
      slots: [{ type: 'video', dur: 6, fit: 'fit', filter: { id: 'cine', k: 100 } }, { type: 'video', dur: 6, fit: 'fit', filter: { id: 'cine', k: 100 }, tr: { type: 'black', dur: 0.8 } }],
      layers: [layer(M.templateClip(0, T[5]), 0.8, 3.2)] },
    { id: 'b-square', name: 'Square promo', ratio: '1:1', fps: 30, bg: { type: 'color', color: '#17130D' }, skipped: 0, created: 0,
      slots: [{ type: 'image', dur: 3, fit: 'fill', filter: { id: 'punch', k: 60 } }, { type: 'image', dur: 3, fit: 'fill', filter: { id: 'punch', k: 60 }, tr: { type: 'zoom', dur: 0.5 } }, { type: 'image', dur: 3, fit: 'fill', filter: { id: 'punch', k: 60 }, tr: { type: 'zoom', dur: 0.5 } }],
      layers: [layer(M.templateClip(0, T[3]), 0.4, 2.4), layer(M.templateClip(0, T[2]), 6.2, 2.8)] }
  ];

  root.EdVersions = { MAX_AUTO, MAX_ALL, make, isDuplicate, prune, ago, restore, toTemplate, fromTemplate, fillSlots, slotsLeft, BUILTIN, countClips };
  if (typeof module !== 'undefined') module.exports = root.EdVersions;
})(typeof window !== 'undefined' ? window : globalThis);
