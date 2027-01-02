(function () {
  const M = window.GenesisMeet;
  const ICE = M.iceServers(window.VS.config && window.VS.config.turn);
  const ICE_SERVERS = ICE.servers; // TURN relay comes from VS.config.turn; without it only friendly networks connect.

  const els = {
    notConfigured: document.getElementById('callNotConfigured'),
    joinScreen: document.getElementById('callJoinScreen'),
    room: document.getElementById('callRoom'),
    nameInput: document.getElementById('callNameInput'),
    roomInput: document.getElementById('callRoomInput'),
    joinBtn: document.getElementById('callJoinBtn'),
    joinError: document.getElementById('callJoinError'),
    roomLabel: document.getElementById('callRoomLabel'),
    copyLinkBtn: document.getElementById('callCopyLinkBtn'),
    status: document.getElementById('callStatus'),
    gallery: document.getElementById('callGallery'),
    micBtn: document.getElementById('callMicBtn'),
    camBtn: document.getElementById('callCamBtn'),
    endBtn: document.getElementById('callEndBtn'),
    checkBtn: document.getElementById('callCheckBtn'),
    preview: document.getElementById('callPreview'),
    meter: document.getElementById('callMeterBar'),
    meterNum: document.getElementById('callMeterNum'),
    turnNote: document.getElementById('callTurnNote'),
    rejoinBtn: document.getElementById('callRejoinBtn'),
    recBtn: document.getElementById('callRecBtn'),
    recBanner: document.getElementById('callRecBanner'),
    consentBox: document.getElementById('callConsent'),
    consentText: document.getElementById('callConsentText'),
    consentYes: document.getElementById('callConsentYes'),
    consentNo: document.getElementById('callConsentNo'),
  };

  const ic = window.VS.icon;

  let ws = null;
  let myId = null;
  let myName = '';
  let localStream = null;
  const peers = new Map(); // peerId -> { pc, name, tile }
  let audioCtx = null;
  const analysers = new Map(); // tileEl -> { analyser, data }
  let micOn = true, camOn = true;
  let leaving = false, attempt = 0, joinedOnce = false, curRoom = '', retryTimer = null, checkCtx = null, checkRaf = 0;
  const chans = new Map(); // peerId -> RTCDataChannel (consent messages)
  let rec = null, consent = null, askFrom = null;

  async function init() {
    try {
      const user = await window.VS.auth.requireAuth();
      if (!user) return; // requireAuth already redirects to auth.html in this case

      if (!window.VS.config.signalingUrl) return; // callNotConfigured is already the visible default in the HTML
      els.notConfigured.classList.add('hidden');
      els.joinScreen.classList.remove('hidden');
      els.nameInput.value = user.name || '';
      if (els.turnNote) els.turnNote.hidden = ICE.hasTurn;

      const roomFromLink = new URLSearchParams(location.search).get('room');
      if (roomFromLink) els.roomInput.value = roomFromLink;
    } catch (err) {
      // Real failure — replace the default message with the actual error.
      console.error('Genesis call.html failed to initialize:', err);
      els.notConfigured.textContent = '';
      const card = document.createElement('div');
      card.className = 'info-card';
      card.style.maxWidth = '560px';
      const heading = document.createElement('h3');
      heading.textContent = 'Something went wrong loading this page';
      const detail = document.createElement('p');
      detail.className = 'honesty-note text-danger';
      detail.style.marginTop = '0';
      detail.textContent = String((err && err.message) || err || 'Unknown error').slice(0, 300);
      const help = document.createElement('p');
      help.className = 'honesty-note';
      help.textContent = 'Try reloading in a private tab. If it still fails, contact support with the error shown above.';
      card.append(heading, detail, help);
      els.notConfigured.appendChild(card);
    }
  }

  els.joinBtn?.addEventListener('click', async () => {
    const name = els.nameInput.value.trim();
    const room = els.roomInput.value.trim();
    els.joinError.textContent = '';
    if (!name || !room) {
      els.joinError.textContent = 'Enter your name and a room code.';
      return;
    }
    const problem = M.roomProblem(room);
    if (problem) { els.joinError.textContent = problem; return; }
    els.joinBtn.disabled = true;
    if (!(await getDevices())) { els.joinBtn.disabled = false; return; }
    myName = name; curRoom = M.cleanRoom(room); leaving = false; attempt = 0; joinedOnce = false;
    connectSignaling(curRoom, name);
  });

  /* Device check: camera preview and a live mic level (with a number) before anyone joins. */
  async function getDevices() {
    if (localStream && localStream.active) return true;
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    } catch (err) {
      const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
      els.joinError.textContent = denied
        ? 'Camera or microphone is blocked. Allow both in your browser\u2019s site settings, then tap Check camera and mic again. You can also record and edit without a call.'
        : 'Could not start your camera or microphone: ' + ((err && err.message) || 'unknown error') + '.';
      return false;
    }
    if (els.preview) { els.preview.srcObject = localStream; els.preview.classList.remove('hidden'); }
    meterOn();
    return true;
  }
  function meterOn() {
    if (!els.meter || !localStream || !localStream.getAudioTracks().length) return;
    try {
      checkCtx = checkCtx || new (window.AudioContext || window.webkitAudioContext)();
      const an = checkCtx.createAnalyser(); an.fftSize = 512; checkCtx.createMediaStreamSource(localStream).connect(an);
      const d = new Uint8Array(an.fftSize);
      (function tick() {
        checkRaf = requestAnimationFrame(tick); an.getByteTimeDomainData(d);
        let sum = 0; for (let i = 0; i < d.length; i++) { const v = (d[i] - 128) / 128; sum += v * v; }
        const db = Math.max(-60, Math.round(20 * Math.log10(Math.sqrt(sum / d.length) || 1e-6)));
        els.meter.style.width = Math.round(((db + 60) / 60) * 100) + '%';
        if (els.meterNum) els.meterNum.textContent = db + ' dB';
      })();
    } catch (_) { /* meter is optional */ }
  }
  els.checkBtn?.addEventListener('click', async () => { els.joinError.textContent = ''; await getDevices(); });

  function connectSignaling(room, name) {
    ws = new WebSocket(window.VS.config.signalingUrl);
    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({ type: 'join', room, name, max: M.MAX_PEOPLE }));
    });
    ws.addEventListener('message', (e) => {
      try {
        const message = JSON.parse(e.data);
        if (!message || typeof message !== 'object' || Array.isArray(message)) return;
        handleSignal(message).catch((error) => {
          console.warn('Genesis call message could not be handled:', error);
          els.status.textContent = 'A connection message could not be processed.';
        });
      } catch (_) { /* Ignore malformed signalling frames. */ }
    });
    ws.addEventListener('close', () => {
      if (!leaving && joinedOnce && localStream) { scheduleRejoin(); return; }
      stopCallMedia();
      els.room.classList.add('hidden');
      els.joinScreen.classList.remove('hidden');
      els.status.textContent = 'Disconnected. Camera and microphone stopped.';
      if (els.joinBtn) els.joinBtn.disabled = false;
    });
    ws.addEventListener('error', () => {
      els.joinError.textContent = 'Could not reach the signaling server. Check signalingUrl in js/config.js and that the server is running.';
      stopCallMedia();
      if (els.joinBtn) els.joinBtn.disabled = false;
      try { ws && ws.close(); } catch (_) {}
    });
  }

  /* The call dropped: rejoin by itself with back-off, then offer a button (spec section 13). */
  function scheduleRejoin() {
    for (const id of [...peers.keys()]) removePeer(id);
    chans.clear(); stopRecording(true);
    if (attempt >= M.MAX_AUTO) {
      els.status.textContent = 'Connection lost. Your camera is still on.';
      if (els.rejoinBtn) els.rejoinBtn.classList.remove('hidden');
      return;
    }
    const wait = M.backoffMs(attempt++);
    els.status.textContent = 'Reconnecting\u2026 (try ' + attempt + ' of ' + M.MAX_AUTO + ')';
    clearTimeout(retryTimer); retryTimer = setTimeout(() => connectSignaling(curRoom, myName), wait);
  }
  els.rejoinBtn?.addEventListener('click', () => { attempt = 0; els.rejoinBtn.classList.add('hidden'); els.status.textContent = 'Reconnecting\u2026'; connectSignaling(curRoom, myName); });
  window.addEventListener('online', () => { if (joinedOnce && !leaving && ws && ws.readyState > 1) { attempt = 0; scheduleRejoin(); } });

  function stopCallMedia() {
    cancelAnimationFrame(checkRaf); clearTimeout(retryTimer); stopRecording(true); chans.clear();
    if (checkCtx) { try { checkCtx.close(); } catch (_) {} checkCtx = null; }
    if (els.preview) els.preview.srcObject = null;
    for (const id of [...peers.keys()]) removePeer(id);
    if (localStream) {
      localStream.getTracks().forEach((track) => {
        try { track.stop(); } catch (_) {}
      });
      localStream = null;
    }
    analysers.clear();
    if (audioCtx) {
      try { audioCtx.close().catch(() => {}); } catch (_) {}
      audioCtx = null;
    }
    if (els.gallery) els.gallery.textContent = '';
    micOn = true;
    camOn = true;
    if (els.micBtn) els.micBtn.setAttribute('aria-pressed', 'false');
    if (els.camBtn) els.camBtn.setAttribute('aria-pressed', 'false');
  }

  async function handleSignal(msg) {
    switch (msg.type) {
      case 'room-full':
        els.joinError.textContent = `This room already has the max of ${Math.min(msg.max || M.MAX_PEOPLE, M.MAX_PEOPLE)} people.`;
        els.joinBtn.disabled = false;
        leaving = true; stopCallMedia();
        ws.close();
        return;

      case 'joined': {
        myId = msg.peerId;
        if (!M.canAdmit(msg.existingPeers.length)) {
          els.joinError.textContent = 'This room already has the maximum of ' + M.MAX_PEOPLE + ' people.';
          els.joinBtn.disabled = false; leaving = true; stopCallMedia(); ws.close(); return;
        }
        joinedOnce = true; attempt = 0; els.rejoinBtn && els.rejoinBtn.classList.add('hidden');
        enterRoom();
        // New arrival — offer to everyone already here.
        for (const p of msg.existingPeers) await connectToPeer(p.id, p.name, true);
        return;
      }

      case 'peer-joined':
        // They'll send the offer; just track the name for now.
        peers.set(msg.peerId, { pc: null, name: msg.name, tile: null });
        return;

      case 'offer': {
        const pc = await connectToPeer(msg.from, peers.get(msg.from)?.name || 'Guest', false);
        await pc.setRemoteDescription({ type: 'offer', sdp: msg.sdp });
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        ws.send(JSON.stringify({ type: 'answer', to: msg.from, sdp: answer.sdp }));
        return;
      }

      case 'answer': {
        const peer = peers.get(msg.from);
        if (peer?.pc) await peer.pc.setRemoteDescription({ type: 'answer', sdp: msg.sdp });
        return;
      }

      case 'ice': {
        const peer = peers.get(msg.from);
        if (peer?.pc && msg.candidate) {
          try { await peer.pc.addIceCandidate(msg.candidate); } catch { /* benign if connection already closed */ }
        }
        return;
      }

      case 'peer-left':
        removePeer(msg.peerId);
        return;
    }
  }

  function enterRoom() {
    els.joinScreen.classList.add('hidden');
    els.room.classList.remove('hidden');
    els.roomLabel.textContent = curRoom;
    els.status.textContent = 'Connected';
    if (!els.gallery.querySelector('[data-peer-id="local"]')) addTile('local', myName + ' (you)', localStream, true);
  }

  async function connectToPeer(peerId, name, initiator) {
    let peer = peers.get(peerId);
    if (peer?.pc) return peer.pc;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    peer = { pc, name, tile: null, initiator };
    peers.set(peerId, peer);
    const dc = pc.createDataChannel('meet', { negotiated: true, id: 0 });
    chans.set(peerId, dc); dc.onmessage = (e) => onMeetMsg(peerId, e.data); dc.onopen = () => { if (rec) dc.send(JSON.stringify({ t: 'rec-on' })); };

    localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));

    pc.onicecandidate = (e) => {
      if (e.candidate) ws.send(JSON.stringify({ type: 'ice', to: peerId, candidate: e.candidate }));
    };
    pc.ontrack = (e) => {
      if (!peer.tile) peer.tile = addTile(peerId, peer.name, e.streams[0], false);
    };
    pc.onconnectionstatechange = () => {
      if (peer.tile) {
        const badge = peer.tile.querySelector('.call-tile-state');
        if (badge) { const ok = pc.connectionState === 'connected'; badge.textContent = ok ? 'Connected' : ({ connecting: 'Connecting', new: 'Connecting', disconnected: 'Reconnecting', failed: 'Failed', closed: 'Left' }[pc.connectionState] || pc.connectionState); badge.classList.toggle('ok', ok); }
      }
      if (pc.connectionState === 'failed' && peers.get(peerId) === peer) {
        try { pc.restartIce(); } catch (_) {}
        if (peer.initiator && ws && ws.readyState === 1) pc.createOffer({ iceRestart: true }).then((o) => pc.setLocalDescription(o).then(() => ws.send(JSON.stringify({ type: 'offer', to: peerId, sdp: o.sdp })))).catch(() => {});
      }
    };

    if (initiator) {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      ws.send(JSON.stringify({ type: 'offer', to: peerId, sdp: offer.sdp }));
    }
    return pc;
  }

  function removePeer(peerId) {
    const peer = peers.get(peerId);
    if (!peer) return;
    peer.pc?.close(); chans.delete(peerId); if (consent) { consent.drop(peerId); checkConsent(); }
    if (peer.tile) {
      analysers.delete(peer.tile);
      peer.tile.remove();
    }
    peers.delete(peerId);
  }

  function addTile(id, name, stream, isLocal) {
    const tile = document.createElement('div');
    tile.className = 'call-tile';
    tile.dataset.peerId = id;
    const video = document.createElement('video');
    video.autoplay = true;
    video.playsInline = true;
    if (isLocal) video.muted = true;
    const label = document.createElement('div');
    label.className = 'call-tile-label';
    const displayName = document.createElement('span');
    displayName.textContent = String(name || 'Guest').slice(0, 40);
    const state = document.createElement('span');
    state.className = 'call-tile-state' + (isLocal ? ' ok' : '');
    state.textContent = isLocal ? 'This device' : 'Connecting';
    label.append(displayName, state);
    const talking = document.createElement('div');
    talking.className = 'call-tile-talking';
    talking.innerHTML = ic('mic', 12) + ' Talking'; // fixed, locally generated icon markup only
    tile.append(video, label, talking);
    els.gallery.appendChild(tile);
    video.srcObject = stream;
    setupTalkingDetector(tile, stream);
    return tile;
  }

  // Real RMS voice-activity detection per tile — same approach as the
  // ducking detector in js/audio-studio.js.
  function setupTalkingDetector(tile, stream) {
    if (!stream.getAudioTracks().length) return;
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);
    analysers.set(tile, { analyser, data: new Uint8Array(analyser.fftSize), active: false });
  }

  function talkingLoop() {
    requestAnimationFrame(talkingLoop);
    const onThresh = 0.025, offThresh = 0.012; // same hysteresis band as audio-studio.js
    for (const [tile, state] of analysers) {
      state.analyser.getByteTimeDomainData(state.data);
      let sum = 0;
      for (let i = 0; i < state.data.length; i++) { const v = (state.data[i] - 128) / 128; sum += v * v; }
      const rms = Math.sqrt(sum / state.data.length);
      if (!state.active && rms > onThresh) state.active = true;
      else if (state.active && rms < offThresh) state.active = false;
      tile.classList.toggle('talking', state.active);
    }
  }
  requestAnimationFrame(talkingLoop);

  els.micBtn?.addEventListener('click', () => {
    micOn = !micOn;
    localStream?.getAudioTracks().forEach((t) => (t.enabled = micOn));
    els.micBtn.classList.toggle('off', !micOn);
    els.micBtn.setAttribute('aria-pressed', String(!micOn));
    els.micBtn.innerHTML = ic(micOn ? 'mic' : 'x', 18);
  });

  els.camBtn?.addEventListener('click', () => {
    camOn = !camOn;
    localStream?.getVideoTracks().forEach((t) => (t.enabled = camOn));
    els.camBtn.classList.toggle('off', !camOn);
    els.camBtn.setAttribute('aria-pressed', String(!camOn));
    els.camBtn.innerHTML = ic(camOn ? 'video' : 'x', 18);
  });

  els.endBtn?.addEventListener('click', () => {
    leaving = true; stopCallMedia();
    ws?.close();
    window.location.href = 'home.html';
  });

  els.copyLinkBtn?.addEventListener('click', async () => {
    const link = M.inviteLink(location.origin, location.pathname, curRoom || els.roomInput.value);
    try {
      await navigator.clipboard.writeText(link);
      const original = els.copyLinkBtn.textContent;
      els.copyLinkBtn.textContent = 'Copied';
      setTimeout(() => { els.copyLinkBtn.textContent = original; }, 1500);
    } catch {
      window.prompt('Copy this invite link:', link);
    }
  });

  /* ---- Recording with everyone's consent (spec section 7). Nothing records until every person says yes; a banner shows on every screen while it runs. ---- */
  const send = (id, o) => { const c = chans.get(id); if (c && c.readyState === 'open') c.send(JSON.stringify(o)); };
  const sendAll = (o) => chans.forEach((c, id) => send(id, o));
  function onMeetMsg(from, raw) {
    let m; try { m = JSON.parse(raw); } catch (_) { return; }
    if (m.t === 'rec-ask') { askFrom = from; showConsent((peers.get(from)?.name || 'A guest') + ' wants to record this call. Recording includes your camera and voice. Allow it?'); }
    else if (m.t === 'rec-answer' && consent) { consent.answer(from, m.yes); checkConsent(); }
    else if (m.t === 'rec-on') setBanner(true, 'Recording started by ' + (peers.get(from)?.name || 'a guest'));
    else if (m.t === 'rec-off') setBanner(false);
  }
  function showConsent(text) { if (!els.consentBox) return; els.consentText.textContent = text; els.consentBox.classList.remove('hidden'); }
  els.consentYes?.addEventListener('click', () => { els.consentBox.classList.add('hidden'); if (askFrom) send(askFrom, { t: 'rec-answer', yes: true }); });
  els.consentNo?.addEventListener('click', () => { els.consentBox.classList.add('hidden'); if (askFrom) send(askFrom, { t: 'rec-answer', yes: false }); });
  function setBanner(on, text) { if (!els.recBanner) return; els.recBanner.classList.toggle('hidden', !on); if (on) els.recBanner.textContent = '\u25CF Recording \u2014 ' + (text || 'this call is being recorded'); }
  els.recBtn?.addEventListener('click', () => {
    if (rec) { stopRecording(false); return; }
    const ids = [...chans.keys()];
    if (!ids.length) { startRecording(); return; }
    consent = M.consent(ids); els.status.textContent = 'Asking everyone to allow recording\u2026'; sendAll({ t: 'rec-ask' });
    clearTimeout(consent.timer); consent.timer = setTimeout(() => { if (consent && consent.status() === 'waiting') { els.status.textContent = 'Not everyone answered, so nothing was recorded.'; consent = null; } }, 30000);
  });
  function checkConsent() {
    if (!consent) return;
    const st = consent.status();
    if (st === 'granted') { clearTimeout(consent.timer); consent = null; startRecording(); }
    else if (st === 'declined') { clearTimeout(consent.timer); consent = null; els.status.textContent = 'Someone declined, so nothing was recorded.'; }
  }
  function startRecording() {
    if (rec || !window.MediaRecorder) { if (!window.MediaRecorder) els.status.textContent = 'This browser cannot record calls.'; return; }
    const W = 1280, H = 720, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    const ac = new (window.AudioContext || window.webkitAudioContext)(), dest = ac.createMediaStreamDestination();
    const wired = new Set(); const wire = () => els.gallery.querySelectorAll('video').forEach((v) => { const st = v.srcObject; if (st && !wired.has(st) && !v.muted && st.getAudioTracks().length) { wired.add(st); ac.createMediaStreamSource(st).connect(dest); } });
    if (localStream && localStream.getAudioTracks().length) ac.createMediaStreamSource(localStream).connect(dest);
    const draw = () => { const vs = [...els.gallery.querySelectorAll('video')], g = M.grid(vs.length, W, H); x.fillStyle = '#0F1114'; x.fillRect(0, 0, W, H); vs.forEach((v, i) => { try { x.drawImage(v, g[i].x, g[i].y, g[i].w, g[i].h); } catch (_) {} }); wire(); };
    const timer = setInterval(draw, 1000 / 24); draw();
    const out = new MediaStream([...cv.captureStream(24).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const mr = new MediaRecorder(out, mime ? { mimeType: mime } : undefined), chunks = [], t0 = Date.now();
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec = { mr, timer, ac, chunks, t0, discard: false };
    mr.onstop = async () => {
      clearInterval(timer); try { ac.close(); } catch (_) {}
      const r = rec; rec = null; setBanner(false); sendAll({ t: 'rec-off' }); els.recBtn && els.recBtn.setAttribute('aria-pressed', 'false');
      if (r.discard || !chunks.length) return;
      try { await window.VS.storage.saveRecording(new Blob(chunks, { type: mr.mimeType || 'video/webm' }), { source: 'call', title: 'Call \u00B7 ' + curRoom, duration: (Date.now() - t0) / 1000 }); els.status.textContent = 'Recording saved to your Library.'; }
      catch (e) { els.status.textContent = 'Could not save the recording: ' + ((e && e.message) || 'storage error') + '.'; }
    };
    mr.start(1000); setBanner(true, 'you started this recording'); sendAll({ t: 'rec-on' }); els.recBtn && els.recBtn.setAttribute('aria-pressed', 'true');
  }
  function stopRecording(discard) { if (!rec) return; rec.discard = !!discard && !rec.chunks.length ? true : false; try { rec.mr.state !== 'inactive' && rec.mr.stop(); } catch (_) {} }

  // Initial icons, set once icons.js is loaded.
  if (els.micBtn) els.micBtn.innerHTML = ic('mic', 18);
  if (els.camBtn) els.camBtn.innerHTML = ic('video', 18);
  if (els.endBtn) els.endBtn.innerHTML = ic('phone-off', 20);
  if (els.recBtn) els.recBtn.innerHTML = '<span aria-hidden="true" style="width:14px;height:14px;border-radius:50%;background:currentColor;display:block"></span>';

  init();
})();
