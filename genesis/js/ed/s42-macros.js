/* B18: record and replay your own actions. A recording is a list of steps made by comparing the project before and after each edit,
   so it needs no changes to the tools. Steps name their target as "the selected clip", "every clip of this kind" or "the playhead", never a clip id,
   so a macro made in one project applies to another. Pure logic; the recorder hook and the screens are in s42-ui.js. */
(function (g) {
  'use strict';
  const M = g.EdModel || (typeof require !== 'undefined' ? require('./model.js') : null);
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const POS = new Set(['id', 'start', 'dur', 'in', 'tr', 'vk', 'seq']); /* where a clip sits is not something a macro can repeat */
  const PROJ = ['ratio', 'bg', 'master', 'lufs', 'tp', 'lp'];
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);

  /* Every changed leaf below two objects as [[path...], value]. A deleted key is [path, undefined]. */
  function deepDiff(a, b, path, out) {
    path = path || []; out = out || [];
    const keys = new Set(Object.keys(a || {}).concat(Object.keys(b || {})));
    keys.forEach((k) => {
      if (!path.length && POS.has(k)) return;
      const x = a ? a[k] : undefined, y = b ? b[k] : undefined; if (same(x, y)) return;
      if (isObj(x) && isObj(y)) deepDiff(x, y, path.concat(k), out); else out.push([path.concat(k), y === undefined ? undefined : clone(y)]);
    });
    return out;
  }
  const clipsOf = (tracks) => { const m = new Map(); (tracks || []).forEach((t) => t.clips.forEach((c) => m.set(c.id, { c, kind: t.kind, track: t }))); return m; };

  /* One edit -> steps. before: the snapshot string the editor keeps for undo. p: the project now. ctx: { sel, multi, t } as they were when the edit was made. */
  function diffToSteps(before, p, ctx) {
    const o = typeof before === 'string' ? JSON.parse(before) : before, A = clipsOf(o.tracks), B = clipsOf(p.tracks), steps = [], sel = new Set([ctx.sel].concat(ctx.multi || []).filter(Boolean));
    const patch = {}; PROJ.forEach((k) => { if (!same(o[k] == null ? null : o[k], p[k] == null ? null : p[k])) patch[k] = p[k] === undefined ? null : clone(p[k]); }); if (Object.keys(patch).length) steps.push({ op: 'proj', patch });
    const added = [...B.keys()].filter((id) => !A.has(id)), gone = [...A.keys()].filter((id) => !B.has(id)), used = new Set(), cutOld = new Set();
    /* a split: an old clip got shorter and a new one of the same media starts where it now ends */
    added.forEach((id) => {
      const n = B.get(id).c; let hit = null;
      A.forEach((a, aid) => { const now = B.get(aid); if (!hit && now && a.c.assetId && a.c.assetId === n.assetId && a.c.type === n.type && now.c.dur < a.c.dur - 0.05 && Math.abs(n.start - (now.c.start + now.c.dur)) < 0.05 && Math.abs(a.c.dur - now.c.dur - n.dur) < 0.05) hit = aid; });
      if (hit) { used.add(id); cutOld.add(hit); steps.push({ op: 'split', target: sel.has(hit) ? { sel: true } : { under: true } }); }
    });
    added.filter((id) => !used.has(id)).forEach((id) => { const { c, kind } = B.get(id), k = clone(c); delete k.id; steps.push({ op: 'add', kind, rel: +(c.start - ctx.t).toFixed(3), clip: k }); });
    gone.forEach((id) => { const { c } = A.get(id); steps.push({ op: 'remove', target: sel.has(id) ? { sel: true } : { type: c.type } }); });
    B.forEach((b, id) => { const a = A.get(id); if (!a || cutOld.has(id)) return; /* a split also trims and resets the old clip: that is part of the split */ const d = deepDiff(a.c, b.c); if (d.length) steps.push({ op: 'set', target: sel.has(id) ? { sel: true } : { type: b.c.type }, paths: d }); });
    return steps;
  }
  /* Neighbouring "set" steps on the same target merge, later values winning, so dragging a slider is one step, not sixty. */
  function compact(steps) {
    const out = [];
    steps.forEach((s) => {
      const l = out[out.length - 1];
      if (l && s.op === 'set' && l.op === 'set' && same(l.target, s.target)) { s.paths.forEach(([pa, v]) => { const i = l.paths.findIndex(([q]) => same(q, pa)); if (i >= 0) l.paths[i] = [pa, v]; else l.paths.push([pa, v]); }); }
      else if (l && s.op === 'proj' && l.op === 'proj') Object.assign(l.patch, s.patch);
      else out.push(clone(s));
    });
    return out;
  }
  const NAMES = { filter: 'Filter', adj: 'Adjust', speed: 'Speed', vol: 'Volume', tf: 'Position and size', text: 'Text style', fit: 'Fit', blend: 'Blend', fadeIn: 'Fade in', fadeOut: 'Fade out', aIn: 'Animation in', aOut: 'Animation out', aLoop: 'Animation loop', fx: 'Effect', eq: 'Equaliser', voice: 'Voice', denoise: 'Noise', duck: 'Ducking', mask: 'Mask', crop: 'Crop', lut: 'LUT', kf: 'Keyframes', ck: 'Cutout' };
  const kindWord = (t) => (t.sel ? 'the selected clip' : t.under ? 'the clip at the playhead' : 'every ' + t.type + ' clip');
  function describe(s) {
    if (s.op === 'proj') return 'Project: ' + Object.keys(s.patch).join(', ');
    if (s.op === 'split') return 'Split ' + kindWord(s.target) + ' at the playhead';
    if (s.op === 'add') return 'Add ' + (s.clip.type === 'text' && s.clip.text ? 'text “' + String(s.clip.text.str).slice(0, 18) + '”' : s.clip.type === 'sticker' ? 'a sticker' : 'a ' + s.clip.type + ' layer') + ' at the playhead';
    if (s.op === 'remove') return 'Delete ' + kindWord(s.target);
    const names = Array.from(new Set(s.paths.map(([pa]) => NAMES[pa[0]] || pa[0]))); return 'Change ' + names.join(', ') + ' on ' + kindWord(s.target);
  }
  const setPath = (c, pa, v) => { let o = c; for (let i = 0; i < pa.length - 1; i++) { if (!isObj(o[pa[i]])) o[pa[i]] = {}; o = o[pa[i]]; } if (v === undefined) delete o[pa[pa.length - 1]]; else o[pa[pa.length - 1]] = clone(v); };
  const mainUnder = (p, t) => { const m = M.mainTrack(p); return m ? m.clips.find((c) => t >= c.start - 1e-6 && t < c.start + c.dur - 1e-6) || null : null; };
  function targets(p, tg, ctx) {
    if (tg.type) { const out = []; p.tracks.forEach((t) => t.clips.forEach((c) => { if (c.type === tg.type) out.push(c); })); return out; }
    if (tg.sel) { const ids = [ctx.sel].concat(ctx.multi || []).filter(Boolean), out = []; ids.forEach((id) => { const f = M.findClip(p, id); if (f && !out.includes(f.c)) out.push(f.c); }); if (out.length) return out; }
    const u = mainUnder(p, ctx.t); return u ? [u] : [];
  }
  /* Runs the steps on p. Returns { done, skipped: [reason] }. The caller wraps it in an undoable edit. */
  function apply(p, steps, ctx) {
    const rep = { done: 0, skipped: [] }; ctx = ctx || { t: 0 };
    steps.forEach((s) => {
      if (s.op === 'proj') { Object.keys(s.patch).forEach((k) => { if (s.patch[k] === null) delete p[k]; else p[k] = clone(s.patch[k]); }); rep.done++; return; }
      if (s.op === 'add') { const c = clone(s.clip); c.id = M.uid('c'); c.start = Math.max(0, ctx.t + (s.rel || 0)); M.addClip(p, c, { overlay: s.kind === 'overlay' }); rep.done++; return; }
      const ts = targets(p, s.target || {}, ctx);
      if (!ts.length) { rep.skipped.push(describe(s) + ': nothing to apply it to'); return; }
      if (s.op === 'set') { ts.forEach((c) => s.paths.forEach(([pa, v]) => setPath(c, pa, v))); rep.done++; }
      else if (s.op === 'split') { let n = 0; ts.forEach((c) => { if (M.splitAt(p, c.id, ctx.t)) n++; }); if (n) rep.done++; else rep.skipped.push('Split: the playhead is not inside the clip'); }
      else if (s.op === 'remove') { ts.forEach((c) => M.removeClip(p, c.id)); rep.done++; }
    });
    M.tidy(p); return rep;
  }
  const api = { diffToSteps, compact, apply, describe, deepDiff };
  g.Ed42M = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
