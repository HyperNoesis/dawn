/* Audius music discovery, preview, saved library and native timeline import.
   Stream previews only in the library; project audio uses native Genesis clips and export. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdMusicLogic;
  if (!U || !U.PANELS || !U.PANELS.audio || !L) return;

  const h = U.h, toast = U.toast, PAGE = L.PAGE_SIZE || 20;
  const audio = new Audio();
  audio.preload = 'none';
  audio.crossOrigin = 'anonymous';
  const STORE_KEY = 'genesis.audius.music-library.v2';
  let current = null, ticket = 0, requestController = null, playbackSequence = 0, tick = () => {};
  const library = readLibrary();

  function readLibrary() {
    try {
      const value = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      return { saved: Array.isArray(value.saved) ? value.saved : [], recent: Array.isArray(value.recent) ? value.recent : [] };
    } catch (_) { return { saved: [], recent: [] }; }
  }
  function writeLibrary() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(library)); } catch (_) { toast('Music library could not be saved on this device.'); }
  }
  function compact(track) {
    return {
      providerId: String(track.providerId), title: track.title, artist: track.artist,
      artistHandle: track.artistHandle || '', artistId: track.artistId || '',
      cover: track.cover || '', duration: track.duration || 0, genre: track.genre || '',
      mood: track.mood || '', plays: track.plays || 0, license: track.license || '',
      downloadable: !!track.downloadable, permittedKey: track.permittedKey !== false,
      videoExportEligible: !!track.videoExportEligible, rightsReason: track.rightsReason || '',
      copyrightLine: track.copyrightLine || '', producerCopyrightLine: track.producerCopyrightLine || '',
      page: track.page || L.trackPage('', track.providerId)
    };
  }
  function restoreTrack(item) {
    if (!item || !item.providerId) return null;
    const track = Object.assign({ provider: 'Audius', id: 'audius:' + item.providerId,
      isStreamable: true, isStreamGated: false, streamUrl: L.streamUrl(item.providerId) }, item);
    track.videoExportEligible = L.exportEligibility(track).allowed;
    track.rightsReason = L.exportEligibility(track).reason;
    return track;
  }
  function isSaved(id) { return library.saved.some((t) => t.providerId === String(id)); }
  function remember(track) {
    const item = compact(track);
    library.recent = [item].concat(library.recent.filter((t) => t.providerId !== item.providerId)).slice(0, 50);
    writeLibrary();
  }
  function toggleSaved(track) {
    const id = String(track.providerId);
    if (isSaved(id)) {
      library.saved = library.saved.filter((t) => t.providerId !== id);
    } else {
      library.saved.unshift(compact(track));
      library.saved = library.saved.slice(0, 150);
    }
    writeLibrary();
    return isSaved(id);
  }
  function setStatus(node, value) { if (node) node.textContent = value || ''; }
  function safeCover(value) { return L.httpsUrl(value) || ''; }

  function stopPreview() {
    playbackSequence++;
    try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (_) {}
    current = null;
    tick();
  }
  async function play(track) {
    if (current && current.providerId === track.providerId) {
      if (!audio.paused) { audio.pause(); tick(); return; }
      try { await audio.play(); remember(track); tick(); return; }
      catch (_) { /* Resolve a fresh stream URL below. */ }
    }
    const mine = ++playbackSequence;
    if (U.S && U.S.eng && U.S.eng.playing) {
      U.S.eng.pause();
      if (U.updPlay) U.updPlay();
    }
    const url = L.streamUrl(track.providerId);
    current = track;
    tick();
    audio.crossOrigin = 'anonymous';
    audio.src = url;
    audio.load();
    try {
      await audio.play();
      if (mine !== playbackSequence) return;
      remember(track);
      tick();
    } catch (error) {
      if (mine === playbackSequence) {
        stopPreview();
        toast('This Audius preview could not be started. Try another track.');
      }
    }
  }
  audio.addEventListener('play', () => tick());
  audio.addEventListener('pause', () => tick());
  audio.addEventListener('timeupdate', () => tick());
  audio.addEventListener('loadedmetadata', () => tick());
  audio.addEventListener('ended', () => { try { audio.currentTime = 0; } catch (_) {} tick(); });
  audio.addEventListener('error', () => {
    if (current) toast('Audius could not stream this track. Try another one.');
    tick();
  });

  /* A project playing takes over the audio stage; the independent catalogue
     preview must never be layered over timeline playback. */
  if (root.EdEngine && root.EdEngine.prototype && !root.EdEngine.prototype.__audiusPreviewSync) {
    const originalPlay = root.EdEngine.prototype.play;
    root.EdEngine.prototype.play = function () {
      stopPreview();
      return originalPlay.apply(this, arguments);
    };
    root.EdEngine.prototype.__audiusPreviewSync = true;
  }

  function section() {
    const view = { tab: 'discover', query: '', genre: '', offset: 0, playlist: null, artist: null, loading: false };
    let activeTracks = [], moreButton = null, searchTimer = 0;
    const tabs = [['discover','Discover'],['tracks','Tracks'],['playlists','Playlists'],['artists','Artists'],['saved','Saved'],['recent','Recent']];
    const shell = h('section', { class: 'genesis-music' });
    const top = h('div', { class: 'music-top' },
      h('div', { class: 'music-brand' },
        h('span', { class: 'music-eyebrow' }, 'MUSIC LIBRARY'),
        h('b', null, 'Find your sound'),
        h('span', { class: 'mut small' }, 'Discover, preview and add music to your Genesis timeline.')
      ),
      h('a', { class: 'music-powered', href: 'https://audius.co/', target: '_blank', rel: 'noopener noreferrer' }, 'Audius ↗')
    );
    const tabRow = h('div', { class: 'music-tabs', role: 'tablist', 'aria-label': 'Music library sections' });
    const search = h('input', {
      class: 'txt', type: 'search', placeholder: 'Search songs, artists or playlists',
      'aria-label': 'Search Audius music', autocomplete: 'off',
      oninput: () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          view.query = search.value.trim();
          if (view.tab === 'discover') view.tab = 'tracks';
          view.playlist = null; view.artist = null; view.offset = 0;
          renderTabs(); renderControls(); load(true);
        }, 300);
      }
    });
    const genre = h('select', { class: 'music-genre', 'aria-label': 'Filter by genre' },
      L.GENRES.map((item) => h('option', { value: item }, item || 'All genres')));
    const controls = h('div', { class: 'music-controls' }, search, genre);
    const status = h('p', { class: 'music-status mut small', role: 'status', 'aria-live': 'polite' }, 'Connecting to Audius…');
    const title = h('div', { class: 'music-results-title' }, 'Trending this week');
    const results = h('div', { class: 'music-results' });
    const more = h('button', { class: 'btn music-more', type: 'button', hidden: true }, 'Load more');
    more.addEventListener('click', () => loadMore());
    const pCover = h('div', { class: 'music-player-cover', 'aria-hidden': 'true' }, '♪');
    const pTitle = h('b', { class: 'music-player-title' }, 'Nothing playing');
    const pArtist = h('span', { class: 'mut small music-player-artist' }, 'Choose a track to preview');
    const pToggle = h('button', { class: 'btn key music-player-toggle', type: 'button', 'aria-label': 'Play or pause preview' }, '▶');
    const pStop = h('button', { class: 'btn music-player-stop', type: 'button', 'aria-label': 'Stop preview' }, '×');
    const pCurrent = h('span', { class: 'mut small music-time' }, '0:00');
    const pDuration = h('span', { class: 'mut small music-time' }, '0:00');
    const pSeek = h('input', { class: 'music-seek', type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Preview position' });
    const player = h('div', { class: 'music-player', hidden: true },
      pCover,
      h('div', { class: 'music-player-main' },
        h('div', { class: 'music-player-copy' }, pTitle, pArtist),
        h('div', { class: 'music-progress' }, pCurrent, pSeek, pDuration)
      ),
      pToggle, pStop
    );
    pToggle.addEventListener('click', async () => {
      if (!current) return;
      if (audio.paused) {
        try { await audio.play(); } catch (_) { toast('Preview could not be resumed.'); }
      } else audio.pause();
      tick();
    });
    pStop.addEventListener('click', stopPreview);
    pSeek.addEventListener('input', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) audio.currentTime = audio.duration * Number(pSeek.value) / 1000;
    });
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
      results.querySelectorAll('[data-play-track]').forEach((button) => {
        const active = button.dataset.playTrack === current.id && !audio.paused;
        button.textContent = active ? 'Ⅱ' : '▶';
        button.setAttribute('aria-label', active ? 'Pause preview' : 'Play preview');
      });
    };
    const disclaimer = h('p', { class: 'music-disclaimer mut small' },
      'Previews stream from Audius. Only tracks with explicit OML metadata can be inserted for video use; export re-checks current eligibility and preserves attribution. Alternative, restricted or unknown licences remain preview-only until separately cleared. Use Audius in line with its current account, age and parent/guardian permission requirements.'
    );
    shell.append(top, tabRow, controls, status, results, more, player, disclaimer);

    function renderTabs() {
      tabRow.textContent = '';
      tabs.forEach(([id,label]) => {
        const b = h('button', { class: 'music-tab' + (view.tab === id ? ' active' : ''), type: 'button', role: 'tab', 'aria-selected': String(view.tab === id) }, label);
        b.addEventListener('click', () => {
          view.tab = id; view.offset = 0; view.playlist = null; view.artist = null;
          if (id === 'saved' || id === 'recent') search.value = '';
          renderTabs(); renderControls(); load(true);
        });
        tabRow.append(b);
      });
    }
    function renderControls() {
      const show = ['discover','tracks','playlists','artists'].includes(view.tab);
      controls.hidden = !show;
      genre.hidden = !['discover','tracks'].includes(view.tab);
      if (view.query !== search.value.trim() && !['saved','recent'].includes(view.tab)) search.value = view.query;
      title.textContent = view.playlist ? view.playlist.title :
        view.artist ? view.artist.title :
        view.tab === 'saved' ? 'Your saved tracks' :
        view.tab === 'recent' ? 'Recently played' :
        view.tab === 'playlists' ? (view.query ? 'Playlist search results' : 'Trending playlists') :
        view.tab === 'artists' ? 'Artist search results' :
        view.query ? 'Search results' : (view.genre || 'Trending this week');
    }
    function coverNode(url, fallback) {
      const src = safeCover(url);
      return src ? h('img', { class: 'music-artwork', src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) :
        h('div', { class: 'music-artwork music-artwork-fallback', 'aria-hidden': 'true' }, fallback || '♪');
    }
    function trackRow(track) {
      const rights = L.exportEligibility(track);
      const playButton = h('button', {
        class: 'btn music-track-play', type: 'button', 'data-play-track': track.id,
        'aria-label': 'Play preview', onclick: () => play(track)
      }, current && current.id === track.id && !audio.paused ? 'Ⅱ' : '▶');
      const saved = h('button', { class: 'btn music-save', type: 'button', 'aria-pressed': String(isSaved(track.providerId)) }, isSaved(track.providerId) ? 'Saved' : 'Save');
      saved.addEventListener('click', () => {
        const value = toggleSaved(track);
        saved.textContent = value ? 'Saved' : 'Save';
        saved.setAttribute('aria-pressed', String(value));
        setStatus(status, value ? 'Added to your saved music.' : 'Removed from saved music.');
      });
      const add = h('button', { class: 'btn key music-add', type: 'button', disabled: !rights.allowed }, 'Add to timeline');
      add.title = rights.allowed ? rights.reason : rights.reason;
      add.addEventListener('click', async () => {
        add.disabled = true; setStatus(status, 'Adding music to your timeline…');
        try {
          stopPreview();
          await L.addToTimeline(track);
          remember(track);
          setStatus(status, 'Added to the timeline. Select the clip for timing, trim, fades, volume and EQ.');
        } catch (error) {
          setStatus(status, error && error.message ? error.message : 'This track could not be added.');
        } finally { add.disabled = !L.exportEligibility(track).allowed; }
      });
      const row = h('article', { class: 'music-track', 'data-track-id': track.id },
        coverNode(track.cover),
        h('div', { class: 'music-track-copy' },
          h('b', { class: 'music-track-title' }, track.title),
          h('span', { class: 'music-track-artist mut small' }, track.artist),
          h('span', { class: 'music-track-meta mut small' }, [track.genre, L.time(track.duration),
            track.downloadable ? 'Downloads enabled on Audius' : 'Downloads unavailable'].filter(Boolean).join(' · ')),
          h('span', { class: 'music-track-rights mut small' }, rights.reason)
        ),
        h('div', { class: 'music-track-actions' }, playButton, saved, add),
        h('a', { class: 'music-track-open', href: track.page, target: '_blank', rel: 'noopener noreferrer', 'aria-label': 'Open track on Audius' }, 'Audius ↗')
      );
      return row;
    }
    function playlistCard(item) {
      const card = h('button', { class: 'music-collection', type: 'button' },
        coverNode(item.cover, '♫'),
        h('b', null, item.title),
        h('span', { class: 'mut small' }, [item.artist, item.trackCount ? item.trackCount + ' tracks' : ''].filter(Boolean).join(' · ')));
      card.addEventListener('click', () => openPlaylist(item));
      return card;
    }
    function artistCard(item) {
      const card = h('button', { class: 'music-collection music-artist-card', type: 'button' },
        coverNode(item.cover, '♪'),
        h('b', null, item.title),
        h('span', { class: 'mut small' }, (item.verified ? 'Verified artist' : 'Artist') + (item.trackCount ? ' · ' + item.trackCount + ' tracks' : '')));
      card.addEventListener('click', () => openArtist(item));
      return card;
    }
    function renderGrid(items, kind, append) {
      let grid = append ? results.querySelector('.music-collection-grid') : null;
      if (!grid) {
        results.textContent = '';
        grid = h('div', { class: 'music-collection-grid' });
        results.append(grid);
      }
      items.forEach((item) => grid.append(kind === 'artist' ? artistCard(item) : playlistCard(item)));
      if (!items.length && !append) {
        grid.remove();
        results.append(h('p', { class: 'mut small music-empty' }, kind === 'artist' ? 'No artists found. Search for an artist above.' : 'No playlists found. Try another search.'));
      }
      more.hidden = items.length < PAGE;
    }
    function renderTracks(items, append) {
      if (!append) results.textContent = '';
      if (!items.length && !append) {
        results.append(h('p', { class: 'mut small music-empty' }, 'No tracks found. Try another search or genre.'));
      } else items.forEach((track) => results.append(trackRow(track)));
      activeTracks = append ? activeTracks.concat(items) : items.slice();
      more.hidden = items.length < PAGE;
    }
    async function openPlaylist(item) {
      view.playlist = item; view.artist = null; view.tab = 'playlists'; view.offset = 0;
      renderTabs(); renderControls(); results.textContent = '';
      const back = h('button', { class: 'music-back', type: 'button' }, '← All playlists');
      back.addEventListener('click', () => { view.playlist = null; load(true); });
      results.append(back, h('h4', { class: 'music-detail-title' }, item.title));
      setStatus(status, 'Loading playlist tracks…');
      try {
        const rows = await L.getPlaylistTracks(item.providerId);
        results.append(...rows.map(trackRow));
        setStatus(status, rows.length + ' tracks in playlist');
      } catch (error) { setStatus(status, error.message || 'Playlist could not be loaded.'); }
      more.hidden = true;
    }
    async function openArtist(item) {
      view.artist = item; view.playlist = null; view.tab = 'artists'; view.offset = 0;
      renderTabs(); renderControls(); results.textContent = '';
      const back = h('button', { class: 'music-back', type: 'button' }, '← All artists');
      back.addEventListener('click', () => { view.artist = null; load(true); });
      results.append(back,
        h('div', { class: 'music-artist-profile' }, coverNode(item.cover, '♪'),
          h('div', null, h('h4', null, item.title), h('p', { class: 'mut small' }, item.bio || (item.verified ? 'Verified Audius artist' : 'Audius artist')))),
        h('h4', { class: 'music-detail-title' }, 'Popular tracks'));
      setStatus(status, 'Loading artist tracks…');
      try {
        const rows = await L.getArtistTracks(item.providerId);
        results.append(...rows.map(trackRow));
        setStatus(status, rows.length + ' public tracks');
      } catch (error) { setStatus(status, error.message || 'Artist tracks could not be loaded.'); }
      more.hidden = true;
    }
    function loadMore() {
      if (view.loading || view.playlist || view.artist) return;
      view.offset += PAGE;
      load(false);
    }
    async function load(reset) {
      if (view.loading && !reset) return;
      if (reset) { view.offset = 0; ticket++; }
      const mine = ++ticket, tab = view.tab, query = view.query, offset = view.offset, selectedGenre = view.genre;
      view.loading = true;
      if (requestController) requestController.abort();
      requestController = new AbortController();
      const options = { signal: requestController.signal };
      if (reset) { results.textContent = ''; activeTracks = []; }
      more.hidden = true;
      setStatus(status, 'Loading…');
      try {
        if (view.playlist || view.artist) return;
        if (tab === 'saved' || tab === 'recent') {
          const rows = (tab === 'saved' ? library.saved : library.recent).map(restoreTrack).filter(Boolean);
          if (mine !== ticket) return;
          renderTracks(rows, false);
          setStatus(status, rows.length ? rows.length + ' tracks on this device' : (tab === 'saved' ? 'No saved tracks yet.' : 'No listening history yet.'));
        } else if (tab === 'playlists') {
          const rows = await L.searchPlaylists(query, offset, options);
          if (mine !== ticket) return;
          renderGrid(rows, 'playlist', !reset && offset > 0);
          setStatus(status, rows.length + ' playlists');
        } else if (tab === 'artists') {
          if (!query) {
            results.append(h('p', { class: 'mut small music-empty' }, 'Search for an artist to explore their public catalogue.'));
            setStatus(status, 'Search Audius artists by name.');
            more.hidden = true;
          } else {
            const rows = await L.searchArtists(query, offset, options);
            if (mine !== ticket) return;
            renderGrid(rows, 'artist', !reset && offset > 0);
            setStatus(status, rows.length + ' artists');
          }
        } else {
          const rows = await L.searchTracks(query, selectedGenre, offset, options);
          if (mine !== ticket) return;
          renderTracks(rows, !reset && offset > 0);
          setStatus(status, rows.length ? rows.length + ' tracks' : 'No tracks found.');
          if (tab === 'discover' && reset && !query) {
            try {
              const playlists = await L.searchPlaylists('', 0, options);
              if (mine !== ticket) return;
              if (playlists.length) {
                results.append(h('h4', { class: 'music-detail-title' }, 'Trending playlists'));
                const grid = h('div', { class: 'music-collection-grid' });
                playlists.slice(0, 6).forEach((item) => grid.append(playlistCard(item)));
                results.append(grid);
              }
            } catch (_) { /* track discovery remains usable */ }
          }
        }
      } catch (error) {
        if (mine !== ticket) return;
        if (error && error.name !== 'AbortError') setStatus(status, error.message || 'Audius is unavailable right now.');
      } finally {
        if (mine === ticket) view.loading = false;
      }
    }

    search.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        clearTimeout(searchTimer);
        view.query = search.value.trim();
        if (view.tab === 'discover') view.tab = 'tracks';
        view.playlist = null; view.artist = null; view.offset = 0;
        renderTabs(); renderControls(); load(true);
      }
    });
    genre.addEventListener('change', () => {
      view.genre = genre.value; view.tab = 'tracks'; view.offset = 0; view.playlist = null; view.artist = null;
      renderTabs(); renderControls(); load(true);
    });
    moreButton = more;
    renderTabs(); renderControls(); load(true); tick();
    return shell;
  }

  /* The Audius browser stays inside Genesis' existing Audio panel. */
  const base = U.PANELS.audio.build;
  U.PANELS.audio.build = function (body) {
    const result = base.apply(this, arguments);
    body.prepend(section());
    return result;
  };
  root.EdAudiusMusic = { stopPreview, play, isSaved, toggleSaved, get current() { return current; } };
  root.addEventListener('pagehide', stopPreview);
})(window);
