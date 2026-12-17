/* Music browser: "Trending" shows the current chart and search with covers and artists (Apple,
   30-second previews, never added to a video, never saved). "Free to use" searches Openverse for
   full tracks whose licence allows commercial use and editing, and those can be added. */
(function (root) {
  'use strict';
  const U = window.EdUI; if (!U || !U.PANELS.audio) return;
  const h = U.h;
  const view = { tab: 'trend', q: '', country: 'ng' };
  const cache = new Map();
  let player = null, playBtn = null;
  const stop = () => { if (player) player.pause(); if (playBtn) playBtn.textContent = '▶'; player = playBtn = null; };

  async function json(url) {
    if (cache.has(url)) return cache.get(url);
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status === 429 || r.status === 403 ? 'Search limit reached. Try again in a minute.' : 'The music service did not answer.');
    const d = await r.json(); cache.set(url, d); return d;
  }
  const big = (u) => (u || '').replace(/\/\d+x\d+bb/, '/200x200bb');
  async function chart() {
    const d = await json('https://itunes.apple.com/' + view.country + '/rss/topsongs/limit=50/json');
    return ((d.feed && d.feed.entry) || []).map((e) => {
      const links = [].concat(e.link || []).map((l) => l.attributes || {});
      const img = e['im:image'] || [];
      return { title: e['im:name'].label, artist: e['im:artist'].label, cover: big(img.length && img[img.length - 1].label),
        preview: (links.find((l) => /^audio/.test(l.type)) || {}).href, store: (links.find((l) => l.rel === 'alternate') || {}).href };
    });
  }
  async function appleSearch(q) {
    const d = await json('https://itunes.apple.com/search?' + new URLSearchParams({ term: q, media: 'music', entity: 'song', limit: 25, country: view.country.toUpperCase() }));
    return (d.results || []).map((x) => ({ title: x.trackName, artist: x.artistName, cover: big(x.artworkUrl100), preview: x.previewUrl, store: x.trackViewUrl }));
  }
  async function free(q) {
    const d = await json('https://api.openverse.org/v1/audio/?' + new URLSearchParams({ q: q || 'afrobeat', license_type: 'commercial,modification', category: 'music', page_size: 20 }));
    return (d.results || []).map((x) => ({ title: x.title, artist: x.creator || 'Unknown artist', cover: x.thumbnail, preview: x.url, url: x.url, ext: x.filetype || 'mp3',
      licence: 'CC ' + String(x.license || '').toUpperCase(), credit: x.attribution || (x.title + ' by ' + (x.creator || 'unknown') + ' (' + x.foreign_landing_url + ')') }));
  }

  function row(s) {
    const img = s.cover ? h('img', { src: s.cover, alt: '', loading: 'lazy', style: 'width:52px;height:52px;border-radius:8px;flex:none;object-fit:cover', onerror: function () { this.replaceWith(root.EdCovers.art(s.title, s.artist)); } })
      : root.EdCovers.art(s.title, s.artist);
    const play = h('button', { class: 'btn', 'aria-label': 'Play ' + s.title, onclick: async () => {
      const same = playBtn === play; stop(); if (same || !s.preview) return;
      player = new Audio(s.preview); playBtn = play; play.textContent = '■'; player.onended = stop;
      try { await player.play(); } catch (_) { stop(); U.toast('Could not play this one.'); }
    } }, '▶');
    let action;
    if (view.tab === 'trend') action = h('a', { class: 'btn', href: s.store || '#', target: '_blank', rel: 'noopener', 'data-act': 'store' }, 'Apple Music');
    else action = h('button', { class: 'btn', 'data-act': 'add-free', onclick: async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = '…';
      try {
        const r = await fetch(s.url); if (!r.ok) throw new Error('x');
        await U.importBlobs([{ blob: await r.blob(), name: (s.title || 'song').replace(/[^\w ,.-]/g, '').slice(0, 60) + '.' + s.ext }], { at: U.S.eng.t, audio: true });
        try { await navigator.clipboard.writeText(s.credit); U.toast('Added. Credit copied: paste it in your post.'); } catch (_) { U.toast('Added. Credit: ' + s.credit); }
      } catch (_) { U.toast('This track cannot be downloaded here. Try another.'); }
      b.disabled = false; b.textContent = 'Add';
    } }, 'Add');
    return h('div', { class: 'sfxrow', 'data-track': s.title }, img, h('div', { class: 'nm' }, h('b', null, s.title),
      h('span', { class: 'mut small' }, s.artist + (s.licence ? ' · ' + s.licence : ''))), play, action);
  }

  function section() {
    const list = h('div', { 'data-lib': 'browse' }), note = h('p', { class: 'mut small' }, ''), foot = h('p', { class: 'mut small' }, '');
    let ticket = 0, timer = 0;
    async function load() {
      const mine = ++ticket, trend = view.tab === 'trend'; stop(); list.textContent = ''; note.textContent = 'Loading…';
      foot.textContent = trend ? 'Previews provided courtesy of iTunes. They cannot be added to your video: pick the song inside TikTok, Instagram or YouTube when you post.'
        : 'From Openverse. These can go in your video. Credit the artist when you post.';
      try {
        const items = trend ? await (view.q ? appleSearch(view.q) : chart()) : await free(view.q);
        if (mine !== ticket) return;
        items.forEach((s) => list.append(row(s)));
        note.textContent = items.length ? (trend && !view.q ? 'Top songs in Nigeria right now' : '') : 'Nothing found. Try another name.';
      } catch (e) { if (mine === ticket) note.textContent = e instanceof TypeError ? 'Music search needs a connection.' : e.message; }
    }
    const inp = h('input', { class: 'txt', type: 'search', value: view.q, placeholder: 'Search song or artist', 'aria-label': 'Search music', oninput: () => { clearTimeout(timer); timer = setTimeout(() => { view.q = inp.value.trim(); load(); }, 600); } });
    const tabs = h('div', { class: 'libbar' }, [['trend', 'Trending'], ['free', 'Free to use']].map(([k, t]) => h('button', { class: 'chip' + (view.tab === k ? ' on' : ''), 'data-tab': k, onclick: (e) => { view.tab = k; tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); load(); } }, t)));
    load();
    return h('div', { 'data-box': 'browse' }, h('div', { class: 'sect' }, 'Music'), inp, tabs, note, list, foot);
  }
  const base = U.PANELS.audio.build;
  U.PANELS.audio.build = function (body) { stop(); const r = base.apply(this, arguments); body.prepend(section()); return r; };
})(window);
