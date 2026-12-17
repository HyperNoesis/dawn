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
    return { id: M.uid('v'), pid: p.id, t: Date.now(), label: label || '', auto: !!auto, snap: M.snap(p), dur: M.duration(p), n: countClips(p), branch: p.branch || 'main' };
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


  /* ---------- B13: compare two versions, and branches ---------- */
  const clipMap = (o) => { const m = new Map(); o.tracks.forEach((t) => t.clips.forEach((c) => m.set(c.id, { c, kind: t.kind }))); return m; };
  const nameOf = (c, assets) => (c.type === 'text' && c.text ? '“' + String(c.text.str).slice(0, 24) + '”' : (c.assetId && assets && assets[c.assetId] && assets[c.assetId].name) || c.type);
  const r1 = (n) => Math.round(n * 10) / 10;
  /* What changed going from snapshot a to snapshot b: [{ kind: added | removed | trimmed | moved | changed | project, clipId, at, label, detail }] */
  function diff(a, b, assets) {
    const A = clipMap(typeof a === 'string' ? JSON.parse(a) : a), oa = typeof a === 'string' ? JSON.parse(a) : a, ob = typeof b === 'string' ? JSON.parse(b) : b, B = clipMap(ob), out = [];
    ['ratio', 'name', 'master', 'lufs'].forEach((k) => { if (JSON.stringify(oa[k]) !== JSON.stringify(ob[k])) out.push({ kind: 'project', at: 0, label: k === 'ratio' ? 'Canvas' : k === 'lufs' ? 'Export loudness' : k === 'master' ? 'Master volume' : 'Name', detail: (oa[k] == null ? 'none' : oa[k]) + ' to ' + (ob[k] == null ? 'none' : ob[k]) }); });
    if (JSON.stringify(oa.bg) !== JSON.stringify(ob.bg)) out.push({ kind: 'project', at: 0, label: 'Background', detail: 'changed' });
    B.forEach((x, id) => { if (!A.has(id)) out.push({ kind: 'added', clipId: id, at: x.c.start, label: nameOf(x.c, assets), detail: 'at ' + r1(x.c.start) + ' s, ' + r1(x.c.dur) + ' s long' }); });
    A.forEach((x, id) => { if (!B.has(id)) out.push({ kind: 'removed', clipId: id, at: x.c.start, label: nameOf(x.c, assets), detail: 'was at ' + r1(x.c.start) + ' s' }); });
    A.forEach((x, id) => { const y = B.get(id); if (!y) return; const l = nameOf(y.c, assets), a1 = x.c, b1 = y.c;
      if (Math.abs(a1.dur - b1.dur) > 0.04 || Math.abs((a1.in || 0) - (b1.in || 0)) > 0.04) out.push({ kind: 'trimmed', clipId: id, at: b1.start, label: l, detail: r1(a1.dur) + ' s to ' + r1(b1.dur) + ' s' });
      if (Math.abs(a1.start - b1.start) > 0.04) out.push({ kind: 'moved', clipId: id, at: b1.start, label: l, detail: r1(a1.start) + ' s to ' + r1(b1.start) + ' s' });
      const keys = new Set(Object.keys(a1).concat(Object.keys(b1))); ['id', 'start', 'dur', 'in'].forEach((k) => keys.delete(k)); const ch = [...keys].filter((k) => JSON.stringify(a1[k]) !== JSON.stringify(b1[k]));
      if (ch.length) out.push({ kind: 'changed', clipId: id, at: b1.start, label: l, detail: ch.slice(0, 4).join(', ') + (ch.length > 4 ? ' and ' + (ch.length - 4) + ' more' : '') });
    });
    return out.sort((x, y) => x.at - y.at);
  }
  /* { name: [versions newest first] }; main first, then the rest by most recent work */
  function branches(list) {
    const m = {}; list.slice().sort((a, b) => b.t - a.t).forEach((v) => { (m[v.branch || 'main'] = m[v.branch || 'main'] || []).push(v); });
    const names = Object.keys(m).sort((a, b) => (a === 'main' ? -1 : b === 'main' ? 1 : m[b][0].t - m[a][0].t)); return names.map((n) => ({ name: n, versions: m[n] }));
  }
  const branchName = (name, list) => { const used = new Set(list.map((v) => v.branch || 'main')); let n = String(name || '').trim().slice(0, 30) || 'Alternate cut', k = n, i = 2; while (used.has(k)) k = n + ' ' + i++; return k; };
  /* Start a branch from version v: the project goes back to v and carries on under the new name. The caller saves the current state first. */
  function startBranch(p, v, name, list) { const r = restore(p, v); p.branch = branchName(name, list); return { branch: p.branch, missing: r.missing }; }
  /* Switch to a branch: the project becomes that branch's newest version. */
  function switchTo(p, list, name) { const b = branches(list).find((x) => x.name === name); if (!b) return null; const r = restore(p, b.versions[0]); p.branch = name; return { version: b.versions[0], missing: r.missing }; }
  root.EdVersions = { diff, branches, branchName, startBranch, switchTo, MAX_AUTO, MAX_ALL, make, isDuplicate, prune, ago, restore, toTemplate, fromTemplate, fillSlots, slotsLeft, BUILTIN, countClips };
  if (typeof module !== 'undefined') module.exports = root.EdVersions;
})(typeof window !== 'undefined' ? window : globalThis);
