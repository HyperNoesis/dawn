/* Genesis Editor, Step 1.6 timeline operations. Pure logic, no DOM, Node-tested. Works on the current v2 project model (seconds).
   Moves to core/timeline once Phase 0.3 lands. */
(function (root) {
  'use strict';
  const M = root.EdModel || (typeof require !== 'undefined' ? require('./model.js') : null);
  const EPS = 1e-6, MIN = 0.1;
  const all = (p) => { const o = []; p.tracks.forEach((tr) => tr.clips.forEach((c) => o.push({ c, tr }))); return o; };

  /* F094 / F095: mute and solo. Hidden tracks are silent too. */
  const anySolo = (p) => p.tracks.some((t) => t.solo);
  const audible = (p, tr) => !tr.hidden && !tr.muted && (!anySolo(p) || !!tr.solo);
  const clipAudible = (p, c) => { const f = M.findClip(p, c.id); return !!f && audible(p, f.tr); };
  const toggleFlag = (p, trId, key) => { const t = p.tracks.find((x) => x.id === trId); if (!t) return null; t[key] = !t[key]; return t[key]; };
  const toggleMute = (p, id) => toggleFlag(p, id, 'muted'), toggleSolo = (p, id) => toggleFlag(p, id, 'solo');

  /* F066: main track magnet. p.magnet === false lets gaps stay; overlaps are pushed right. */
  const magnetOn = (p) => p.magnet !== false;
  function tidy(p) {
    if (magnetOn(p)) return M.tidy(p);
    const main = M.mainTrack(p); main.clips.sort((a, b) => a.start - b.start);
    let end = 0; main.clips.forEach((c) => { if (c.start < end) c.start = end; end = c.start + c.dur; });
    p.tracks.forEach((t) => { if (t.kind !== 'main') t.clips.sort((a, b) => a.start - b.start); });
    p.tracks = p.tracks.filter((t) => t.kind === 'main' || t.clips.length);
  }
  const toggleMagnet = (p) => { p.magnet = !magnetOn(p); tidy(p); return p.magnet; };

  /* F101 / F102: group and link. Partners move and delete together; link also splits together. */
  const partners = (p, ids, keys) => {
    const set = new Set(ids), ks = keys || ['groupId', 'linkId'], vals = new Set();
    all(p).forEach(({ c }) => { if (set.has(c.id)) ks.forEach((k) => { if (c[k]) vals.add(k + ':' + c[k]); }); });
    all(p).forEach(({ c }) => { if (ks.some((k) => c[k] && vals.has(k + ':' + c[k]))) set.add(c.id); });
    return Array.from(set);
  };
  function tag(p, ids, key) {
    const cl = ids.map((id) => M.findClip(p, id)).filter((f) => f && !f.tr.locked).map((f) => f.c); if (cl.length < 2) return null;
    const id = M.uid(key === 'groupId' ? 'g' : 'l'); partners(p, cl.map((c) => c.id), [key]).forEach((x) => { M.findClip(p, x).c[key] = id; }); return id;
  }
  function untag(p, ids, key) { let n = 0; partners(p, ids, [key]).forEach((x) => { const f = M.findClip(p, x); if (f && f.c[key]) { delete f.c[key]; n++; } }); return n; }
  const group = (p, ids) => tag(p, ids, 'groupId'), ungroup = (p, ids) => untag(p, ids, 'groupId');
  const link = (p, ids) => tag(p, ids, 'linkId'), unlink = (p, ids) => untag(p, ids, 'linkId');

  /* F073: split many clips at t. Right halves of linked clips get a fresh shared link id. */
  function splitClips(p, ids, t) {
    const map = new Map(), out = [];
    ids.forEach((id) => {
      const f = M.findClip(p, id); if (!f || f.tr.locked) return; const lid = f.c.linkId, r = M.splitAt(p, id, t); if (!r) return; out.push(r);
      if (lid) { if (!map.has(lid)) map.set(lid, M.uid('l')); M.findClip(p, r).c.linkId = map.get(lid); }
    });
    return out;
  }
  const straddling = (p, t) => all(p).filter(({ c, tr }) => !tr.locked && t > c.start + MIN && t < c.start + c.dur - MIN).map(({ c }) => c.id);
  const splitAll = (p, t) => splitClips(p, straddling(p, t), t);
  const splitLinked = (p, id, t) => splitClips(p, partners(p, [id], ['linkId']), t);

  /* F081: delete and close the gap on each clip's own track (works on any track, magnet or not). */
  function rippleDelete(p, ids) {
    const want = new Set(partners(p, ids)), byTrack = new Map();
    p.tracks.forEach((tr) => { if (tr.locked) return; const gone = tr.clips.filter((c) => want.has(c.id)); if (gone.length) byTrack.set(tr, gone); });
    let removed = 0, shifted = 0;
    byTrack.forEach((gone, tr) => {
      const gi = gone.map((c) => ({ a: c.start, b: c.start + c.dur })); const ids2 = new Set(gone.map((c) => c.id));
      tr.clips = tr.clips.filter((c) => !ids2.has(c.id)); removed += gone.length;
      tr.clips.forEach((c) => { const d = gi.filter((g) => g.b <= c.start + EPS).reduce((s, g) => s + (g.b - g.a), 0); if (d > 0) { c.start = Math.max(0, c.start - d); shifted++; } });
    });
    tidy(p); return { removed, shifted };
  }

  /* F099: clips whose time span meets [t0, t1] on the given lanes (lane ids from the DOM rectangle). */
  function clipsInRect(p, t0, t1, laneIds) {
    const a = Math.min(t0, t1), b = Math.max(t0, t1), lanes = laneIds ? new Set(laneIds) : null, out = [];
    all(p).forEach(({ c, tr }) => { if (tr.locked || (lanes && !lanes.has(tr.id))) return; if (c.start < b - EPS && c.start + c.dur > a + EPS) out.push(c.id); });
    return out;
  }

  /* F117: J K L shuttle. state { dir: -1|0|1, speed: 0|1|2|4|8 }. */
  function shuttle(s, key) {
    s = s || { dir: 0, speed: 0 }; key = String(key).toLowerCase();
    if (key === 'k') return { dir: 0, speed: 0 };
    const want = key === 'l' ? 1 : key === 'j' ? -1 : 0; if (!want) return s;
    if (s.dir === 0 || s.speed === 0) return { dir: want, speed: 1 };
    if (s.dir === want) return { dir: want, speed: Math.min(8, s.speed * 2) };
    const sp = s.speed / 2; return sp < 1 ? { dir: 0, speed: 0 } : { dir: s.dir, speed: sp };
  }

  /* F118: in and out range. Returns null for no range. */
  function setRange(p, inT, outT) {
    const d = M.duration(p), a = inT == null ? (p.range ? p.range.in : 0) : inT, b = outT == null ? (p.range ? p.range.out : d) : outT;
    const lo = Math.max(0, Math.min(a, b)), hi = Math.min(d, Math.max(a, b)); if (hi - lo < MIN) { p.range = null; return null; }
    p.range = { in: lo, out: hi }; return p.range;
  }
  const clearRange = (p) => { p.range = null; };

  /* F120: previous and next cut. Cuts are clip edges on the main track (all tracks if main is empty). */
  function cutPoints(p, allTracks) {
    const pts = new Set([0]); const main = p.tracks.filter((t) => allTracks || t.kind === 'main');
    main.forEach((tr) => tr.clips.forEach((c) => { pts.add(Math.round(c.start * 1000) / 1000); pts.add(Math.round((c.start + c.dur) * 1000) / 1000); }));
    return Array.from(pts).sort((a, b) => a - b);
  }
  function jumpCut(p, t, dir) {
    const pts = cutPoints(p, false); if (dir > 0) { const n = pts.find((x) => x > t + 0.02); return n == null ? M.duration(p) : n; }
    for (let i = pts.length - 1; i >= 0; i--) if (pts[i] < t - 0.02) return pts[i]; return 0;
  }

  /* F125: disabled clips stay on the timeline but make no picture or sound. */
  function toggleDisabled(p, ids) {
    const fs = ids.map((id) => M.findClip(p, id)).filter((f) => f && !f.tr.locked); if (!fs.length) return null;
    const to = !fs.every((f) => f.c.disabled); fs.forEach((f) => { if (to) f.c.disabled = true; else delete f.c.disabled; }); return to;
  }

  /* F126: swap the media of a clip, keep its place, length, transform, effects and filters. */
  function replaceClip(p, id, asset) {
    const f = M.findClip(p, id); if (!f || f.tr.locked || !asset) return false; const c = f.c;
    const ok = (c.type === 'video' && (asset.kind === 'video' || asset.kind === 'image')) || (c.type === 'image' && (asset.kind === 'image' || asset.kind === 'video')) || (c.type === 'audio' && asset.kind === 'audio');
    if (!ok) return false; p.assets[asset.id] = Object.assign({}, p.assets[asset.id], asset);
    c.assetId = asset.id; c.type = asset.kind === 'audio' ? 'audio' : asset.kind; c.in = 0; c.rev = false; c.sc = null;
    if (asset.kind !== 'image' && asset.dur) c.dur = Math.min(c.dur, Math.max(MIN, asset.dur / c.speed)); tidy(p); return true;
  }

  const api = { anySolo, audible, clipAudible, toggleMute, toggleSolo, magnetOn, tidy, toggleMagnet, partners, group, ungroup, link, unlink, splitClips, splitAll, splitLinked, rippleDelete, clipsInRect, shuttle, setRange, clearRange, cutPoints, jumpCut, toggleDisabled, replaceClip };
  root.EdTimeline = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
