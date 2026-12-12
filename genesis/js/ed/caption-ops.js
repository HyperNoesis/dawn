/* Step 1.13: caption operations. Captions are text clips carrying `cap`. Pure; unit-tested in Node. */
(function (root) {
  'use strict';
  const M = root.EdModel || require('./model.js');
  const list = (p) => { const out = []; p.tracks.forEach((tr) => tr.clips.forEach((c) => { if (c.cap && c.type === 'text') out.push({ tr, c }); })); return out.sort((a, b) => a.c.start - b.c.start); };
  const get = (p, id) => list(p).find((x) => x.c.id === id);
  function setText(p, id, str) { const f = get(p, id), s = String(str || '').trim(); if (!f || !s) return false; f.c.text.str = s; return true; }
  function remove(p, id) { const f = get(p, id); if (!f) return false; f.tr.clips.splice(f.tr.clips.indexOf(f.c), 1); return true; }
  /* Split in two; the time is shared by character count. */
  function split(p, id) {
    const f = get(p, id); if (!f) return false; const c = f.c, ws = String(c.text.str).trim().split(/\s+/); if (ws.length < 2 || c.dur < 0.3) return false;
    const n = Math.ceil(ws.length / 2), a = ws.slice(0, n).join(' '), b = ws.slice(n).join(' '), d = c.dur * a.length / (a.length + b.length);
    const two = M.clone(c); two.id = M.uid('c'); two.start = c.start + d; two.dur = c.dur - d; two.text.str = b; c.text.str = a; c.dur = d;
    f.tr.clips.splice(f.tr.clips.indexOf(c) + 1, 0, two); return true;
  }
  function merge(p, id) {
    const all = list(p), i = all.findIndex((x) => x.c.id === id), f = all[i], g = all[i + 1]; if (!f || !g || f.c.cap !== g.c.cap) return false;
    f.c.text.str = (f.c.text.str + ' ' + g.c.text.str).trim(); f.c.dur = g.c.start + g.c.dur - f.c.start; return remove(p, g.c.id);
  }
  /* Literal, case-insensitive. Returns the number of matches replaced. */
  function replaceAll(p, find, repl) {
    if (!String(find || '')) return 0; const re = new RegExp(String(find).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); let n = 0;
    list(p).forEach(({ c }) => { c.text.str = c.text.str.replace(re, () => { n++; return String(repl || ''); }); });
    list(p).forEach(({ c }) => { if (!c.text.str.trim()) remove(p, c.id); });
    return n;
  }
  function positionAll(p, y) { const l = list(p); l.forEach(({ c }) => { c.tf.x = 0; c.tf.y = y; }); return l.length; }
  function toVTT(p) { const s = M.toSRT(p); return s ? 'WEBVTT\n\n' + s.replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2') : ''; }
  root.EdCaptionOps = { list, setText, remove, split, merge, replaceAll, positionAll, toVTT };
  if (typeof module !== 'undefined') module.exports = root.EdCaptionOps;
})(typeof window !== 'undefined' ? window : globalThis);
