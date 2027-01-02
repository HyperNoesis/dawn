/* Genesis Live group room (live.html): up to 100 people through LiveKit. call.html stays as the 4-person direct call.
   Only the video on screen is downloaded; everyone's sound always is. Remote text goes in with textContent only. */
(function () {
  'use strict';
  var L = window.GenesisLiveLayout, M = window.GenesisMeet, P = window.GenesisLiveProtocol, A = window.GenesisLivePerms;
  var $ = function (id) { return document.getElementById(id); };
  var svg = function (d) { return '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var SLASH = '<path d="M4 4l16 16"/>';
  var MIC = '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>';
  var CAM = '<rect x="3" y="6" width="13" height="12" rx="3"/><path d="M16 10l5-3v10l-5-3z"/>';
  var HAND = '<path d="M8 13V5a1.5 1.5 0 013 0v6V4a1.5 1.5 0 013 0v7V5.5a1.5 1.5 0 013 0V14a7 7 0 01-7 7c-3 0-4.500-2-7-7a1.500 1.500 0 012.600-1.500z"/>';
  var MORE = '<path d="M5 12h.01M12 12h.01M19 12h.01"/>';
  var LEAVE = '<path d="M3 15c5-6 13-6 18 0l-2.5 2.5-3.5-2v-3a10 10 0 00-6 0v3l-3.5 2z"/>';

  var room = null, sdk = null, preview = null, meter = null, code = '', lobbyGen = 0;
  var micOn = true, camOn = true, facing = 'user', page = 0, renderTimer = 0, wake = null, leaving = false;
  var role = 'attendee', v2 = false, entered = false, rejoining = false, panel = '', unread = 0, handUp = false;
  var view = 'grid', pinned = '', talker = '', lowData = false;
  var LAYOUTS = { both: 'Slides and people', content: 'Slides only', side: 'Side by side', people: 'People only' }, layout = 'both', ownLayout = false;
  var chosen = { audioinput: '', videoinput: '', audiooutput: '' };
  var store = window.GenesisLiveStore.create();
  var S = window.GenesisLiveStudio, studio = S.host(), useStudio = true, fed = { video: '', audio: '' }, samples = [], warned = false, feeding = false;
  var tiles = new Map();   // identity -> element
  var audios = new Map();  // track sid -> <audio>
  var wide = window.matchMedia('(min-width: 700px)');

  function newCode() {
    var abc = 'abcdefghjkmnpqrstuvwxyz23456789';
    var s = Array.from(crypto.getRandomValues(new Uint8Array(10)), function (n) { return abc[n % abc.length]; }).join('');
    return s.slice(0, 5) + '-' + s.slice(5);
  }
  function say(text) { $('liveStatus').textContent = text || ''; $('liveStatus').hidden = !text; }
  function flash(text) { say(text); setTimeout(function () { if ($('liveStatus').textContent === text) say(''); }, 4000); }
  function lobbyError(text) { $('liveError').textContent = text || ''; }
  function show(id) { ['liveLobby', 'liveWaiting', 'liveRoom', 'liveEnded'].forEach(function (v) { $(v).hidden = v !== id; }); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function btn(label, fn) { var b = el('button', 'live-btn', label); b.type = 'button'; b.addEventListener('click', function () { fn(b); }); return b; }

  function button(id, icon, off, label) {
    var b = $(id);
    b.innerHTML = svg(icon + (off ? SLASH : ''));   // fixed markup only
    b.classList.toggle('off', !!off);
    b.setAttribute('aria-label', label); b.title = label;
  }
  function paintButtons() {
    ['liveMic', 'preMic'].forEach(function (id) { button(id, MIC, !micOn, micOn ? 'Mute' : 'Unmute'); $(id).setAttribute('aria-pressed', String(!micOn)); });
    ['liveCam', 'preCam'].forEach(function (id) { button(id, CAM, !camOn, camOn ? 'Camera off' : 'Camera on'); $(id).setAttribute('aria-pressed', String(!camOn)); });
    button('liveHand', HAND, false, handUp ? 'Lower hand' : 'Raise hand'); $('liveHand').classList.toggle('off', handUp); $('liveHand').setAttribute('aria-pressed', String(handUp));
    button('liveMore', MORE, false, 'More');
    button('liveLeave', LEAVE, false, 'Leave');
  }

  /* ---- Lobby ---- */
  function stopStream(s) { if (s) s.getTracks().forEach(function (t) { t.stop(); }); }
  function stopMeter() { if (!meter) return; clearInterval(meter.timer); stopStream(meter.stream); meter.ctx.close().catch(function () {}); meter = null; $('liveMeter').value = 0; }
  function stopPreview() { lobbyGen++; stopMeter(); stopStream(preview); preview = null; $('livePreview').srcObject = null; $('livePreview').hidden = true; }
  async function startPreview() {
    stopPreview();
    var gen = lobbyGen;
    if (studio) return studioPreview();
    if (camOn) {
      try {
        var v = await navigator.mediaDevices.getUserMedia({ video: chosen.videoinput ? { deviceId: { exact: chosen.videoinput } } : { facingMode: facing } });
        if (gen !== lobbyGen) return stopStream(v);
        preview = v; $('livePreview').srcObject = v; $('livePreview').hidden = false;
      } catch (e) {
        if (gen !== lobbyGen) return;
        camOn = false; paintButtons(); lobbyError('Camera blocked. Allow it in your browser\u2019s site settings.');
      }
    }
    if (micOn) {
      try {
        var s = await navigator.mediaDevices.getUserMedia({ audio: chosen.audioinput ? { deviceId: { exact: chosen.audioinput } } : true });
        if (gen !== lobbyGen) return stopStream(s);
        startMeter(s);
      } catch (e) { if (gen === lobbyGen) { micOn = false; paintButtons(); lobbyError('Microphone blocked. Allow it in your browser\u2019s site settings.'); } }
    }
    devicePickers($('liveDevices'));
  }
  function startMeter(s) {
    var ctx = new AudioContext(), an = ctx.createAnalyser(), data = new Uint8Array(256);
    an.fftSize = 256; ctx.createMediaStreamSource(s).connect(an);
    meter = { stream: s, ctx: ctx, timer: setInterval(function () {
      an.getByteTimeDomainData(data);
      var peak = 0; for (var i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i] - 128));
      $('liveMeter').value = Math.min(1, peak / 64);
    }, 120) };
  }
  function studioPreview() {
    var state = studio.programState(), want = S.keys(state, useStudio);
    var video = camOn && want.video && studio.programTrack('video', !useStudio), audio = micOn && studio.programTrack('audio');
    if (video) { preview = new MediaStream([video]); $('livePreview').srcObject = preview; $('livePreview').hidden = false; }
    $('livePreview').classList.toggle('as-sent', useStudio);
    if (audio) startMeter(new MediaStream([audio]));
    fed = want;
    paintStudio(state);
  }
  function paintStudio(state) {
    $('liveStudioStart').hidden = state.running;
    $('liveStudioNote').textContent = S.note(state, useStudio, samples);
  }
  /* Publish Studio's copies; called again whenever Studio's camera or mic changes. */
  async function publishStudio(kind) {
    var track = studio.programTrack(kind, !useStudio);
    if (!track || !room) return;
    var video = kind === 'video', Source = sdk.Track.Source;
    var local = video ? new sdk.LocalVideoTrack(track, undefined, true) : new sdk.LocalAudioTrack(track, undefined, true);
    var pub = await room.localParticipant.publishTrack(local, video ? { source: Source.Camera, simulcast: true, videoEncoding: { maxBitrate: 1500000, maxFramerate: 24 } } : { source: Source.Microphone });
    if (!(video ? camOn : micOn)) await pub.mute();
  }
  async function unpublish(source) {
    var pub = room && room.localParticipant.getTrackPublication(source);
    if (pub && pub.track) await room.localParticipant.unpublishTrack(pub.track, true);
  }
  async function setUseStudio(on) {
    useStudio = on; $('liveStudioOn').checked = on;
    if (!room) return startPreview();
    await follow();
  }
  /* Once a second: follow Studio (stopped, restarted, camera switched) and watch the frame rate. */
  async function follow() {
    var state = studio.programState();
    if (state.running && state.fps !== null && !document.hidden) { samples.push(state.fps); if (samples.length > 30) samples.shift(); }
    var want = S.keys(state, useStudio);
    if (!room) {
      if (!$('liveLobby').hidden && (want.video !== fed.video || want.audio !== fed.audio)) startPreview(); else paintStudio(state);
    } else if (entered && !feeding) {
      feeding = true;
      try {
        if (want.video !== fed.video) { await unpublish(sdk.Track.Source.Camera); fed.video = want.video; if (want.video) await publishStudio('video'); say(want.video ? '' : state.running ? 'Studio is still getting your picture ready' : 'Studio camera is off'); later(); }
        if (want.audio !== fed.audio) { await unpublish(sdk.Track.Source.Microphone); fed.audio = want.audio; if (want.audio) await publishStudio('audio'); later(); }
      } catch (e) { console.warn(e); fed = { video: '', audio: '' }; }
      feeding = false;
    }
    if (useStudio && !warned && S.verdict(samples) === 'slow') { warned = true; if (room && entered) flash('Studio is slow on this device. Try plain camera, under More.'); else setUseStudio(false); }
  }
  function devicePickers(into) {
    navigator.mediaDevices.enumerateDevices().then(function (list) {
      into.textContent = '';
      [['audioinput', 'Microphone'], ['videoinput', 'Camera'], ['audiooutput', 'Speaker']].forEach(function (k) {
        if (k[0] === 'audiooutput' && !HTMLMediaElement.prototype.setSinkId) return;
        var items = list.filter(function (d) { return d.kind === k[0] && d.deviceId; });
        if (!items.length) return;
        var label = el('label', 'live-pick'), s = el('select');
        items.forEach(function (d, i) { var o = el('option', '', d.label || k[1] + ' ' + (i + 1)); o.value = d.deviceId; s.appendChild(o); });
        if (chosen[k[0]]) s.value = chosen[k[0]];
        s.addEventListener('change', function () { pickDevice(k[0], s.value); });
        label.append(el('span', '', k[1]), s); into.appendChild(label);
      });
    }).catch(function () {});
  }
  function pickDevice(kind, id) {
    chosen[kind] = id;
    if (room && entered) room.switchActiveDevice(kind, id).catch(function () { flash('Could not switch device'); });
    else if (kind !== 'audiooutput') startPreview();
  }
  function resolution() { return (lowData ? sdk.VideoPresets.h180 : sdk.VideoPresets.h540).resolution; }
  function camOptions() { var o = { resolution: resolution() }; if (chosen.videoinput) o.deviceId = chosen.videoinput; else o.facingMode = facing; return o; }
  function micOptions() { return chosen.audioinput ? { deviceId: chosen.audioinput } : undefined; }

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
    removed: 'The host removed you from this call.', host: 'Only the host can do that.', locked: 'The host locked this call.',
    ended: 'This call has ended.', member: 'Only members of this class can join.', chat: 'The host turned chat off.',
  };
  async function call(extra) {
    var cfg = window.VS.config;
    var session = await window.VS.auth.getAccessToken();
    if (!session) throw new Error('signin');
    var res = await fetch(cfg.supabaseUrl.replace(/\/$/, '') + '/functions/v1/live-token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: cfg.supabaseAnonKey, Authorization: 'Bearer ' + session },
      body: JSON.stringify(Object.assign({ code: code }, extra)),
    });
    var body = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(res.status === 401 ? 'signin' : body.error || 'service');
    return body;
  }

  async function connect() {
    var pass = await call({ waiting: $('liveWaitOn').checked });
    if (leaving) return;
    v2 = pass.v === 2; role = pass.role || (pass.host ? 'host' : 'attendee');
    var r = new sdk.Room({ adaptiveStream: false, dynacast: true, videoCaptureDefaults: { resolution: resolution() } });
    listen(r); room = r; entered = false;
    await r.connect(pass.url, pass.token, { autoSubscribe: false });
    if (leaving) { r.disconnect(); return; }
    r.up = true;
    stopPreview();
    if (pass.waiting) { say(''); show('liveWaiting'); } else await enter(pass.history);
  }
  function drop() { var old = room; room = null; if (old) { old.up = false; old.disconnect(); } }

  async function join() {
    var typed = M.cleanRoom($('liveCode').value);
    if (typed.length < M.MIN_ROOM) { lobbyError(PROBLEM.code); return; }
    code = typed; lobbyError(''); leaving = false; rejoining = false;
    store.clear(); unread = 0; handUp = false; pinned = ''; view = 'grid'; closePanel(); paintChat(); paintButtons();
    history.replaceState(null, '', location.pathname + '?room=' + encodeURIComponent(code));
    $('liveJoin').disabled = true; $('liveJoin').textContent = 'Joining\u2026';
    try {
      sdk = await loadSdk();
      await connect();
    } catch (e) {
      console.warn('Genesis Live join failed:', e);
      drop(); clearRoom(); show('liveLobby'); startPreview();
      lobbyError(PROBLEM[e && e.message] || 'Could not join. Check your network and try again.');
    }
    $('liveJoin').disabled = false; $('liveJoin').textContent = 'Join';
  }

  /* The connection is gone for good as far as LiveKit knows: get a new token and come back, for about a minute. */
  async function reconnect() {
    clearRoom(); drop(); rejoining = true; say('Reconnecting\u2026');
    var waits = [1, 2, 4, 8, 15, 30];
    for (var i = 0; i < waits.length && !leaving; i++) {
      await new Promise(function (done) { setTimeout(done, waits[i] * 1000); });
      if (leaving) return;
      try { await connect(); return; } catch (e) {
        drop();
        if (['removed', 'ended', 'locked', 'full', 'signin'].indexOf(e.message) >= 0) return ended(PROBLEM[e.message]);
        say('Reconnecting\u2026');
      }
    }
    if (!leaving) ended('Connection lost');
  }

  async function enter(past) {
    entered = true;
    page = 0; show('liveRoom'); say('');
    if (!rejoining && micOn && L.startMuted(admitted().length)) { micOn = false; flash('You are muted'); }
    room.remoteParticipants.forEach(function (p) { p.trackPublications.forEach(hear); });
    await publish();
    if (!room) return;
    if (chosen.audiooutput) room.switchActiveDevice('audiooutput', chosen.audiooutput).catch(function () {});
    if (v2 && !rejoining) {
      if (past) store.load(past, room.localParticipant.identity);
      else call({ action: 'history' }).then(function (r) { if (room) { store.load(r.messages, room.localParticipant.identity); paintPanel(); } }, function () {});
    }
    if (handUp) send('ui', { op: 'hand', up: true });
    paintButtons(); render(); keepAwake();
    window.GenesisLiveRecord.attach(room, sdk, { isHost: function (p) { return roleOf(p) === 'host'; }, admitted: admitted, flash: flash, code: code });
    window.GenesisLivePresent.attach(room, sdk, { isMod: function (p) { return A.can(roleOf(p), 'admit'); }, admitted: admitted, flash: flash });
    if (!room.canPlaybackAudio) $('liveHear').hidden = false;
  }

  /* Blocked mic or camera must not keep anyone out: they join and can still hear and watch. */
  async function publish() {
    var me = room.localParticipant, blocked = [];
    if (studio) {
      fed = S.keys(studio.programState(), useStudio);
      try { await publishStudio('audio'); if (fed.video) await publishStudio('video'); } catch (e) { console.warn(e); say('Studio picture could not be sent'); }
      return;
    }
    try { await me.setMicrophoneEnabled(micOn, micOn ? micOptions() : undefined); } catch (e) { micOn = false; blocked.push('Microphone'); }
    try { await me.setCameraEnabled(camOn, camOn ? camOptions() : undefined); } catch (e) { camOn = false; blocked.push('Camera'); }
    if (blocked.length) say(blocked.join(' and ') + ' blocked');
  }

  function inCall(p) { return !p.permissions || p.permissions.canSubscribe !== false; }
  function admitted() { return Array.from(room.remoteParticipants.values()).filter(inCall); }
  function waitingList() { return Array.from(room.remoteParticipants.values()).filter(function (p) { return !inCall(p); }); }
  function nameOf(p) { return String((p && p.name) || 'Guest').slice(0, 40); }
  function hear(pub) { if (entered && pub.kind === 'audio' && !pub.isSubscribed) pub.setSubscribed(true); }
  /* Roles are written into LiveKit by the server; nobody can change their own. */
  function roleOf(p) {
    try { var r = JSON.parse(p.metadata).role; if (r) return r; } catch (e) { /* no role set */ }
    return room && p === room.localParticipant ? role : 'attendee';
  }
  function myRole() { return room ? roleOf(room.localParticipant) : role; }
  function flags() { try { return JSON.parse(room.metadata) || {}; } catch (e) { return {}; } }

  function listen(r) {
    var E = sdk.RoomEvent;
    function mine() { return r === room; }
    ownLayout = false; setLayout('both');
    r.on(E.DataReceived, function (payload, p, kind, topic) { if (mine() && topic === 'layout' && p && !ownLayout && A.can(roleOf(p), 'admit')) setLayout(new TextDecoder().decode(payload)); });
    r.on(E.ParticipantPermissionsChanged, function (_, p) {
        if (!mine()) return;
        if (p === r.localParticipant) { if (!entered && inCall(p)) enter().catch(function (e) { console.warn(e); }); }
        else if (handUp && entered && inCall(p)) send('ui', { op: 'hand', up: true }, [p.identity]);
        later();
      })
      .on(E.DataReceived, function (payload, p, kind, topic) { if (mine()) onData(payload, p, topic); })
      .on(E.ParticipantConnected, function (p) { if (mine() && handUp && entered && inCall(p)) send('ui', { op: 'hand', up: true }, [p.identity]); later(); })
      .on(E.ParticipantDisconnected, function (p) { store.gone(p.identity); if (pinned === p.identity) { pinned = ''; view = 'grid'; } later(); })
      .on(E.TrackPublished, function (pub) { hear(pub); later(); })
      .on(E.TrackUnpublished, later)
      .on(E.TrackSubscribed, function (track) {
        if (track.kind === 'audio') { var a = track.attach(); audios.set(track.sid, a); $('liveAudio').appendChild(a); }
        later();
      })
      .on(E.TrackUnsubscribed, function (track) {
        track.detach().forEach(function (x) { if (x.tagName === 'AUDIO') x.remove(); });
        audios.delete(track.sid); later();
      })
      .on(E.TrackMuted, function (pub, p) {   // a host muting you must show on your own button
        if (p === r.localParticipant && pub.source === sdk.Track.Source.ScreenShare) { r.localParticipant.setScreenShareEnabled(false); flash('The host stopped your share'); }
        if (p === r.localParticipant && pub.source === sdk.Track.Source.Microphone && micOn) { micOn = false; paintButtons(); }
        later();
      }).on(E.TrackUnmuted, later)
      .on(E.LocalTrackPublished, later).on(E.LocalTrackUnpublished, later)
      .on(E.ParticipantMetadataChanged, later)
      .on(E.RoomMetadataChanged, function () { if (mine()) paintPanel(); })
      .on(E.ConnectionQualityChanged, later)
      .on(E.ActiveSpeakersChanged, function (list) { if (mine() && entered) speakers(list); })
      .on(E.AudioPlaybackStatusChanged, function () { $('liveHear').hidden = r.canPlaybackAudio; })
      .on(E.Reconnecting, function () { say('Reconnecting\u2026'); })
      .on(E.Reconnected, function () { say(''); r.remoteParticipants.forEach(function (p) { p.trackPublications.forEach(hear); }); later(); })
      .on(E.Disconnected, function (reason) {
        if (leaving || !r.up || !mine()) return;
        var D = sdk.DisconnectReason;
        if (reason === D.DUPLICATE_IDENTITY) ended('You joined on another device');
        else if (reason === D.PARTICIPANT_REMOVED) ended('You were removed');
        else if (reason === D.ROOM_DELETED) ended('The call ended');
        else reconnect();
      });
  }

  /* ---- Messages, hands, reactions ---- */
  function send(type, fields, to) {
    var ids = to || admitted().map(function (p) { return p.identity; });   // never to people still waiting
    if (!room || !ids.length) return Promise.resolve();   // an empty list would mean everyone
    return room.localParticipant.publishData(P.encode(type, fields), { reliable: true, topic: type, destinationIdentities: ids }).catch(function (e) { console.warn(e); throw e; });
  }
  function onData(payload, p, topic) {
    if (!p || !entered || !inCall(p)) return;
    var msg = P.decode(payload);
    if (!msg || msg.type !== topic) return;
    var changed = store.apply(msg, { id: p.identity, name: nameOf(p), role: roleOf(p) }, flags());
    if (changed === 'chat') { if (panel !== 'chat') unread++; paintChat(); paintPanel(); }
    else if (changed === 'react') showReaction(p.identity, msg.emoji, nameOf(p));
    else if (changed === 'hand') later();
    else if (changed === 'lowerHand') setHand(false);
  }
  function setHand(up) { handUp = up; paintButtons(); send('ui', { op: 'hand', up: up }); later(); }
  function showReaction(id, emoji, name) {
    var t = tiles.get(id);
    if (!t) return flash(name + ' ' + emoji);
    var s = el('span', 'live-react', emoji); t.appendChild(s); setTimeout(function () { s.remove(); }, 3000);
  }
  function react(emoji) { send('react', { emoji: emoji }); showReaction(room.localParticipant.identity, emoji, 'You'); closePanel(); }

  async function sendChat(e) {
    e.preventDefault();
    var text = $('liveChatText').value.trim().slice(0, P.MAX_TEXT), to = $('liveTo').value;
    if (!text || !room || !A.can(myRole(), 'chat', flags())) return;
    try {
      await send('chat', { text: text, private: !!to }, to ? [to] : null);
      store.add({ from: room.localParticipant.identity, name: 'You', text: text, private: !!to });
      $('liveChatText').value = ''; paintPanel();
      if (v2) call({ action: 'message', body: text, to: to || undefined }).catch(function () { flash('Sent, but not saved'); });
    } catch (err) { flash('Message not sent'); }
  }

  /* ---- Panels: people, chat, more, leave ---- */
  function act(extra, b) {
    b.disabled = true;
    return call(extra).then(function () { b.disabled = false; later(); }, function (e) { b.disabled = false; flash(PROBLEM[e.message] || 'That did not work. Try again.'); });
  }
  function personRow(p, waiting) {
    var row = el('div', 'live-person'), me = p === room.localParticipant, r = roleOf(p), mine = myRole();
    var hand = me ? handUp : store.hands.has(p.identity);
    row.appendChild(el('span', '', (hand ? '\u270b ' : '') + nameOf(p) + (me ? ' (you)' : '') + (r === 'host' ? ' \u00b7 host' : r === 'cohost' ? ' \u00b7 co-host' : '')));
    if (me || r === 'host' || !A.can(mine, 'admit')) return row;
    var add = function (label, extra, off) { var b = btn(label, function (x) { act(extra, x); }); b.disabled = !!off; row.appendChild(b); };
    if (waiting) add('Admit', { action: 'admit', identity: p.identity });
    else {
      if (hand && v2) row.appendChild(btn('Lower', function () { send('ui', { op: 'lowerHand' }, [p.identity]); }));
      add('Mute', { action: 'mute', identity: p.identity }, !p.isMicrophoneEnabled);
      if (v2 && mine === 'host') add(r === 'cohost' ? 'Undo co-host' : 'Co-host', { action: 'cohost', identity: p.identity, on: r !== 'cohost' });
    }
    add('Remove', { action: 'remove', identity: p.identity });
    return row;
  }
  function paintPeople(list) {
    var waiting = waitingList(), mod = A.can(myRole(), 'admit'), f = flags();
    if (mod && v2) {
      var tools = el('div', 'live-tools');
      if (waiting.length > 1) tools.appendChild(btn('Admit all', function (b) { act({ action: 'admitAll' }, b); }));
      tools.appendChild(btn(f.locked ? 'Unlock call' : 'Lock call', function (b) { act({ action: 'lock', on: !f.locked }, b); }));
      tools.appendChild(btn(f.chatOff ? 'Turn chat on' : 'Turn chat off', function (b) { act({ action: 'chat', on: !!f.chatOff }, b); }));
      list.appendChild(tools);
    }
    if (waiting.length) { list.appendChild(el('p', 'live-hint', 'Waiting')); waiting.forEach(function (p) { list.appendChild(personRow(p, true)); }); list.appendChild(el('p', 'live-hint', 'In the call')); }
    var others = admitted().sort(function (a, b) { return (store.hands.get(a.identity) || Infinity) - (store.hands.get(b.identity) || Infinity) || 0; });
    [room.localParticipant].concat(others).forEach(function (p) { list.appendChild(personRow(p, false)); });
  }
  function paintChatList(list) {
    if (!store.messages.length) list.appendChild(el('p', 'live-hint', v2 ? 'No messages yet.' : 'No messages yet. Messages are not saved.'));
    store.messages.forEach(function (m) {
      var d = el('div', 'live-msg'); d.append(el('b', '', m.name + (m.private ? ' (private)' : '')), el('span', '', m.text)); list.appendChild(d);
    });
    list.scrollTop = list.scrollHeight;
    var to = $('liveTo'), was = to.value, mod = A.can(myRole(), 'admit');
    to.textContent = '';
    var opt = function (v, t) { var o = el('option', '', t); o.value = v; to.appendChild(o); };
    opt('', 'Everyone');
    admitted().filter(function (p) { return mod || A.can(roleOf(p), 'admit'); }).forEach(function (p) { opt(p.identity, 'Only ' + nameOf(p)); });
    to.value = was; if (to.selectedIndex < 0) { to.value = ''; if (was) flash('That person left'); }
    to.hidden = to.options.length < 2;
    var ok = A.can(myRole(), 'chat', flags());
    $('liveChatText').disabled = !ok; $('liveChatText').placeholder = ok ? 'Message' : PROBLEM.chat;
  }
  function paintMore(list) {
    var reactions = el('div', 'live-tools');
    P.REACTIONS.forEach(function (x) { reactions.appendChild(btn(x, function () { react(x); })); });
    var tools = el('div', 'live-tools');
    if (studio) tools.appendChild(btn(useStudio ? 'Use plain camera' : 'Use Studio look', function () { closePanel(); setUseStudio(!useStudio); }));
    else tools.appendChild(btn('Switch camera', flip));
    tools.appendChild(btn(view === 'speaker' ? 'Grid view' : 'Speaker view', function () { view = view === 'speaker' ? 'grid' : 'speaker'; pinned = ''; closePanel(); later(); }));
    tools.appendChild(btn(lowData ? 'Low data: on' : 'Low data: off', setLowData));
    if (A.can(myRole(), 'admit')) {
      tools.appendChild(btn('Present slides or PDF', function () { closePanel(); if (sharer()) return flash('Stop the screen share first'); window.GenesisLivePresent.pick(); }));
      if (navigator.mediaDevices.getDisplayMedia) tools.appendChild(btn(room.localParticipant.isScreenShareEnabled ? 'Stop sharing' : 'Share screen', shareScreen));
      else tools.appendChild(el('p', 'live-hint', 'Screen sharing needs a laptop browser.'));
      var who = sharer();
      if (who && who !== room.localParticipant && v2) tools.appendChild(btn('Stop their share', function (b) { act({ action: 'stopShare', identity: who.identity }, b); }));
    }
    if ($('liveRoom').classList.contains('presenting')) tools.appendChild(btn('Layout: ' + LAYOUTS[layout], nextLayout));
    if (myRole() === 'host') tools.appendChild(btn(window.GenesisLiveRecord.active() ? 'Stop recording' : 'Record', function () {
      closePanel(); var R = window.GenesisLiveRecord; if (R.active()) R.stop(); else R.start();
    }));
    var picks = el('div'); if (!studio) devicePickers(picks);
    list.append(reactions, tools, picks);
  }
  function sharer() { return everyone().find(function (p) { var x = p.getTrackPublication(sdk.Track.Source.ScreenShare); return x && !x.isMuted; }); }
  async function shareScreen() {
    var me = room.localParticipant, on = !me.isScreenShareEnabled;
    closePanel();
    if (on && sharer()) return flash('Someone is already sharing');
    if (on) window.GenesisLivePresent.stop();
    try { await me.setScreenShareEnabled(on, { audio: true }); } catch (e) { flash('Screen was not shared'); }
    later();
  }
  function paintShare() {
    var box = $('liveShare'), who = sharer(), me = room && room.localParticipant;
    var pub = who && who.getTrackPublication(sdk.Track.Source.ScreenShare);
    if (pub && who !== me && !pub.isDesired) pub.setSubscribed(true);
    var track = pub && who !== me ? pub.track : null;   // showing your own screen to yourself loops
    if (box && box._track === track) return;
    if (box) { box._track.detach(); box.remove(); $('liveRoom').classList.remove('presenting'); }
    if (!track) return;
    window.GenesisLivePresent.stop();
    box = el('div', 'live-doc'); box.id = 'liveShare'; box._track = track;
    var v = track.attach(); v.muted = true; box.appendChild(v);
    $('liveRoom').insertBefore(box, $('liveGrid')); $('liveRoom').classList.add('presenting');
  }
  function setLayout(x) {
    layout = LAYOUTS[x] ? x : 'both';
    Object.keys(LAYOUTS).forEach(function (k) { $('liveRoom').classList.toggle('lay-' + k, k === layout); });
    window.GenesisLivePresent.repaint();
  }
  function nextLayout() {
    var keys = Object.keys(LAYOUTS); setLayout(keys[(keys.indexOf(layout) + 1) % keys.length]); closePanel(); flash(LAYOUTS[layout]);
    var ids = admitted().map(function (p) { return p.identity; });
    if (!A.can(myRole(), 'admit')) ownLayout = true;   // a viewer's own choice wins
    else if (ids.length) room.localParticipant.publishData(new TextEncoder().encode(layout), { reliable: true, topic: 'layout', destinationIdentities: ids }).catch(function () {});
  }
  var TITLE = { people: 'People', chat: 'Chat', more: 'More', leave: 'Leave call' };
  function paintPanel() {
    if (!panel || !room) return;
    var list = $('livePanelList');
    $('livePanelTitle').textContent = TITLE[panel];
    $('liveChatForm').hidden = panel !== 'chat';
    list.textContent = '';
    if (panel === 'chat') paintChatList(list);
    else if (panel === 'people') paintPeople(list);
    else if (panel === 'more') paintMore(list);
    else {
      var tools = el('div', 'live-tools');
      tools.append(btn('Leave, call goes on', leaveNow), btn('End for everyone', function (b) {
        act({ action: 'end' }, b).then(function () { if (!room) return; leaving = true; drop(); ended('You ended the call'); });
      }));
      list.appendChild(tools);
    }
  }
  function openPanel(which) { panel = which; if (which === 'chat') unread = 0; $('livePanel').hidden = false; paintChat(); paintPanel(); }
  function closePanel() { panel = ''; $('livePanel').hidden = true; }
  function paintChat() { $('liveChat').textContent = unread ? 'Chat (' + unread + ')' : 'Chat'; }

  /* ---- Stage ---- */
  function later() { if (!renderTimer) renderTimer = setTimeout(function () { renderTimer = 0; render(); }, 60); }
  function everyone() {
    var others = admitted();
    others.sort(function (a, b) { return (a.joinedAt || 0) - (b.joinedAt || 0) || (a.identity < b.identity ? -1 : 1); });
    return [room.localParticipant].concat(others);
  }
  function makeTile(id) {
    var t = el('div', 'live-tile'); t.dataset.id = id;
    var v = el('video'); v.autoplay = true; v.playsInline = true; v.muted = true;   // sound plays from #liveAudio
    var m = el('span', 'live-muted'); m.innerHTML = svg(MIC + SLASH); m.setAttribute('aria-label', 'Muted');
    t.append(el('span', 'live-avatar'), v, el('span', 'live-name'), m, el('span', 'live-net', 'Weak network'));
    t.addEventListener('click', function () { pinned = pinned === id ? '' : id; view = pinned ? 'speaker' : 'grid'; later(); });
    return t;
  }
  function paintTile(t, p, local) {
    var name = nameOf(p), hand = local ? handUp : store.hands.has(p.identity);
    t.querySelector('.live-name').textContent = (hand ? '\u270b ' : '') + (local ? name + ' (you)' : name);
    t.querySelector('.live-avatar').textContent = name.charAt(0).toUpperCase();
    var pub = p.getTrackPublication(sdk.Track.Source.Camera), v = t.querySelector('video');
    var track = pub && pub.track && !pub.isMuted ? pub.track : null;
    if (v._track !== track) { if (v._track) v._track.detach(v); v._track = track; if (track) { track.attach(v); v.muted = true; } }
    v.hidden = !track;
    v.classList.toggle('mirror', local && facing === 'user' && !(studio && useStudio));   // Studio titles must read the right way
    t.querySelector('.live-muted').hidden = p.isMicrophoneEnabled;
    t.querySelector('.live-net').hidden = !(p.connectionQuality === 'poor' || p.connectionQuality === 'lost');
  }
  function dropTile(id) {
    var t = tiles.get(id); if (!t) return;
    var v = t.querySelector('video'); if (v._track) v._track.detach(v);
    t.remove(); tiles.delete(id);
  }
  function render() {
    if (!room || !entered || room.state === 'disconnected') return;
    paintShare();
    var people = everyone(), byId = new Map(people.map(function (p) { return [p.identity, p]; })), ids = Array.from(byId.keys());
    var speaker = view === 'speaker' || lowData, main = '', shown, pages = 1;
    if (speaker) {
      main = byId.has(pinned) ? pinned : byId.has(talker) ? talker : ids[1] || ids[0];
      shown = [main].concat(ids.filter(function (x) { return x !== main; }).slice(0, 5));
    } else {
      var paged = L.paginate(ids, page, wide.matches ? L.WIDE_PAGE : L.PHONE_PAGE);
      page = paged.page; pages = paged.pages; shown = paged.visible;
    }
    var onPage = new Set(shown), n = shown.length;

    // Download only the video that is on screen; smaller pictures get a smaller stream. Low data: the big one only.
    room.remoteParticipants.forEach(function (p) {
      var pub = p.getTrackPublication(sdk.Track.Source.Camera); if (!pub) return;
      var want = onPage.has(p.identity) && (!lowData || p.identity === main);
      if (pub.isDesired !== want) pub.setSubscribed(want);
      var Q = sdk.VideoQuality;
      if (want) pub.setVideoQuality(lowData ? Q.LOW : speaker ? (p.identity === main ? Q.HIGH : Q.LOW) : n > 4 ? Q.LOW : n > 2 ? Q.MEDIUM : Q.HIGH);
    });

    tiles.forEach(function (_, id) { if (!onPage.has(id)) dropTile(id); });
    var grid = $('liveGrid');
    shown.forEach(function (id, i) {
      var t = tiles.get(id); if (!t) { t = makeTile(id); tiles.set(id, t); }
      if (grid.children[i] !== t) grid.insertBefore(t, grid.children[i] || null);
      paintTile(t, byId.get(id), byId.get(id) === room.localParticipant);
    });
    var strip = speaker && n > 1, cols = strip ? 5 : speaker ? 1 : L.columns(n, wide.matches);
    grid.classList.toggle('speaker', strip);
    grid.style.gridTemplateColumns = 'repeat(' + cols + ', minmax(0, 1fr))';
    grid.style.gridTemplateRows = strip ? 'minmax(0, 1fr) 96px' : 'repeat(' + Math.ceil(n / cols) + ', minmax(0, 1fr))';

    var knocking = A.can(myRole(), 'admit') ? waitingList().length : 0;
    $('liveCount').textContent = String(people.length) + (knocking ? ' \u00b7 ' + knocking + ' waiting' : '');
    $('livePager').hidden = pages < 2;
    $('livePageLabel').textContent = (page + 1) + ' / ' + pages;
    $('livePrev').disabled = page === 0; $('liveNext').disabled = page === pages - 1;
    if (panel === 'people') paintPanel();
    speakers(room.activeSpeakers);
  }
  function speakers(list) {
    var ids = new Set((list || []).map(function (p) { return p.identity; }));
    tiles.forEach(function (t, id) { t.classList.toggle('talking', ids.has(id)); });
    var first = (list || []).find(function (p) { return p !== room.localParticipant; });
    if (first && talker !== first.identity) { talker = first.identity; if ((view === 'speaker' || lowData) && !pinned) later(); }
    var away = (list || []).find(function (p) { return !tiles.has(p.identity); });
    $('liveSpeaker').textContent = away ? nameOf(away) + ' is speaking' : '';
  }

  /* ---- Leaving ---- */
  async function keepAwake() { try { wake = await navigator.wakeLock.request('screen'); } catch (e) { wake = null; } }
  function clearRoom() {
    window.GenesisLiveRecord.detach();
    window.GenesisLivePresent.detach();
    var share = $('liveShare'); if (share) { share._track.detach(); share.remove(); $('liveRoom').classList.remove('presenting'); }
    clearTimeout(renderTimer); renderTimer = 0;
    Array.from(tiles.keys()).forEach(dropTile);
    audios.forEach(function (a) { a.remove(); }); audios.clear();
    $('liveHear').hidden = true; closePanel(); entered = false;
    if (wake) { wake.release().catch(function () {}); wake = null; }
  }
  function ended(why) {
    leaving = true; clearRoom(); room = null;
    $('liveEndedText').textContent = why;
    show('liveEnded');
  }
  function leaveNow() { leaving = true; drop(); ended('You left'); }

  /* ---- Controls ---- */
  async function toggle(kind) {
    var isMic = kind === 'mic', next = !(isMic ? micOn : camOn);
    if (isMic) micOn = next; else camOn = next;
    paintButtons();
    if (!room) { startPreview(); return; }
    if (!entered) return;
    if (studio && !room.localParticipant.getTrackPublication(isMic ? sdk.Track.Source.Microphone : sdk.Track.Source.Camera)) {
      if (next && (isMic || S.keys(studio.programState(), useStudio).video)) await publishStudio(isMic ? 'audio' : 'video');
      return later();
    }
    try {
      if (isMic) await room.localParticipant.setMicrophoneEnabled(next, next ? micOptions() : undefined);
      else await room.localParticipant.setCameraEnabled(next, next ? camOptions() : undefined);
      say('');
    } catch (e) {
      if (isMic) micOn = false; else camOn = false;
      say((isMic ? 'Microphone' : 'Camera') + ' blocked'); paintButtons();
    }
    later();
  }
  async function restartCamera(options) {
    var pub = room && room.localParticipant.getTrackPublication(sdk.Track.Source.Camera);
    if (camOn && pub && pub.track) await pub.track.restartTrack(options);
  }
  async function flip() {
    var next = facing === 'user' ? 'environment' : 'user';
    try { await restartCamera({ facingMode: next, resolution: resolution() }); facing = next; chosen.videoinput = ''; }
    catch (e) { flash('No other camera'); }
    closePanel(); later();
  }
  function setLowData() {
    lowData = !lowData; closePanel(); later();
    if (!studio) restartCamera(camOptions()).catch(function () {});
    flash(lowData ? 'Low data: one picture at a time' : 'Low data off');
  }
  async function invite(b) {
    code = code || M.cleanRoom($('liveCode').value);
    if (code.length < M.MIN_ROOM) { lobbyError(PROBLEM.code); return; }
    var link = M.inviteLink(location.origin, location.pathname, code);
    try {
      if (navigator.share && !wide.matches) { await navigator.share({ title: 'Genesis call', url: link }); return; }
      await navigator.clipboard.writeText(link);
      var was = b.textContent; b.textContent = 'Copied'; setTimeout(function () { b.textContent = was; }, 1500);
    } catch (e) {
      if (!e || e.name !== 'AbortError') window.prompt('Invite link', link);
    }
  }

  async function init() {
    var user = await window.VS.auth.requireAuth();
    if (!user) return;
    code = M.cleanRoom(new URLSearchParams(location.search).get('room') || '') || newCode();
    $('liveCode').value = code;
    if (code.indexOf('class-') === 0) $('liveWaitOn').checked = false;   // class members walk straight in
    if (studio) {
      document.body.classList.add('embedded');
      $('liveStudio').hidden = false; $('liveToStudio').hidden = true;
      $('liveStudioOn').addEventListener('change', function () { warned = true; setUseStudio($('liveStudioOn').checked); });
      $('liveStudioStart').addEventListener('click', function () { studio.startStudio(); });
      setInterval(follow, 1000);
      // A hidden page stops drawing Studio's picture: show the initial instead of a frozen frame.
      document.addEventListener('visibilitychange', function () {
        var pub = room && useStudio && room.localParticipant.getTrackPublication(sdk.Track.Source.Camera);
        if (!pub || !camOn) return;
        if (document.hidden) pub.mute(); else pub.unmute();
      });
    }
    $('liveToStudio').addEventListener('click', function (e) { e.preventDefault(); location.href = 'studio.html?call=' + encodeURIComponent(code); });
    window.GenesisLive = { inCall: function () { return !!room; }, leave: function () { stopPreview(); if (room) leaveNow(); } };
    paintButtons(); show('liveLobby'); startPreview();

    $('liveJoin').addEventListener('click', join);
    $('liveRejoin').addEventListener('click', function () { show('liveLobby'); join(); });
    $('liveCode').addEventListener('input', function () { code = M.cleanRoom($('liveCode').value); lobbyError(''); });
    $('liveCode').addEventListener('keydown', function (e) { if (e.key === 'Enter') join(); });
    ['preMic', 'liveMic'].forEach(function (id) { $(id).addEventListener('click', function () { toggle('mic'); }); });
    ['preCam', 'liveCam'].forEach(function (id) { $(id).addEventListener('click', function () { toggle('cam'); }); });
    $('liveHand').addEventListener('click', function () { if (room && entered) setHand(!handUp); });
    $('liveMore').addEventListener('click', function () { if (room) openPanel('more'); });
    $('liveCount').addEventListener('click', function () { openPanel('people'); });
    $('liveChat').addEventListener('click', function () { openPanel('chat'); });
    $('livePanelClose').addEventListener('click', closePanel);
    $('liveChatForm').addEventListener('submit', sendChat);
    $('liveInvite').addEventListener('click', function () { invite($('liveInvite')); });
    $('preInvite').addEventListener('click', function () { invite($('preInvite')); });
    $('liveHear').addEventListener('click', function () { if (room) room.startAudio().then(function () { $('liveHear').hidden = true; }); });
    $('livePrev').addEventListener('click', function () { page--; render(); });
    $('liveNext').addEventListener('click', function () { page++; render(); });
    $('liveWaitCancel').addEventListener('click', leaveNow);
    $('liveLeave').addEventListener('click', function () { if (v2 && entered && myRole() === 'host') openPanel('leave'); else leaveNow(); });
    wide.addEventListener('change', later);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible' && room) keepAwake(); });
  }
  init();
})();
