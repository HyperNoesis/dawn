/* Browsing the bundled libraries: transitions (GPU), stickers. Search, categories, favourites; lists load only when opened. */
(function (root) {
  'use strict';
  const U = root.EdUI, GL = root.EdGL, M = U && U.M;
  if (!U || !GL || !U.PANELS.transition || !U.PANELS.sticker) return;
  const S = U.S, h = U.h, PANELS = U.PANELS, edit = U.edit, toast = U.toast;
  const PAGE = 36, STICKER_PAGE = 80;
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch (e) { return []; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: favourites last this visit */ } };
  const view = { cat: 'All', q: '', n: PAGE, sCat: '', sQ: '', sN: STICKER_PAGE };

  const css = document.createElement('style');
  css.textContent = '.libbar{display:flex;gap:6px;overflow-x:auto;margin:8px 0;padding-bottom:2px}.libbar .chip{flex:none}.tile canvas.trd{width:100%;aspect-ratio:16/9;border-radius:6px}' +
    '.tilewrap .fav{position:absolute;right:2px;top:2px;width:28px;height:28px;min-width:0;min-height:0;padding:0;border:0;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;font-size:14px}.tilewrap .fav.on{color:#D6AD70}' +
    '.tile.st{aspect-ratio:1;justify-content:center;padding:6px}.tile.st svg{width:100%;height:100%}.tilewrap{position:relative;display:flex;flex-direction:column}';
  document.head.append(css);

  /* Draw a box into the list; typing must not rebuild the whole sheet, or the keyboard closes. */
  function search(value, label, on) {
    const inp = h('input', { class: 'txt', type: 'search', value, placeholder: label, 'aria-label': label });
    inp.addEventListener('input', () => on(inp.value.trim().toLowerCase()));
    return inp;
  }

  /* ---------- transitions ---------- */
  let sample = null;
  function preview(id, cv) {
    if (!sample) sample = [root.EdPreviews.scene('a').cv, root.EdPreviews.scene('b').cv];
    const x = cv.getContext('2d'); if (!GL.draw(x, id, 0.5, sample[0], sample[1], cv.width, cv.height)) x.drawImage(sample[0], 0, 0);
  }
  const base = PANELS.transition.build;
  PANELS.transition.build = function (body) {
    base.call(this, body);
    const grid = body.querySelector('.grid.tr'); if (!grid) return;
    const c = U.selClip().c, favs = new Set(read('genesis.fav.tr'));
    const list = h('div', { class: 'grid tr', 'data-lib': 'transitions' }), more = h('button', { class: 'btn', onclick: () => { view.n += PAGE; fill(); } }, 'Show more'), count = h('p', { class: 'mut' }, 'Loading transitions…'), cats = h('div', { class: 'libbar', role: 'group', 'aria-label': 'Transition categories' });
    const apply = (id) => {
      edit(() => { if (root.EdTrans) root.EdTrans.retype(c, id); else c.tr = { type: id, dur: c.tr ? c.tr.dur : 0.6 }; });
      S.eng.t = Math.max(0, c.start - Math.max(0.5, c.tr.dur)); S.eng.play(); U.updPlay(); setTimeout(() => { if (S.eng.playing) { S.eng.pause(); U.updPlay(); } }, 1800);
    };
    function fill() {
      const all = GL.all().filter((t) => (view.q ? (t.n + ' ' + t.cat).toLowerCase().includes(view.q) : view.cat === 'All' || (view.cat === 'Favourites' ? favs.has(t.id) : t.cat === view.cat)));
      count.textContent = all.length ? all.length + ' transitions' : view.cat === 'Favourites' && !view.q ? 'Tap the star on a transition to keep it here.' : 'Nothing matches. Try another word.';
      list.textContent = '';
      all.slice(0, view.n).forEach((t) => {
        const cv = h('canvas', { class: 'trd', width: 96, height: 54 });
        const star = h('button', { class: 'fav' + (favs.has(t.id) ? ' on' : ''), 'aria-label': 'Favourite ' + t.n, 'aria-pressed': String(favs.has(t.id)), onclick: () => { if (favs.has(t.id)) favs.delete(t.id); else favs.add(t.id); write('genesis.fav.tr', Array.from(favs)); if (root.EdTrans) U.renderSheet(); else fill(); } }, '★');
        list.append(h('div', { class: 'tilewrap' }, h('button', { class: 'tile trt' + (c.tr && c.tr.type === t.id ? ' on' : ''), 'data-tr': t.id, onclick: () => apply(t.id) }, cv, h('span', null, t.n)), star));
        preview(t.id, cv);
      });
      more.hidden = all.length <= view.n;
    }
    function chipsFill() {
      cats.textContent = '';
      ['All', 'Favourites'].concat(Array.from(new Set(GL.all().map((t) => t.cat))).sort()).forEach((k) => cats.append(h('button', { class: 'chip' + (view.cat === k ? ' on' : ''), onclick: () => { view.cat = k; view.n = PAGE; chipsFill(); fill(); } }, k)));
    }
    body.append(h('div', { class: 'sect' }, 'Library'), search(view.q, 'Search transitions', (q) => { view.q = q; view.n = PAGE; fill(); }), cats, count, list, more);
    more.hidden = true;
    GL.load().then(() => { chipsFill(); fill(); }, () => { count.textContent = 'The transition library could not load. Connect once, then it works offline.'; });
  };

  /* ---------- stickers ---------- */
  const DIR = 'assets/library/stickers/', cache = {};
  const json = (f) => cache[f] || (cache[f] = fetch(DIR + f + '.json').then((r) => { if (!r.ok) throw new Error('not available'); return r.json(); }).catch((e) => { delete cache[f]; throw e; }));
  const label = (n) => n.replace(/-/g, ' ');
  const svgOf = (pack, n, size) => '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + pack.w + ' ' + pack.h + '">' + pack.icons[n] + '</svg>';
  /* The engine decodes bitmaps, not SVG, so a sticker becomes a 512px PNG in the project: it then works offline and exports like any picture. */
  async function addSticker(pack, n) {
    const url = URL.createObjectURL(new Blob([svgOf(pack, n, 512)], { type: 'image/svg+xml' }));
    try {
      const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('This sticker could not be drawn.')); img.src = url; });
      const cv = document.createElement('canvas'); cv.width = cv.height = 512; cv.getContext('2d').drawImage(img, 0, 0, 512, 512);
      const blob = await new Promise((ok) => cv.toBlob(ok, 'image/png'));
      await U.importBlobs([{ blob, name: label(n) + '.png' }], { overlay: true });
    } catch (e) { toast(e.message); } finally { URL.revokeObjectURL(url); }
  }
  const baseSt = PANELS.sticker.build;
  PANELS.sticker.build = function (body) {
    baseSt.call(this, body);
    const f = U.selClip(); if (f && f.c.shape) return;
    const list = h('div', { class: 'grid em', 'data-lib': 'stickers' }), more = h('button', { class: 'btn', onclick: () => { view.sN += STICKER_PAGE; fill(); } }, 'Show more'), count = h('p', { class: 'mut' }, 'Loading stickers…'), cats = h('div', { class: 'libbar', role: 'group', 'aria-label': 'Sticker categories' });
    let index = [], ticket = 0;
    async function fill() {
      const mine = ++ticket;
      const hits = [];
      index.forEach((cat) => { if (view.sQ || cat.id === view.sCat) cat.names.forEach((n) => { if (!view.sQ || view.sQ.split(/\s+/).every((w) => label(n).includes(w))) hits.push([cat.id, n]); }); });
      const shown = hits.slice(0, view.sN);
      try {
        const packs = {}; for (const id of new Set(shown.map((x) => x[0]))) packs[id] = await json(id);
        if (mine !== ticket) return;
        list.textContent = '';
        shown.forEach(([cat, n]) => { const b = h('button', { class: 'tile st', 'data-sticker': n, 'aria-label': label(n), title: label(n), onclick: () => addSticker(packs[cat], n) }); b.innerHTML = svgOf(packs[cat], n, 44).replace(/id="/g, 'id="' + n + '-').replace(/url\(#/g, 'url(#' + n + '-').replace(/href="#/g, 'href="#' + n + '-'); list.append(b); });
        count.textContent = hits.length ? hits.length + (hits.length === 1 ? ' sticker' : ' stickers') : 'Nothing matches. Try another word.';
        more.hidden = hits.length <= view.sN;
      } catch (e) { count.textContent = 'These stickers could not load. Connect once, then they work offline.'; }
    }
    function chipsFill() {
      cats.textContent = '';
      index.forEach((c) => cats.append(h('button', { class: 'chip' + (view.sCat === c.id ? ' on' : ''), onclick: () => { view.sCat = c.id; view.sN = STICKER_PAGE; chipsFill(); fill(); } }, c.n)));
    }
    const box = h('div', null, h('div', { class: 'sect' }, 'Sticker library'), search(view.sQ, 'Search stickers', (q) => { view.sQ = q; view.sN = STICKER_PAGE; fill(); }), cats, count, list, more);
    more.hidden = true; body.prepend(box);
    json('index').then((d) => { index = d; if (!index.some((c) => c.id === view.sCat)) view.sCat = (index.find((c) => c.id.startsWith('smileys')) || index[0]).id; chipsFill(); fill(); }, () => { count.textContent = 'The sticker library could not load. Connect once, then it works offline.'; });
  };

  /* ---------- filters (415 looks): categories, search, favourites; the thumbnail is the real frame through the look ---------- */
  const FPAGE = 40, fview = { cat: 'All', q: '', n: FPAGE };
  const baseF = PANELS.filters.build;
  PANELS.filters.build = function (body) {
    baseF.call(this, body);
    const old = body.querySelector('.grid.fl'); if (!old || !M.FILTERS.length) return;
    const tg = U.ui.mediaTargets(); if (!tg.length) return;
    const favs = new Set(read('genesis.fav.fl')), cur = tg[0].filter.id, url = old.querySelector('.fthumb') && old.querySelector('.fthumb').style.backgroundImage;
    const list = h('div', { class: 'grid fl', 'data-lib': 'filters' }), more = h('button', { class: 'btn', onclick: () => { fview.n += FPAGE; fill(); } }, 'Show more'), count = h('p', { class: 'mut' }), cats = h('div', { class: 'libbar', role: 'group', 'aria-label': 'Filter categories' });
    const full = (f) => { const o = {}; M.ADJ_KEYS.forEach((k) => { o[k] = f.a[k] || 0; }); return o; };
    function fill() {
      const all = M.FILTERS.filter((f) => (fview.q ? (f.n + ' ' + f.cat).toLowerCase().includes(fview.q) : fview.cat === 'All' || (fview.cat === 'Favourites' ? favs.has(f.id) : f.cat === fview.cat)));
      count.textContent = all.length ? all.length + (all.length === 1 ? ' filter' : ' filters') : fview.cat === 'Favourites' && !fview.q ? 'Tap the star on a filter to keep it here.' : 'Nothing matches. Try another word.';
      list.textContent = '';
      all.slice(0, fview.n).forEach((f) => {
        const star = h('button', { class: 'fav' + (favs.has(f.id) ? ' on' : ''), 'aria-label': 'Favourite ' + f.n, 'aria-pressed': String(favs.has(f.id)), onclick: () => { if (favs.has(f.id)) favs.delete(f.id); else favs.add(f.id); write('genesis.fav.fl', Array.from(favs)); fill(); } }, '★');
        list.append(h('div', { class: 'tilewrap' }, h('button', { class: 'tile ft' + (tg[0].filter.id === f.id ? ' on' : ''), 'data-filter': f.id, onclick: () => edit(() => tg.forEach((c) => { c.filter = { id: f.id, k: 100 }; })) }, h('div', { class: 'fthumb', style: (url ? 'background-image:' + url + ';' : '') + 'filter:' + M.cssFilter(full(f)) }), h('span', null, f.n)), star));
      });
      more.hidden = all.length <= fview.n;
    }
    function chipsFill() {
      cats.textContent = '';
      ['All', 'Favourites'].concat(Array.from(new Set(M.FILTERS.map((f) => f.cat)))).forEach((k) => cats.append(h('button', { class: 'chip' + (fview.cat === k ? ' on' : ''), onclick: () => { fview.cat = k; fview.n = FPAGE; chipsFill(); fill(); } }, k)));
    }
    old.replaceWith(h('div', null, search(fview.q, 'Search filters', (q) => { fview.q = q; fview.n = FPAGE; fill(); }), cats, count, list, more));
    chipsFill(); fill();
  };

  /* ---------- effects (14 classic + the GPU library): categories, search, favourites ---------- */
  const XPAGE = 36, xview = { cat: 'All', q: '', n: XPAGE };
  const baseX = PANELS.effects.build;
  PANELS.effects.build = function (body) {
    baseX.call(this, body);
    const old = body.querySelector('.grid.fx'); if (!old || M.FX.length < 20) return;
    const favs = new Set(read('genesis.fav.fx')), f0 = U.ui.sc(), cur = f0 && f0.c.type === 'fx' ? f0.c : null;
    const list = h('div', { class: 'grid fx', 'data-lib': 'effects' }), more = h('button', { class: 'btn', onclick: () => { xview.n += XPAGE; fill(); } }, 'Show more'), count = h('p', { class: 'mut' }), cats = h('div', { class: 'libbar', role: 'group', 'aria-label': 'Effect categories' });
    const pick = (fx) => {
      const g0 = U.ui.sc(), c0 = g0 && g0.c.type === 'fx' ? g0.c : null;
      if (c0) edit(() => { c0.fx = fx.id; }); else edit(() => { const c = M.fxClip(S.eng.t, fx.id); M.addClip(S.p, c); S.sel = c.id; });
      const g = U.ui.sc(); if (g) U.ui.previewAt(g.c.start, 1500);
    };
    function fill() {
      const all = M.FX.filter((f) => (xview.q ? (f.n + ' ' + f.cat).toLowerCase().includes(xview.q) : xview.cat === 'All' || (xview.cat === 'Favourites' ? favs.has(f.id) : f.cat === xview.cat)));
      count.textContent = all.length ? all.length + (all.length === 1 ? ' effect' : ' effects') : xview.cat === 'Favourites' && !xview.q ? 'Tap the star on an effect to keep it here.' : 'Nothing matches. Try another word.';
      list.textContent = '';
      all.slice(0, xview.n).forEach((fx) => {
        const star = h('button', { class: 'fav' + (favs.has(fx.id) ? ' on' : ''), 'aria-label': 'Favourite ' + fx.n, 'aria-pressed': String(favs.has(fx.id)), onclick: () => { if (favs.has(fx.id)) favs.delete(fx.id); else favs.add(fx.id); write('genesis.fav.fx', Array.from(favs)); fill(); } }, '★');
        list.append(h('div', { class: 'tilewrap' }, h('button', { class: 'tile fxt' + (cur && cur.fx === fx.id ? ' on' : ''), 'data-fx': fx.id, onclick: () => pick(fx) }, (root.EdPreviews ? root.EdPreviews.tile('fx', fx.id) : h('i', { class: 'fxd' })), h('span', null, fx.n)), star));
      });
      more.hidden = all.length <= xview.n;
    }
    function chipsFill() {
      cats.textContent = '';
      ['All', 'Favourites'].concat(Array.from(new Set(M.FX.map((f) => f.cat)))).forEach((k) => cats.append(h('button', { class: 'chip' + (xview.cat === k ? ' on' : ''), onclick: () => { xview.cat = k; xview.n = XPAGE; chipsFill(); fill(); } }, k)));
    }
    old.replaceWith(h('div', null, search(xview.q, 'Search effects', (q) => { xview.q = q; xview.n = XPAGE; fill(); }), cats, count, list, more));
    chipsFill(); fill();
  };
  root.EdLibraryUI = { addSticker, svgOf };
})(typeof window !== 'undefined' ? window : globalThis);
