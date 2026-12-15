/* Step 1.13: caption operations. Captions are text clips carrying `cap`. Pure; unit-tested in Node. */
(function (root) {
  'use strict';
  const M = root.EdModel || require('./model.js');
  const list = (p) => { const out = []; p.tracks.forEach((tr) => tr.clips.forEach((c) => { if (c.cap && c.type === 'text') out.push({ tr, c }); })); return out.sort((a, b) => a.c.start - b.c.start); };
  const get = (p, id) => list(p).find((x) => x.c.id === id);
  function setText(p, id, str) { const f = get(p, id), s = String(str || '').trim(); if (!f || !s) return false; if (s !== f.c.text.str) { delete f.c.text.spans; delete f.c.words; } f.c.text.str = s; return true; }
  function remove(p, id) { const f = get(p, id); if (!f) return false; f.tr.clips.splice(f.tr.clips.indexOf(f.c), 1); return true; }
  /* Split in two; the time is shared by character count. */
  function split(p, id) {
    const f = get(p, id); if (!f) return false; const c = f.c, ws = String(c.text.str).trim().split(/\s+/); if (ws.length < 2 || c.dur < 0.3) return false;
    const n = Math.ceil(ws.length / 2), a = ws.slice(0, n).join(' '), b = ws.slice(n).join(' '), d = c.dur * a.length / (a.length + b.length);
    const two = M.clone(c); two.id = M.uid('c'); two.start = c.start + d; two.dur = c.dur - d; two.text.str = b; c.text.str = a; c.dur = d;
    if (c.words && c.words.length === ws.length) { two.words = c.words.slice(n).map((q) => [Math.max(0, q[0] - d), Math.max(0, q[1] - d)]); c.words = c.words.slice(0, n); } else { delete two.words; delete c.words; }
    if (c.text.spans) { const cut = a.replace(/\s+/g, '').length; two.text.spans = c.text.spans.filter((s) => s.b > cut).map((s) => Object.assign({}, s, { a: Math.max(0, s.a - cut), b: s.b - cut })); c.text.spans = c.text.spans.filter((s) => s.a < cut).map((s) => Object.assign({}, s, { b: Math.min(cut, s.b) })); }
    if (c.text.str2) { const w2 = c.text.str2.split(/\s+/), m = Math.round(w2.length * a.length / (a.length + b.length)); c.text.str2 = w2.slice(0, m).join(' '); two.text.str2 = w2.slice(m).join(' '); }
    f.tr.clips.splice(f.tr.clips.indexOf(c) + 1, 0, two); return true;
  }
  function merge(p, id) {
    const all = list(p), i = all.findIndex((x) => x.c.id === id), f = all[i], g = all[i + 1]; if (!f || !g || f.c.cap !== g.c.cap) return false;
    const x = f.c, y = g.c, off = y.start - x.start, ink = x.text.str.replace(/\s+/g, '').length;
    if (x.words && y.words) x.words = x.words.concat(y.words.map((q) => [q[0] + off, q[1] + off])); else delete x.words;
    if (x.text.spans || y.text.spans) x.text.spans = (x.text.spans || []).concat((y.text.spans || []).map((s) => Object.assign({}, s, { a: s.a + ink, b: s.b + ink })));
    if (x.text.str2 || y.text.str2) x.text.str2 = ((x.text.str2 || '') + ' ' + (y.text.str2 || '')).trim();
    f.c.text.str = (f.c.text.str + ' ' + g.c.text.str).trim(); f.c.dur = g.c.start + g.c.dur - f.c.start; return remove(p, g.c.id);
  }
  /* Literal, case-insensitive. Returns the number of matches replaced. */
  function replaceAll(p, find, repl) {
    if (!String(find || '')) return 0; const re = new RegExp(String(find).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); let n = 0;
    list(p).forEach(({ c }) => { const was = c.text.str; c.text.str = was.replace(re, () => { n++; return String(repl || ''); }); if (c.text.str !== was) { delete c.text.spans; delete c.words; } });
    list(p).forEach(({ c }) => { if (!c.text.str.trim()) remove(p, c.id); });
    return n;
  }
  function positionAll(p, y) { const l = list(p); l.forEach(({ c }) => { c.tf.x = 0; c.tf.y = y; }); return l.length; }
  function toVTT(p) { const s = M.toSRT(p); return s ? 'WEBVTT\n\n' + s.replace(/(\d\d:\d\d:\d\d),(\d{3})/g, '$1.$2') : ''; }
  /* F316: mark the word that carries each caption: a number, else the longest word that is not filler grammar */
  const STOP = new Set('about after again also and are because been before being but can come could did does doing down during each even from going have having here how into just like made make many more most much must only other over really said same should some such than that their them then there these they thing things this those through today under very want was way well were what when where which while who why will with would you your'.split(' '));
  function keywords(str) {
    const words = String(str || '').split(/\s+/).filter(Boolean), score = words.map((w) => { const b = w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ''); if (/\p{N}/u.test(b)) return 100 + b.length; return b.length >= 4 && !STOP.has(b) ? b.length : 0; });
    const want = Math.max(1, Math.round(words.length / 5));
    return score.map((s, i) => [s, i]).filter((q) => q[0] > 0).sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, want).map((q) => q[1]).sort((a, b) => a - b);
  }
  /* span over word number i, counted in letters without spaces */
  function wordSpan(str, i) { const ws = String(str).split(/\s+/).filter(Boolean), len = (s) => Array.from(s).length; const a = ws.slice(0, i).reduce((n, w) => n + len(w), 0); return { a, b: a + len(ws[i] || '') }; }
  function highlight(c, color) {
    const kept = (c.text.spans || []).filter((s) => !s.auto);
    const auto = color ? keywords(c.text.str).map((i) => Object.assign(wordSpan(c.text.str, i), { color, bold: true, auto: true })) : [];
    c.text.spans = auto.concat(kept); /* styles picked by hand win */
    return auto.length;
  }
  const highlightAll = (p, color) => list(p).reduce((n, { c }) => n + highlight(c, color), 0);
  /* F328: put second-language words or lines (timeline seconds) under the caption they overlap most */
  function pairSecond(p, items, capId) {
    const l = list(p).filter((q) => !capId || q.c.cap === capId); if (!l.length) return 0; const got = new Map();
    items.forEach((it) => {
      let best = null, score = -Infinity;
      l.forEach(({ c }) => { const over = Math.min(it.end, c.start + c.dur) - Math.max(it.start, c.start); if (over > score) { score = over; best = c; } });
      if (best && score > -0.5 && String(it.text || '').trim()) { if (!got.has(best)) got.set(best, []); got.get(best).push(String(it.text).trim()); }
    });
    got.forEach((words, c) => { c.text.str2 = words.join(' '); });
    return got.size;
  }
  const clearSecond = (p) => list(p).reduce((n, { c }) => { if (c.text.str2) { delete c.text.str2; return n + 1; } return n; }, 0);
  root.EdCaptionOps = { keywords, wordSpan, highlight, highlightAll, pairSecond, clearSecond, list, setText, remove, split, merge, replaceAll, positionAll, toVTT };
  if (typeof module !== 'undefined') module.exports = root.EdCaptionOps;
})(typeof window !== 'undefined' ? window : globalThis);
