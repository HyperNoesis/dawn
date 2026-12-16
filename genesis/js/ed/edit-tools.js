/* Step 2.3 timeline editing. Pure logic, no DOM, Node-tested. Works on the current project model (seconds). */
(function (root) {
  'use strict';
  const M = root.EdModel || (typeof require !== 'undefined' ? require('./model.js') : null);
  const EPS = 0.02, MIN = 0.1, clamp = M.clamp, clone = M.clone;
  const end = (c) => c.start + c.dur;

  /* every clip in a project, including inside compounds and (while editing inside one) the outer timeline */
  function walk(p, fn) {
    const tracks = (list) => (list || []).forEach((tr) => (tr.clips || []).forEach((c) => { fn(c, tr); if (c.seq) tracks(c.seq.tracks); }));
    tracks(p.tracks); (p.nest || []).forEach((n) => tracks(n.tracks));
  }

  /* ---------- F076 to F079: ripple, roll, slip, slide ---------- */
  const put = (c, n) => { c.start = n.start; c.dur = n.dur; c.in = n.in; c.speed = n.speed; if (n.sc) c.sc = n.sc; if (n.kf) c.kf = n.kf; };
  const nextTo = (tr, c, side) => tr.clips.find((o) => o !== c && Math.abs(side < 0 ? end(o) - c.start : o.start - end(c)) < EPS) || null;
  const get = (p, id) => { const f = M.findClip(p, id); return f && !f.tr.locked ? f : null; };

  /* change one edge and move everything later on the same track by the same amount */
  function ripple(p, id, side, dt) {
    const f = get(p, id); if (!f) return false; const c = f.c, e0 = end(c), s0 = c.start;
    /* dragging a left edge leftwards must reveal source even when the clip starts at 0, so measure as if it had room in front */
    const n = side === 'r' ? M.trimR(p, c, c.dur + dt) : M.trimL(p, Object.assign(clone(c), { start: c.start + 1e5 }), dt);
    const d = n.dur - c.dur; put(c, n); c.start = s0;
    f.tr.clips.forEach((o) => { if (o !== c && o.start >= e0 - EPS) o.start = Math.max(0, o.start + d); });
    M.tidy(p); return true;
  }
  /* find the largest movement both sides of a join can make, at most dt */
  function common(dt, left, right) {
    let d = dt;
    for (let i = 0; i < 4; i++) {
      const a = left ? left(d) : null, da = a ? a.moved : d, b = right ? right(da) : null, db = b ? b.moved : da;
      if (Math.abs(db - d) < 1e-6) return { d: db, a: a && a.clip, b: b && b.clip };
      d = Math.abs(db) < Math.abs(d) ? db : da;
    }
    return { d: 0, a: null, b: null };
  }
  const growOut = (p, a) => (d) => { const n = M.trimR(p, a, a.dur + d); return { clip: n, moved: n.dur - a.dur }; };
  const growIn = (p, b) => (d) => { const n = M.trimL(p, b, d); return { clip: n, moved: n.start - b.start }; };
  /* F077: move the join between two touching clips; the total length stays the same */
  function roll(p, id, side, dt) {
    const f = get(p, id); if (!f) return false; const other = nextTo(f.tr, f.c, side === 'l' ? -1 : 1); if (!other) return false;
    const a = side === 'l' ? other : f.c, b = side === 'l' ? f.c : other, r = common(dt, growOut(p, a), growIn(p, b));
    if (r.a) put(a, r.a); if (r.b) put(b, r.b); M.tidy(p); return true;
  }
  const hasSource = (c) => c.type === 'video' || c.type === 'audio' || c.type === 'compound';
  /* F078: keep the clip where it is, show an earlier or later part of its source. Dragging right shows earlier. */
  function slip(p, id, dt) {
    const f = get(p, id); if (!f || !hasSource(f.c)) return false; const c = f.c, lim = M.srcLimit(p, c), span = c.dur * c.speed;
    c.in = clamp(c.in - dt * c.speed, 0, lim === Infinity ? 1e9 : Math.max(0, lim - span)); return true;
  }
  /* F079: move the clip between its neighbours; they give and take the time */
  function slide(p, id, dt) {
    const f = get(p, id); if (!f) return false; const c = f.c, a = nextTo(f.tr, c, -1), b = nextTo(f.tr, c, 1); if (!a || !b) return false;
    const r = common(dt, growOut(p, a), growIn(p, b)); if (r.a) put(a, r.a); if (r.b) put(b, r.b); c.start += r.d; M.tidy(p); return true;
  }

  /* ---------- F134: gap clips and close gaps ---------- */
  function insertGap(p, t, len) {
    let m = M.mainTrack(p); const inside = m.clips.find((c) => t > c.start + MIN && t < end(c) - MIN);
    if (inside) { M.splitAt(p, inside.id, t); m = M.mainTrack(p); }
    /* too close to an edge to cut: the gap goes to the nearest cut */
    const at = m.clips.reduce((best, c) => [c.start, end(c)].reduce((b, x) => (Math.abs(x - t) < MIN + 1e-6 ? x : b), best), Math.min(t, M.duration({ tracks: [m] })));
    m.clips.forEach((c) => { if (c.start >= at - EPS) c.start += len; });
    const g = M.baseClip({ type: 'gap', start: at, dur: len }); m.clips.push(g); M.tidy(p); return g.id;
  }
  function closeGaps(p, trackId) {
    const tr = p.tracks.find((t) => t.id === trackId); if (!tr || tr.locked) return 0;
    const before = tr.clips.reduce((n, c) => n + c.start, 0), had = tr.clips.length;
    tr.clips = tr.clips.filter((c) => c.type !== 'gap'); tr.clips.sort((a, b) => a.start - b.start);
    let t = tr.kind === 'main' ? 0 : (tr.clips[0] ? tr.clips[0].start : 0); tr.clips.forEach((c) => { c.start = t; t += c.dur; });
    const changed = had !== tr.clips.length || Math.abs(before - tr.clips.reduce((n, c) => n + c.start, 0)) > 1e-6;
    M.tidy(p); return changed ? 1 : 0;
  }

  /* ---------- F090, F091, F093: tracks ---------- */
  /* lanes are drawn newest on top, except audio which reads top to bottom (M.displayLanes) */
  function moveTrack(p, id, dir) {
    const tr = p.tracks.find((t) => t.id === id); if (!tr || tr.kind === 'main') return false;
    const same = p.tracks.filter((t) => t.kind === tr.kind), i = same.indexOf(tr), up = dir === 'up', j = i + (up === (tr.kind !== 'audio') ? 1 : -1);
    if (j < 0 || j >= same.length) return false;
    const a = p.tracks.indexOf(tr), b = p.tracks.indexOf(same[j]); p.tracks[a] = same[j]; p.tracks[b] = tr; return true;
  }
  const renameTrack = (p, id, name) => { const t = p.tracks.find((x) => x.id === id); if (!t) return false; const n = String(name || '').trim().slice(0, 30); if (n) t.name = n; else delete t.name; return true; };
  const HEIGHTS = { s: 0.7, m: 1, l: 1.6 };
  const setHeight = (p, id, h) => { const t = p.tracks.find((x) => x.id === id); if (!t || !HEIGHTS[h]) return false; if (h === 'm') delete t.height; else t.height = h; return true; };

  /* ---------- F123, F124: marker colours and notes. p.markers stays a list of times; details sit beside it. ---------- */
  const mkey = (t) => (Math.round(t * 100) / 100).toFixed(2);
  const markers = (p) => (p.markers || []).map((t) => Object.assign({ t, color: '', note: '' }, (p.markerMeta || {})[mkey(t)]));
  function setMarker(p, t, o) { p.markerMeta = p.markerMeta || {}; p.markerMeta[mkey(t)] = Object.assign({}, p.markerMeta[mkey(t)], o); }
  function removeMarker(p, t) { p.markers = (p.markers || []).filter((m) => mkey(m) !== mkey(t)); if (p.markerMeta) delete p.markerMeta[mkey(t)]; }

  /* ---------- F086: paste attributes only ---------- */
  const isVisual = (c) => c.type === 'video' || c.type === 'image' || c.type === 'compound';
  const GROUPS = [
    ['position', 'Position, size and crop', ['tf', 'crop', 'mask', 'blend', 'fit'], isVisual],
    ['colour', 'Colour, filter and LUT', ['adj', 'filter', 'lut', 'grade'], (c) => isVisual(c) || c.type === 'adjust'],
    ['animation', 'Animation and keyframes', ['aIn', 'aOut', 'aLoop', 'aDur', 'kf', 'motion'], (c) => c.type !== 'audio' && c.type !== 'gap' && c.type !== 'fx'],
    ['sound', 'Volume, fades and voice', ['vol', 'fadeIn', 'fadeOut', 'duck', 'eq', 'voice', 'denoise', 'comp', 'keepPitch'], (c) => c.type === 'video' || c.type === 'audio' || c.type === 'compound'],
    ['style', 'Text style', ['text'], (c) => c.type === 'text']
  ];
  const groupsFor = (src, dsts) => GROUPS.filter((g) => g[3](src) && dsts.some((d) => g[3](d)));
  function pasteAttrs(dst, src, ids) {
    let n = 0;
    GROUPS.forEach(([id, , keys, ok]) => {
      if (ids.indexOf(id) < 0 || !ok(src) || !ok(dst)) return; n++;
      if (id === 'style') { const str = dst.text.str; dst.text = Object.assign(clone(src.text), { str }); return; }
      keys.forEach((k) => { if (src[k] === undefined) delete dst[k]; else dst[k] = clone(src[k]); });
    });
    return n;
  }

  /* ---------- F108: a readable name for each undo step, worked out from the two states ---------- */
  function describe(before, after) {
    let a, b; try { a = JSON.parse(before); b = JSON.parse(after); } catch (_) { return 'Edit'; }
    const map = (o) => { const m = new Map(); (o.tracks || []).forEach((tr) => tr.clips.forEach((c) => m.set(c.id, { c, tr }))); return m; };
    const x = map(a), y = map(b), added = [...y.keys()].filter((k) => !x.has(k)), gone = [...x.keys()].filter((k) => !y.has(k));
    const what = (e) => ({ video: 'video', image: 'photo', audio: 'sound', text: 'text', sticker: 'sticker', fx: 'effect', adjust: 'adjustment layer', gap: 'gap', compound: 'compound clip' }[e.c.type] || 'clip');
    const many = (list, m) => (list.length === 1 ? what(m.get(list[0])) : list.length + ' clips');
    if ((a.nest || []).length !== (b.nest || []).length) return (b.nest || []).length > (a.nest || []).length ? 'Opened a compound' : 'Closed a compound';
    if (added.length && gone.length) return added.some((k) => y.get(k).c.type === 'compound') ? 'Made a compound clip' : 'Replaced clips';
    if (added.length) {
      const e = y.get(added[0]), split = added.length === 1 && [...x.values()].some((o) => o.c.assetId === e.c.assetId && o.c.type === e.c.type && y.has(o.c.id) && y.get(o.c.id).c.dur < o.c.dur - 1e-3);
      return split ? 'Split ' + what(e) : 'Added ' + many(added, y);
    }
    if (gone.length) return 'Deleted ' + many(gone, x);
    const changed = new Set();
    y.forEach((e, k) => { const o = x.get(k); if (!o) return; new Set([...Object.keys(o.c), ...Object.keys(e.c)]).forEach((f) => { if (JSON.stringify(o.c[f]) !== JSON.stringify(e.c[f])) changed.add(f); }); });
    if (changed.has('dur')) return changed.has('speed') && !changed.has('in') ? 'Changed speed' : 'Trimmed';
    if (changed.has('start')) return 'Moved';
    if (changed.has('in')) return 'Slipped';
    const names = [['adj', 'Adjusted colour'], ['filter', 'Changed filter'], ['lut', 'Changed look'], ['text', 'Edited text'], ['tf', 'Moved in the frame'], ['kf', 'Changed keyframes'], ['vol', 'Changed volume'], ['muted', 'Muted or unmuted'], ['disabled', 'Turned a clip on or off'], ['label', 'Labelled a clip'], ['col', 'Coloured a clip'], ['tr', 'Changed transition'], ['seq', 'Edited a compound']];
    const hit = names.find((n) => changed.has(n[0])); if (hit) return hit[1];
    if (changed.size) return 'Changed clip settings';
    if (JSON.stringify(a.markers) !== JSON.stringify(b.markers) || JSON.stringify(a.markerMeta) !== JSON.stringify(b.markerMeta)) return 'Changed markers';
    if (JSON.stringify((a.tracks || []).map((t) => [t.id, t.name, t.height, t.hidden, t.locked, t.muted, t.solo])) !== JSON.stringify((b.tracks || []).map((t) => [t.id, t.name, t.height, t.hidden, t.locked, t.muted, t.solo]))) return 'Changed tracks';
    if (a.ratio !== b.ratio) return 'Changed ratio';
    if (a.name !== b.name) return 'Renamed project';
    if (JSON.stringify(a.bin) !== JSON.stringify(b.bin)) return 'Organised media';
    return 'Changed project settings';
  }

  /* ---------- F103, F104: compound clips ---------- */
  /* -> the new clip's id, or { error } */
  function makeCompound(p, ids, name) {
    const found = M.duration(p) ? ids.map((id) => get(p, id)).filter(Boolean) : []; if (!found.length) return { error: 'Select at least one clip first' };
    const main = M.mainTrack(p), mine = main.clips.filter((c) => found.some((f) => f.c === c));
    if (mine.length > 1) { const a = main.clips.indexOf(mine[0]); if (mine.some((c, i) => main.clips[a + i] !== c)) return { error: 'Pick main-track clips that sit next to each other' }; }
    const t0 = Math.min(...found.map((f) => f.c.start)), t1 = Math.max(...found.map((f) => end(f.c))), tracks = [];
    p.tracks.forEach((tr) => {
      const cl = found.filter((f) => f.tr === tr).map((f) => Object.assign(clone(f.c), { start: f.c.start - t0, tr: f.c === mine[0] ? null : f.c.tr })).sort((a, b) => a.start - b.start);
      if (!cl.length) return;
      if (tr.kind === 'main') { const filled = []; let at = 0; cl.forEach((c) => { if (c.start > at + EPS) filled.push(M.baseClip({ type: 'gap', start: at, dur: c.start - at })); filled.push(c); at = end(c); }); cl.length = 0; cl.push(...filled); }
      const copy = { id: M.uid('t'), kind: tr.kind, clips: cl }; ['name', 'height', 'muted', 'solo', 'hidden'].forEach((k) => { if (tr[k]) copy[k] = tr[k]; }); tracks.push(copy);
    });
    const used = []; walk(p, (c) => { if (c.type === 'compound') used.push(c.name); }); let n = 1; while (used.indexOf('Compound ' + n) >= 0) n++;
    const comp = M.baseClip({ type: 'compound', name: name || 'Compound ' + n, start: t0, dur: t1 - t0, seqDur: t1 - t0, seq: { tracks } });
    const gone = new Set(found.map((f) => f.c.id)), idx = mine.length ? main.clips.indexOf(mine[0]) : -1;
    p.tracks.forEach((tr) => { tr.clips = tr.clips.filter((c) => !gone.has(c.id)); });
    if (idx >= 0) { comp.start = mine[0].start; comp.tr = mine[0].tr; main.clips.splice(idx, 0, comp); } else M.laneFor(p, 'overlay', comp.start, comp.dur).clips.push(comp);
    M.tidy(p); return comp.id;
  }
  /* The children of a compound as they sit on the outer timeline: shifted, trimmed to the visible window, ids prefixed. */
  function inner(comp) {
    const lo = comp.in || 0, hi = lo + comp.dur, solo = comp.seq.tracks.some((t) => t.solo);
    return comp.seq.tracks.map((tr) => ({ id: comp.id + '/' + tr.id, kind: tr.kind, hidden: tr.hidden, clips: tr.clips.map((c) => {
      const a = Math.max(c.start, lo), b = Math.min(end(c), hi); if (b - a < 0.01) return null;
      const v = clone(c); if (a > c.start + 1e-6 || b < end(c) - 1e-6) M.cut(v, a - c.start, b - c.start, true);
      v.start = comp.start + a - lo; v.dur = b - a; v.id = comp.id + '/' + c.id; if (v.target) v.target = comp.id + '/' + v.target;
      if (tr.muted || (solo && !tr.solo)) v.muted = true;
      v.par = (comp.par || []).concat([{ start: comp.start, dur: comp.dur, vol: comp.vol, muted: comp.muted, fadeIn: comp.fadeIn, fadeOut: comp.fadeOut, kf: comp.kf || {} }]);
      return v;
    }).filter(Boolean) }));
  }
  const view = (p, comp) => ({ tracks: inner(comp), bg: { type: 'color', color: 'transparent' }, markers: [], assets: p.assets, ratio: p.ratio, luts: p.luts, magnet: false });
  /* volume, mute and fades of every compound around a clip */
  function parentGain(c, t) {
    return (c.par || []).reduce((g, q) => {
      const lt = t - q.start; let v = q.muted ? 0 : M.propAt(q, 'v', lt);
      if (q.fadeIn > 0) v *= clamp(lt / q.fadeIn, 0, 1); if (q.fadeOut > 0) v *= clamp((q.dur - lt) / q.fadeOut, 0, 1);
      return g * v;
    }, 1);
  }
  /* every video and sound clip that can be heard, with compounds opened out, plus the views used for crossfades */
  function audible(p) {
    const clips = [], views = [p];
    const add = (pr, top) => pr.tracks.forEach((tr) => {
      if (top ? !M.trackAudible(pr, tr) : tr.hidden) return;
      tr.clips.forEach((c) => { if (c.disabled) return; if (c.type === 'video' || c.type === 'audio') clips.push(c); else if (c.type === 'compound') { const v = view(p, c); views.push(v); add(v, false); } });
    });
    add(p, true); return { clips, views };
  }

  /* opening a compound puts its tracks on the timeline and keeps the outer ones in p.nest, so saving at any moment loses nothing */
  function enter(p, id) {
    const f = M.findClip(p, id); if (!f || f.c.type !== 'compound' || f.tr.locked) return false;
    p.nest = (p.nest || []).concat([{ id, name: f.c.name, tracks: p.tracks, markers: p.markers || [], markerMeta: p.markerMeta || null }]);
    p.tracks = clone(f.c.seq.tracks); p.markers = []; delete p.markerMeta; p.range = null; M.tidy(p); return true;
  }
  function exit(p) {
    if (!p.nest || !p.nest.length) return false;
    const top = p.nest[p.nest.length - 1], kids = p.tracks.filter((t) => t.clips.length), dur = M.duration({ tracks: kids });
    p.nest = p.nest.slice(0, -1); if (!p.nest.length) delete p.nest;
    p.tracks = top.tracks; p.markers = top.markers; if (top.markerMeta) p.markerMeta = top.markerMeta; else delete p.markerMeta; p.range = null;
    const f = M.findClip(p, top.id);
    if (f) {
      if (dur < MIN) f.tr.clips = f.tr.clips.filter((c) => c !== f.c);
      else {
        const c = f.c, toEnd = Math.abs((c.in || 0) + c.dur - c.seqDur) < EPS;
        c.seq = { tracks: kids }; c.seqDur = dur; c.in = clamp(c.in || 0, 0, dur - MIN); c.dur = toEnd ? dur - c.in : Math.min(c.dur, dur - c.in);
      }
    }
    M.tidy(p); return true;
  }
  const exitAll = (p) => { let n = 0; while (exit(p)) n++; return n; };
  /* put the contents back on the timeline where the compound was. Changes made to the compound as a whole are dropped. */
  function breakApart(p, id) {
    const f = get(p, id); if (!f || f.c.type !== 'compound') return null;
    const tracks = inner(f.c), out = [], inMain = f.tr.kind === 'main', idx = f.tr.clips.indexOf(f.c);
    f.tr.clips.splice(idx, 1);
    tracks.forEach((tr) => {
      const cl = tr.clips.map((c) => { const q = Object.assign(c, { id: M.uid('c') }); delete q.par; if (q.target) delete q.target; out.push(q.id); return q; });
      if (!cl.length) return;
      if (tr.kind === 'main' && inMain) f.tr.clips.splice(idx, 0, ...cl);
      else cl.forEach((c) => M.laneFor(p, tr.kind === 'main' ? 'overlay' : tr.kind, c.start, c.dur).clips.push(c));
    });
    M.tidy(p); return out;
  }

  const api = { walk, ripple, roll, slip, slide, insertGap, closeGaps, moveTrack, renameTrack, setHeight, HEIGHTS, markers, setMarker, removeMarker, GROUPS, groupsFor, pasteAttrs, describe, makeCompound, inner, view, parentGain, audible, enter, exit, exitAll, breakApart, isVisual };
  root.EdEdit = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
