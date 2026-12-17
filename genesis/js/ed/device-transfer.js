/* F042: private, peer-to-peer phone import. Signalling carries room/SDP only; file bytes move over an encrypted WebRTC data channel. */
(function (root) {
  'use strict';

  const MAX_FILES = 40;
  const MAX_FILE_BYTES = 200 * 1024 * 1024;
  const MAX_TOTAL_BYTES = 500 * 1024 * 1024;
  const CHUNK_BYTES = 16 * 1024;
  const HIGH_WATER = 1024 * 1024;
  const LOW_WATER = 256 * 1024;

  function safeName(value) {
    return String(value || 'file').replace(/[\/\\\u0000-\u001f\u007f]/g, '_').replace(/^\.+/, '').slice(0, 120) || 'file';
  }
  function supportedFile(file) {
    const type = String(file && file.type || '').toLowerCase();
    const name = String(file && file.name || '').toLowerCase();
    return /^(image|video|audio)\//.test(type) || /\.(png|jpe?g|webp|avif|gif|bmp|svg|mp4|mov|m4v|webm|mkv|avi|mp3|m4a|aac|wav|ogg|flac)$/i.test(name);
  }
  function validateFiles(files) {
    const list = Array.from(files || []);
    if (!list.length) throw new Error('Choose at least one photo, video or audio file.');
    if (list.length > MAX_FILES) throw new Error('Choose up to ' + MAX_FILES + ' files at a time.');
    let total = 0;
    const rows = list.map((file) => {
      const size = Number(file && file.size);
      if (!file || !Number.isFinite(size) || size <= 0) throw new Error('Empty or unreadable files cannot be transferred.');
      if (size > MAX_FILE_BYTES) throw new Error(safeName(file.name) + ' is larger than the 200 MB per-file limit.');
      if (!supportedFile(file)) throw new Error(safeName(file.name) + ' is not a supported photo, video or audio file.');
      total += size;
      return { file, name: safeName(file.name), type: String(file.type || 'application/octet-stream').slice(0, 100), size };
    });
    if (total > MAX_TOTAL_BYTES) throw new Error('The selected files exceed the 500 MB transfer limit.');
    return { files: rows, total };
  }
  function validateManifest(value) {
    if (!value || !Array.isArray(value.files) || !value.files.length || value.files.length > MAX_FILES) return false;
    let total = 0;
    for (const file of value.files) {
      if (!file || typeof file.name !== 'string' || !file.name.length || file.name.length > 120 || safeName(file.name) !== file.name ||
          typeof file.type !== 'string' || file.type.length > 100 || !supportedFile({ name: file.name, type: file.type }) ||
          !Number.isSafeInteger(file.size) || file.size <= 0 || file.size > MAX_FILE_BYTES) return false;
      total += file.size;
      if (total > MAX_TOTAL_BYTES) return false;
    }
    return Number.isSafeInteger(value.total) && value.total === total;
  }
  function newRoomCode(cryptoObject) {
    const bytes = new Uint8Array(20);
    (cryptoObject || root.crypto).getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  const api = { MAX_FILES, MAX_FILE_BYTES, MAX_TOTAL_BYTES, CHUNK_BYTES, safeName, supportedFile, validateFiles, validateManifest, newRoomCode };
  root.EdDeviceTransfer = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  const U = root.EdUI;
  if (!U || !root.document) return;
  const h = U.h, toast = U.toast;

  function iceServers() {
    const cfg = root.VS && root.VS.config || {};
    if (root.GenesisMeet && root.GenesisMeet.iceServers) return root.GenesisMeet.iceServers(cfg.turn).servers;
    return [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
  }
  function signalingUrl() {
    const value = root.VS && root.VS.config && root.VS.config.signalingUrl;
    if (!value) throw new Error('Phone import needs the Genesis signalling service on this deployment.');
    return value;
  }
  function canvasFor(url) {
    if (!root.VS || !root.VS.QR) throw new Error('The QR encoder is not loaded.');
    const qr = root.VS.QR.encode(url, 'M');
    if (!qr) throw new Error('This pairing link is too long to encode as a QR code.');
    const quiet = 4, scale = 5, side = (qr.size + quiet * 2) * scale;
    const canvas = h('canvas', { width: side, height: side, 'aria-label': 'Scan to pair a phone with this editor', style: 'width:min(100%,240px);height:auto;background:#fff;border-radius:12px' });
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, side, side);
    ctx.fillStyle = '#111';
    for (let y = 0; y < qr.size; y++) for (let x = 0; x < qr.size; x++) {
      if (qr.get(x, y)) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
    }
    return canvas;
  }
  function signalSocket(room, name, onMessage, onState) {
    const ws = new root.WebSocket(signalingUrl());
    ws.addEventListener('open', () => ws.send(JSON.stringify({ type: 'join', room, name })));
    ws.addEventListener('message', (event) => {
      let message;
      try { message = JSON.parse(event.data); } catch (_) { return; }
      if (message && typeof message === 'object' && onMessage) onMessage(message);
    });
    ws.addEventListener('error', () => onState && onState('Could not reach the signalling service.'));
    ws.addEventListener('close', () => onState && onState('Pairing connection closed.'));
    return ws;
  }
  const sendSignal = (ws, peerId, message) => {
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(Object.assign({ to: peerId }, message)));
  };
  function cleanRtcMessage(raw) {
    if (typeof raw !== 'string') return null;
    try { const o = JSON.parse(raw); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; }
    catch (_) { return null; }
  }
  function showStatus(el, value) { if (el) el.textContent = String(value || ''); }
  function setProgress(el, value) { if (el) el.value = Math.max(0, Math.min(100, Number(value) || 0)); }

  function openHost() {
    let room, ws = null, pc = null, channel = null, peerId = null, closed = false, accepted = false, incoming = null, iceQueue = [];
    const status = h('p', { class: 'mut', role: 'status', 'aria-live': 'polite' }, 'Creating a secure pairing…');
    const progress = h('progress', { max: 100, value: 0, style: 'width:100%;height:10px' });
    const details = h('p', { class: 'mut small' }, 'The phone and editor connect directly using WebRTC. File contents are end-to-end encrypted and do not pass through the signalling server. Strict networks may need a TURN relay.');
    let modal;
    const stop = () => {
      closed = true;
      try { if (channel) channel.close(); } catch (_) {}
      try { if (pc) pc.close(); } catch (_) {}
      try { if (ws) ws.close(); } catch (_) {}
    };
    const close = () => { stop(); modal.close(); };
    const link = new root.URL(root.location.href);
    link.searchParams.set('deviceImport', 'pending');
    const box = h('div', { style: 'display:flex;flex-direction:column;align-items:center;gap:10px' });
    const qrSlot = h('div', { style: 'min-height:220px;display:flex;align-items:center;justify-content:center' }, 'Preparing QR…');
    const copy = h('button', { class: 'btn', onclick: async () => {
      try { await root.navigator.clipboard.writeText(link.href); toast('Phone import link copied.'); }
      catch (_) { root.prompt('Open this link on your phone:', link.href); }
    } }, 'Copy phone link');
    box.append(qrSlot, copy);
    modal = U.modal([
      h('h3', null, 'Import from phone'),
      h('p', { class: 'mut' }, 'Scan this code with your phone, choose photos, videos or audio, then approve the transfer here.'),
      box, status, progress, details,
      h('div', { class: 'mbtns' }, h('button', { class: 'btn key', onclick: close }, 'Done'))
    ], { onClose: stop });

    try {
      room = newRoomCode(root.crypto);
      link.searchParams.set('deviceImport', room);
      qrSlot.textContent = '';
      qrSlot.append(canvasFor(link.href));
      ws = signalSocket(room, 'device-host', async (message) => {
        if (closed) return;
        if (message.type === 'joined') {
          showStatus(status, 'Ready. Scan the QR code with your phone.');
        } else if (message.type === 'peer-joined') {
          if (message.name === 'device-sender') showStatus(status, 'Phone found. Establishing a direct connection…');
        } else if (message.type === 'offer') {
          if (pc || (peerId && peerId !== message.from)) return;
          peerId = message.from;
          pc = new root.RTCPeerConnection({ iceServers: iceServers() });
          pc.onicecandidate = (event) => { if (event.candidate) sendSignal(ws, peerId, { type: 'ice', candidate: event.candidate }); };
          pc.ondatachannel = (event) => {
            channel = event.channel;
            channel.binaryType = 'arraybuffer';
            channel.onopen = () => showStatus(status, 'Phone connected. Waiting for approval of the selected files.');
            channel.onclose = () => showStatus(status, 'Phone transfer connection closed.');
            channel.onmessage = async (event) => {
              if (closed) return;
              if (typeof event.data === 'string') {
                const message = cleanRtcMessage(event.data);
                if (!message) return;
                if (message.t === 'request') {
                  if (accepted || incoming || !validateManifest(message)) {
                    channel.send(JSON.stringify({ t: 'reject', reason: 'The file list is invalid or another transfer is active.' }));
                    return;
                  }
                  incoming = { manifest: message, file: null, total: 0, completedFiles: 0 };
                  const summary = message.files.map((f) => f.name + ' (' + (f.size / 1048576).toFixed(1) + ' MB)').join('\n');
                  const yes = await U.confirmBox('Allow phone import?', 'Import ' + message.files.length + ' file(s), ' +
                    (message.total / 1048576).toFixed(1) + ' MB total?\n\n' + summary, 'Import');
                  if (closed || !channel || channel.readyState !== 'open') return;
                  accepted = !!yes;
                  if (!accepted) {
                    channel.send(JSON.stringify({ t: 'reject', reason: 'The editor declined this transfer.' }));
                    incoming = null;
                    showStatus(status, 'Transfer declined.');
                  } else {
                    channel.send(JSON.stringify({ t: 'accept' }));
                    showStatus(status, 'Receiving ' + message.files.length + ' file(s)…');
                  }
                } else if (message.t === 'file-start') {
                  if (!accepted || !incoming || incoming.file || !Number.isInteger(message.index)) {
                    channel.send(JSON.stringify({ t: 'reject', reason: 'Unexpected file start.' })); return;
                  }
                  const meta = incoming.manifest.files[message.index];
                  if (!meta || message.index !== incoming.completedFiles || message.size !== meta.size || message.name !== meta.name) {
                    channel.send(JSON.stringify({ t: 'reject', reason: 'File metadata did not match the approved transfer.' })); return;
                  }
                  incoming.file = { meta, index: message.index, parts: [], received: 0 };
                } else if (message.t === 'file-end') {
                  if (!accepted || !incoming || !incoming.file || message.index !== incoming.file.index) {
                    channel.send(JSON.stringify({ t: 'reject', reason: 'Unexpected end of file.' })); return;
                  }
                  const current = incoming.file;
                  if (current.received !== current.meta.size) {
                    channel.send(JSON.stringify({ t: 'reject', reason: 'A file arrived incomplete.' }));
                    incoming = null; accepted = false; return;
                  }
                  let blob = new root.Blob(current.parts, { type: current.meta.type });
                  if (/\.svg$/i.test(current.meta.name) || current.meta.type === 'image/svg+xml') {
                    try {
                      const safe = root.EdDeviceIntelligence.sanitizeSvgText(await blob.text());
                      blob = new root.Blob([safe], { type: 'image/svg+xml' });
                    } catch (_) {
                      channel.send(JSON.stringify({ t: 'reject', reason: 'An SVG contained invalid or unsafe content.' }));
                      incoming = null; accepted = false; return;
                    }
                  }
                  const name = safeName(current.meta.name);
                  let added = 0;
                  try { added = await U.importBlobs([{ blob, name }]); }
                  catch (_) { added = 0; }
                  if (added !== 1) {
                    channel.send(JSON.stringify({ t: 'reject', reason: 'Genesis could not add ' + name + ' to this project.' }));
                    incoming = null; accepted = false; return;
                  }
                  incoming.total += current.received;
                  incoming.completedFiles++;
                  incoming.file = null;
                  channel.send(JSON.stringify({ t: 'ack', name }));
                  setProgress(progress, incoming.total / incoming.manifest.total * 100);
                  showStatus(status, 'Imported ' + name + '.');
                  if (incoming.total === incoming.manifest.total && incoming.completedFiles === incoming.manifest.files.length) {
                    channel.send(JSON.stringify({ t: 'complete' }));
                    accepted = false; incoming = null;
                    showStatus(status, 'Phone import complete.');
                  }
                }
              } else if (incoming && incoming.file) {
                const bytes = event.data instanceof ArrayBuffer ? event.data : (ArrayBuffer.isView(event.data) ? event.data.buffer.slice(event.data.byteOffset, event.data.byteOffset + event.data.byteLength) : null);
                if (!bytes) { channel.send(JSON.stringify({ t: 'reject', reason: 'Unsupported binary data received.' })); return; }
                const current = incoming.file;
                const view = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes);
                if (current.received + view.byteLength > current.meta.size || incoming.total + current.received + view.byteLength > incoming.manifest.total) {
                  channel.send(JSON.stringify({ t: 'reject', reason: 'Received more data than declared.' }));
                  incoming = null; accepted = false; return;
                }
                current.parts.push(view);
                current.received += view.byteLength;
                setProgress(progress, (incoming.total + current.received) / incoming.manifest.total * 100);
              }
            };
          };
          await pc.setRemoteDescription({ type: 'offer', sdp: message.sdp });
          while (iceQueue.length) { try { await pc.addIceCandidate(iceQueue.shift()); } catch (_) {} }
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal(ws, peerId, { type: 'answer', sdp: pc.localDescription.sdp });
        } else if (message.type === 'ice' && message.candidate) {
          if (pc && pc.remoteDescription) { try { await pc.addIceCandidate(message.candidate); } catch (_) {} }
          else iceQueue.push(message.candidate);
        } else if (message.type === 'peer-left') {
          showStatus(status, 'Phone disconnected.');
          if (pc) pc.close(); pc = null; channel = null; peerId = null; accepted = false; incoming = null; iceQueue = [];
        } else if (message.type === 'room-full') showStatus(status, 'This pairing room is full. Close it and create a new code.');
      }, (message) => { if (!closed) showStatus(status, message); });
    } catch (error) { showStatus(status, error.message || 'Could not start phone import.'); }
    return { close, room };
  }

  function openSender(room) {
    let ws = null, pc = null, channel = null, peerId = null, closed = false, offered = false, waiting = null, iceQueue = [];
    const status = h('p', { class: 'mut', role: 'status', 'aria-live': 'polite' }, 'Connecting to the editor…');
    const progress = h('progress', { max: 100, value: 0, style: 'width:100%;height:10px' });
    const list = h('div', { class: 'vlist', style: 'max-height:32vh;overflow:auto' });
    const picker = h('input', { type: 'file', accept: 'image/*,video/*,audio/*,.svg', multiple: true, hidden: true });
    const pickButton = h('button', { class: 'btn', onclick: () => picker.click() }, 'Choose files');
    const sendButton = h('button', { class: 'btn key', disabled: true }, 'Send to editor');
    let selected = [];
    let modal;
    const stop = () => {
      closed = true;
      try { if (channel) channel.close(); } catch (_) {}
      try { if (pc) pc.close(); } catch (_) {}
      try { if (ws) ws.close(); } catch (_) {}
    };
    const close = () => { stop(); modal.close(); };
    const drawFiles = () => {
      list.textContent = '';
      selected.forEach((f) => list.append(h('p', { class: 'mut small' }, safeName(f.name) + ' · ' + (f.size / 1048576).toFixed(1) + ' MB')));
      sendButton.disabled = !selected.length || !channel || channel.readyState !== 'open';
    };
    picker.addEventListener('change', () => {
      try { selected = validateFiles(picker.files).files.map((r) => r.file); showStatus(status, selected.length + ' file(s) ready.'); }
      catch (error) { selected = []; showStatus(status, error.message || 'Could not use those files.'); }
      picker.value = '';
      drawFiles();
    });
    modal = U.modal([
      h('h3', null, 'Send files to Genesis'),
      h('p', { class: 'mut' }, 'Choose photos, videos or audio on this phone. The editor will ask before receiving anything.'),
      pickButton, picker, list, status, progress,
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: close }, 'Cancel'), sendButton)
    ], { onClose: stop });

    function waitReply(types, timeout) {
      return new Promise((resolve, reject) => {
        if (waiting) { reject(new Error('A transfer response is already pending.')); return; }
        const timer = root.setTimeout(() => { waiting = null; reject(new Error('The editor did not respond.')); }, timeout || 60000);
        waiting = { types, resolve: (v) => { root.clearTimeout(timer); waiting = null; resolve(v); }, reject: (e) => { root.clearTimeout(timer); waiting = null; reject(e); } };
      });
    }
    function ensurePeer(id) {
      if (offered || closed || !id) return;
      offered = true; peerId = id;
      pc = new root.RTCPeerConnection({ iceServers: iceServers() });
      pc.onicecandidate = (event) => { if (event.candidate) sendSignal(ws, peerId, { type: 'ice', candidate: event.candidate }); };
      pc.onconnectionstatechange = () => {
        if (pc && pc.connectionState === 'connected') showStatus(status, 'Direct connection established. Choose files to send.');
        else if (pc && pc.connectionState === 'failed') showStatus(status, 'Direct connection failed. This network may need a TURN relay.');
      };
      channel = pc.createDataChannel('genesis-phone-import', { ordered: true });
      channel.bufferedAmountLowThreshold = LOW_WATER;
      channel.onopen = () => { showStatus(status, 'Connected to the editor. Choose files to send.'); drawFiles(); };
      channel.onclose = () => { if (waiting) waiting.reject(new Error('The editor connection closed.')); showStatus(status, 'Connection to the editor closed.'); drawFiles(); };
      channel.onmessage = (event) => {
        const message = cleanRtcMessage(event.data);
        if (!message) return;
        if (waiting && waiting.types.includes(message.t)) waiting.resolve(message);
      };
      pc.createOffer().then((offer) => pc.setLocalDescription(offer)).then(() => {
        sendSignal(ws, peerId, { type: 'offer', sdp: pc.localDescription.sdp });
      }).catch((error) => showStatus(status, 'Could not connect: ' + (error.message || error)));
    }
    async function writable() {
      while (channel && channel.readyState === 'open' && channel.bufferedAmount > HIGH_WATER) {
        await new Promise((resolve, reject) => {
          const timer = root.setTimeout(() => { reject(new Error('Sending paused because the connection is not accepting data.')); }, 30000);
          channel.addEventListener('bufferedamountlow', () => { root.clearTimeout(timer); resolve(); }, { once: true });
          if (channel.bufferedAmount <= LOW_WATER) { root.clearTimeout(timer); resolve(); }
        });
      }
      if (!channel || channel.readyState !== 'open') throw new Error('The phone connection was closed.');
    }
    sendButton.addEventListener('click', async () => {
      if (sendButton.disabled || !channel || channel.readyState !== 'open') return;
      let manifest;
      try { manifest = validateFiles(selected); }
      catch (error) { showStatus(status, error.message || 'Choose valid files.'); return; }
      sendButton.disabled = true; pickButton.disabled = true;
      try {
        const rows = manifest.files.map((r) => ({ name: r.name, type: r.type, size: r.size }));
        const response = waitReply(['accept', 'reject'], 60000);
        channel.send(JSON.stringify({ t: 'request', files: rows, total: manifest.total }));
        const approval = await response;
        if (approval.t !== 'accept') throw new Error(approval.reason || 'The editor declined the transfer.');
        let sent = 0;
        for (let index = 0; index < manifest.files.length; index++) {
          const row = manifest.files[index], file = row.file;
          channel.send(JSON.stringify({ t: 'file-start', index, name: row.name, size: row.size }));
          for (let offset = 0; offset < row.size; offset += CHUNK_BYTES) {
            await writable();
            const bytes = await file.slice(offset, Math.min(row.size, offset + CHUNK_BYTES)).arrayBuffer();
            channel.send(bytes);
            sent += bytes.byteLength;
            setProgress(progress, sent / manifest.total * 100);
          }
          const ack = waitReply(['ack', 'reject'], 120000);
          channel.send(JSON.stringify({ t: 'file-end', index }));
          const result = await ack;
          if (result.t !== 'ack') throw new Error(result.reason || 'The editor could not import ' + row.name + '.');
          showStatus(status, 'Imported ' + result.name + ' (' + (index + 1) + ' of ' + manifest.files.length + ').');
        }
        showStatus(status, 'All files were sent to Genesis.');
        toast('Phone import sent.');
      } catch (error) {
        if (waiting) waiting.reject(error);
        showStatus(status, error.message || 'The transfer stopped.');
      } finally {
        pickButton.disabled = false;
        drawFiles();
      }
    });

    try {
      ws = signalSocket(room, 'device-sender', (message) => {
        if (closed) return;
        if (message.type === 'joined') {
          showStatus(status, message.existingPeers.some((p) => p.name === 'device-host') ? 'Editor found. Connecting…' : 'Waiting for the editor…');
          const host = message.existingPeers.find((p) => p.name === 'device-host');
          if (host) ensurePeer(host.id);
        } else if (message.type === 'peer-joined' && message.name === 'device-host') ensurePeer(message.peerId);
        else if (message.type === 'answer' && pc && message.from === peerId) {
          pc.setRemoteDescription({ type: 'answer', sdp: message.sdp }).then(async () => {
            while (iceQueue.length) { try { await pc.addIceCandidate(iceQueue.shift()); } catch (_) {} }
          }).catch((error) => showStatus(status, 'Connection setup failed: ' + error.message));
        } else if (message.type === 'ice' && pc && message.from === peerId && message.candidate) {
          if (pc.remoteDescription) pc.addIceCandidate(message.candidate).catch(() => {}); else iceQueue.push(message.candidate);
        } else if (message.type === 'peer-left') showStatus(status, 'The editor disconnected.');
        else if (message.type === 'room-full') showStatus(status, 'This pairing room is full. Ask the editor for a new code.');
      }, (message) => { if (!closed) showStatus(status, message); });
    } catch (error) { showStatus(status, error.message || 'Could not connect to the editor.'); }
    return { close, room };
  }

  /* The page opened by scanning the QR code becomes the phone's send surface. */
  try {
    const params = new root.URLSearchParams(root.location.search);
    const room = params.get('deviceImport');
    if (room && /^[a-f0-9]{40}$/.test(room)) {
      params.delete('deviceImport');
      const suffix = params.toString();
      root.history.replaceState(null, '', root.location.pathname + (suffix ? '?' + suffix : '') + root.location.hash);
      root.setTimeout(() => openSender(room), 250);
    }
  } catch (_) { /* ordinary editor boot */ }

  api.openHost = openHost;
  api.openSender = openSender;
})(typeof window !== 'undefined' ? window : globalThis);
