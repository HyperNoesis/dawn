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
      edit(() => { c.tr = { type: id, dur: c.tr ? c.tr.dur : 0.6 }; });
      S.eng.t = Math.max(0, c.start - Math.max(0.5, c.tr.dur)); S.eng.play(); U.updPlay(); setTimeout(() => { if (S.eng.playing) { S.eng.pause(); U.updPlay(); } }, 1800);
    };
    function fill() {
      const all = GL.all().filter((t) => (view.q ? (t.n + ' ' + t.cat).toLowerCase().includes(view.q) : view.cat === 'All' || (view.cat === 'Favourites' ? favs.has(t.id) : t.cat === view.cat)));
      count.textContent = all.length ? all.length + ' transitions' : view.cat === 'Favourites' && !view.q ? 'Tap the star on a transition to keep it here.' : 'Nothing matches. Try another word.';
      list.textContent = '';
      all.slice(0, view.n).forEach((t) => {
        const cv = h('canvas', { class: 'trd', width: 96, height: 54 });
        const star = h('button', { class: 'fav' + (favs.has(t.id) ? ' on' : ''), 'aria-label': 'Favourite ' + t.n, 'aria-pressed': String(favs.has(t.id)), onclick: () => { if (favs.has(t.id)) favs.delete(t.id); else favs.add(t.id); write('genesis.fav.tr', Array.from(favs)); fill(); } }, '★');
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
  /* ---------- category chips over long grids: effects, colour looks, text templates ---------- */
  function group(grid, of, key, first) {
    const tiles = Array.from(grid.children), groups = tiles.map((t) => of(t) || first); if (new Set(groups).size < 2) return;
    const bar = h('div', { class: 'libbar', role: 'group', 'aria-label': 'Categories' });
    const show = (g) => { view[key] = g; tiles.forEach((t, i) => { t.style.display = groups[i] === g ? '' : 'none'; }); Array.from(bar.children).forEach((b) => b.classList.toggle('on', b.textContent === g)); };
    Array.from(new Set(groups)).forEach((g) => bar.append(h('button', { class: 'chip', onclick: () => show(g) }, g)));
    grid.before(bar); show(groups.includes(view[key]) ? view[key] : groups[0]);
  }
  const wrapPanel = (name, fn) => { const b = PANELS[name] && PANELS[name].build; if (b) PANELS[name].build = function (body) { b.call(this, body); fn(body); }; };
  wrapPanel('effects', (body) => { const g = body.querySelector('.grid.fx'); if (g) group(g, (t) => (M.FX[Array.from(g.children).indexOf(t)] || {}).cat, 'fxCat', 'Basics'); });
  wrapPanel('filters', (body) => { const g = body.querySelector('[data-lut]'), G = root.EdGpu; if (g && G) group(g.parentNode, (t) => { const l = G.LOOKS.find((x) => 'b:' + x.id === t.dataset.lut); return l && l.group; }, 'lutCat', 'Basics'); });
  wrapPanel('text', (body) => { const g = body.querySelector('[data-tpl]'); if (g) group(g.parentNode, (t) => (M.TEXT_TEMPLATES.find((x) => x.n === t.dataset.tpl) || {}).group, 'txCat', 'Basics'); });
  root.EdLibraryUI = { addSticker, svgOf };
})(typeof window !== 'undefined' ? window : globalThis);
