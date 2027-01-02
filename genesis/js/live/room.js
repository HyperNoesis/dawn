/* Genesis Live group room (live.html): up to 100 people through LiveKit. call.html stays as the 4-person direct call.
   Only the video on your current page is downloaded; everyone's sound always is. Remote names go in with textContent only. */
(function () {
  'use strict';
  var L = window.GenesisLiveLayout, M = window.GenesisMeet;
  var $ = function (id) { return document.getElementById(id); };
  var svg = function (d) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var SLASH = '<path d="M4 4l16 16"/>';
  var MIC = '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>';
  var CAM = '<rect x="3" y="6" width="13" height="12" rx="3"/><path d="M16 10l5-3v10l-5-3z"/>';
  var FLIP = '<path d="M4 9a8 8 0 0114-3l2 2M20 4v4h-4M20 15a8 8 0 01-14 3l-2-2M4 20v-4h4"/>';
  var LEAVE = '<path d="M3 15c5-6 13-6 18 0l-2.5 2.5-3.5-2v-3a10 10 0 00-6 0v3l-3.5 2z"/>';

  var room = null, sdk = null, preview = null, code = '';
  var micOn = true, camOn = true, facing = 'user', page = 0, renderTimer = 0, wake = null, leaving = false;
  var tiles = new Map();   // identity -> element
  var audios = new Map();  // track sid -> <audio>

  var wide = window.matchMedia('(min-width: 700px)');

  function newCode() {
    var abc = 'abcdefghjkmnpqrstuvwxyz23456789';
    var s = Array.from(crypto.getRandomValues(new Uint8Array(10)), function (n) { return abc[n % abc.length]; }).join('');
    return s.slice(0, 5) + '-' + s.slice(5);
  }
  function inviteLink() { return M.inviteLink(location.origin, location.pathname, code); }
  function say(text) { $('liveStatus').textContent = text || ''; $('liveStatus').hidden = !text; }
  function lobbyError(text) { $('liveError').textContent = text || ''; }
  function show(id) { ['liveLobby', 'liveRoom', 'liveEnded'].forEach(function (v) { $(v).hidden = v !== id; }); }

  function button(id, icon, off, label) {
    var b = $(id);
    b.innerHTML = svg(icon + (off ? SLASH : ''));   // fixed markup only
    b.classList.toggle('off', !!off);
    b.setAttribute('aria-label', label); b.title = label;
  }
  function paintButtons() {
    ['liveMic', 'preMic'].forEach(function (id) { button(id, MIC, !micOn, micOn ? 'Mute' : 'Unmute'); $(id).setAttribute('aria-pressed', String(!micOn)); });
    ['liveCam', 'preCam'].forEach(function (id) { button(id, CAM, !camOn, camOn ? 'Camera off' : 'Camera on'); $(id).setAttribute('aria-pressed', String(!camOn)); });
    button('liveFlip', FLIP, false, 'Switch camera');
    button('liveLeave', LEAVE, false, 'Leave');
  }

  /* ---- Lobby ---- */
  function stopPreview() {
    if (preview) preview.getTracks().forEach(function (t) { t.stop(); });
    preview = null; $('livePreview').srcObject = null; $('livePreview').hidden = true;
  }
  async function startPreview() {
    stopPreview();
    if (!camOn) return;
    try {
      preview = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } });
      $('livePreview').srcObject = preview; $('livePreview').hidden = false;
    } catch (e) {
      camOn = false; paintButtons();
      lobbyError('Camera blocked. Allow it in your browser\u2019s site settings.');
    }
  }

  /* ---- Joining ---- */
  function loadSdk() {
    if (window.LivekitClient) return Promise.resolve(window.LivekitClient);
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'vendor/livekit/livekit-client.umd.js';
      s.onload = function () { resolve(window.LivekitClient); };
      s.onerror = function () { s.remove(); reject(new Error('sdk')); };
      document.head.appendChild(s);
    });
  }
  var PROBLEM = {
    signin: 'Please sign in again.', code: 'That code is too short.', slow: 'Too many tries. Wait a few minutes.',
    full: 'This call is full.', setup: 'Calls are not set up yet.', service: 'Calls are not available right now. Try again.',
  };
  async function fetchToken() {
    var cfg = window.VS.config;
    var session = await window.VS.auth.getAccessToken();
    if (!session) throw new Error('signin');
    var res = await fetch(cfg.supabaseUrl.replace(/\/$/, '') + '/functions/v1/live-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + session },
      body: JSON.stringify({ code: code }),
    });
    var body = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(res.status === 401 ? 'signin' : body.error || 'service');
    return body;
  }

  async function join() {
    var typed = M.cleanRoom($('liveCode').value);
    if (typed.length < M.MIN_ROOM) { lobbyError(PROBLEM.code); return; }
    code = typed; lobbyError(''); leaving = false;
    history.replaceState(null, '', location.pathname + '?room=' + encodeURIComponent(code));
    $('liveJoin').disabled = true; $('liveJoin').textContent = 'Joining\u2026';
    try {
      sdk = await loadSdk();
      var pass = await fetchToken();
      room = new sdk.Room({ adaptiveStream: false, dynacast: true, videoCaptureDefaults: { resolution: sdk.VideoPresets.h540.resolution } });
      listen(room);
      await room.connect(pass.url, pass.token, { autoSubscribe: false });
      stopPreview();
      page = 0; show('liveRoom'); say('');
      if (micOn && L.startMuted(room.remoteParticipants.size)) { micOn = false; say('You are muted'); setTimeout(function () { say(''); }, 4000); }
      room.remoteParticipants.forEach(function (p) { p.trackPublications.forEach(hear); });
      await publish();
      paintButtons(); render(); keepAwake();
      if (!room.canPlaybackAudio) $('liveHear').hidden = false;
    } catch (e) {
      console.warn('Genesis Live join failed:', e);
      if (room) { leaving = true; room.disconnect(); room = null; }
      clearRoom(); show('liveLobby'); startPreview();
      lobbyError(PROBLEM[e && e.message] || 'Could not join. Check your network and try again.');
    }
    $('liveJoin').disabled = false; $('liveJoin').textContent = 'Join';
  }

  /* Blocked mic or camera must not keep anyone out: they join and can still hear and watch. */
  async function publish() {
    var me = room.localParticipant, blocked = [];
    try { await me.setMicrophoneEnabled(micOn); } catch (e) { micOn = false; blocked.push('Microphone'); }
    try { await me.setCameraEnabled(camOn, camOn ? { facingMode: facing } : undefined); } catch (e) { camOn = false; blocked.push('Camera'); }
    if (blocked.length) say(blocked.join(' and ') + ' blocked');
  }

  function hear(pub) { if (pub.kind === 'audio' && !pub.isSubscribed) pub.setSubscribed(true); }

  function listen(r) {
    var E = sdk.RoomEvent;
    r.on(E.ParticipantConnected, later)
      .on(E.ParticipantDisconnected, later)
      .on(E.TrackPublished, function (pub) { hear(pub); later(); })
      .on(E.TrackUnpublished, later)
      .on(E.TrackSubscribed, function (track) {
        if (track.kind === 'audio') { var a = track.attach(); audios.set(track.sid, a); $('liveAudio').appendChild(a); }
        later();
      })
      .on(E.TrackUnsubscribed, function (track) {
        track.detach().forEach(function (el) { if (el.tagName === 'AUDIO') el.remove(); });
        audios.delete(track.sid); later();
      })
      .on(E.TrackMuted, later).on(E.TrackUnmuted, later)
      .on(E.LocalTrackPublished, later).on(E.LocalTrackUnpublished, later)
      .on(E.ActiveSpeakersChanged, speakers)
      .on(E.AudioPlaybackStatusChanged, function () { $('liveHear').hidden = r.canPlaybackAudio; })
      .on(E.Reconnecting, function () { say('Reconnecting\u2026'); })
      .on(E.Reconnected, function () { say(''); r.remoteParticipants.forEach(function (p) { p.trackPublications.forEach(hear); }); later(); })
      .on(E.Disconnected, function (reason) {
        if (leaving) return;
        var why = reason === sdk.DisconnectReason.DUPLICATE_IDENTITY ? 'You joined on another device'
          : reason === sdk.DisconnectReason.PARTICIPANT_REMOVED ? 'You were removed'
          : reason === sdk.DisconnectReason.ROOM_DELETED ? 'The call ended' : 'Connection lost';
        ended(why);
      });
  }

  /* ---- Stage ---- */
  function later() { if (!renderTimer) renderTimer = setTimeout(function () { renderTimer = 0; render(); }, 60); }

  function everyone() {
    var others = Array.from(room.remoteParticipants.values());
    others.sort(function (a, b) { return (a.joinedAt || 0) - (b.joinedAt || 0) || (a.identity < b.identity ? -1 : 1); });
    return [room.localParticipant].concat(others);
  }

  function makeTile(id) {
    var t = document.createElement('div'); t.className = 'live-tile'; t.dataset.id = id;
    var av = document.createElement('span'); av.className = 'live-avatar';
    var v = document.createElement('video'); v.autoplay = true; v.playsInline = true; v.muted = true;   // sound plays from #liveAudio
    var n = document.createElement('span'); n.className = 'live-name';
    var m = document.createElement('span'); m.className = 'live-muted'; m.innerHTML = svg(MIC + SLASH); m.setAttribute('aria-label', 'Muted');
    t.append(av, v, n, m);
    return t;
  }

  function paintTile(t, p, local) {
    var name = String(p.name || 'Guest').slice(0, 40);
    t.querySelector('.live-name').textContent = local ? name + ' (you)' : name;
    t.querySelector('.live-avatar').textContent = name.charAt(0).toUpperCase();
    var pub = p.getTrackPublication(sdk.Track.Source.Camera), v = t.querySelector('video');
    var track = pub && pub.track && !pub.isMuted ? pub.track : null;
    if (v._track !== track) { if (v._track) v._track.detach(v); v._track = track; if (track) { track.attach(v); v.muted = true; } }
    v.hidden = !track;
    v.classList.toggle('mirror', local && facing === 'user');
    t.querySelector('.live-muted').hidden = p.isMicrophoneEnabled;
  }

  function dropTile(id) {
    var t = tiles.get(id); if (!t) return;
    var v = t.querySelector('video'); if (v._track) v._track.detach(v);
    t.remove(); tiles.delete(id);
  }

  function render() {
    if (!room || room.state === 'disconnected') return;
    var people = everyone(), byId = new Map(people.map(function (p) { return [p.identity, p]; }));
    var view = L.paginate(people.map(function (p) { return p.identity; }), page, wide.matches ? L.WIDE_PAGE : L.PHONE_PAGE);
    page = view.page;
    var onPage = new Set(view.visible), n = view.visible.length;

    // Download only the video that is on screen; smaller pictures get a smaller stream.
    room.remoteParticipants.forEach(function (p) {
      var pub = p.getTrackPublication(sdk.Track.Source.Camera); if (!pub) return;
      var want = onPage.has(p.identity);
      if (pub.isDesired !== want) pub.setSubscribed(want);
      if (want) pub.setVideoQuality(n > 4 ? sdk.VideoQuality.LOW : n > 2 ? sdk.VideoQuality.MEDIUM : sdk.VideoQuality.HIGH);
    });

    tiles.forEach(function (_, id) { if (!onPage.has(id)) dropTile(id); });
    var grid = $('liveGrid');
    view.visible.forEach(function (id, i) {
      var t = tiles.get(id); if (!t) { t = makeTile(id); tiles.set(id, t); }
      if (grid.children[i] !== t) grid.insertBefore(t, grid.children[i] || null);
      paintTile(t, byId.get(id), byId.get(id) === room.localParticipant);
    });
    var cols = L.columns(n, wide.matches);
    grid.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(0, 1fr))';
    grid.style.gridTemplateRows = 'repeat(' + Math.ceil(n / cols) + ', minmax(0, 1fr))';

    $('liveCount').textContent = String(people.length);
    $('livePager').hidden = view.pages < 2;
    $('livePageLabel').textContent = (view.page + 1) + ' / ' + view.pages;
    $('livePrev').disabled = view.page === 0; $('liveNext').disabled = view.page === view.pages - 1;
    speakers(room.activeSpeakers);
  }

  function speakers(list) {
    var ids = new Set((list || []).map(function (p) { return p.identity; }));
    tiles.forEach(function (t, id) { t.classList.toggle('talking', ids.has(id)); });
    var away = (list || []).find(function (p) { return !tiles.has(p.identity); });
    $('liveSpeaker').textContent = away ? String(away.name || 'Guest').slice(0, 40) + ' is speaking' : '';
  }

  /* ---- Leaving ---- */
  async function keepAwake() { try { wake = await navigator.wakeLock.request('screen'); } catch (e) { wake = null; } }
  function clearRoom() {
    clearTimeout(renderTimer); renderTimer = 0;
    Array.from(tiles.keys()).forEach(dropTile);
    audios.forEach(function (a) { a.remove(); }); audios.clear();
    $('liveHear').hidden = true;
    if (wake) { wake.release().catch(function () {}); wake = null; }
  }
  function ended(why) {
    clearRoom(); room = null;
    $('liveEndedText').textContent = why;
    show('liveEnded');
  }

  /* ---- Controls ---- */
  async function toggle(kind) {
    var isMic = kind === 'mic', next = !(isMic ? micOn : camOn);
    if (isMic) micOn = next; else camOn = next;
    paintButtons();
    if (!room) { if (!isMic) await startPreview(); return; }
    try {
      if (isMic) await room.localParticipant.setMicrophoneEnabled(next);
      else await room.localParticipant.setCameraEnabled(next, next ? { facingMode: facing } : undefined);
      say('');
    } catch (e) {
      if (isMic) micOn = false; else camOn = false;
      say((isMic ? 'Microphone' : 'Camera') + ' blocked'); paintButtons();
    }
    later();
  }
  async function flip() {
    var pub = room && room.localParticipant.getTrackPublication(sdk.Track.Source.Camera);
    if (!camOn || !pub || !pub.track) return;
    var next = facing === 'user' ? 'environment' : 'user';
    try { await pub.track.restartTrack({ facingMode: next, resolution: sdk.VideoPresets.h540.resolution }); facing = next; }
    catch (e) { say('No other camera'); setTimeout(function () { say(''); }, 3000); }
    later();
  }
  async function invite(btn) {
    code = code || M.cleanRoom($('liveCode').value);
    if (code.length < M.MIN_ROOM) { lobbyError(PROBLEM.code); return; }
    var link = inviteLink();
    try {
      if (navigator.share && !wide.matches) { await navigator.share({ title: 'Genesis call', url: link }); return; }
      await navigator.clipboard.writeText(link);
      var was = btn.textContent; btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = was; }, 1500);
    } catch (e) {
      if (!e || e.name !== 'AbortError') window.prompt('Invite link', link);
    }
  }

  async function init() {
    var user = await window.VS.auth.requireAuth();
    if (!user) return;
    code = M.cleanRoom(new URLSearchParams(location.search).get('room') || '') || newCode();
    $('liveCode').value = code;
    paintButtons(); show('liveLobby'); startPreview();

    $('liveJoin').addEventListener('click', join);
    $('liveRejoin').addEventListener('click', function () { show('liveLobby'); startPreview(); join(); });
    $('liveCode').addEventListener('input', function () { code = M.cleanRoom($('liveCode').value); lobbyError(''); });
    $('liveCode').addEventListener('keydown', function (e) { if (e.key === 'Enter') join(); });
    $('preMic').addEventListener('click', function () { toggle('mic'); });
    $('preCam').addEventListener('click', function () { toggle('cam'); });
    $('liveMic').addEventListener('click', function () { toggle('mic'); });
    $('liveCam').addEventListener('click', function () { toggle('cam'); });
    $('liveFlip').addEventListener('click', flip);
    $('liveInvite').addEventListener('click', function () { invite($('liveInvite')); });
    $('preInvite').addEventListener('click', function () { invite($('preInvite')); });
    $('liveHear').addEventListener('click', function () { if (room) room.startAudio().then(function () { $('liveHear').hidden = true; }); });
    $('livePrev').addEventListener('click', function () { page--; render(); });
    $('liveNext').addEventListener('click', function () { page++; render(); });
    $('liveLeave').addEventListener('click', function () { leaving = true; if (room) room.disconnect(); ended('You left'); });
    wide.addEventListener('change', later);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && room) keepAwake(); });
  }
  init();
})();
