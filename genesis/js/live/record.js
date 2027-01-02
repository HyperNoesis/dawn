/* Genesis Live recording (plan 3.6). Host only. Nothing is recorded until everyone says yes; only the voices and
   pictures of people who agreed are ever mixed in. Saved to the host's Library. */
(function () {
  'use strict';
  var room, sdk, hooks, ok, pending, rec, banner, box, saving = 0;

  function el(tag, cls, text) { var e = document.createElement(tag); e.className = cls; if (text) e.textContent = text; return e; }
  function send(op, to) {
    var ids = to || hooks.admitted().map(function (p) { return p.identity; });
    if (room && ids.length) room.localParticipant.publishData(new TextEncoder().encode(op), { reliable: true, topic: 'rec', destinationIdentities: ids }).catch(function () {});
  }
  function mark(text) {
    if (banner) banner.remove(); banner = null;
    if (!text) return;
    banner = el('div', 'live-rec', '\u25cf ' + text); banner.setAttribute('role', 'status');
    var top = document.querySelector('#liveRoom'); top.insertBefore(banner, top.children[1] || null);
  }
  function askMe(host) {
    if (box) return;
    box = el('div', 'live-consent'); box.setAttribute('role', 'alertdialog'); box.appendChild(el('p', '', 'The host wants to record this call, with your voice and picture.'));
    [['Allow', 'yes'], ['No', 'no']].forEach(function (k) {
      var b = el('button', 'live-btn', k[0]); b.type = 'button';
      b.addEventListener('click', function () { send(k[1], [host]); box.remove(); box = null; });
      box.appendChild(b);
    });
    document.querySelector('#liveRoom').appendChild(box);
  }

  function start() {
    if (rec || pending || !room || !hooks.isHost(room.localParticipant)) return;
    if (!window.MediaRecorder) return hooks.flash('This browser cannot record');
    var ac = new AudioContext();   // made during the tap, or the browser keeps it silent
    ok = new Set([room.localParticipant.identity]);
    pending = { ids: new Set(hooks.admitted().map(function (p) { return p.identity; })), ac: ac };
    if (!pending.ids.size) return begin();
    hooks.flash('Asking everyone to allow recording\u2026');
    wait();
  }
  function wait() {   // ask again every few seconds: a newcomer may not be listening yet
    var p = pending, tries = 0;
    send('ask', Array.from(p.ids));
    p.timer = setInterval(function () { if (++tries >= 10) return refuse('Not everyone answered'); send('ask', Array.from(p.ids)); }, 3000);
  }
  function refuse(why) {
    if (!pending) return;
    clearInterval(pending.timer); if (!rec) pending.ac.close(); pending = null;
    if (rec) { stop(); hooks.flash(why + ', so recording stopped'); } else hooks.flash(why + ', so nothing was recorded');
  }
  function settle() {
    if (!pending || pending.ids.size) return;
    clearInterval(pending.timer);
    if (!rec) return begin();
    pending = null; if (rec.mr.state === 'paused') rec.mr.resume(); mark('Recording'); send('on');
  }

  function begin() {
    var ac = pending.ac; pending = null;
    var W = 1280, H = 720, cv = document.createElement('canvas'), x, dest = ac.createMediaStreamDestination(), wired = new Map(), screen = null;
    cv.width = W; cv.height = H; x = cv.getContext('2d');
    function fit(src, w, h, X, Y, bw, bh) { if (!w || !h) return null; var s = Math.min(bw / w, bh / h), r = [X + (bw - w * s) / 2, Y + (bh - h * s) / 2, w * s, h * s]; x.drawImage(src, r[0], r[1], r[2], r[3]); return r; }
    function draw() {
      var people = [room.localParticipant].concat(hooks.admitted()).filter(function (p) { return ok.has(p.identity); }), live = new Set(), share = null;
      people.forEach(function (p) {
        p.trackPublications.forEach(function (pub) {
          var t = pub.track;
          if (pub.source === sdk.Track.Source.ScreenShare && t && !pub.isMuted) share = t;
          if (!t || t.kind !== 'audio' || !t.mediaStreamTrack) return;
          var id = t.mediaStreamTrack.id; live.add(id);
          if (!wired.has(id)) { var n = ac.createMediaStreamSource(new MediaStream([t.mediaStreamTrack])); n.connect(dest); wired.set(id, n); }
        });
      });
      wired.forEach(function (n, id) { if (!live.has(id)) { n.disconnect(); wired.delete(id); } });
      if (share && (!screen || screen.t !== share)) screen = { t: share, v: share.attach() }; else if (!share) screen = null;
      if (screen) screen.v.muted = true;
      x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
      var slide = document.querySelector('.live-sheet canvas'), main = false;
      if (screen) main = !!fit(screen.v, screen.v.videoWidth, screen.v.videoHeight, 0, 0, 1040, H);
      else if (slide) {
        var r = fit(slide, slide.width, slide.height, 0, 0, 1040, H); main = !!r;
        x.strokeStyle = '#e8a33d'; x.lineWidth = 4;
        if (r) document.querySelectorAll('.live-sheet polyline').forEach(function (l) {
          var n = l.getAttribute('points').split(' ').map(Number); x.beginPath();
          for (var i = 0; i < n.length; i += 2) x.lineTo(r[0] + n[i] / 1000 * r[2], r[1] + n[i + 1] / 1000 * r[3]);
          x.stroke();
        });
      }
      var vids = Array.from(document.querySelectorAll('.live-tile')).filter(function (t) { return ok.has(t.dataset.id); }).map(function (t) { return t.querySelector('video'); }).filter(function (v) { return !v.hidden; });
      var cols = main ? 1 : Math.ceil(Math.sqrt(vids.length || 1)), rows = Math.ceil((vids.length || 1) / cols);
      var left = main ? 1040 : 0, bw = (W - left) / cols, bh = main ? 180 : H / rows;
      vids.slice(0, main ? 4 : 25).forEach(function (v, i) { fit(v, v.videoWidth, v.videoHeight, left + (i % cols) * bw, Math.floor(i / cols) * bh, bw, bh); });
    }
    var out = new MediaStream(cv.captureStream(15).getVideoTracks().concat(dest.stream.getAudioTracks()));
    var mime = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm'].find(function (t) { return MediaRecorder.isTypeSupported(t); }) || '';
    var mr = new MediaRecorder(out, { mimeType: mime, videoBitsPerSecond: 800000 }), chunks = [], t0 = Date.now(), title = 'Call \u00b7 ' + hooks.code, timer = setInterval(draw, 66);
    mr.ondataavailable = function (e) { if (e.data.size) chunks.push(e.data); };
    mr.onstop = function () {
      clearInterval(timer); ac.close();
      if (!chunks.length) return;
      saving++; hooks.flash('Saving the recording\u2026');
      window.VS.storage.saveRecording(new Blob(chunks, { type: mr.mimeType || 'video/webm' }), { source: 'call', title: title, duration: (Date.now() - t0) / 1000 })
        .then(function () { hooks.flash('Recording saved to your Library'); }, function (e) { console.warn(e); hooks.flash('Could not save the recording'); })
        .then(function () { saving--; });
    };
    draw(); mr.start(1000); rec = { mr: mr }; mark('Recording'); send('on');
  }
  function stop() {
    if (pending) { clearInterval(pending.timer); if (!rec) pending.ac.close(); pending = null; }
    if (!rec) return;
    var r = rec; rec = null; r.mr.stop(); mark(); send('off');
  }

  function onData(payload, p, kind, topic) {
    if (topic !== 'rec' || !p) return;
    var op = new TextDecoder().decode(payload);
    if (hooks.isHost(p)) {
      if (op === 'ask') askMe(p.identity);
      else { if (box) { box.remove(); box = null; } mark(op === 'on' ? 'This call is being recorded' : ''); }
    } else if (pending && pending.ids.has(p.identity)) {
      if (op === 'no') return refuse('Someone said no');
      if (op === 'yes') { ok.add(p.identity); pending.ids.delete(p.identity); settle(); }
    }
  }
  function arrived(p) {   // someone new while recording: pause until they agree
    if (!(rec || pending) || ok.has(p.identity) || !hooks.admitted().some(function (x) { return x.identity === p.identity; })) return;
    if (pending) { pending.ids.add(p.identity); return; }
    pending = { ids: new Set([p.identity]) }; rec.mr.pause(); mark('Recording paused'); wait();
  }
  function left(p) {
    if (hooks.isHost(p)) { mark(); if (box) { box.remove(); box = null; } }
    if (ok) ok.delete(p.identity);
    if (pending) { pending.ids.delete(p.identity); settle(); }
  }
  function attach(r, s, h) {
    detach(); room = r; sdk = s; hooks = h;
    var E = s.RoomEvent;
    r.on(E.DataReceived, onData).on(E.ParticipantConnected, arrived).on(E.ParticipantPermissionsChanged, function (_, p) { if (p !== r.localParticipant) arrived(p); }).on(E.ParticipantDisconnected, left);
  }
  function detach() { if (room) stop(); mark(); if (box) { box.remove(); box = null; } room = null; }

  window.addEventListener('beforeunload', function (e) { if (rec || saving) e.preventDefault(); });
  window.GenesisLiveRecord = { attach: attach, detach: detach, start: start, stop: stop, active: function () { return !!(rec || pending); } };
})();
