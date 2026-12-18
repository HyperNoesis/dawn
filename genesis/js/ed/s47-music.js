/* Music in the Audio panel: Discover (Audius), Free for video (ccMixter), Saved, and a mini player.
   Logic and the shape of each service's answer: s47-music-logic.js. Nothing is bundled and nothing is stored on a server. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdMusicLogic; if (!U || !U.PANELS.audio || !L) return;
  const h = U.h, toast = U.toast, KEY = 'genesis.music.saved', PAGE = 30;
  const view = { tab: 'discover', genre: '', q: '', src: 'all', usable: false };
  const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v : []; } catch (_) { return []; } };
  const write = (v) => { try { localStorage.setItem(KEY, JSON.stringify(v.slice(0, 200))); } catch (_) { /* private mode: not kept */ } };
  const cache = new Map();
  const audio = new Audio(); audio.preload = 'none'; let queue = [], cur = null, onTick = () => {};

  async function json(url) {
    if (cache.has(url)) return cache.get(url);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12000);
    try {
      const r = await fetch(url, { signal: ctl.signal });
      if (!r.ok) throw new Error(r.status === 429 ? 'Too many searches. Try again in a minute.' : 'The music service did not answer (' + r.status + ').');
      const d = await r.json(); cache.set(url, d); return d;
    } catch (e) { throw e.name === 'AbortError' ? new Error('The music service is too slow right now.') : e instanceof TypeError ? new Error('Music needs a connection.') : e; } finally { clearTimeout(timer); }
  }
  const qs = (o) => new URLSearchParams(Object.keys(o).filter((k) => o[k] !== '' && o[k] != null).reduce((a, k) => (a[k] = o[k], a), {})).toString();

  async function audius(offset) {
    const base = { limit: PAGE, offset, app_name: L.APP };
    const d = await json(L.AUDIUS + (view.q ? '/v1/tracks/search?' + qs(Object.assign({ query: view.q }, base)) : '/v1/tracks/trending?' + qs(Object.assign({ time: 'week', genre: view.genre }, base))));
    return (d.data || []).map(L.fromAudius).filter(Boolean);
  }
  /* "Free to use": keep paging Audius until enough tracks with a free licence turn up (most tracks are all rights reserved) */
  async function audiusUsable(offset) {
    let out = [], o = offset, n = 0; while (out.length < PAGE / 2 && n++ < 4) { const got = await audius(o); if (!got.length) break; out = out.concat(got.filter((t) => t.licence.free)); o += PAGE; }
    return { got: out, next: o };
  }
  async function mixter() {
    const d = await json('https://ccmixter.org/api/query?' + qs(view.q ? { f: 'json', limit: 30, sort: 'rank', search: view.q, search_type: 'any' } : { f: 'json', limit: 30, sort: 'rank', tags: 'instrumental' }));
    return (Array.isArray(d) ? d : []).map(L.fromMixter).filter(Boolean);
  }
  async function freeTracks() {
    const jobs = [['ccmixter', mixter]];
    const done = await Promise.allSettled(jobs.map(([, f]) => f())), ok = done.filter((x) => x.status === 'fulfilled');
    if (!ok.length) throw done[0].reason;
    return L.mixFree(ok.map((x) => x.value));
  }

  /* ---------- player ---------- */
  function play(t, list) {
    if (cur && cur.id === t.id && !audio.paused) { audio.pause(); return; }
    if (!(cur && cur.id === t.id)) { cur = t; queue = list || [t]; audio.src = t.stream; }
    audio.play().catch(() => { toast('This track could not be played. Try another.'); });
    onTick();
  }
  audio.addEventListener('ended', () => { const i = queue.findIndex((x) => cur && x.id === cur.id); if (i >= 0 && queue[i + 1]) play(queue[i + 1], queue); else onTick(); });
  ['play', 'pause', 'timeupdate', 'loadedmetadata', 'error'].forEach((e) => audio.addEventListener(e, () => onTick()));

  async function add(t, btn) {
    if (!t.licence.free && !(await U.confirmBox('No free licence stated', 'The artist keeps their rights to "' + t.title + '". Only add it if you have their permission, or the video stays private. The credit is copied for you.', 'I have permission'))) return;
    btn.disabled = true; const label = btn.textContent; btn.textContent = '…';
    try {
      const r = await fetch(t.stream); if (!r.ok) throw new Error('x');
      await U.importBlobs([{ blob: await r.blob(), name: L.fileName(t.title) + '.' + t.ext }], { at: U.S.eng.t, audio: true });
      try { await navigator.clipboard.writeText(L.credit(t)); toast('Added. Credit copied: paste it in your post.'); } catch (_) { toast('Added. Credit: ' + L.credit(t)); }
    } catch (_) { toast('This track could not be downloaded here. Try another.'); }
    btn.disabled = false; btn.textContent = label;
  }

  function section() {
    let saved = read(), items = [], ticket = 0, offset = 0, timer = 0;
    const list = h('div', { 'data-lib': 'browse' }), note = h('p', { class: 'mut small', 'aria-live': 'polite' }), foot = h('p', { class: 'mut small' }),
      more = h('button', { class: 'btn', hidden: true, 'data-act': 'more', onclick: () => load(true) }, 'Show more');
    /* mini player */
    const pTitle = h('b'), pSub = h('span', { class: 'mut small' }), pBtn = h('button', { class: 'btn', 'data-act': 'player-toggle', 'aria-label': 'Play or pause', onclick: () => cur && play(cur, queue) }, '▶'),
      pNext = h('button', { class: 'btn', 'aria-label': 'Next track', onclick: () => { const i = queue.findIndex((x) => cur && x.id === cur.id); if (queue[i + 1]) play(queue[i + 1], queue); } }, '⏭'),
      pSeek = h('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Position', style: 'width:100%', oninput: () => { if (audio.duration) audio.currentTime = audio.duration * pSeek.value / 1000; } }),
      bar = h('div', { class: 'sfxrow', 'data-box': 'player', hidden: true, style: 'position:sticky;top:0;z-index:2;background:var(--bg,#111);flex-wrap:wrap' }, h('div', { class: 'nm' }, pTitle, pSub), pBtn, pNext, h('div', { style: 'flex-basis:100%' }, pSeek));
    onTick = () => {
      bar.hidden = !cur; if (!cur) return; pTitle.textContent = cur.title; pSub.textContent = cur.artist + ' · ' + L.mmss(audio.currentTime) + (audio.duration ? ' / ' + L.mmss(audio.duration) : '');
      pBtn.textContent = audio.paused ? '▶' : '⏸'; if (audio.duration && document.activeElement !== pSeek) pSeek.value = Math.round(1000 * audio.currentTime / audio.duration);
      list.querySelectorAll('[data-play]').forEach((b) => { b.textContent = cur.id === b.dataset.play && !audio.paused ? '⏸' : '▶'; });
    };

    function row(t) {
      const isSaved = () => saved.some((x) => x.id === t.id);
      const cover = t.cover ? h('img', { src: t.cover, alt: '', loading: 'lazy', style: 'width:52px;height:52px;border-radius:8px;flex:none;object-fit:cover', onerror: function () { this.replaceWith(root.EdCovers.art(t.title, t.artist)); } }) : root.EdCovers.art(t.title, t.artist);
      const heart = h('button', { class: 'fav' + (isSaved() ? ' on' : ''), 'data-act': 'save', 'aria-label': 'Save ' + t.title, 'aria-pressed': String(isSaved()), onclick: () => {
        saved = isSaved() ? saved.filter((x) => x.id !== t.id) : [t].concat(saved); write(saved); heart.textContent = isSaved() ? '♥' : '♡'; heart.classList.toggle('on', isSaved()); heart.setAttribute('aria-pressed', String(isSaved()));
        if (view.tab === 'saved') load(); } }, isSaved() ? '♥' : '♡');
      return h('div', { class: 'sfxrow', 'data-track': t.title, 'data-src': t.src }, cover,
        h('div', { class: 'nm' }, h('b', null, t.title), h('span', { class: 'mut small' }, t.artist + (t.dur ? ' · ' + L.mmss(t.dur) : '')), h('span', { class: 'mut small', 'data-licence': t.licence.free ? 'free' : 'locked' }, (t.licence.free ? '✓ ' : '⚠ ') + t.licence.label)),
        h('button', { class: 'btn', 'data-play': t.id, 'aria-label': 'Play ' + t.title, onclick: () => play(t, items) }, cur && cur.id === t.id && !audio.paused ? '⏸' : '▶'), heart,
        h('button', { class: 'btn', 'data-act': 'add-track', onclick: (e) => add(t, e.currentTarget) }, 'Add'));
    }
    async function load(append) {
      const mine = ++ticket; if (!append) { offset = 0; items = []; list.textContent = ''; }
      more.hidden = true; note.textContent = 'Loading…';
      foot.textContent = view.tab === 'discover' ? 'Music from independent artists on Audius. Listening is free. Tap “Free to use” to see only tracks whose artist allows them in videos. Tracks marked ⚠ are not free: ask the artist first.'
        : view.tab === 'free' ? 'From ccMixter. These can go in your video, even a monetised one, if you credit the artist. The credit is copied when you add a track.' : 'Tracks you saved on this device.';
      try {
        let got;
        if (view.tab === 'saved') { got = saved.filter((t) => !view.q || (t.title + ' ' + t.artist).toLowerCase().includes(view.q.toLowerCase())); }
        else if (view.tab === 'discover' && view.usable) { const r = await audiusUsable(offset); got = r.got; offset = r.next - PAGE; } else if (view.tab === 'discover') got = await audius(offset); else got = await freeTracks();
        if (mine !== ticket) return;
        const seen = new Set(items.map((t) => t.id)); got = got.filter((t) => !seen.has(t.id) && seen.add(t.id)); items = items.concat(got); got.forEach((t) => list.append(row(t)));
        offset += PAGE; more.hidden = view.tab !== 'discover' || got.length < PAGE / 2;
        note.textContent = items.length ? '' : view.tab === 'saved' ? 'Tap ♡ on a track to keep it here.' : 'Nothing found. Try another word.';
      } catch (e) { if (mine === ticket) note.textContent = e.message || 'Music is not available right now.'; }
    }
    const chipRow = h('div', { class: 'libbar' });
    function chips() {
      chipRow.textContent = '';
      const set = view.tab === 'discover' ? [['free:', 'Free to use'], ['', 'Trending']].concat(L.GENRES.map((g) => [g, g]), [['q:afrobeats', 'Afrobeats']]) : view.tab === 'free' ? [['q:chill', 'Chill'], ['q:epic', 'Epic'], ['q:happy', 'Happy'], ['q:dark', 'Dark'], ['q:piano', 'Piano'], ['q:afrobeat', 'Afrobeat']] : [];
      set.forEach(([k, name]) => {
        const isFree = k === 'free:', query = k.startsWith('q:') ? k.slice(2) : null, on = isFree ? view.usable : query ? view.q === query : view.tab === 'discover' ? !view.q && view.genre === k : view.src === k && !view.q;
        chipRow.append(h('button', { class: 'chip' + (on ? ' on' : ''), 'data-chip': k, onclick: () => { if (isFree) { view.usable = !view.usable; } else if (query) { view.q = query; inp.value = query; } else { view.q = ''; inp.value = ''; if (view.tab === 'discover') view.genre = k; else view.src = k; } chips(); load(); } }, name));
      });
    }
    const inp = h('input', { class: 'txt', type: 'search', value: view.q, placeholder: 'Search songs or artists', 'aria-label': 'Search music', oninput: () => { clearTimeout(timer); timer = setTimeout(() => { view.q = inp.value.trim(); chips(); load(); }, 500); } });
    const tabs = h('div', { class: 'libbar' }, [['discover', 'Discover'], ['free', 'Free for video'], ['saved', 'Saved']].map(([k, t]) => h('button', { class: 'chip' + (view.tab === k ? ' on' : ''), 'data-music-tab': k, onclick: (e) => { view.tab = k; view.q = ''; inp.value = ''; tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b === e.currentTarget)); chips(); load(); } }, t)));
    chips(); load(); onTick();
    return h('div', { 'data-box': 'browse' }, h('div', { class: 'sect' }, 'Music'), bar, inp, tabs, chipRow, note, list, more, foot);
  }
  const base = U.PANELS.audio.build;
  U.PANELS.audio.build = function (body) { const r = base.apply(this, arguments); body.prepend(section()); return r; };
})(window);
