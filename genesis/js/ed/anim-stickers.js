/* Animated stickers in the Stickers panel. Art: Noto Animated Emoji (c) Google, CC BY 4.0. */
(function () {
  const U = window.EdUI; if (!U || !U.PANELS.sticker) return;
  const DIR = 'assets/library/animated/', base = U.PANELS.sticker.build; let names = null;
  async function add(n) {
    const blob = await (await fetch(DIR + n + '.webp')).blob(), had = new Set(U.M.mainTrack(U.S.p).clips.map((c) => c.id));
    await U.importBlobs([{ blob, name: n + '.webp' }], { overlay: true });
    U.edit(() => U.S.p.tracks.forEach((t) => t.clips.forEach((c) => { if (t.kind === 'overlay' && !had.has(c.id) && U.S.p.assets[c.assetId] && U.S.p.assets[c.assetId].name === n + '.webp') { c.tf.s = 0.35; c.tf.x = 0; c.tf.y = -0.2; } })));
  }
  U.PANELS.sticker.build = function (body) {
    const r = base.apply(this, arguments), grid = U.h('div', { class: 'grid em', 'data-lib': 'animated' });
    const find = U.h('input', { class: 'txt', type: 'search', placeholder: 'Search animated stickers', 'aria-label': 'Search animated stickers', oninput: () => { const q = find.value.trim().toLowerCase().replace(/\s+/g, '-'); grid.querySelectorAll('button').forEach((b) => { b.hidden = !b.getAttribute('aria-label').includes(q); }); } });
    body.prepend(U.h('div', null, U.h('small', null, 'ANIMATED · art by Google, CC BY 4.0'), find, grid));
    (names ? Promise.resolve(names) : fetch(DIR + 'index.json').then((x) => x.json())).then((l) => {
      names = l; l.forEach((n) => grid.append(U.h('button', { class: 'tile e', 'aria-label': n, onclick: () => add(n).catch((e) => U.toast(e.message)) }, U.h('img', { src: DIR + n + '.webp', alt: '', width: 40, height: 40, loading: 'lazy' }))));
    }).catch(() => grid.append('Animated stickers need a connection the first time.'));
    return r;
  };
})();
