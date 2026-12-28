/* Genesis Music: the royalty-free soundtrack library inside the Editor Audio panel.
   "Library" is built into the app (public domain, no credit needed). "Online" searches a larger
   catalogue whose tracks need a credit, which is stored with the track and can be copied in one tap.
   Browse by mood, preview, save, and add to the timeline. Adding copies the audio into the project,
   so editing, saving and export never depend on a stream. No catalogue brand is shown. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdMusicLogic;
  if (!U || !U.PANELS || !U.PANELS.audio || !L) return;

  const h = U.h, PAGE = L.PAGE_SIZE || 20;
  const audio = new Audio();
  audio.preload = 'none';
  let current = null, playbackSequence = 0, tick = () => {};
  const STORE_KEY = 'genesis.ccmixter.music-library.v1';   // key kept so existing saved tracks survive the redesign
  const library = readLibrary();

  const ONLINE_MOODS = [
    { value: '', label: 'For you' }, { value: 'afrobeats', label: 'Afrobeats' }, { value: 'cinematic', label: 'Cinematic' },
    { value: 'chill', label: 'Chill' }, { value: 'lofi', label: 'Lo-fi' }, { value: 'hip_hop', label: 'Hip-hop' },
    { value: 'electronic', label: 'Electronic' }, { value: 'dance', label: 'Dance' }, { value: 'ambient', label: 'Ambient' },
    { value: 'piano', label: 'Piano' }, { value: 'acoustic', label: 'Acoustic' }, { value: 'orchestral', label: 'Orchestral' },
    { value: 'jazz', label: 'Jazz' }, { value: 'rock', label: 'Rock' }
  ];
  const ICONS = {
    play: '<path d="M8 5.2v13.6a.6.6 0 0 0 .9.5l11-6.8a.6.6 0 0 0 0-1l-11-6.8a.6.6 0 0 0-.9.5z" fill="currentColor"/>',
    pause: '<path d="M7 5h3.4v14H7zM13.6 5H17v14h-3.4z" fill="currentColor"/>',
    plus: '<path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    more: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
    search: '<circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.9"/><path d="m16 16 4.5 4.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    close: '<path d="m6 6 12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
    note: '<path d="M9 18V6l10-2v12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.5" fill="currentColor"/><circle cx="16.5" cy="16" r="2.5" fill="currentColor"/>'
  };
  function icon(name, size, cls) {
    const span = h('span', { class: 'mx-ic ' + (cls || ''), 'aria-hidden': 'true' });
    span.innerHTML = '<svg viewBox="0 0 24 24" width="' + (size || 18) + '" height="' + (size || 18) + '">' + (ICONS[name] || '') + '</svg>';
    return span;
  }
  const friendly = (message) => String(message || '')
    .replace(/^ccMixter/i, 'The music library').replace(/ccMixter/gi, 'the music library');

  function readLibrary() {
    try {
      const value = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      return { saved: Array.isArray(value.saved) ? value.saved : [], recent: Array.isArray(value.recent) ? value.recent : [] };
    } catch (_) { return { saved: [], recent: [] }; }
  }
  function writeLibrary() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(library)); }
    catch (_) { U.toast('Your saved music could not be stored on this device.'); }
  }
  function compact(track) {
    if (track.provider === 'Genesis' || L.isBig(track)) return Object.assign({}, track);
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
    if (item.provider === 'Genesis') return L.safeLocalUrl(item.downloadUrl) ? item : null;
    if (item.provider === 'Incompetech') return L.safeBigUrl(item.downloadUrl) ? item : null;
    return Object.assign({ provider: 'ccMixter', id: 'ccmixter:' + item.providerId,
      previewUrl: item.downloadUrl, downloadable: !!item.downloadUrl, videoExportEligible: true }, item);
  }
  const isSaved = (id) => library.saved.some((t) => t.providerId === String(id));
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
  function safeCover(value) {
    if (typeof value !== 'string' || !value) return '';
    try { const u = new URL(value); return u.protocol === 'https:' ? u.href : ''; } catch (_) { return ''; }
  }
  function copyText(value) {
    const text = String(value || '');
    if (!text) return Promise.reject(new Error('There is no credit text to copy.'));
    if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) return root.navigator.clipboard.writeText(text);
    const input = h('textarea', { value: text, readonly: true });
    input.style.position = 'fixed'; input.style.opacity = '0';
    root.document.body.append(input); input.select();
    const ok = root.document.execCommand && root.document.execCommand('copy');
    input.remove();
    return ok ? Promise.resolve() : Promise.reject(new Error('Clipboard access is unavailable.'));
  }
  function creditText(track) {
    const v = track.licenceVersion === 2.5 ? '2.5' : (track.licenceVersion === 4 ? '4.0' : '3.0');
    return [
      'Music: ' + track.title + ' by ' + (track.creditArtist || track.artist),
      'Source: ' + track.page,
      'Licensed under: Creative Commons Attribution ' + v + ': ' +
        (track.licenceUrl || (track.licenceVersion === 2.5 ? L.CC_BY_25 : (track.licenceVersion === 4 ? L.CC_BY_4 : L.CC_BY_3))),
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
    if (!track || !track.previewUrl) { U.toast('A preview is not available for this track.'); return; }
    if (current && current.providerId === track.providerId) {
      if (!audio.paused) { audio.pause(); tick(); return; }
      try { await audio.play(); remember(track); tick(); return; } catch (_) { /* reload below */ }
    }
    const mine = ++playbackSequence;
    if (U.S && U.S.eng && U.S.eng.playing) { U.S.eng.pause(); if (U.updPlay) U.updPlay(); }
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
      if (mine === playbackSequence) { stopPreview(); U.toast('This preview could not be played. Try another track.'); }
    }
  }
  audio.addEventListener('play', () => tick());
  audio.addEventListener('pause', () => tick());
  audio.addEventListener('timeupdate', () => tick());
  audio.addEventListener('loadedmetadata', () => tick());
  audio.addEventListener('ended', () => { try { audio.currentTime = 0; } catch (_) {} tick(); });
  audio.addEventListener('error', () => {
    const node = root.document.querySelector('.mx-status');
    if (current && node) node.textContent = 'This preview could not be loaded. Try another track.';
    tick();
  });

  /* A project playing takes over the audio stage; previews must never layer over it. */
  if (root.EdEngine && root.EdEngine.prototype && !root.EdEngine.prototype.__musicPreviewSync) {
    const originalPlay = root.EdEngine.prototype.play;
    root.EdEngine.prototype.play = function () { stopPreview(); return originalPlay.apply(this, arguments); };
    root.EdEngine.prototype.__musicPreviewSync = true;
  }

  function section() {
    const view = { tab: 'discover', query: '', mood: '', offset: 0, loading: false };
    let searchTimer = 0, ticket = 0, controller = null, observer = null;

    const shell = h('section', { class: 'mx' });
    const head = h('header', { class: 'mx-head' },
      h('span', { class: 'mx-eyebrow' }, 'GENESIS MUSIC'),
      h('b', { class: 'mx-title' }, 'Find your soundtrack'),
      h('span', { class: 'mx-sub' }, '1,500 free tracks for your videos. Preview, add, and it is in your export.')
    );
    const search = h('input', {
      class: 'mx-input', type: 'search', placeholder: 'Search songs, artists or moods',
      'aria-label': 'Search music', autocomplete: 'off', enterkeyhint: 'search'
    });
    const clear = h('button', { class: 'mx-clear', type: 'button', 'aria-label': 'Clear search', hidden: true }, icon('close', 14));
    const field = h('div', { class: 'mx-search' }, icon('search', 18, 'mx-search-ic'), search, clear);
    const moods = h('div', { class: 'mx-moods', role: 'group', 'aria-label': 'Music style' });
    const tabs = h('div', { class: 'mx-tabs', role: 'tablist', 'aria-label': 'Music library sections' });
    const heading = h('div', { class: 'mx-heading' });
    const status = h('p', { class: 'mx-status', role: 'status', 'aria-live': 'polite' });
    const list = h('div', { class: 'mx-list' });
    const sentinel = h('div', { class: 'mx-sentinel', 'aria-hidden': 'true' });
    const more = h('button', { class: 'mx-more-btn', type: 'button', hidden: true }, 'Load more');

    const pArt = h('div', { class: 'mx-p-art', 'aria-hidden': 'true' }, icon('note', 20));
    const pTitle = h('b', { class: 'mx-p-title' }, 'Nothing playing');
    const pArtist = h('span', { class: 'mx-p-artist' }, '');
    const pToggle = h('button', { class: 'mx-p-toggle', type: 'button', 'aria-label': 'Play or pause preview' }, icon('play', 20, 'mx-i-play'), icon('pause', 20, 'mx-i-pause'));
    const pStop = h('button', { class: 'mx-p-stop', type: 'button', 'aria-label': 'Close preview' }, icon('close', 16));
    const pCurrent = h('span', { class: 'mx-time' }, '0:00');
    const pDuration = h('span', { class: 'mx-time' }, '0:00');
    const pSeek = h('input', { class: 'mx-seek', type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Preview position' });
    const player = h('div', { class: 'mx-player', hidden: true },
      pArt,
      h('div', { class: 'mx-p-main' },
        h('div', { class: 'mx-p-copy' }, pTitle, pArtist),
        h('div', { class: 'mx-p-bar' }, pCurrent, pSeek, pDuration)),
      pToggle, pStop);
    const FOOT = {
      discover: 'Every track is free for videos, including ones you sell. Where credit is needed, it is added to the end of your export.',
      online: 'Online tracks are free for commercial video. Credit the creator when you publish: open ⋯ on a track to copy the line.'
    };
    const foot = h('p', { class: 'mx-foot' }, FOOT.discover);
    shell.append(head, field, moods, tabs, heading, status, list, sentinel, more, foot, player);

    const browsing = () => view.tab === 'discover' || view.tab === 'online';
    const moodList = () => (view.tab === 'online' ? ONLINE_MOODS : L.LOCAL_MOODS);
    function renderMoods() {
      moods.textContent = '';
      moodList().forEach((m) => {
        const on = view.mood === m.value;
        const b = h('button', { class: 'mx-mood' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), 'data-mood': m.value || 'all' }, m.label);
        b.addEventListener('click', () => {
          view.mood = m.value; view.offset = 0; if (!browsing()) view.tab = 'discover';
          renderMoods(); renderTabs(); renderHeading(); load(true);
        });
        moods.append(b);
      });
    }
    function renderTabs() {
      tabs.textContent = '';
      [['discover', 'Library'], ['online', 'Online'], ['saved', 'Saved' + (library.saved.length ? ' · ' + library.saved.length : '')], ['recent', 'Recent']].forEach(([id, label]) => {
        const b = h('button', { class: 'mx-tab' + (view.tab === id ? ' on' : ''), type: 'button', role: 'tab', 'aria-selected': String(view.tab === id), 'data-tab': id }, label);
        b.addEventListener('click', () => {
          view.tab = id; view.offset = 0;
          if (browsing()) view.mood = ''; else { search.value = ''; view.query = ''; clear.hidden = true; }
          if (FOOT[id]) foot.textContent = FOOT[id];
          renderMoods(); renderTabs(); renderHeading(); load(true);
        });
        tabs.append(b);
      });
      moods.hidden = !browsing();
      field.hidden = !browsing();
    }
    function renderHeading() {
      const mood = moodList().find((m) => m.value === view.mood);
      heading.textContent = view.tab === 'saved' ? 'Your saved music' : view.tab === 'recent' ? 'Recently played' :
        view.query ? 'Results for “' + view.query + '”' : (view.mood && mood ? mood.label : (view.tab === 'online' ? 'Fresh tracks' : 'Picked for your video'));
    }
    function skeleton(n) {
      list.textContent = '';
      for (let i = 0; i < n; i++) list.append(h('div', { class: 'mx-row mx-skel', 'aria-hidden': 'true' }, h('i', { class: 'mx-skel-art' }), h('div', { class: 'mx-skel-copy' }, h('i'), h('i'))));
    }

    function row(track) {
      const rights = L.exportEligibility(track);
      const cover = safeCover(track.cover);
      const art = h('button', {
        class: 'mx-art', type: 'button', 'data-play-track': track.id, 'aria-label': 'Play preview',
        disabled: !track.previewUrl, onclick: () => play(track)
      }, cover ? h('img', { src: cover, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : h('span', { class: 'mx-art-fallback' }, icon('note', 22)),
        h('span', { class: 'mx-art-ov' }, icon('play', 20, 'mx-i-play'), icon('pause', 20, 'mx-i-pause')));
      const save = h('button', { class: 'mx-save' + (isSaved(track.providerId) ? ' on' : ''), type: 'button', 'aria-label': 'Save track', 'aria-pressed': String(isSaved(track.providerId)) }, icon('heart', 18));
      save.addEventListener('click', () => {
        const yes = toggleSaved(track);
        save.classList.toggle('on', yes); save.setAttribute('aria-pressed', String(yes));
        status.textContent = yes ? 'Saved to your music.' : 'Removed from saved music.';
        renderTabs();
        if (view.tab === 'saved' && !yes) { row_.remove(); if (!list.children.length) renderTracks([], false); }
      });
      const add = h('button', { class: 'mx-add', type: 'button', 'aria-label': 'Add to timeline', disabled: !rights.allowed, title: rights.allowed ? 'Add to timeline' : rights.reason },
        icon('plus', 16), h('span', null, 'Add'));
      add.addEventListener('click', async () => {
        add.disabled = true; add.classList.add('busy');
        status.textContent = 'Adding to your project…';
        try {
          stopPreview();
          await L.addToTimeline(track);
          remember(track);
          status.textContent = 'Added. It is now an audio clip on your timeline: trim, fade and export it like any other.';
          add.classList.remove('busy'); add.classList.add('done'); add.lastChild.textContent = 'Added';
          setTimeout(() => { add.classList.remove('done'); add.lastChild.textContent = 'Add'; add.disabled = !rights.allowed; }, 2200);
        } catch (error) {
          status.textContent = friendly(error && error.message) || 'This track could not be added.';
          add.classList.remove('busy'); add.disabled = false;
        }
      });
      const more_ = h('button', { class: 'mx-more', type: 'button', 'aria-label': 'More about this track', 'aria-expanded': 'false' }, icon('more', 18));
      const copy = h('button', { class: 'mx-credit', type: 'button' }, 'Copy credit');
      copy.addEventListener('click', () => copyText(creditText(track)).then(
        () => { status.textContent = 'Credit line copied. Paste it in your video description.'; },
        (error) => { status.textContent = friendly(error && error.message) || 'Could not copy the credit.'; }));
      const free = track.provider === 'Genesis';
      const big = L.isBig(track);
      const detail = big ? h('div', { class: 'mx-detail' },
        h('p', null, 'Free for any video, with credit. The credit is added to the end of your export. Paste it in your description too.'),
        h('div', { class: 'mx-detail-actions' }, copy,
          h('a', { class: 'mx-link', href: track.licenceUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Licence ↗'))) : free ? h('div', { class: 'mx-detail' },
        h('p', null, 'Public domain. Use it in any video, including ones you sell. No credit needed.')) : h('div', { class: 'mx-detail' },
        h('p', null, 'Free for commercial video. Credit the creator when you publish. The credit stays saved with this track in your project.'),
        h('div', { class: 'mx-detail-actions' }, copy,
          h('a', { class: 'mx-link', href: track.page, target: '_blank', rel: 'noopener noreferrer' }, 'Track & licence ↗')));
      const meta = [track.genre, L.time(track.duration), free ? 'No credit' : ''].filter(Boolean).join(' · ');
      const tags = (track.tags || []).filter((t) => t.toLowerCase() !== (track.genre || '').toLowerCase()).slice(0, 2);
      const row_ = h('article', { class: 'mx-row', 'data-track-id': track.id },
        art,
        h('div', { class: 'mx-copy' },
          h('b', { class: 'mx-name' }, track.title),
          h('span', { class: 'mx-by' }, track.artist),
          h('span', { class: 'mx-meta' }, meta, tags.length ? h('em', null, ' ' + tags.join(' · ')) : '')),
        h('div', { class: 'mx-actions' }, save, add, more_),
        detail);
      more_.addEventListener('click', () => {
        const open = row_.classList.toggle('open');
        more_.setAttribute('aria-expanded', String(open));
      });
      return row_;
    }
    function renderTracks(items, append) {
      if (!append) list.textContent = '';
      if (!items.length && !append) {
        const msg = view.tab === 'saved' ? ['No saved tracks yet', 'Tap the heart on any track to keep it here.'] :
          view.tab === 'recent' ? ['Nothing played yet', 'Tracks you preview or add show up here.'] :
          ['No tracks found', view.tab === 'online' ? 'Try another word, or pick a different style.' : 'Try another word, or look under Online.'];
        list.append(h('div', { class: 'mx-empty' }, icon('note', 28), h('b', null, msg[0]), h('span', null, msg[1])));
      } else items.forEach((track) => list.append(row(track)));
      const paged = browsing();
      more.hidden = !(paged && items.length >= PAGE) || !!root.IntersectionObserver;
      sentinel.hidden = !(paged && items.length >= PAGE);
      tick();
    }

    async function load(reset) {
      if (view.loading && !reset) return;
      if (reset) { view.offset = 0; if (controller) controller.abort(); }
      const mine = ++ticket, tab = view.tab, query = view.query, mood = view.mood, offset = view.offset;
      view.loading = true;
      controller = new AbortController();
      more.hidden = true; sentinel.hidden = true;
      if (!browsing()) {
        const rows = (tab === 'saved' ? library.saved : library.recent).map(restoreTrack).filter(Boolean);
        renderTracks(rows, false);
        status.textContent = rows.length ? rows.length + (rows.length === 1 ? ' track' : ' tracks') : '';
        view.loading = false;
        return;
      }
      if (reset || offset === 0) skeleton(5);
      status.textContent = '';
      try {
        const items = await (tab === 'online' ? L.searchOnline : L.searchTracks)(query, mood, offset, { signal: controller.signal });
        if (mine !== ticket) return;
        renderTracks(items, !reset && offset > 0);
        status.textContent = '';
      } catch (error) {
        if (mine !== ticket || (error && error.name === 'AbortError')) return;
        list.textContent = '';
        const retry = h('button', { class: 'mx-retry', type: 'button' }, 'Try again');
        retry.addEventListener('click', () => load(true));
        list.append(h('div', { class: 'mx-empty' }, icon('note', 28), h('b', null, 'Music could not load'),
          h('span', null, friendly(error && error.message) || 'Check your connection and try again.'), retry));
      } finally {
        if (mine === ticket) view.loading = false;
      }
    }

    function nextPage() {
      if (view.loading || !browsing()) return;
      view.offset += PAGE;
      load(false);
    }
    if (root.IntersectionObserver) {
      observer = new root.IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting) && !sentinel.hidden) nextPage(); }, { rootMargin: '240px' });
      observer.observe(sentinel);
    }
    more.addEventListener('click', nextPage);

    function applySearch() {
      view.query = search.value.trim(); view.offset = 0; if (!browsing()) view.tab = 'discover';
      clear.hidden = !search.value;
      renderTabs(); renderHeading(); load(true);
    }
    search.addEventListener('input', () => {
      clear.hidden = !search.value;
      clearTimeout(searchTimer); searchTimer = setTimeout(applySearch, 320);
    });
    search.addEventListener('keydown', (event) => { if (event.key === 'Enter') { clearTimeout(searchTimer); applySearch(); search.blur(); } });
    clear.addEventListener('click', () => { search.value = ''; applySearch(); search.focus(); });

    pToggle.addEventListener('click', async () => {
      if (!current) return;
      if (audio.paused) { try { await audio.play(); } catch (_) { U.toast('The preview could not be resumed.'); } } else audio.pause();
      tick();
    });
    pStop.addEventListener('click', stopPreview);
    pSeek.addEventListener('input', () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) audio.currentTime = audio.duration * Number(pSeek.value) / 1000;
    });
    tick = () => {
      player.hidden = !current;
      shell.classList.toggle('has-player', !!current);
      const playing = !!current && !audio.paused;
      pToggle.classList.toggle('is-playing', playing);
      list.querySelectorAll('[data-play-track]').forEach((button) => {
        const active = !!current && button.dataset.playTrack === current.id && !audio.paused;
        button.classList.toggle('is-playing', active);
        button.setAttribute('aria-label', active ? 'Pause preview' : 'Play preview');
        button.closest('.mx-row').classList.toggle('now', !!current && button.dataset.playTrack === current.id);
      });
      if (!current) return;
      pTitle.textContent = current.title;
      pArtist.textContent = current.artist;
      const cover = safeCover(current.cover);
      pArt.style.backgroundImage = cover ? 'url("' + cover.replace(/["\\]/g, '') + '")' : '';
      pArt.classList.toggle('has-cover', !!cover);
      pCurrent.textContent = L.time(audio.currentTime);
      pDuration.textContent = L.time(audio.duration || current.duration);
      if (audio.duration && Number.isFinite(audio.duration) && root.document.activeElement !== pSeek) {
        pSeek.value = String(Math.round(audio.currentTime / audio.duration * 1000));
      }
    };

    renderMoods(); renderTabs(); renderHeading(); load(true); tick();
    return shell;
  }

  const base = U.PANELS.audio.build;
  U.PANELS.audio.build = function (body) {
    const result = base.apply(this, arguments);
    body.prepend(section());
    return result;
  };
  root.EdMusicLibrary = { stopPreview, play, get current() { return current; } };
  root.EdCcMixterMusic = root.EdMusicLibrary;   // older name kept for any caller that still uses it
  root.addEventListener('pagehide', stopPreview);
})(window);
