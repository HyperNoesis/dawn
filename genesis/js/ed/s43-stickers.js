/* Sticker packs on top of the Stickers panel: Genesis motion stickers (own Lottie art, assets/library/motion) and
   Fluent 3D emoji (c) Microsoft, MIT (assets/library/stickers3d). Both lists load only when the panel opens. */
(function (root) {
  'use strict';
  const U = window.EdUI; if (!U || !U.PANELS.sticker) return;
  const M = U.M, h = U.h, base = U.PANELS.sticker.build, PAGE = 12, cache = {};
  const json = (u) => cache[u] || (cache[u] = fetch(u).then((r) => { if (!r.ok) throw new Error('This sticker needs a connection the first time.'); return r.json(); }).catch((e) => { delete cache[u]; throw e; }));
  const MOTION = 'assets/library/motion/', THREE = 'assets/library/stickers3d/';
  /* width of each kind on the canvas, as a share of the frame */
  const WIDTH = { Social: 0.62, Words: 0.5, Arrows: 0.3, Marks: 0.45, Celebrate: 0.8, Bars: 0.7 };

  async function addMotion(s) {
    const data = await json(MOTION + s.id + '.json');
    U.edit(() => { const c = M.shapeClip(U.S.eng.t, 'lottie'); c.sticker = '✦'; c.shape = { kind: 'lottie', w: WIDTH[s.c] || 0.5, data }; M.addClip(U.S.p, c); U.S.sel = c.id; });
  }
  async function add3d(code, name) {
    const r = await fetch(THREE + code + '.webp'); if (!r.ok) throw new Error('This sticker needs a connection the first time.');
    const file = name.replace(/[^\w -]/g, '') + '.webp', had = new Set();
    U.S.p.tracks.forEach((t) => t.clips.forEach((c) => had.add(c.id)));
    await U.importBlobs([{ blob: await r.blob(), name: file }], { overlay: true });
    U.edit(() => U.S.p.tracks.forEach((t) => t.clips.forEach((c) => { if (t.kind === 'overlay' && !had.has(c.id)) { c.tf.s = 0.35; c.tf.x = 0; c.tf.y = -0.2; } })));
  }

  /* motion thumbnails are drawn from the animation itself, only when scrolled into view */
  const seen = window.IntersectionObserver ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { seen.unobserve(e.target); paint(e.target); } })) : null;
  async function paint(cv) {
    try {
      const d = await json(MOTION + cv.dataset.id + '.json'), x = cv.getContext('2d');
      x.clearRect(0, 0, cv.width, cv.height); x.save(); x.translate(cv.width / 2, cv.height / 2);
      root.EdLottie.draw(x, d, 1.2, Math.min(cv.width, cv.height * d.w / d.h) * 0.96); x.restore();
    } catch (_) { /* the button still works and reports the problem when tapped */ }
  }

  function section(key, title, load) {
    const view = { cat: null, q: '', n: PAGE };
    const cats = h('div', { class: 'libbar', role: 'group', 'aria-label': title + ' categories' });
    const grid = h('div', { class: 'grid em', 'data-lib': key }), note = h('p', { class: 'mut small' }, 'Loading…');
    const more = h('button', { class: 'btn', hidden: true, onclick: () => { view.n += PAGE * 3; fill(); } }, 'Show more');
    let groups = null;
    if (key === 'motion') grid.style.gridTemplateColumns = 'repeat(3, 1fr)'; /* wide buttons must stay readable */
    function fill() {
      const words = view.q.split(/\s+/).filter(Boolean);
      const hits = [];
      groups.forEach((g) => { if (words.length || g.n === view.cat) g.items.forEach((it) => { if (words.every((w) => it.label.toLowerCase().includes(w))) hits.push(it); }); });
      grid.textContent = '';
      hits.slice(0, view.n).forEach((it) => grid.append(h('button', { class: 'tile st', title: it.label, 'aria-label': it.label, 'data-item': it.id, onclick: () => it.add().catch((e) => U.toast(e.message)) }, it.thumb())));
      note.textContent = hits.length ? hits.length + ' stickers' : 'Nothing matches. Try another word.';
      more.hidden = hits.length <= view.n;
      cats.querySelectorAll('button').forEach((b) => b.classList.toggle('on', !words.length && b.textContent === view.cat));
    }
    const find = h('input', { class: 'txt', type: 'search', placeholder: 'Search ' + title.toLowerCase(), 'aria-label': 'Search ' + title.toLowerCase(), oninput: () => { if (!groups) return; view.q = find.value.trim().toLowerCase(); view.n = PAGE; fill(); } });
    load().then((g) => {
      groups = g; view.cat = g[0].n;
      g.forEach((x) => cats.append(h('button', { class: 'chip', onclick: () => { view.cat = x.n; view.q = ''; find.value = ''; view.n = PAGE; fill(); } }, x.n)));
      fill();
    }).catch((e) => { note.textContent = e.message; });
    return h('div', null, h('div', { class: 'sect' }, title), find, cats, note, grid, more);
  }

  const motion = () => json(MOTION + 'index.json').then((d) => {
    const by = new Map();
    d.stickers.forEach((s) => {
      if (!by.has(s.c)) by.set(s.c, []);
      by.get(s.c).push({ id: s.id, label: s.n, add: () => addMotion(s), thumb: () => { const cv = h('canvas', { width: 240, height: 160, 'data-id': s.id, style: 'width:100%;height:auto;background:#2a2d35;border-radius:8px' }); if (seen) seen.observe(cv); else paint(cv); return cv; } });
    });
    return Array.from(by, ([n, items]) => ({ n, items }));
  });
  const three = () => json(THREE + 'index.json').then((d) => d.groups.map((g) => ({ n: g.n, items: g.items.map(([code, name]) => ({ id: code, label: name, add: () => add3d(code, name), thumb: () => h('img', { src: THREE + code + '.webp', alt: '', width: 48, height: 48, loading: 'lazy' }) })) })));

  U.PANELS.sticker.build = function (body) {
    const r = base.apply(this, arguments);
    const f = U.selClip(); if (f && f.c.shape) return r;
    body.prepend(section('motion', 'Motion stickers', motion), section('three', '3D stickers', three));
    return r;
  };
})(window);
