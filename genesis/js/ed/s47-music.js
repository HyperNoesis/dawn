/* ccMixter music browser for the Genesis Editor Audio panel.
   Previews use ccMixter's licensed audio files. Add to timeline downloads the
   track into the project so edit, playback, save/reopen and export are local. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdMusicLogic;
  if (!U || !U.PANELS || !U.PANELS.audio || !L) return;

  const h = U.h, PAGE = L.PAGE_SIZE || 20;
  const audio = new Audio();
  audio.preload = 'none';
  let current = null, ticket = 0, requestController = null, playbackSequence = 0;
  let tick = () => {};
  const STORE_KEY = 'genesis.ccmixter.music-library.v1';
  const library = readLibrary();

  function readLibrary() {
    try {
      const value = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      return {
        saved: Array.isArray(value.saved) ? value.saved : [],
        recent: Array.isArray(value.recent) ? value.recent : []
      };
    } catch (_) { return { saved: [], recent: [] }; }
  }
  function writeLibrary() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(library)); }
    catch (_) { U.toast('Your saved music could not be stored on this device.'); }
  }
  function compact(track) {
    return {
      providerId: String(track.providerId), title: track.title, artist: track.artist,
      artistHandle: track.artistHandle || '', cover: track.cover || '',
      duration: track.duration || 0, genre: track.genre || '', tags: track.tags || [],
      description: track.description || '', page: track.page || L.SITE,
      downloadUrl: track.downloadUrl || '', licence: track.licence || 'CC BY',
      licenceUrl: track.licenceUrl || L.CC_BY_3, licenceVersion: track.licenceVersion || 3,
      queryLicence: 'by'
    };
  }
  function restoreTrack(item) {
    if (!item || !item.providerId) return null;
    return Object.assign({ provider: 'ccMixter', id: 'ccmixter:' + item.providerId,
      previewUrl: item.downloadUrl, downloadable: !!item.downloadUrl, videoExportEligible: true }, item);
  }
  function isSaved(id) { return library.saved.some((t) => t.providerId === String(id)); }
  function remember(track) {
    const item = compact(track);
    library.recent = [item].concat(library.recent.filter((t) => t.providerId !== item.providerId)).slice(0, 50);
    writeLibrary();
  }
  function toggleSaved(track) {
    const id = String(track.providerId);
    if (isSaved(id)) library.saved = library.saved.filter((t) => t.providerId !== id);
    else library.saved = [compact(track)].concat(library.saved).slice(0, 150);
    writeLibrary();
    return isSaved(id);
  }
  function status(node, value) { if (node) node.textContent = value || ''; }
  function safeCover(value) {
    if (typeof value !== 'string' || !value) return '';
    try {
      const u = new URL(value);
      return u.protocol === 'https:' ? u.href : '';
    } catch (_) { return ''; }
  }
  function copyText(value) {
    const text = String(value || '');
    if (!text) return Promise.reject(new Error('There is no attribution text to copy.'));
    if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
      return root.navigator.clipboard.writeText(text);
    }
    const input = h('textarea', { value: text, readonly: true });
    input.style.position = 'fixed'; input.style.opacity = '0';
    root.document.body.append(input); input.select();
    const ok = root.document.execCommand && root.document.execCommand('copy');
    input.remove();
    return ok ? Promise.resolve() : Promise.reject(new Error('Clipboard access is unavailable.'));
  }
  function creditText(track) {
    return [
      'Music: ' + track.title + ' by ' + track.artist,
      'Source: ' + track.page,
      'Licensed under: Creative Commons Attribution ' +
        (track.licenceVersion === 2.5 ? '2.5' : (track.licenceVersion === 4 ? '4.0' : '3.0')) +
        ': ' + (track.licenceUrl || (track.licenceVersion === 2.5 ? L.CC_BY_25 : (track.licenceVersion === 4 ? L.CC_BY_4 : L.CC_BY_3))),
      'Changes: trimmed, edited or mixed for this video.'
    ].join('\n');
  }

  function stopPreview() {
    playbackSequence++;
    try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch (_) {}
    current = null;
    tick();
  }
  async function play(track) {
    if (!track || !track.previewUrl) {
      U.toast('A preview file is not available for this track.');
      return;
    }
    if (current && current.providerId === track.providerId) {
      if (!audio.paused) { audio.pause(); tick(); return; }
      try { await audio.play(); remember(track); tick(); return; }
      catch (_) { /* reload a fresh source below */ }
    }
    const mine = ++playbackSequence;
    if (U.S && U.S.eng && U.S.eng.playing) {
      U.S.eng.pause();
      if (U.updPlay) U.updPlay();
    }
    current = track;
    tick();
    audio.removeAttribute('crossorigin');
    audio.src = track.previewUrl;
    audio.load();
    try {
      await audio.play();
      if (mine !== playbackSequence) return;
      remember(track);
      tick();
    } catch (_) {
      if (mine === playbackSequence) {
        stopPreview();
        U.toast('This ccMixter preview could not be played. Try another track or open it on ccMixter.');
      }
    }
  }
  audio.addEventListener('play', () => tick());
  audio.addEventListener('pause', () => tick());
  audio.addEventListener('timeupdate', () => tick());
  audio.addEventListener('loadedmetadata', () => tick());
  audio.addEventListener('ended', () => { try { audio.currentTime = 0; } catch (_) {} tick(); });
  audio.addEventListener('error', () => {
    if (current) status(document.querySelector('.music-status'), 'This preview could not be loaded. The original track page is available below.');
    tick();
  });

  /* A project playing takes over the audio stage; previews must never layer over it. */
  if (root.EdEngine && root.EdEngine.prototype && !root.EdEngine.prototype.__ccMixterPreviewSync) {
    const originalPlay = root.EdEngine.prototype.play;
    root.EdEngine.prototype.play = function () {
      stopPreview();
      return originalPlay.apply(this, arguments);
    };
    root.EdEngine.prototype.__ccMixterPreviewSync = true;
  }

  function section() {
    const view = { tab: 'discover', query: '', genre: '', mood: '', length: 'any', offset: 0, loading: false };
    let tracks = [], searchTimer = 0;
    const shell = h('section', { class: 'genesis-music' });
    const top = h('div', { class: 'music-top' },
      h('div', { class: 'music-brand' },
        h('span', { class: 'music-eyebrow' }, 'GENESIS MUSIC LIBRARY'),
        h('b', null, 'Find your soundtrack'),
        h('span', { class: 'mut small' }, 'Free CC BY music you can add to your edit and export.')
      ),
      h('a', { class: 'music-powered', href: 'https://ccmixter.org/', target: '_blank', rel: 'noopener noreferrer' }, 'ccMixter ↗')
    );

    const tabs = h('div', { class: 'music-tabs', role: 'tablist', 'aria-label': 'Music library sections' });
    const search = h('input', {
      class: 'txt', type: 'search', placeholder: 'Search songs, artists or moods',
      'aria-label': 'Search ccMixter music', autocomplete: 'off',
      oninput: () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          view.query = search.value.trim(); view.offset = 0;
          if (view.tab !== 'saved') view.tab = 'discover';
          renderTabs(); renderTitle(); load(true);
        }, 300);
      }
    });
    const genre = h('select', { class: 'music-genre', 'aria-label': 'Filter by style' },
      L.GENRES.map((item) => h('option', { value: item.value }, item.label)));
    const mood = h('select', { class: 'music-genre', 'aria-label': 'Filter by mood' },
      [['', 'Any mood'], ['uplifting', 'Uplifting'], ['calm', 'Calm'], ['cinematic', 'Cinematic'], ['dramatic', 'Dramatic'], ['energetic', 'Energetic'], ['happy', 'Happy'], ['dark', 'Dark'], ['inspiring', 'Inspiring'], ['romantic', 'Romantic']]
        .map((item) => h('option', { value: item[0] }, item[1])));
    const length = h('select', { class: 'music-genre', 'aria-label': 'Filter by track length' },
      [['any', 'Any length'], ['short', 'Under 1 min'], ['medium', '1–3 min'], ['long', '3–5 min'], ['extended', 'Over 5 min']]
        .map((item) => h('option', { value: item[0] }, item[1])));
    const controls = h('div', { class: 'music-controls music-controls-audio' }, search, genre, mood, length);
    const title = h('div', { class: 'music-results-title' }, 'Latest CC BY tracks');
    const note = h('p', { class: 'music-status mut small', role: 'status', 'aria-live': 'polite' },
      'Connecting to ccMixter…');
    const results = h('div', { class: 'music-results' });
    const more = h('button', { class: 'btn music-more', type: 'button', hidden: true }, 'Load more');
    const pCover = h('div', { class: 'music-player-cover', 'aria-hidden': 'true' }, '♫');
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
    const disclaimer = h('p', { class: 'music-disclaimer mut small' },
      'Every result is requested through ccMixter’s Attribution (lic=by) catalogue. Add to timeline downloads the audio into this project; no remote stream is used in export. Keep the creator, source and licence credit with your published video. Individual track rights remain subject to the original upload and its licence.'
    );
    shell.append(top, tabs, controls, title, note, results, more, player, disclaimer);

    function renderTabs() {
      tabs.textContent = '';
      [['discover', 'Discover'], ['saved', 'Saved']].forEach(([id, label]) => {
        const button = h('button', {
          class: 'music-tab' + (view.tab === id ? ' active' : ''),
          type: 'button', role: 'tab', 'aria-selected': String(view.tab === id)
        }, label);
        button.addEventListener('click', () => {
          view.tab = id; view.offset = 0;
          if (id === 'saved') search.value = '';
          else view.query = search.value.trim();
          renderTabs(); renderTitle(); load(true);
        });
        tabs.append(button);
      });
    }
    function renderTitle() {
      title.textContent = view.tab === 'saved' ? 'Your saved music' :
        view.query || view.mood ? 'Music for ' + (view.mood || view.query) :
        view.genre ? (L.GENRES.find((g) => g.value === view.genre) || {}).label || view.genre : 'Latest CC BY tracks';
      controls.hidden = view.tab === 'saved';
    }
    function coverNode(url) {
      const src = safeCover(url);
      return src ? h('img', { class: 'music-artwork', src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) :
        h('div', { class: 'music-artwork music-artwork-fallback', 'aria-hidden': 'true' }, '♫');
    }
    function trackRow(track) {
      const rights = L.exportEligibility(track);
      const playButton = h('button', {
        class: 'btn music-track-play', type: 'button',
        'data-play-track': track.id, 'aria-label': 'Play preview',
        disabled: !track.previewUrl,
        onclick: () => play(track)
      }, current && current.providerId === track.providerId && !audio.paused ? 'Ⅱ' : '▶');
      const saved = h('button', {
        class: 'btn music-save', type: 'button',
        'aria-pressed': String(isSaved(track.providerId))
      }, isSaved(track.providerId) ? 'Saved' : 'Save');
      saved.addEventListener('click', () => {
        const yes = toggleSaved(track);
        saved.textContent = yes ? 'Saved' : 'Save';
        saved.setAttribute('aria-pressed', String(yes));
        status(note, yes ? 'Added to your saved music.' : 'Removed from saved music.');
      });
      const add = h('button', {
        class: 'btn key music-add', type: 'button',
        disabled: !rights.allowed, title: rights.reason
      }, 'Add to timeline');
      add.addEventListener('click', async () => {
        add.disabled = true;
        status(note, 'Re-checking the licence and downloading audio…');
        try {
          stopPreview();
          const result = await L.addToTimeline(track);
          remember(track);
          status(note, 'Added to your timeline and saved inside this project. Edit, trim and export it like any other audio clip.');
          add.textContent = 'Added ✓';
          add.title = 'This track is now a local project audio asset.';
          if (result && result.metadata) { /* attribution is stored with the imported asset */ }
        } catch (error) {
          status(note, error && error.message ? error.message : 'This track could not be imported.');
          add.disabled = false;
        }
      });
      const copy = h('button', { class: 'btn music-save', type: 'button' }, 'Copy credit');
      copy.addEventListener('click', () => copyText(creditText(track)).then(
        () => status(note, 'Attribution copied. Include it with your published video.'),
        (error) => status(note, error.message || 'Could not copy attribution.')
      ));
      const tags = (track.tags || []).slice(0, 3).join(' · ');
      return h('article', { class: 'music-track', 'data-track-id': track.id },
        coverNode(track.cover),
        h('div', { class: 'music-track-copy' },
          h('b', { class: 'music-track-title' }, track.title),
          h('span', { class: 'music-track-artist mut small' }, track.artist),
          h('span', { class: 'music-track-meta mut small' }, [track.genre, tags, L.time(track.duration)].filter(Boolean).join(' · ')),
          h('span', { class: 'music-track-rights mut small' }, 'CC BY · Commercial video use with attribution')
        ),
        h('div', { class: 'music-track-actions' }, playButton, saved, copy, add),
        h('a', { class: 'music-track-open', href: track.page, target: '_blank', rel: 'noopener noreferrer' }, 'Track & licence ↗')
      );
    }
    function renderTracks(items, append) {
      if (!append) results.textContent = '';
      if (!items.length && !append) {
        results.append(h('p', { class: 'mut small music-empty' }, view.tab === 'saved' ?
          'No saved tracks yet. Save a track from Discover to keep it here.' :
          'No matching CC BY tracks. Try a different search or style.'));
      } else items.forEach((track) => results.append(trackRow(track)));
      tracks = append ? tracks.concat(items) : items.slice();
      more.hidden = items.length < PAGE || view.tab === 'saved';
    }
    async function load(reset) {
      if (view.loading && !reset) return;
      if (reset) {
        view.offset = 0; ticket++;
        if (requestController) requestController.abort();
      }
      const mine = ++ticket, tab = view.tab, query = view.query, genreValue = view.genre, offset = view.offset;
      view.loading = true;
      requestController = new AbortController();
      status(note, 'Loading CC BY music…');
      more.hidden = true;
      if (tab === 'saved') {
        const rows = library.saved.map(restoreTrack).filter(Boolean);
        renderTracks(rows, false);
        status(note, rows.length ? rows.length + ' saved tracks on this device.' : 'Your saved music appears here.');
        view.loading = false;
        return;
      }
      try {
        const moodValue = view.mood;
        const searchQuery = [query, moodValue].filter(Boolean).join(' ');
        const found = await L.searchTracks(searchQuery, genreValue, offset, { signal: requestController.signal });
        if (mine !== ticket) return;
        const withinLength = (track) => {
          if (view.length === 'any') return true;
          if (!track.duration) return false;
          if (view.length === 'short') return track.duration < 60;
          if (view.length === 'medium') return track.duration >= 60 && track.duration < 180;
          if (view.length === 'long') return track.duration >= 180 && track.duration <= 300;
          return track.duration > 300;
        };
        const items = found.filter(withinLength);
        renderTracks(items, !reset && offset > 0);
        more.hidden = found.length < PAGE || view.tab === 'saved';
        status(note, items.length ? items.length + ' licensed tracks matching your filters' :
          'No tracks match that mood and duration. Try a broader search.');
      } catch (error) {
        if (mine !== ticket || (error && error.name === 'AbortError')) return;
        status(note, error && error.message ? error.message : 'ccMixter is unavailable right now. Check your connection.');
      } finally {
        if (mine === ticket) view.loading = false;
      }
    }

    pToggle.addEventListener('click', async () => {
      if (!current) return;
      if (audio.paused) {
        try { await audio.play(); } catch (_) { U.toast('Preview could not be resumed.'); }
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
      pCover.textContent = current.cover ? '' : '♫';
      pCover.style.backgroundImage = current.cover ? 'url("' + current.cover.replace(/["\\]/g, '') + '")' : '';
      pToggle.textContent = audio.paused ? '▶' : 'Ⅱ';
      pCurrent.textContent = L.time(audio.currentTime);
      pDuration.textContent = L.time(audio.duration || current.duration);
      if (audio.duration && Number.isFinite(audio.duration) && root.document.activeElement !== pSeek) {
        pSeek.value = String(Math.round(audio.currentTime / audio.duration * 1000));
      }
      results.querySelectorAll('[data-play-track]').forEach((button) => {
        const active = button.dataset.playTrack === current.id && !audio.paused;
        button.textContent = active ? 'Ⅱ' : '▶';
        button.setAttribute('aria-label', active ? 'Pause preview' : 'Play preview');
      });
    };

    more.addEventListener('click', () => {
      if (view.loading || view.tab === 'saved') return;
      view.offset += PAGE;
      load(false);
    });
    search.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        clearTimeout(searchTimer);
        view.query = search.value.trim(); view.offset = 0;
        view.tab = 'discover'; renderTabs(); renderTitle(); load(true);
      }
    });
    genre.addEventListener('change', () => {
      view.genre = genre.value; view.offset = 0; view.tab = 'discover';
      renderTabs(); renderTitle(); load(true);
    });
    mood.addEventListener('change', () => {
      view.mood = mood.value; view.offset = 0; view.tab = 'discover';
      renderTabs(); renderTitle(); load(true);
    });
    length.addEventListener('change', () => {
      view.length = length.value; view.offset = 0; view.tab = 'discover';
      renderTabs(); renderTitle(); load(true);
    });

    renderTabs(); renderTitle(); load(true); tick();
    return shell;
  }

  const base = U.PANELS.audio.build;
  U.PANELS.audio.build = function (body) {
    const result = base.apply(this, arguments);
    body.prepend(section());
    return result;
  };
  root.EdCcMixterMusic = { stopPreview, play, get current() { return current; } };
  root.addEventListener('pagehide', stopPreview);
})(window);
