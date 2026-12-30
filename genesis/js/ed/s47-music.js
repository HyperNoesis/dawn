/* Genesis Music: one soundtrack library for the Editor's Audio screen (s74-sound.js mounts it).
   The tracks built into the app show at once; the online catalogue joins the same list when it answers,
   so there is one search box and one list. Licence and credit details stay on each track (the ⋯ button).
   Adding copies the audio into the project, so editing, saving and export never depend on a stream. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdMusicLogic;
  if (!U || !L) return;

  const h = U.h, PAGE = L.PAGE_SIZE || 20;
  const audio = new Audio();
  audio.preload = 'none';
  let current = null, playbackSequence = 0, tick = () => {};
  const STORE_KEY = 'genesis.ccmixter.music-library.v1';   // key kept so existing saved tracks survive the redesign
  const library = readLibrary();

  /* One set of styles. `local` is a mood of the built-in tracks, `online` a tag of the ccMixter catalogue,
     `hue` colours the artwork. A style with a built-in mood shows those tracks first. Every named style
     also searches Openverse, using its name (or `find`). */
  const STYLES = [
    { value: '', label: 'For you', local: '', hue: 38 },
    { value: 'afrobeats', label: 'Afrobeats', online: 'afrobeats', find: 'afrobeat', hue: 18 },
    { value: 'hip_hop', label: 'Hip-hop', online: 'hip_hop', hue: 268 },
    { value: 'upbeat', label: 'Upbeat', local: 'upbeat', hue: 8 },
    { value: 'chill', label: 'Chill', local: 'chill', online: 'chill', hue: 196 },
    { value: 'cinematic', label: 'Cinematic', local: 'cinematic', online: 'cinematic', hue: 222 },
    { value: 'happy', label: 'Happy', local: 'happy', hue: 46 },
    { value: 'emotional', label: 'Emotional', local: 'emotional', hue: 336 },
    { value: 'dance', label: 'Dance', online: 'dance', hue: 312 },
    { value: 'electronic', label: 'Electronic', local: 'electronic', online: 'electronic', hue: 176 },
    { value: 'lofi', label: 'Lo-fi', online: 'lofi', hue: 250 },
    { value: 'acoustic', label: 'Acoustic', online: 'acoustic', hue: 92 },
    { value: 'piano', label: 'Piano', online: 'piano', hue: 210 },
    { value: 'jazz', label: 'Jazz', online: 'jazz', hue: 28 },
    { value: 'rock', label: 'Rock', online: 'rock', hue: 356 },
    { value: 'world', label: 'World', local: 'world', hue: 142 },
    { value: 'suspense', label: 'Suspense', local: 'suspense', hue: 232 },
    { value: 'free', label: 'No credit', local: 'free', hue: 160 }
  ];
  const styleOf = (value) => STYLES.find((m) => m.value === value) || STYLES[0];
  const findWords = (style) => style.find || (style.value && style.value !== 'free' ? style.label.toLowerCase().replace(/-/g, style.value === 'lofi' ? '' : ' ') : '');
  function hueOf(track) {
    const word = String(track.genre || track.mood || (track.tags || [])[0] || '').toLowerCase().replace(/[^a-z]/g, '');
    const hit = STYLES.find((m) => m.value && word.indexOf(m.value.replace('_', '')) >= 0);
    let n = hit ? hit.hue : 0;
    if (!hit) for (const c of String(track.artist || '')) n = (n * 31 + c.charCodeAt(0)) % 360;
    let turn = 0; for (const c of String(track.title || '')) turn = (turn * 17 + c.charCodeAt(0)) % 36;
    return (n + turn) % 360;
  }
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
    if (track.provider === 'Genesis' || L.isBig(track) || L.isOpen(track)) return Object.assign({}, track);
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
    if (item.provider === 'Openverse') return L.safeOpenUrl(item.downloadUrl) ? item : null;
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
    const v = (Number(track.licenceVersion) || 3).toFixed(1);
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

  /* The search box, style and list position survive the panel being redrawn. */
  const view = { query: '', mood: '' };
  let status = null, list = null, player = null, onMine = null;

  function makePlayer() {
    const pArt = h('div', { class: 'mx-p-art', 'aria-hidden': 'true' }, icon('note', 20));
    const pTitle = h('b', { class: 'mx-p-title' }, 'Nothing playing');
    const pArtist = h('span', { class: 'mx-p-artist' }, '');
    const pToggle = h('button', { class: 'mx-p-toggle', type: 'button', 'aria-label': 'Play or pause preview' }, icon('play', 20, 'mx-i-play'), icon('pause', 20, 'mx-i-pause'));
    const pStop = h('button', { class: 'mx-p-stop', type: 'button', 'aria-label': 'Close preview' }, icon('close', 16));
    const pCurrent = h('span', { class: 'mx-time' }, '0:00');
    const pDuration = h('span', { class: 'mx-time' }, '0:00');
    const pSeek = h('input', { class: 'mx-seek', type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Preview position' });
    const box = h('div', { class: 'mx-player', hidden: true },
      pArt,
      h('div', { class: 'mx-p-main' },
        h('div', { class: 'mx-p-copy' }, pTitle, pArtist),
        h('div', { class: 'mx-p-bar' }, pCurrent, pSeek, pDuration)),
      pToggle, pStop);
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
      box.hidden = !current;
      const playing = !!current && !audio.paused;
      pToggle.classList.toggle('is-playing', playing);
      const scope = box.parentNode;
      if (scope) scope.querySelectorAll('[data-play-track]').forEach((button) => {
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
    return box;
  }

  const say = (text) => { if (status) status.textContent = text; };

  function row(track) {
    const rights = L.exportEligibility(track);
    const cover = safeCover(track.cover);
    const art = h('button', {
      class: 'mx-art', type: 'button', 'data-play-track': track.id, 'aria-label': 'Play preview',
      style: '--hue:' + hueOf(track), disabled: !track.previewUrl, onclick: () => play(track)
    }, cover ? h('img', { src: cover, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' }) : h('span', { class: 'mx-art-fallback' }, icon('note', 22)),
      h('span', { class: 'mx-art-ov' }, icon('play', 18, 'mx-i-play'), icon('pause', 18, 'mx-i-pause')));
    const img = art.querySelector('img');
    if (img) img.addEventListener('error', () => img.replaceWith(h('span', { class: 'mx-art-fallback' }, icon('note', 22))));
    const save = h('button', { class: 'mx-save' + (isSaved(track.providerId) ? ' on' : ''), type: 'button', 'aria-label': 'Save track', 'aria-pressed': String(isSaved(track.providerId)) }, icon('heart', 18));
    save.addEventListener('click', () => {
      const yes = toggleSaved(track);
      save.classList.toggle('on', yes); save.setAttribute('aria-pressed', String(yes));
      say(yes ? 'Saved. Find it under My audio.' : 'Removed from saved music.');
      if (onMine) onMine();
    });
    const add = h('button', { class: 'mx-add', type: 'button', 'aria-label': 'Add to timeline', disabled: !rights.allowed, title: rights.allowed ? 'Add to timeline' : rights.reason },
      icon('plus', 16), h('span', null, 'Add'));
    add.addEventListener('click', async () => {
      add.disabled = true; add.classList.add('busy');
      say('Adding to your project…');
      try {
        stopPreview();
        const added = await L.addToTimeline(track);
        remember(track);
        const done = added && added.fitted ? 'Added and trimmed to your video, with a soft fade. Undo gives you the full track.' : 'Added to your timeline.';
        say(done); if (added && added.fitted) U.toast(done);
        add.classList.remove('busy'); add.classList.add('done'); add.lastChild.textContent = 'Added';
        setTimeout(() => { add.classList.remove('done'); add.lastChild.textContent = 'Add'; add.disabled = !rights.allowed; }, 2200);
      } catch (error) {
        const why = friendly(error && error.message) || 'This track could not be added.';
        say(why); U.toast(why);
        add.classList.remove('busy'); add.disabled = false;
      }
    });
    const more_ = h('button', { class: 'mx-more', type: 'button', 'aria-label': 'Licence and credit', 'aria-expanded': 'false' }, icon('more', 18));
    const copy = h('button', { class: 'mx-credit', type: 'button' }, 'Copy credit');
    copy.addEventListener('click', () => copyText(creditText(track)).then(
      () => say('Credit line copied. Paste it in your video description.'),
      (error) => say(friendly(error && error.message) || 'Could not copy the credit.')));
    const free = track.provider === 'Genesis' || (L.isOpen(track) && track.licenceCode !== 'by');
    const big = L.isBig(track);
    const open = L.isOpen(track);
    const detail = open ? h('div', { class: 'mx-detail' },
      h('p', null, (free ? 'Its source lists it as public domain: no credit needed.'
        : 'Its source lists it as CC BY: free for commercial video with credit. The credit is added to the end of your export.') +
        ' Found with Openverse. If money depends on the video, check the track page first.'),
      h('div', { class: 'mx-detail-actions' }, free ? '' : copy,
        h('a', { class: 'mx-link', href: track.page, target: '_blank', rel: 'noopener noreferrer' }, 'Track & licence ↗'))) : big ? h('div', { class: 'mx-detail' },
      h('p', null, 'Free for any video, with credit. The credit is added to the end of your export. Paste it in your description too.'),
      h('div', { class: 'mx-detail-actions' }, copy,
        h('a', { class: 'mx-link', href: track.licenceUrl, target: '_blank', rel: 'noopener noreferrer' }, 'Licence ↗'))) : free ? h('div', { class: 'mx-detail' },
      h('p', null, 'Public domain. Use it in any video, including ones you sell. No credit needed.')) : h('div', { class: 'mx-detail' },
      h('p', null, 'Free for commercial video. Credit the creator when you publish. The credit stays saved with this track in your project.'),
      h('div', { class: 'mx-detail-actions' }, copy,
        h('a', { class: 'mx-link', href: track.page, target: '_blank', rel: 'noopener noreferrer' }, 'Track & licence ↗')));
    const meta = [L.time(track.duration), free ? 'No credit' : track.genre].filter(Boolean).join(' · ');
    const row_ = h('article', { class: 'mx-row', 'data-track-id': track.id },
      art,
      h('div', { class: 'mx-copy', onclick: () => play(track) },
        h('b', { class: 'mx-name' }, track.title),
        h('span', { class: 'mx-by' }, track.artist),
        h('span', { class: 'mx-meta' }, meta)),
      h('div', { class: 'mx-actions' }, save, add, more_),
      detail);
    more_.addEventListener('click', () => {
      const open = row_.classList.toggle('open');
      more_.setAttribute('aria-expanded', String(open));
    });
    return row_;
  }

  const empty = (title, text, extra) => h('div', { class: 'mx-empty' }, icon('note', 26), h('b', null, title), h('span', null, text), extra || '');

  /* The library: search, styles, one list. `slot(query)` lets the screen put its own card above the list. */
  function section(options) {
    const slot = (options && options.slot) || (() => null);
    let searchTimer = 0, ticket = 0, controller = null, observer = null;
    const page = { local: 0, localDone: false, online: 0, onlineDone: false, open: 0, openDone: false, loading: false };

    const shell = h('section', { class: 'mx' });
    const search = h('input', {
      class: 'mx-input', type: 'search', placeholder: 'Search music', value: view.query,
      'aria-label': 'Search music', autocomplete: 'off', enterkeyhint: 'search'
    });
    const clear = h('button', { class: 'mx-clear', type: 'button', 'aria-label': 'Clear search', hidden: !view.query }, icon('close', 14));
    const field = h('div', { class: 'mx-search' }, icon('search', 18, 'mx-search-ic'), search, clear);
    const moods = h('div', { class: 'mx-moods', role: 'group', 'aria-label': 'Music style' });
    const extra = h('div', { class: 'mx-slot' });
    status = h('p', { class: 'mx-status', role: 'status', 'aria-live': 'polite' });
    list = h('div', { class: 'mx-list' });
    const mine_ = list;
    const sentinel = h('div', { class: 'mx-sentinel', 'aria-hidden': 'true' });
    const more = h('button', { class: 'mx-more-btn', type: 'button', hidden: true }, 'Load more');
    const foot = h('p', { class: 'mx-foot' }, 'Every track here is listed as free to use in videos, including ones you sell. Where a creator asks for credit, ⋯ has the line to copy. Some online results are made with Openverse; Genesis is not endorsed or certified by Openverse.');
    player = makePlayer();
    shell.append(field, moods, extra, status, list, sentinel, more, foot, player);

    function renderMoods() {
      moods.textContent = '';
      STYLES.forEach((m) => {
        const on = view.mood === m.value;
        const b = h('button', { class: 'mx-mood' + (on ? ' on' : ''), type: 'button', 'aria-pressed': String(on), 'data-mood': m.value || 'all', style: '--hue:' + m.hue }, m.label);
        b.addEventListener('click', () => {
          view.mood = m.value;
          moods.querySelectorAll('.mx-mood').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', String(x === b)); });
          load();
        });
        moods.append(b);
      });
    }

    const tracksIn = () => mine_.querySelectorAll('.mx-row[data-track-id]').length;
    function append(items) {
      items.forEach((track) => { if (!Array.from(mine_.children).some((n) => n.dataset.trackId === track.id)) mine_.append(row(track)); });
      tick();
    }
    function paging() {
      const open = !page.localDone || !page.onlineDone || !page.openDone;
      sentinel.hidden = !open;
      more.hidden = !open || !!root.IntersectionObserver;
    }
    function skeleton(n) {
      mine_.textContent = '';
      for (let i = 0; i < n; i++) mine_.append(h('div', { class: 'mx-row mx-skel', 'aria-hidden': 'true' }, h('i', { class: 'mx-skel-art' }), h('div', { class: 'mx-skel-copy' }, h('i'), h('i'))));
    }

    async function localPage(mine) {
      const style = styleOf(view.mood);
      const items = await L.searchTracks(view.query, style.local || '', page.local);
      if (mine !== ticket) return;
      page.local += PAGE; page.localDone = items.length < PAGE;
      mine_.querySelectorAll('.mx-skel').forEach((n) => n.remove());
      append(items);
    }
    async function onlinePage(mine) {
      const style = styleOf(view.mood);
      const items = await L.searchOnline(view.query, style.online || '', page.online, { signal: controller.signal });
      if (mine !== ticket) return;
      page.online += PAGE; page.onlineDone = items.length < PAGE;
      if (items.length) mine_.querySelectorAll('.mx-skel, .mx-empty').forEach((n) => n.remove());
      append(items);
    }
    async function openPage(mine) {
      const result = await L.searchOpen(view.query, findWords(styleOf(view.mood)), page.open, { signal: controller.signal });
      if (mine !== ticket) return;
      page.open += PAGE; page.openDone = result.done;
      if (result.items.length) mine_.querySelectorAll('.mx-skel, .mx-empty').forEach((n) => n.remove());
      append(result.items);
    }
    /* Both catalogues at once, each added as it answers, so a slow one never holds back the other.
       Resolves with an error only when every catalogue that was asked failed. */
    async function morePages(mine) {
      let asked = 0;
      const errors = [];
      const run = (get, doneKey) => {
        if (page[doneKey]) return null;
        asked++;
        return get(mine).catch((error) => {
          if (mine !== ticket) return;
          page[doneKey] = true; errors.push(error);
        });
      };
      await Promise.all([run(openPage, 'openDone'), run(onlinePage, 'onlineDone')]);
      return asked && errors.length === asked ? errors[0] : null;
    }

    function failed(error) {
      mine_.textContent = '';
      const retry = h('button', { class: 'mx-retry', type: 'button' }, 'Try again');
      retry.addEventListener('click', load);
      const why = error && error.name !== 'TypeError' ? friendly(error.message) : '';
      mine_.append(empty('Music could not load', why || 'Check your connection and try again.', retry));
    }
    function nothing() {
      mine_.querySelectorAll('.mx-skel').forEach((n) => n.remove());
      if (!tracksIn() && !mine_.querySelector('.mx-empty')) mine_.append(empty('No tracks found', 'Try another word, or pick a different style.'));
    }

    /* A new search or style: built-in tracks first, then the online catalogue when there is something to ask it. */
    async function load() {
      if (controller) controller.abort();
      controller = new AbortController();
      const mine = ++ticket, style = styleOf(view.mood);
      const useLocal = style.local != null;
      const useOnline = !!view.query || !!style.online;
      const useOpen = !!view.query || !!findWords(style);
      Object.assign(page, { local: 0, localDone: !useLocal, online: 0, onlineDone: !useOnline, open: 0, openDone: !useOpen, loading: true });
      clear.hidden = !view.query;
      extra.textContent = '';
      const card = slot(view.query); if (card) extra.append(card);
      say(''); skeleton(4); more.hidden = true; sentinel.hidden = true;
      let localError = null;
      if (useLocal) { try { await localPage(mine); } catch (error) { localError = error; page.localDone = true; } }
      if (mine !== ticket) return;
      if (useOnline || useOpen) {
        if (tracksIn()) say('Finding more…');
        const error = await morePages(mine);
        if (mine !== ticket) return;
        say('');
        if (error && !tracksIn()) {
          // the built-in tracks answered and had nothing: say that, and still offer the online search again
          if (useLocal && !localError) {
            const retry = h('button', { class: 'mx-retry', type: 'button' }, 'Search again');
            retry.addEventListener('click', load);
            mine_.textContent = '';
            mine_.append(empty('No free track by that name', 'Online music could not be reached. Check your connection.', retry));
          } else failed(error);
          page.loading = false; return;
        }
      }
      if (localError && !tracksIn()) failed(localError); else nothing();
      page.loading = false; paging();
    }

    async function nextPage() {
      if (page.loading || (page.localDone && page.onlineDone && page.openDone)) return;
      const mine = ticket; page.loading = true;
      try { if (!page.localDone) await localPage(mine); else await morePages(mine); }
      catch (_) { if (mine === ticket) page.localDone = page.onlineDone = page.openDone = true; }
      if (mine === ticket) { page.loading = false; paging(); }
    }
    if (root.IntersectionObserver) {
      observer = new root.IntersectionObserver((entries) => {
        if (!shell.isConnected) { observer.disconnect(); return; }
        if (entries.some((e) => e.isIntersecting) && !sentinel.hidden) nextPage();
      }, { rootMargin: '240px' });
      observer.observe(sentinel);
    }
    more.addEventListener('click', nextPage);

    /* a typed search looks through everything, not just the style that was open */
    function applySearch() {
      const next = search.value.trim();
      if (next && !view.query) { view.mood = ''; renderMoods(); }
      view.query = next; load();
    }
    search.addEventListener('input', () => {
      clear.hidden = !search.value;
      clearTimeout(searchTimer); searchTimer = setTimeout(applySearch, 320);
    });
    search.addEventListener('keydown', (event) => { if (event.key === 'Enter') { clearTimeout(searchTimer); applySearch(); search.blur(); } });
    clear.addEventListener('click', () => { search.value = ''; applySearch(); search.focus(); });

    onMine = null;
    renderMoods(); load(); tick();
    return shell;
  }

  /* Saved and recently used tracks, for the My audio tab. */
  function mine() {
    const shell = h('section', { class: 'mx mx-mine' });
    status = h('p', { class: 'mx-status', role: 'status', 'aria-live': 'polite' });
    const boxes = [['Saved music', 'saved', 'Tap the heart on a track to keep it here.'], ['Recently used', 'recent', 'Music you play or add shows up here.']]
      .map(([title, key, hint]) => ({ key, hint, list: h('div', { class: 'mx-list', 'data-mine': key }), head: h('div', { class: 'au-sect' }, title) }));
    const fill = () => boxes.forEach((box) => {
      const tracks = library[box.key].map(restoreTrack).filter(Boolean).slice(0, box.key === 'recent' ? 12 : 150);
      box.list.textContent = '';
      if (tracks.length) tracks.forEach((t) => box.list.append(row(t)));
      else box.list.append(h('p', { class: 'au-hint' }, box.hint));
    });
    fill();
    player = makePlayer();
    boxes.forEach((box) => shell.append(box.head, box.list));
    shell.append(status, player);
    onMine = () => { fill(); tick(); };
    tick();
    return shell;
  }

  root.EdMusicLibrary = { section, mine, stopPreview, play, styles: STYLES, view, get current() { return current; } };
  root.EdCcMixterMusic = root.EdMusicLibrary;   // older name kept for any caller that still uses it
  root.addEventListener('pagehide', stopPreview);
})(window);
