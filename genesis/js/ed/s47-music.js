/* One focused Audius music browser inside the Editor's Audio panel.
   Audius content is streamed for preview only. This module never downloads,
   caches, or inserts Audius audio into a project. Use Import audio for files
   whose video-sync/export rights you already hold. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdMusicLogic;
  if (!U || !U.PANELS || !U.PANELS.audio || !L) return;

  const h = U.h, toast = U.toast, PAGE = L.PAGE_SIZE || 20;
  const audio = new Audio();
  audio.preload = 'none';
  let current = null, request = null, tick = () => {};
  const responseCache = new Map();

  function apiKey() {
    const cfg = root.VS && root.VS.config;
    return cfg && typeof cfg.audiusApiKey === 'string' ? cfg.audiusApiKey.trim() : '';
  }

  function endpoint(query, genre, offset) {
    const key = query ? '/v1/tracks/search' : '/v1/tracks/trending';
    const url = new URL(key, L.API);
    url.searchParams.set('limit', String(PAGE));
    url.searchParams.set('offset', String(offset || 0));
    url.searchParams.set('app_name', L.APP);
    if (query) {
      url.searchParams.set('query', query);
      url.searchParams.set('sortMethod', 'relevant');
    } else {
      url.searchParams.set('time', 'week');
    }
    if (genre) url.searchParams.set('genre', genre);
    return url.href;
  }

  async function fetchTracks(query, genre, offset) {
    const url = endpoint(query, genre, offset);
    const key = apiKey();
    const cached = responseCache.get(url);
    if (cached && Date.now() - cached.at < 3 * 60 * 1000) return cached.tracks;
    if (request) request.abort();
    request = new AbortController();
    const controller = request;
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const headers = { Accept: 'application/json' };
      if (key) headers['x-api-key'] = key;
      const response = await fetch(url, {
        method: 'GET', headers, signal: controller.signal, cache: 'default'
      });
      if (!response.ok) {
        if (response.status === 429) throw new Error('Audius is busy. Try again shortly.');
        if (response.status === 401 || response.status === 403) throw new Error('Audius rejected the API key. Check the optional key in config.js.');
        throw new Error('Audius returned an error (' + response.status + ').');
      }
      const payload = await response.json();
      if (!payload || !Array.isArray(payload.data)) throw new Error('Audius returned an unexpected response.');
      const tracks = payload.data.map((track) => L.fromAudius(track, key)).filter(Boolean);
      responseCache.set(url, { at: Date.now(), tracks });
      if (responseCache.size > 60) responseCache.delete(responseCache.keys().next().value);
      return tracks;
    } catch (error) {
      if (error && error.name === 'AbortError') throw new Error('Audius took too long. Please try again.');
      if (error instanceof TypeError) throw new Error('Could not reach Audius. Check your connection.');
      throw error;
    } finally {
      clearTimeout(timer);
      if (request === controller) request = null;
    }
  }

  function stopPreview() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    current = null;
    tick();
  }

  function play(track) {
    if (current && current.id === track.id && !audio.paused) {
      audio.pause();
      return;
    }
    if (!current || current.id !== track.id) {
      current = track;
      audio.src = track.streamUrl;
      audio.load();
    }
    audio.play().catch(() => {
      toast('This track could not be streamed. Try another track.');
    });
    tick();
  }

  audio.addEventListener('play', () => tick());
  audio.addEventListener('pause', () => tick());
  audio.addEventListener('timeupdate', () => tick());
  audio.addEventListener('loadedmetadata', () => tick());
  audio.addEventListener('ended', () => { audio.currentTime = 0; tick(); });
  audio.addEventListener('error', () => {
    if (current) toast('Audius could not stream this track. Try another.');
    tick();
  });

  function section() {
    let query = '', genre = '', offset = 0, ticket = 0, timer = 0, tracks = [];
    const search = h('input', {
      class: 'txt', type: 'search', placeholder: 'Search songs or artists',
      'aria-label': 'Search Audius music', autocomplete: 'off',
      oninput: () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          query = search.value.trim();
          load(false);
        }, 350);
      }
    });
    const genreSelect = h('select', {
      class: 'music-genre', 'aria-label': 'Filter by genre'
    }, L.GENRES.map((item) => h('option', { value: item }, item || 'All genres')));
    const note = h('p', { class: 'music-status mut small', role: 'status', 'aria-live': 'polite' }, 'Loading Audius music…');
    const list = h('div', { class: 'music-results', 'data-audius-results': '1' });
    const more = h('button', {
      class: 'btn music-more', type: 'button', hidden: true,
      onclick: () => load(true)
    }, 'Load more');

    const pCover = h('div', { class: 'music-player-cover', 'aria-hidden': 'true' }, '♪');
    const pTitle = h('b', { class: 'music-player-title' }, 'Nothing playing');
    const pArtist = h('span', { class: 'mut small music-player-artist' }, 'Choose a track to preview');
    const pToggle = h('button', {
      class: 'btn key music-player-toggle', type: 'button',
      'aria-label': 'Play or pause preview', onclick: () => {
        if (current) play(current);
      }
    }, '▶');
    const pCurrent = h('span', { class: 'mut small music-time' }, '0:00');
    const pDuration = h('span', { class: 'mut small music-time' }, '0:00');
    const pSeek = h('input', {
      class: 'music-seek', type: 'range', min: 0, max: 1000, value: 0,
      'aria-label': 'Preview position',
      oninput: () => {
        if (audio.duration && Number.isFinite(audio.duration)) {
          audio.currentTime = audio.duration * Number(pSeek.value) / 1000;
        }
      }
    });
    const player = h('div', { class: 'music-player', hidden: true },
      pCover,
      h('div', { class: 'music-player-main' },
        h('div', { class: 'music-player-copy' }, pTitle, pArtist),
        h('div', { class: 'music-progress' }, pCurrent, pSeek, pDuration)
      ),
      pToggle
    );

    tick = () => {
      player.hidden = !current;
      if (!current) return;
      pTitle.textContent = current.title;
      pArtist.textContent = current.artist;
      pCover.textContent = current.cover ? '' : '♪';
      pCover.style.backgroundImage = current.cover ? 'url("' + current.cover.replace(/["\\]/g, '') + '")' : '';
      pToggle.textContent = audio.paused ? '▶' : 'Ⅱ';
      pCurrent.textContent = L.time(audio.currentTime);
      pDuration.textContent = L.time(audio.duration || current.duration);
      if (audio.duration && Number.isFinite(audio.duration) && document.activeElement !== pSeek) {
        pSeek.value = String(Math.round(audio.currentTime / audio.duration * 1000));
      }
      list.querySelectorAll('[data-play-track]').forEach((button) => {
        button.textContent = button.dataset.playTrack === current.id && !audio.paused ? 'Ⅱ' : '▶';
        button.setAttribute('aria-label', button.dataset.playTrack === current.id && !audio.paused ? 'Pause preview' : 'Play preview');
      });
    };

    function row(track) {
      const artwork = track.cover
        ? h('img', { class: 'music-artwork', src: track.cover, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' })
        : h('div', { class: 'music-artwork music-artwork-fallback', 'aria-hidden': 'true' }, '♪');
      return h('article', { class: 'music-track', 'data-track-id': track.id },
        artwork,
        h('div', { class: 'music-track-copy' },
          h('b', { class: 'music-track-title' }, track.title),
          h('span', { class: 'music-track-artist mut small' }, track.artist),
          h('span', { class: 'music-track-meta mut small' }, [track.genre, L.time(track.duration)].filter(Boolean).join(' · ')),
          h('span', { class: 'music-track-rights mut small' },
            'Licence: ' + (track.license || 'Not supplied') +
            (track.downloadable ? ' · Downloads enabled on Audius' : '') +
            ' · Video export: rights not verified'
          )
        ),
        h('button', {
          class: 'btn music-track-play', type: 'button',
          'data-play-track': track.id, 'aria-label': 'Play preview',
          onclick: () => play(track)
        }, current && current.id === track.id && !audio.paused ? 'Ⅱ' : '▶'),
        h('a', {
          class: 'music-track-open', href: track.page, target: '_blank',
          rel: 'noopener noreferrer', 'aria-label': 'Open track on Audius'
        }, 'Open ↗')
      );
    }

    async function load(append) {
      const mine = ++ticket;
      if (!append) {
        offset = 0;
        tracks = [];
        list.textContent = '';
      }
      more.hidden = true;
      note.textContent = 'Loading…';
      try {
        const found = await fetchTracks(query, genre, offset);
        if (mine !== ticket) return;
        const seen = new Set(tracks.map((track) => track.id));
        const fresh = found.filter((track) => !seen.has(track.id) && seen.add(track.id));
        tracks = tracks.concat(fresh);
        fresh.forEach((track) => list.append(row(track)));
        offset += PAGE;
        more.hidden = fresh.length < PAGE;
        note.textContent = tracks.length ? '' : (query ? 'No matches. Try a different search.' : 'No tracks are available right now.');
      } catch (error) {
        if (mine === ticket) note.textContent = error && error.message ? error.message : 'Audius is unavailable right now.';
      }
    }

    const top = h('div', { class: 'music-top' },
      h('div', { class: 'music-brand' },
        h('span', { class: 'music-eyebrow' }, 'MUSIC LIBRARY'),
        h('b', null, 'Discover on Audius'),
        h('span', { class: 'mut small' }, 'Search and preview music without leaving your edit.')
      ),
      h('a', { class: 'music-powered', href: 'https://audius.co/', target: '_blank', rel: 'noopener noreferrer' }, 'Audius ↗')
    );
    const controls = h('div', { class: 'music-controls' }, search, genreSelect);
    const resultsTitle = h('div', { class: 'music-results-title' }, 'Trending this week');
    const disclaimer = h('p', { class: 'music-disclaimer mut small' },
      'Audius tracks preview here by streaming. A track being streamable or downloadable does not by itself grant video-sync or export rights. Audius export remains disabled until Audius confirms this use is permitted under its API terms and the track licence. To add music now, import an audio file you own or have separately licensed for video use. Audius requires users aged 13–17 to have prior parent or legal-guardian permission.'
    );
    const wrap = h('section', { class: 'genesis-music' }, top, controls, player, resultsTitle, note, list, more, disclaimer);

    search.addEventListener('input', () => {
      resultsTitle.textContent = query ? 'Search results' : 'Trending this week';
    });
    genreSelect.addEventListener('change', () => {
      genre = genreSelect.value;
      resultsTitle.textContent = query ? 'Search results' : (genre || 'Trending this week');
      load(false);
    });

    load(false);
    tick();
    return wrap;
  }

  /* Keep the Audius library in the existing Audio panel, not a separate page. */
  const base = U.PANELS.audio.build;
  U.PANELS.audio.build = function (body) {
    const result = base.apply(this, arguments);
    body.prepend(section());
    return result;
  };
})(window);
