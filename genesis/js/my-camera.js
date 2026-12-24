/* Studio extras: "My own background" (plain camera, no model), picture shape button, full screen. */
(function () {
  'use strict';
  const shell = document.getElementById('studioShell'), frame = document.getElementById('previewFrame');
  if (!shell || !frame) return;
  const $ = (id) => document.getElementById(id);
  const PICKED = 'genesis.studio.shapePicked', SHAPES = ['9:16', '4:5', '1:1', '4:3', '16:9'];
  const recordingNow = () => { const r = $('recordBtn'); return !!(r && r.classList.contains('recording')); };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
  const button = (text, label, onclick, cls) => { const b = el('button', cls, text); b.type = 'button'; b.setAttribute('aria-label', label); b.onclick = onclick; return b; };

  const css = el('style');
  css.textContent = `
.gx-tools{position:absolute;left:8px;top:8px;z-index:25;display:flex;flex-wrap:wrap;gap:6px;max-width:calc(100% - 16px)}
.gx-tools button,.mc button{min-height:40px;border:1px solid rgba(214,173,112,.55);background:rgba(10,12,18,.72);color:#fff;border-radius:99px;padding:8px 13px;font:600 13px system-ui;cursor:pointer}
.gx-tools button:disabled,.mc button:disabled{opacity:.4}
.gx-own{width:100%;max-width:320px;margin-top:10px;min-height:48px;border:1px solid #d6ad70;border-radius:16px;background:linear-gradient(135deg,rgba(214,173,112,.28),rgba(120,90,200,.22));color:inherit;font:600 15px system-ui;cursor:pointer}
.mc{position:fixed;inset:0;z-index:2147483000;background:#000;color:#fff;display:flex;flex-direction:column;height:100dvh}
.mc[hidden]{display:none}
.mc-stage{flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center}
.mc-stage canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.mc-msg{position:relative;margin:16px;text-align:center;background:rgba(0,0,0,.7);border-radius:12px;padding:8px 12px}.mc-msg:empty{display:none}
.mc-bar{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;padding:8px 10px calc(8px + env(safe-area-inset-bottom))}
.mc button[aria-pressed=true]{background:#d6ad70;color:#17120a}
.mc .mc-rec{background:#d93636;border-color:#fff;min-width:110px}
.mc a{color:#d6ad70;font:600 14px system-ui;align-self:center}
.mc.mc-clean .mc-bar{display:none}
html body.gx-full #studioShell #previewFrame#previewFrame{position:fixed!important;inset:0!important;width:100vw!important;height:100dvh!important;max-width:none!important;max-height:none!important;margin:0!important;border:0!important;border-radius:0!important;aspect-ratio:auto!important;z-index:2147482000!important;background:#000!important;transform:none!important}
html body.gx-full #studioShell #previewFrame canvas{object-fit:contain!important}
html body.gx-full #studioShell *:has(#previewFrame){transform:none!important;filter:none!important;backdrop-filter:none!important;contain:none!important;z-index:auto!important;overflow:visible!important}`;
  document.head.append(css);

  /* ---------- full screen studio ---------- */
  const fsOn = () => document.fullscreenElement || document.webkitFullscreenElement;
  function enterFs(node) { const f = node.requestFullscreen || node.webkitRequestFullscreen; if (f) { try { const p = f.call(node); if (p) p.catch(() => {}); } catch (e) { /* phone without the API: the CSS view still fills the page */ } } }
  function leaveFs() { const f = document.exitFullscreen || document.webkitExitFullscreen; if (fsOn() && f) { try { const p = f.call(document); if (p) p.catch(() => {}); } catch (e) { /* already out */ } } }
  let shapeBefore = '';
  /* A wide screen gets a wide picture in full screen, so it really fills the screen; the old shape returns afterwards. */
  function wide(on) {
    if (!window.VS || !window.VS.applyConfigSnapshot || recordingNow()) return;
    const next = on ? (window.innerWidth > window.innerHeight ? '16:9' : '') : shapeBefore;
    if (!next) return;
    shapeBefore = on ? (shell.dataset.shape || '9:16') : '';
    window.VS.applyConfigSnapshot({ aspect: next }); shell.dataset.shape = next;
  }
  function setFull(on) {
    wide(on);
    document.body.classList.toggle('gx-full', on);
    full.textContent = on ? 'Exit full screen' : 'Full screen';
    recFull.hidden = !on;
    if (on) enterFs(document.documentElement); else leaveFs();
  }
  const onFsChange = () => { if (!fsOn() && document.body.classList.contains('gx-full')) setFull(false); };
  document.addEventListener('fullscreenchange', onFsChange);
  document.addEventListener('webkitfullscreenchange', onFsChange);

  const tools = el('div', 'gx-tools');
  const shapeBtn = button('Shape', 'Change picture shape', () => {
    if (recordingNow() || !window.VS || !window.VS.applyConfigSnapshot) return;
    const next = SHAPES[(SHAPES.indexOf(shell.dataset.shape || '9:16') + 1) % SHAPES.length];
    try { localStorage.setItem(PICKED, '1'); } catch (e) { /* private window */ }
    window.VS.applyConfigSnapshot({ aspect: next });
    shell.dataset.shape = next; sync();
  });
  const full = button('Full screen', 'Show the picture full screen', () => setFull(!document.body.classList.contains('gx-full')));
  const recFull = button('Record', 'Start or stop recording', () => { const r = $('recordBtn'); if (r && !r.disabled) r.click(); });
  recFull.hidden = true;
  tools.append(button('My background', 'Use my own background', () => open()), shapeBtn, full, recFull);
  frame.append(tools);
  const sync = () => {
    shapeBtn.textContent = 'Shape ' + (shell.dataset.shape || '9:16');
    shapeBtn.disabled = recordingNow();
    recFull.textContent = recordingNow() ? 'Stop' : 'Record';
    recFull.disabled = !$('recordBtn') || $('recordBtn').disabled;
  };
  setInterval(sync, 500); sync();

  const start = $('startBtn');
  if (start) start.after(button('Use my own background', 'Use my own background, plain camera', () => open(), 'gx-own'));

  /* ---------- plain camera ---------- */
  let box, canvas, msg, bar, video, stream = null, raf = 0, rec = null, shape = 'full', facing = 'user', mirror = true, micOn = true, zoom = 1, ticket = 0, link = null, recBtn, shapeBtns = [], flipBtn;

  function build() {
    box = el('div', 'mc'); box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'My own background');
    const stage = el('div', 'mc-stage'); canvas = el('canvas'); msg = el('p', 'mc-msg'); msg.setAttribute('role', 'status'); stage.append(canvas, msg);
    canvas.onclick = () => box.classList.toggle('mc-clean');
    video = el('video'); video.muted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
    bar = el('div');
    const shapes = el('div', 'mc-bar'), main = el('div', 'mc-bar');
    shapeBtns = ['full'].concat(SHAPES).map((s) => { const b = button(s === 'full' ? 'Fill' : s, 'Shape ' + s, () => { if (rec) return; shape = s; paint(); }); b.dataset.s = s; return b; });
    shapes.append(...shapeBtns);
    const zoomIn = el('input'); zoomIn.type = 'range'; zoomIn.min = 1; zoomIn.max = 3; zoomIn.step = 0.05; zoomIn.value = 1; zoomIn.setAttribute('aria-label', 'Zoom'); zoomIn.oninput = () => { zoom = +zoomIn.value; };
    recBtn = button('Record', 'Start or stop recording', toggleRecord, 'mc-rec');
    const mic = button('Mic on', 'Microphone on or off', () => { micOn = !micOn; if (stream) stream.getAudioTracks().forEach((t) => { t.enabled = micOn; }); mic.textContent = micOn ? 'Mic on' : 'Mic off'; });
    flipBtn = button('Flip', 'Switch front or back camera', () => { if (rec) return; facing = facing === 'user' ? 'environment' : 'user'; mirror = facing === 'user'; camera(); });
    main.append(button('Close', 'Back to the studio', close), flipBtn, recBtn, button('Photo', 'Take a photo', photo), mic,
      button('Mirror', 'Mirror my preview', () => { mirror = !mirror; paint(); }),
      button('Full screen', 'Full screen', () => { if (fsOn()) leaveFs(); else enterFs(box); }), zoomIn);
    bar.className = 'mc-bar'; bar.style.cssText = 'flex-direction:column;align-items:center;padding:0';
    bar.append(shapes, main);
    box.append(stage, bar); box.append(video); video.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none';
    box.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    document.body.append(box);
  }
  function paint() {
    canvas.style.transform = mirror ? 'scaleX(-1)' : '';
    shapeBtns.forEach((b) => { b.setAttribute('aria-pressed', b.dataset.s === shape); b.disabled = !!rec; });
    flipBtn.disabled = !!rec;
  }
  function draw() {
    raf = requestAnimationFrame(draw);
    const vw = video.videoWidth, vh = video.videoHeight;
    if (!vw) return;
    let ratio = canvas.width / canvas.height;
    if (!rec) {
      const r = canvas.getBoundingClientRect(), [a, b] = shape.split(':').map(Number);
      ratio = shape === 'full' ? (r.width && r.height ? r.width / r.height : vw / vh) : a / b;
    }
    const cw = Math.min(vw, vh * ratio), ch = cw / ratio;
    if (!rec) { const w = Math.round(cw / 2) * 2, h = Math.round(ch / 2) * 2; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } }
    const sw = cw / zoom, sh = ch / zoom;
    canvas.getContext('2d').drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, canvas.width, canvas.height);
  }
  function stopStream() { if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; video.srcObject = null; }
  async function camera() {
    const mine = ++ticket; stopStream(); paint(); msg.textContent = 'Opening your camera…';
    const want = { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } };
    let got = null;
    try {
      if (!navigator.mediaDevices) throw new Error('nomedia');
      try { got = await navigator.mediaDevices.getUserMedia({ video: want, audio: true }); }
      catch (e) { got = await navigator.mediaDevices.getUserMedia({ video: want, audio: false }); }
    } catch (e) { if (mine === ticket) msg.textContent = 'The camera could not open. Allow camera access in your browser, close other apps using it, then press Flip to try again.'; return; }
    if (mine !== ticket || box.hidden) { got.getTracks().forEach((t) => t.stop()); return; }
    stream = got; stream.getAudioTracks().forEach((t) => { t.enabled = micOn; });
    video.srcObject = stream; video.play().catch(() => {});
    msg.textContent = stream.getAudioTracks().length ? '' : 'No microphone: recordings will have no sound.';
  }
  function offer(blob, name) {
    if (link) { URL.revokeObjectURL(link.href); link.remove(); }
    link = el('a', '', 'Download ' + (blob.type.indexOf('image') === 0 ? 'photo' : 'video'));
    link.href = URL.createObjectURL(blob); link.download = name; bar.lastElementChild.append(link);
  }
  function photo() { if (video.videoWidth) canvas.toBlob((b) => { if (b) offer(b, 'genesis-photo.jpg'); }, 'image/jpeg', 0.95); }
  function toggleRecord() {
    if (rec) { rec.stop(); return; }
    if (!stream || !video.videoWidth) return;
    if (!window.MediaRecorder || !canvas.captureStream) { msg.textContent = 'This browser cannot record. You can still use the camera and take photos.'; return; }
    const out = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...stream.getAudioTracks()]);
    const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
    const chunks = [], aspect = shape === 'full' ? undefined : shape;
    try { rec = new MediaRecorder(out, type ? { mimeType: type, videoBitsPerSecond: 8e6 } : undefined); } catch (e) { msg.textContent = 'Recording could not start.'; return; }
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = async () => {
      const mime = rec.mimeType || type || 'video/webm'; rec = null; recBtn.textContent = 'Record'; paint();
      out.getVideoTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: mime });
      if (!blob.size) { msg.textContent = 'Nothing was recorded. Try again.'; return; }
      offer(blob, 'genesis-video.' + (mime.indexOf('mp4') >= 0 ? 'mp4' : 'webm'));
      try { await window.VS.storage.saveRecording(blob, { createdAt: new Date().toLocaleString(), environment: 'none', title: 'My own background', aspect }); msg.textContent = 'Saved to your takes.'; }
      catch (e) { msg.textContent = 'Not saved in the app. Use the download link to keep it.'; }
    };
    rec.start(1000); recBtn.textContent = 'Stop'; msg.textContent = ''; paint();
  }
  function open() {
    if (recordingNow()) { window.alert('Stop the studio recording first.'); return; }
    if (document.body.classList.contains('gx-full')) setFull(false);
    const stop = $('stopBtn'); if (stop && !stop.disabled) stop.click();
    if (!box) build();
    box.hidden = false; box.classList.remove('mc-clean'); box.tabIndex = -1; box.focus();
    if (!raf) draw();
    camera();
  }
  function close() {
    ticket++; if (rec) rec.stop();
    cancelAnimationFrame(raf); raf = 0; stopStream(); box.hidden = true; leaveFs();
  }
  window.addEventListener('pagehide', () => { if (box && !box.hidden) close(); });
  if (new URLSearchParams(location.search).get('mode') === 'camera') open();
})();
