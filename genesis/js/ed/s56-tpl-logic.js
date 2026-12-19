/* 3.21: F564 lock parts of a template, F565 template gallery, F566 search and categories (pure logic; the screen is s56-tpl.js).
   Lock = the template's text, sticker and effect layers go into their own locked tracks, so whoever fills the template cannot move or
   delete them by accident. It is a soft lock: the track lock button in the timeline undoes it on purpose. */
(function (root) {
  'use strict';
  const CATS = ['Vlog', 'Cinematic', 'Promo', 'Photo story', 'Text-led'], ALL_CATS = CATS.concat(['Mine']);

  function guessCat(t) {
    const slots = t.slots || [], layers = t.layers || [], photos = slots.filter((s) => s.type === 'image').length;
    if (slots.length && photos === slots.length) return t.ratio === '1:1' ? 'Promo' : 'Photo story';
    if (!slots.length && layers.length) return 'Text-led';
    if (t.ratio === '16:9' || t.ratio === '21:9') return 'Cinematic';
    if (t.ratio === '1:1' || t.ratio === '4:5') return 'Promo';
    return 'Vlog';
  }
  /* every template gets a category, tags and a mine flag (built-in ids start with b-) */
  function normalise(t) {
    const o = Object.assign({}, t); o.mine = !String(o.id).startsWith('b-'); o.cat = o.cat || (o.mine ? 'Mine' : guessCat(o)); o.tags = Array.isArray(o.tags) ? o.tags : []; return o;
  }
  function tagsFor(name, t) {
    const words = String(name || '').toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2), sl = t.slots || [], extra = [t.ratio || ''];
    if (sl.some((s) => s.type === 'image')) extra.push('photo'); if (sl.some((s) => s.type === 'video')) extra.push('video');
    return [...new Set(words.concat(extra.filter(Boolean)))].slice(0, 8);
  }
  const hay = (t) => [t.name, t.cat, t.ratio, (t.tags || []).join(' '), (t.slots || []).map((s) => (s.type === 'image' ? 'photo' : 'video')).join(' '), t.locks && t.locks.layers ? 'locked' : '', t.mine ? 'mine' : ''].join(' ').toLowerCase();
  const inCat = (t, c) => !c || c === 'All' || (c === 'Mine' ? !!t.mine : t.cat === c);
  /* every word typed must appear in the name, category, ratio, tags or kind of clips */
  function search(list, q, cat) { const tok = String(q || '').toLowerCase().split(/\s+/).filter(Boolean); return list.filter((t) => inCat(t, cat) && tok.every((k) => hay(t).includes(k))); }
  function counts(list) { const o = { All: list.length }; ALL_CATS.forEach((c) => { o[c] = list.filter((t) => inCat(t, c)).length; }); return o; }

  /* a saved template: V.toTemplate plus category, tags and (optionally) locked layers */
  function makeTemplate(V, p, name, opts) {
    opts = opts || {}; const t = V.toTemplate(p, name);
    if (opts.cat && opts.cat !== 'Mine') t.cat = opts.cat;
    if (opts.lock) t.layers.forEach((l) => { l.tplLock = true; });
    t.locks = { layers: opts.lock ? t.layers.length : 0 }; t.tags = tagsFor(name, t); return t;
  }
  /* after V.fromTemplate: move locked layers into their own locked tracks. Returns how many layers are locked. */
  function applyLocks(p, M) {
    let n = 0;
    p.tracks.slice().forEach((tr) => {
      if (tr.kind === 'main') return; const lk = tr.clips.filter((c) => c.tplLock); if (!lk.length) return;
      n += lk.length;
      if (lk.length === tr.clips.length) { tr.locked = true; tr.lock = true; tr.tplLocked = true; return; }
      const nt = M.clone(tr); nt.id = M.uid('t'); nt.clips = lk; nt.locked = true; nt.lock = true; nt.tplLocked = true;
      tr.clips = tr.clips.filter((c) => !c.tplLock); p.tracks.splice(p.tracks.indexOf(tr) + 1, 0, nt);
    });
    return n;
  }

  /* twelve more built-in starters, same shape as V.BUILTIN */
  function builtins(M) {
    const T = M.TEXT_TEMPLATES || []; if (!T.length) return [];
    const lay = (i, s, d) => { const c = M.templateClip(0, T[i % T.length]); c.start = s; c.dur = d; const o = M.clone(c); delete o.id; return o; };
    const slot = (type, dur, fit, f, tr) => { const s = { type, dur, fit }; if (f) s.filter = { id: f, k: 70 }; if (tr) s.tr = { type: tr, dur: 0.4 }; return s; };
    const seq = (n, type, dur, fit, f, tr) => Array.from({ length: n }, (_, i) => slot(type, dur, fit, f, i ? tr : null));
    const blur = { type: 'blur', color: '#000000' }, black = { type: 'color', color: '#000000' }, dark = { type: 'color', color: '#17130D' };
    const def = (id, name, ratio, cat, tags, bg, slots, layers) => ({ id: 'b-' + id, name, ratio, fps: 30, bg, slots, layers, skipped: 0, created: 0, cat, tags });
    return [
      def('reel', 'Fast reel', '9:16', 'Vlog', ['quick', 'shorts'], blur, seq(4, 'video', 2.5, 'fill', 'warm', 'slideL'), [lay(0, 0.3, 2)]),
      def('talk', 'Talking head', '9:16', 'Vlog', ['talk', 'interview'], blur, seq(1, 'video', 10, 'fit'), [lay(1, 0.5, 3), lay(2, 6, 3)]),
      def('travel', 'Travel diary', '16:9', 'Vlog', ['trip', 'holiday'], black, seq(3, 'video', 5, 'fill', 'warm', 'zoom'), [lay(3, 0.5, 2.5)]),
      def('trailer', 'Film trailer', '16:9', 'Cinematic', ['movie', 'dramatic'], black, seq(3, 'video', 5, 'fit', 'cine', 'black'), [lay(5, 0.8, 3), lay(4, 10, 3)]),
      def('letterbox', 'Letterbox story', '21:9', 'Cinematic', ['wide', 'film'], black, seq(2, 'video', 6, 'fit', 'cine', 'black'), [lay(5, 1, 3)]),
      def('moody', 'Moody portrait', '4:5', 'Cinematic', ['portrait', 'dark'], black, seq(1, 'image', 6, 'fill', 'cine'), [lay(1, 0.5, 3)]),
      def('product', 'Product spotlight', '1:1', 'Promo', ['shop', 'ad'], dark, seq(3, 'image', 3, 'fill', 'punch', 'zoom'), [lay(3, 0.4, 2.4)]),
      def('sale', 'Sale announcement', '9:16', 'Promo', ['offer', 'discount'], blur, seq(2, 'video', 4, 'fill', 'punch', 'slideL'), [lay(2, 0.3, 3), lay(3, 4.3, 3)]),
      def('slideshow', 'Photo slideshow', '9:16', 'Photo story', ['memories', 'album'], blur, seq(6, 'image', 2.5, 'fill', 'warm', 'zoom'), [lay(0, 0.3, 2)]),
      def('collage', 'Photo story reel', '4:5', 'Photo story', ['pictures', 'gallery'], dark, seq(4, 'image', 3, 'fill', 'punch'), [lay(1, 0.3, 2)]),
      def('title', 'Big title card', '9:16', 'Text-led', ['heading', 'intro'], dark, [], [lay(0, 0.3, 4), lay(1, 0.8, 3.5)]),
      def('quote', 'Quote card', '1:1', 'Text-led', ['words', 'saying'], dark, [], [lay(2, 0.3, 5)])
    ];
  }
  const api = { CATS, ALL_CATS, guessCat, normalise, tagsFor, search, counts, makeTemplate, applyLocks, builtins };
  root.EdTplLogic = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
