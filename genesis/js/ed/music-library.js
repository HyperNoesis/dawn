/* Genesis Editor Pro — native music-library experience.
   Provider-agnostic UI. Audius is the first catalogue provider; future providers
   implement the same read/search/stream contract without replacing timeline logic. */
(function (root) {
  'use strict';
  const U = root.EdUI;
  if (!U || !U.PANELS || !root.EdAudius) return;
  const h = U.h, M = U.M;
  const STORAGE_KEY = 'genesis.music-library.v1';
  const PAGE_SIZE = 18;
  const GENRES = ['All', 'Electronic', 'Hip-Hop/Rap', 'Dance', 'Pop', 'Rock', 'R&B/Soul', 'Jazz', 'Classical', 'Ambient', 'Country', 'Latin'];

  const providers = Object.create(null);
  function registerProvider(id, provider) {
    if (!id || !provider || typeof provider.searchTracks !== 'function' ||
        typeof provider.getStreamUrl !== 'function' || typeof provider.addToTimeline !== 'function') {
      throw new Error('A music provider must implement searchTracks, getStreamUrl and addToTimeline.');
    }
    providers[id] = provider;
    return provider;
  }
  registerProvider('audius', root.EdAudius);

  function readLibrary() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      return {
        favourites: Array.isArray(value.favourites) ? value.favourites : [],
        recent: Array.isArray(value.recent) ? value.recent : []
      };
    } catch (_) { return { favourites: [], recent: [] }; }
  }
  let library = readLibrary();
  function saveLibrary() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(library)); } catch (_) { /* storage is optional */ }
  }
  function compactTrack(track) {
    const t = track && track.raw ? track : root.EdAudius.normaliseTrack(track);
    if (!t) return null;
    return {
      id: t.id, title: t.title, duration: t.duration, artist: t.artist,
      artistId: t.artistId, artwork: t.artwork, permalink: t.permalink,
      genre: t.genre, mood: t.mood, license: t.license,
      isStreamable: t.isStreamable, isStreamGated: t.isStreamGated
    };
  }
  function trackForLibrary(item) {
    if (!item) return null;
    if (item.raw) return item;
    return root.EdAudius.normaliseTrack({
      id: item.id, title: item.title, duration: item.duration,
      user: item.artistId ? { id: item.artistId, name: item.artist } : { name: item.artist },
      artwork: item.artwork, permalink: item.permalink, genre: item.genre,
      mood: item.mood, license: item.license, is_streamable: item.isStreamable,
      is_stream_gated: item.isStreamGated
    });
  }
  function isSaved(id) { return library.favourites.some((item) => item.id === String(id)); }
  function toggleSaved(track) {
    const item = compactTrack(track);
    if (!item) return false;
    if (isSaved(item.id)) library.favourites = library.favourites.filter((saved) => saved.id !== item.id);
    else library.favourites.unshift(item);
    library.favourites = library.favourites.slice(0, 150);
    saveLibrary();
    return isSaved(item.id);
  }
  function touchRecent(track) {
    const item = compactTrack(track);
    if (!item) return;
    library.recent = [item].concat(library.recent.filter((recent) => recent.id !== item.id)).slice(0, 40);
    saveLibrary();
  }
  function fmt(seconds) {
    const s = Math.max(0, Math.floor(Number(seconds) || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }
  function safeImage(url) {
    return typeof url === 'string' && /^https:\/\//i.test(url) ? url : '';
  }
  function text(node, value) { if (node) node.textContent = value == null ? '' : String(value); }

  let activeTrack = null, audio = null, currentProvider = 'audius', dockRefs = null, playbackSequence = 0;
  function getAudio() {
    if (audio) return audio;
    audio = new Audio();
    audio.preload = 'none';
    audio.crossOrigin = 'anonymous';
    audio.addEventListener('timeupdate', updateDock);
    audio.addEventListener('play', updateDock);
    audio.addEventListener('pause', updateDock);
    audio.addEventListener('ended', updateDock);
    audio.addEventListener('error', () => {
      if (dockRefs && dockRefs.status) text(dockRefs.status, 'The stream is unavailable. Try another track.');
      updateDock();
    });
    return audio;
  }
  function updateDock() {
    if (!dockRefs) return;
    const a = getAudio(), duration = Number.isFinite(a.duration) ? a.duration : activeTrack && activeTrack.duration || 0;
    text(dockRefs.title, activeTrack ? activeTrack.title : 'Choose a track');
    text(dockRefs.artist, activeTrack ? activeTrack.artist : 'Audius music');
    text(dockRefs.clock, fmt(a.currentTime) + ' / ' + fmt(duration));
    if (dockRefs.seek) {
      dockRefs.seek.max = String(Math.max(1, duration || 1));
      if (document.activeElement !== dockRefs.seek) dockRefs.seek.value = String(a.currentTime || 0);
    }
    if (dockRefs.play) dockRefs.play.textContent = a.paused ? 'Play' : 'Pause';
    if (dockRefs.art) {
      const image = safeImage(activeTrack && activeTrack.artwork);
      dockRefs.art.style.backgroundImage = image ? 'url("' + image.replace(/["\\]/g, '') + '")' : '';
      dockRefs.art.textContent = image ? '' : '♫';
    }
  }
  async function playTrack(track) {
    const sequence = ++playbackSequence;
    const provider = providers[currentProvider];
    const normal = track && track.raw ? track : root.EdAudius.normaliseTrack(track);
    if (!normal) throw new Error('This track could not be loaded.');
    const permitted = provider.canPreview ? provider.canPreview(normal.raw || track) : { allowed: true };
    if (!permitted.allowed) throw new Error(permitted.reason || 'This track cannot be previewed.');
    const editor = U && U.S && U.S.eng;
    if (editor && editor.playing) { editor.pause(); if (U.updPlay) U.updPlay(); }
    const url = await provider.getStreamUrl(normal.id, { preview: true });
    /* Ignore a late response if the user has picked another track or started
       timeline playback while this catalogue request was in flight. */
    if (sequence !== playbackSequence) return null;
    const player = getAudio();
    try { player.pause(); } catch (_) { /* ignore */ }
    player.crossOrigin = 'anonymous';
    player.src = url;
    activeTrack = normal;
    touchRecent(normal);
    updateDock();
    await player.play();
    if (sequence === playbackSequence) updateDock();
    return normal;
  }
  function stopPlayback() {
    playbackSequence++;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    updateDock();
  }
  async function addSelected(track) {
    const provider = providers[currentProvider];
    if (!provider) throw new Error('The selected music provider is unavailable.');
    const rights = provider.eligibility ? provider.eligibility(track.raw || track) : { allowed: true };
    if (!rights.allowed) throw new Error(rights.reason || 'This track is not cleared for video export.');
    return provider.addToTimeline(track);
  }

  const panel = U.PANELS.audio;
  if (panel._musicLibraryInstalled) return;
  const originalBuild = panel.build;
  panel.build = function (body) {
    originalBuild.call(this, body);
    const section = h('section', { class: 'music-library' });
    const head = h('div', { class: 'ml-head' },
      h('div', { class: 'ml-kicker' }, 'GENESIS MUSIC'),
      h('div', { class: 'ml-heading' }, h('div', null,
        h('h3', null, 'Find your sound'),
        h('p', { class: 'mut' }, 'Discover music, build your selection and bring it straight into your edit.')),
        h('span', { class: 'ml-provider' }, 'Audius catalogue')));
    const nav = h('div', { class: 'ml-tabs', role: 'tablist', 'aria-label': 'Music library' });
    const tabs = [['discover', 'Discover'], ['tracks', 'Tracks'], ['playlists', 'Playlists'], ['artists', 'Artists'], ['saved', 'Saved'], ['recent', 'Recent']];
    const searchRow = h('div', { class: 'ml-search' });
    const search = h('input', { class: 'txt', type: 'search', placeholder: 'Search music, artists or playlists…', 'aria-label': 'Search music catalogue' });
    const searchButton = h('button', { class: 'btn key', type: 'button' }, 'Search');
    const sort = h('select', { class: 'txt ml-sort', 'aria-label': 'Sort tracks' });
    [['relevant','Relevance'],['popular','Popular'],['recent','Recent']].forEach(([value,label]) => sort.append(h('option',{value},label)));
    searchRow.append(search, sort, searchButton);

    const genreRow = h('div', { class: 'ml-genres', 'aria-label': 'Music genres' });
    const content = h('div', { class: 'ml-content', 'aria-live': 'polite' });
    const status = h('p', { class: 'ml-status', role: 'status' }, 'Connecting to Audius…');
    const dock = h('div', { class: 'ml-player' });
    const footer = h('div', { class: 'ml-library-foot' },
      h('span', null, 'Previews stream from Audius. Music files are not copied into your project.'),
      h('a', { href: 'https://audius.co', target: '_blank', rel: 'noopener noreferrer' }, 'Audius'));

    section.append(head, nav, searchRow, genreRow, status, content, dock, footer);
    body.prepend(section);

    const view = { tab: 'discover', genre: 'All', query: '', offset: 0, hasMore: false, loading: false, playlist: null, artist: null, collection: null };
    let activeRows = [];
    let moreButton = null;
    let loadSequence = 0;

    function setStatus(message) { text(status, message); }
    function tabButton(id, label) {
      const button = h('button', { class: 'ml-tab', type: 'button', role: 'tab', 'aria-selected': String(view.tab === id) }, label);
      button.addEventListener('click', () => {
        view.tab = id; view.offset = 0; view.playlist = null; view.artist = null;
        renderTabs(); renderSearchState(); loadCurrent(true);
      });
      nav.append(button);
    }
    function renderTabs() {
      nav.innerHTML = '';
      tabs.forEach(([id,label]) => {
        const button = h('button', { class: 'ml-tab' + (view.tab === id ? ' is-active' : ''), type: 'button', role: 'tab', 'aria-selected': String(view.tab === id) }, label);
        button.addEventListener('click', () => {
          view.tab = id; view.offset = 0; view.playlist = null; view.artist = null;
          renderTabs(); renderSearchState(); loadCurrent(true);
        });
        nav.append(button);
      });
    }
    function renderSearchState() {
      const searchable = ['tracks','playlists','artists'].includes(view.tab) ||
        (view.tab === 'discover' && !view.playlist && !view.artist);
      searchRow.hidden = !searchable;
      sort.hidden = view.tab !== 'tracks';
      genreRow.hidden = !['discover','tracks'].includes(view.tab);
      genreRow.innerHTML = '';
      if (!genreRow.hidden) GENRES.forEach((genre) => {
        const button = h('button', { class: 'ml-genre' + (view.genre === genre ? ' is-active' : ''), type: 'button' }, genre);
        button.addEventListener('click', () => {
          view.genre = genre; view.tab = 'tracks'; view.offset = 0;
          renderTabs(); renderSearchState(); loadCurrent(true);
        });
        genreRow.append(button);
      });
      search.placeholder = view.tab === 'artists' ? 'Search artists…' :
        view.tab === 'playlists' ? 'Search playlists…' : 'Search tracks, titles or artists…';
      if (view.tab === 'saved' || view.tab === 'recent') search.value = '';
      else if (search.value !== view.query) search.value = view.query;
    }
    function trackCard(track) {
      const rights = root.EdAudius.eligibility(track.raw || track);
      const row = h('article', { class: 'ml-track' });
      const art = h('div', { class: 'ml-art' });
      const image = safeImage(track.artwork);
      if (image) art.append(h('img', { src: image, alt: '', loading: 'lazy' }));
      else art.append(h('span', null, '♫'));
      const details = h('div', { class: 'ml-track-meta' },
        h('b', { title: track.title }, track.title),
        h('span', { class: 'mut' }, track.artist || root.EdAudius.artistOf(track.raw || track)),
        h('span', { class: 'ml-track-sub' }, [track.genre, fmt(track.duration)].filter(Boolean).join(' · ')));
      const actions = h('div', { class: 'ml-actions' });
      const play = h('button', { class: 'btn sm', type: 'button' }, 'Preview');
      const save = h('button', { class: 'btn sm', type: 'button' }, isSaved(track.id) ? 'Saved' : 'Save');
      const add = h('button', { class: 'btn sm key', type: 'button', disabled: !rights.allowed }, 'Add to timeline');
      const note = h('span', { class: 'ml-rights' }, rights.allowed ? 'Video-use path: OML attribution' : rights.reason);
      play.addEventListener('click', async () => {
        play.disabled = true;
        try { await playTrack(track); play.textContent = 'Playing'; }
        catch (error) { setStatus(error.message || 'Preview could not be started.'); }
        finally { play.disabled = false; }
      });
      save.addEventListener('click', () => {
        const saved = toggleSaved(track);
        save.textContent = saved ? 'Saved' : 'Save';
        setStatus(saved ? 'Added to your saved music.' : 'Removed from saved music.');
      });
      add.addEventListener('click', async () => {
        add.disabled = true; setStatus('Adding music to the project…');
        try { await addSelected(track); setStatus('Music added to the timeline. Select its clip to adjust timing, trim, fades and volume.'); }
        catch (error) { setStatus(error.message || 'Could not add this track.'); }
        finally { add.disabled = !root.EdAudius.eligibility(track.raw || track).allowed; }
      });
      actions.append(play, save, add);
      row.append(art, details, actions, note);
      return row;
    }
    function renderTracks(tracks, append) {
      if (!append) content.innerHTML = '';
      if (!tracks.length && !append) {
        content.append(h('div', { class: 'ml-empty' }, h('b', null, 'No music found'), h('span', null, 'Try a different search or choose another genre.')));
      } else tracks.forEach((track) => content.append(trackCard(track)));
      activeRows = append ? activeRows.concat(tracks) : tracks.slice();
      view.hasMore = tracks.length >= PAGE_SIZE;
      renderMore();
    }
    function renderMore() {
      if (moreButton) { moreButton.remove(); moreButton = null; }
      if (!view.hasMore) return;
      moreButton = h('button', { class: 'btn ml-more', type: 'button' }, 'Load more');
      moreButton.addEventListener('click', () => { view.offset += PAGE_SIZE; loadCurrent(false); });
      content.append(moreButton);
    }
    function playlistCard(item) {
      const card = h('button', { class: 'ml-collection', type: 'button' });
      const art = h('div', { class: 'ml-collection-art' });
      const image = safeImage(item.artwork);
      if (image) art.append(h('img', { src: image, alt: '', loading: 'lazy' }));
      else art.textContent = '♫';
      card.append(art, h('b', null, item.title), h('span', { class: 'mut' }, (item.user && (item.user.name || item.user.handle) || 'Audius playlist') + ' · ' + (item.trackCount || '—') + ' tracks'));
      card.addEventListener('click', () => openPlaylist(item));
      return card;
    }
    function artistCard(item) {
      const card = h('button', { class: 'ml-artist', type: 'button' });
      const art = h('div', { class: 'ml-artist-art' });
      const image = safeImage(item.artwork);
      if (image) art.append(h('img', { src: image, alt: '', loading: 'lazy' }));
      else art.textContent = '♪';
      card.append(art, h('b', null, item.name), h('span', { class: 'mut' }, (item.verified ? 'Verified artist' : 'Artist') + (item.trackCount ? ' · ' + item.trackCount + ' tracks' : '')));
      card.addEventListener('click', () => openArtist(item));
      return card;
    }
    function renderCollections(items, type, append) {
      let grid = append ? content.querySelector('.ml-grid') : null;
      if (!grid) {
        content.innerHTML = '';
        grid = h('div', { class: 'ml-grid' });
        content.append(grid);
      }
      items.forEach((item) => grid.append(type === 'artist' ? artistCard(item) : playlistCard(item)));
      if (!items.length && !append) {
        grid.remove();
        content.append(h('div', { class: 'ml-empty' }, h('b', null, 'Nothing here yet'), h('span', null, 'Try another search.')));
      }
      activeRows = append ? activeRows.concat(items) : items.slice();
      view.hasMore = items.length >= PAGE_SIZE;
      renderMore();
    }
    async function openPlaylist(item) {
      view.playlist = item; view.tab = 'playlists'; view.offset = 0;
      renderTabs(); renderSearchState(); content.innerHTML = '';
      const back = h('button', { class: 'ml-back', type: 'button' }, '← All playlists');
      back.addEventListener('click', () => { view.playlist = null; loadCurrent(true); });
      content.append(back, h('div', { class: 'ml-section-title' }, item.title));
      setStatus('Loading playlist tracks…');
      try {
        const tracks = await root.EdAudius.getPlaylistTracks(item.id, { limit: 50 });
        if (!tracks.length) content.append(h('div', { class: 'ml-empty' }, h('span', null, 'This playlist has no publicly accessible tracks.')));
        else tracks.forEach((track) => content.append(trackCard(track)));
        setStatus(tracks.length + ' tracks in playlist');
      } catch (error) { setStatus(error.message || 'Playlist could not be loaded.'); }
    }
    async function openArtist(item) {
      view.artist = item; view.tab = 'artists'; view.offset = 0;
      renderTabs(); renderSearchState(); content.innerHTML = '';
      const back = h('button', { class: 'ml-back', type: 'button' }, '← All artists');
      back.addEventListener('click', () => { view.artist = null; loadCurrent(true); });
      const title = h('div', { class: 'ml-artist-profile' },
        h('div', { class: 'ml-artist-profile-art' }, safeImage(item.artwork) ? h('img', { src: safeImage(item.artwork), alt: '' }) : '♪'),
        h('div', null, h('h4', null, item.name), h('p', { class: 'mut' }, item.bio || (item.verified ? 'Verified Audius artist' : 'Audius artist'))));
      content.append(back, title, h('div', { class: 'ml-section-title' }, 'Popular tracks'));
      setStatus('Loading artist catalogue…');
      try {
        const tracks = await root.EdAudius.getArtistTracks(item.id, { limit: 30 });
        if (!tracks.length) content.append(h('div', { class: 'ml-empty' }, h('span', null, 'No public tracks found for this artist.')));
        else tracks.forEach((track) => content.append(trackCard(track)));
        setStatus(tracks.length + ' public tracks');
      } catch (error) { setStatus(error.message || 'Artist tracks could not be loaded.'); }
    }
    async function loadCurrent(reset) {
      if (view.loading && !reset) return;
      if (reset) view.offset = 0;
      const sequence = ++loadSequence;
      const tab = view.tab, query = view.query, offset = view.offset, genre = view.genre;
      view.loading = true; setStatus('Loading music…');
      if (reset) content.innerHTML = '';
      try {
        let rows = [];
        if (view.playlist || view.artist) return;
        if (tab === 'saved') {
          rows = library.favourites.map(trackForLibrary).filter(Boolean);
          if (sequence !== loadSequence) return;
          renderTracks(rows, false); setStatus(rows.length + ' saved tracks on this device');
        } else if (tab === 'recent') {
          rows = library.recent.map(trackForLibrary).filter(Boolean);
          if (sequence !== loadSequence) return;
          renderTracks(rows, false); setStatus(rows.length + ' recently played tracks');
        } else if (tab === 'playlists') {
          rows = query ? await root.EdAudius.searchPlaylists(query, offset, { limit: PAGE_SIZE }) :
            await root.EdAudius.trendingPlaylists({ offset, limit: PAGE_SIZE });
          if (sequence !== loadSequence) return;
          renderCollections(rows, 'playlist', !reset && offset > 0);
          setStatus(rows.length + ' playlists');
        } else if (tab === 'artists') {
          rows = await root.EdAudius.searchArtists(query, offset, { limit: PAGE_SIZE, sortMethod: 'popular' });
          if (sequence !== loadSequence) return;
          renderCollections(rows, 'artist', !reset && offset > 0);
          setStatus(rows.length + ' artists');
        } else {
          const filters = { limit: PAGE_SIZE, offset, sortMethod: sort.value || 'relevant' };
          if (genre !== 'All') filters.genre = genre;
          rows = query ? await root.EdAudius.searchTracks(query, offset, filters) :
            await root.EdAudius.trendingTracks(filters);
          if (sequence !== loadSequence) return;
          renderTracks(rows, !reset && offset > 0);
          setStatus(rows.length + (query ? ' matching tracks' : ' trending tracks'));
          if (tab === 'discover' && reset && !query) {
            try {
              const playlists = await root.EdAudius.trendingPlaylists({ limit: 6 });
              if (sequence !== loadSequence) return;
              if (playlists.length) {
                content.append(h('div', { class: 'ml-section-title' }, 'Trending playlists'));
                const grid = h('div', { class: 'ml-grid ml-grid-compact' });
                playlists.forEach((item) => grid.append(playlistCard(item)));
                content.append(grid);
              }
            } catch (_) { /* track discovery remains available */ }
          }
        }
      } catch (error) {
        if (sequence !== loadSequence) return;
        if (reset) content.innerHTML = '';
        content.append(h('div', { class: 'ml-empty' }, h('b', null, 'Music catalogue unavailable'), h('span', null, error.message || 'Check your connection and try again.')));
        setStatus('Audius could not be reached.');
      } finally {
        if (sequence === loadSequence) view.loading = false;
      }
    }

    function renderDock() {
      dock.innerHTML = '';
      const art = h('div', { class: 'ml-player-art' });
      const meta = h('div', { class: 'ml-player-meta' },
        h('b', null, activeTrack ? activeTrack.title : 'Choose a track'),
        h('span', { class: 'mut' }, activeTrack ? activeTrack.artist : 'Audius music'),
        h('span', { class: 'ml-clock' }, '0:00 / 0:00'));
      const play = h('button', { class: 'btn sm', type: 'button' }, audio && !audio.paused ? 'Pause' : 'Play');
      const seek = h('input', { class: 'ml-seek', type: 'range', min: '0', max: '1', value: '0', step: '0.1', 'aria-label': 'Preview position' });
      const add = h('button', { class: 'btn sm key', type: 'button', disabled: !activeTrack || !root.EdAudius.eligibility(activeTrack.raw || activeTrack).allowed }, 'Add');
      const stop = h('button', { class: 'ml-stop', type: 'button', 'aria-label': 'Stop preview' }, '×');
      play.addEventListener('click', async () => {
        const player = getAudio();
        if (!activeTrack) return;
        if (player.paused) { try { await player.play(); } catch (error) { setStatus(error.message); } }
        else player.pause();
        updateDock();
      });
      seek.addEventListener('input', () => { const player = getAudio(); player.currentTime = Number(seek.value) || 0; updateDock(); });
      add.addEventListener('click', async () => {
        if (!activeTrack) return;
        add.disabled = true;
        try { await addSelected(activeTrack); setStatus('Music added to your edit.'); }
        catch (error) { setStatus(error.message || 'Could not add this track.'); }
        finally { add.disabled = !root.EdAudius.eligibility(activeTrack.raw || activeTrack).allowed; }
      });
      stop.addEventListener('click', stopPlayback);
      dock.append(art, meta, seek, play, add, stop);
      dockRefs = { art, title: meta.children[0], artist: meta.children[1], clock: meta.children[2], seek, play, status };
      updateDock();
    }
    searchButton.addEventListener('click', () => {
      view.query = search.value.trim(); view.offset = 0;
      if (view.tab === 'discover') view.tab = 'tracks';
      renderTabs(); renderSearchState(); loadCurrent(true);
    });
    search.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); searchButton.click(); }
    });
    sort.addEventListener('change', () => { view.offset = 0; loadCurrent(true); });
    renderTabs(); renderSearchState(); renderDock();
    panel._musicLibraryLoad = loadCurrent;
    loadCurrent(true);
  };
  panel._musicLibraryInstalled = true;

  root.EdMusicLibrary = {
    providers, registerProvider, getSaved: () => library.favourites.slice(),
    getRecent: () => library.recent.slice(), isSaved, toggleSaved,
    touchRecent, playTrack, stopPlayback, addSelected,
    get activeTrack() { return activeTrack; }
  };
  if (typeof module !== 'undefined') module.exports = root.EdMusicLibrary;
})(typeof window !== 'undefined' ? window : globalThis);
