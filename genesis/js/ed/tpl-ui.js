/* Text template panel: categories, search, favourites, live tiles. One tap adds every layer, grouped. */
(function (root) {
  'use strict';
  const U = root.EdUI, X = root.EdTplLib, T = root.EdText, G = root.EdGraphics;
  if (!U || !X || !T || !U.PANELS.text) return;
  const h = U.h, S = U.S, M = U.M, toast = U.toast, PAGE = 18, W = 180, H = 225;
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: favourites last this visit */ } };
  const view = { cat: 'All', q: '', n: PAGE };
  const css = document.createElement('style');
  css.textContent = '.grid.tpl{grid-template-columns:repeat(auto-fill,minmax(100px,1fr))}.tile.tpl{padding:0;overflow:hidden}.tile.tpl canvas{width:100%;aspect-ratio:4/5;display:block;border-radius:8px;background:linear-gradient(160deg,#3b4a5a,#1a1d24)}';
  document.head.append(css);

  /* the tile is drawn by the same text code as the preview, shown in its settled state */
  function paint(cv, tp) {
    const x = cv.getContext('2d'); x.clearRect(0, 0, W, H);
    X.clips(M, tp, 0, '4:5').forEach((c) => {
      const px = c.tf.x, py = c.tf.y;
      if (c.shape) { x.save(); x.translate(W / 2 + px * W, H / 2 + py * H); x.rotate(c.tf.r * Math.PI / 180); x.globalAlpha = c.tf.o; G.drawShape(x, c.shape.kind, c.shape.w * W, c.shape.h * W, { fill: c.shape.fill, strokeWidth: (c.shape.strokeW || 0) * W / 360 }); x.restore(); return; }
      T.draw(x, c, { w: W, h: H, an: { a: 1, s: 1, dx: 0, dy: 0, rot: 0, chars: 1, glitch: false, stag: '', pin: 1 }, lt: 1, ease: M.ease, back: M.ease, tri: () => 0, px, py, rot: 0, scale: 1, alpha: 1 });
    });
  }
  const draw = (cv, tp) => { paint(cv, tp); Promise.all(X.fontsOf(tp).map(T.load)).then(() => paint(cv, tp)); };

  function add(tp) {
    const start = S.eng.t; let made = [];
    Promise.all(X.fontsOf(tp).map(T.load)).then(() => S.eng.refresh());
    U.edit(() => { made = X.clips(M, tp, start, S.p.ratio); made.forEach((c) => M.addClip(S.p, c, { at: c.start })); const first = made.find((c) => c.type === 'text'); S.sel = first.id; S.sub = 'text'; });
    S.eng.t = start; S.eng.play(); U.updPlay(); setTimeout(() => { if (S.eng.playing) { S.eng.pause(); U.updPlay(); } }, 1600);
    toast(made.length + ' layers added. Tap any one to edit it');
  }

  const base = U.PANELS.text.build;
  U.PANELS.text.build = function (body) {
    base.call(this, body);
    const sel = U.selClip(); if (sel && sel.c.type === 'text') return;
    const favs = new Set(read('genesis.fav.tpl')), all = X.all(), list = h('div', { class: 'grid tx tpl', 'data-lib': 'templates' }), cats = h('div', { class: 'libbar', role: 'group', 'aria-label': 'Template categories' }), count = h('p', { class: 'mut' }, ''), more = h('button', { class: 'btn', onclick: () => { view.n += PAGE; fill(); } }, 'Show more');
    const inp = h('input', { class: 'txt', type: 'search', value: view.q, placeholder: 'Search templates (sale, birthday, news...)', 'aria-label': 'Search templates' });
    inp.addEventListener('input', () => { view.q = inp.value.trim().toLowerCase(); view.n = PAGE; fill(); });
    function fill() {
      const words = view.q.split(/\s+/).filter(Boolean);
      const rows = all.filter((t) => (words.length ? words.every((w) => (t.n.toLowerCase() + ' ' + t.tags).includes(w)) : view.cat === 'All' || (view.cat === 'Favourites' ? favs.has(t.id) : t.cat === view.cat)));
      /* "All" walks across categories so the first page is not one category */
      if (!words.length && view.cat === 'All') { const at = new Map(); rows.forEach((t) => at.set(t, rows.filter.call(all, (q) => q.cat === t.cat).indexOf(t))); rows.sort((a, b) => at.get(a) - at.get(b)); }
      count.textContent = rows.length ? rows.length + ' templates' : view.cat === 'Favourites' && !words.length ? 'Tap the star on a template to keep it here.' : 'Nothing matches. Try another word.';
      list.textContent = '';
      rows.slice(0, view.n).forEach((t) => {
        const cv = h('canvas', { width: W, height: H });
        const star = h('button', { class: 'fav' + (favs.has(t.id) ? ' on' : ''), 'aria-label': 'Favourite ' + t.n, 'aria-pressed': String(favs.has(t.id)), onclick: () => { if (favs.has(t.id)) favs.delete(t.id); else favs.add(t.id); write('genesis.fav.tpl', Array.from(favs)); fill(); } }, '★');
        list.append(h('div', { class: 'tilewrap' }, h('button', { class: 'tile tpl', 'data-tplid': t.id, 'aria-label': t.cat + ': ' + t.n, onclick: () => add(t) }, cv), star));
        draw(cv, t);
      });
      more.hidden = rows.length <= view.n;
    }
    function chips() { cats.textContent = ''; ['All', 'Favourites'].concat(X.cats()).forEach((k) => cats.append(h('button', { class: 'chip' + (view.cat === k ? ' on' : ''), onclick: () => { view.cat = k; view.q = ''; inp.value = ''; view.n = PAGE; chips(); fill(); } }, k))); }
    body.append(h('div', { class: 'sect' }, 'Template library'), inp, cats, count, list, more);
    chips(); fill();
  };
})(window);
