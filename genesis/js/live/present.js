/* Genesis Live document stage (plan 3.1). The host or a co-host shows a PDF or image. The file travels through the
   room itself and each device draws it, so text stays sharp. Nothing is stored. Only sender roles written by the
   server are trusted. */
(function () {
  'use strict';
  var MAX_BYTES = 15 * 1024 * 1024, TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  var room = null, hooks = null, pdfjs = null, ui = null;
  var doc = null;   // { id, owner, mine, file, pdf, img, pages, page (presenter's), view (what I look at) }
  var want = null;  // { id, owner, page }: latest word from a presenter, possibly before the file lands
  var drawing = Promise.resolve();
  var marks = {};   // doc id -> page -> lines. Lines can arrive before the file does.

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function button(label, fn) { var b = el('button', 'live-btn', label); b.type = 'button'; b.addEventListener('click', fn); return b; }
  function send(msg, to) {
    var ids = to || hooks.admitted().map(function (p) { return p.identity; });
    if (!room || !ids.length) return;
    room.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(msg)), { reliable: true, topic: 'doc', destinationIdentities: ids }).catch(function (e) { console.warn(e); });
  }
  function sendFile(to) {
    var d = doc, ids = to || hooks.admitted().map(function (p) { return p.identity; });
    if (!d || !d.mine || !ids.length) return;
    send({ op: 'page', id: d.id, page: d.page }, ids);
    room.localParticipant.sendFile(new File([d.file], d.id, { type: d.file.type }), { topic: 'doc-file', mimeType: d.file.type, destinationIdentities: ids })
      .then(function () {   // drawings follow the file
        Object.keys(d.ink).forEach(function (n) { d.ink[n].forEach(function (pts) { send({ op: 'ink', id: d.id, page: Number(n), pts: pts }, ids); }); });
      }).catch(function (e) { console.warn(e); hooks.flash('Could not send the slides to everyone'); });
  }

  async function open(file, id, owner, mine) {
    var d = { id: id, owner: owner, mine: mine, file: file, pages: 1, page: 1, view: 1, ink: marks[id] = marks[id] || {} };
    if (file.type === 'application/pdf') {
      pdfjs = pdfjs || await import(new URL('vendor/pdfjs/pdf.min.mjs', document.baseURI).href);
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      d.pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
      d.pages = d.pdf.numPages;
    } else d.img = await createImageBitmap(file);
    return d;
  }
  function close() {
    if (doc && doc.pdf) doc.pdf.destroy();
    doc = null;
    if (ui) { ui.box.remove(); ui = null; }
    var r = document.getElementById('liveRoom'); if (r) r.classList.remove('presenting');
  }
  function show(d) {
    close(); doc = d;
    var box = el('div', 'live-doc'), stage = el('div', 'live-doc-stage'), canvas = el('canvas'), bar = el('div', 'live-doc-bar');
    var prev = button('\u2039', function () { turn(-1); }), label = el('span'), next = button('\u203a', function () { turn(1); });
    var back = button('Back to presenter', function () { d.view = d.page; paint(); }), stop = button('Stop', function () { stopPresenting(); });
    prev.setAttribute('aria-label', 'Previous slide'); next.setAttribute('aria-label', 'Next slide');
    var sheet = el('div', 'live-sheet'), NS = 'http://www.w3.org/2000/svg', ink = document.createElementNS(NS, 'svg');
    ink.setAttribute('viewBox', '0 0 1000 1000'); ink.setAttribute('preserveAspectRatio', 'none');
    var draw = button('Draw', function () { var on = sheet.classList.toggle('drawing'); draw.textContent = on ? 'Done' : 'Draw'; });
    var clear = button('Clear', function () { delete d.ink[d.page]; send({ op: 'clear', id: d.id, page: d.page }); paintInk(); });
    var line = null;
    function at(e) { var b = ink.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top].map(function (v, i) { return Math.round(1000 * Math.min(1, Math.max(0, v / (i ? b.height : b.width)))); }); }
    function flush() {
      if (!line || line.length < 4) return;
      (d.ink[d.page] = d.ink[d.page] || []).push(line); send({ op: 'ink', id: d.id, page: d.page, pts: line }); paintInk();
    }
    ink.addEventListener('pointerdown', function (e) { if (!d.mine || !sheet.classList.contains('drawing')) return; ink.setPointerCapture(e.pointerId); line = at(e); });
    ink.addEventListener('pointermove', function (e) { if (!line) return; line = line.concat(at(e)); if (line.length >= 60) { flush(); line = line.slice(-2); } });
    ink.addEventListener('pointerup', function () {   // a tap points, a drag draws
      if (line && line.length === 2) { send({ op: 'dot', id: d.id, page: d.page, pts: line }); dot(line); }
      flush(); line = null;
    });
    ink.addEventListener('pointercancel', function () { line = null; });
    sheet.append(canvas, ink); stage.appendChild(sheet); bar.append(prev, label, next, back, draw, clear, stop); box.append(stage, bar);
    draw.hidden = clear.hidden = !d.mine;
    ui = { ink: ink, box: box, stage: stage, canvas: canvas, prev: prev, next: next, label: label, back: back, stop: stop };
    var grid = document.getElementById('liveGrid'); grid.parentNode.insertBefore(box, grid);
    document.getElementById('liveRoom').classList.add('presenting');
    paint();
  }
  function shape(tag, attrs) { var n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (var k in attrs) n.setAttribute(k, attrs[k]); return n; }
  function paintInk() {
    if (!doc || !ui) return;
    ui.ink.textContent = '';
    (doc.ink[doc.view] || []).forEach(function (pts) { ui.ink.appendChild(shape('polyline', { points: pts.join(' ') })); });
  }
  function dot(p) {
    if (!ui) return;
    var c = shape('circle', { cx: p[0], cy: p[1], r: 18 }); ui.ink.appendChild(c); setTimeout(function () { c.remove(); }, 1500);
  }
  function turn(step) {
    var d = doc; if (!d) return;
    d.view = Math.min(d.pages, Math.max(1, d.view + step));
    if (d.mine) { d.page = d.view; send({ op: 'page', id: d.id, page: d.page }); }
    paint();
  }
  function paint() {
    var d = doc, u = ui; if (!d || !u) return;
    u.label.textContent = d.view + ' / ' + d.pages;
    u.prev.disabled = d.view <= 1; u.next.disabled = d.view >= d.pages;
    paintInk(); u.back.hidden = d.mine || d.view === d.page; u.stop.hidden = !d.mine;
    drawing = drawing.then(async function () {   // one draw at a time on the canvas
      if (doc !== d) return;
      var W = u.stage.clientWidth || 360, H = u.stage.clientHeight || 300, dpr = Math.min(2, window.devicePixelRatio || 1), c = u.canvas;
      var page = d.pdf ? await d.pdf.getPage(d.view) : null;
      var size = page ? page.getViewport({ scale: 1 }) : d.img;
      var fit = Math.min(W / size.width, H / size.height), scale = fit * dpr;
      c.width = Math.round(size.width * scale); c.height = Math.round(size.height * scale);
      c.style.width = Math.round(size.width * fit) + 'px'; c.style.height = Math.round(size.height * fit) + 'px';
      if (page) await page.render({ canvasContext: c.getContext('2d'), viewport: page.getViewport({ scale: scale }) }).promise;
      else c.getContext('2d').drawImage(d.img, 0, 0, c.width, c.height);
    }).catch(function (e) { console.warn(e); });
  }

  function stopPresenting() {
    if (doc && doc.mine) send({ op: 'stop', id: doc.id });
    close();
  }
  async function present(file) {
    if (!room || !hooks.isMod(room.localParticipant)) return;
    if (TYPES.indexOf(file.type) < 0) return hooks.flash('Choose a PDF or a picture');
    if (file.size > MAX_BYTES) return hooks.flash('That file is over 15 MB');
    var r = room;
    try {
      var d = await open(file, Math.random().toString(36).slice(2, 12), r.localParticipant.identity, true);
      if (r !== room) return;
      want = null; show(d); sendFile();
    } catch (e) { console.warn(e); hooks.flash('Could not open that file'); }
  }
  function pick() {
    var i = el('input'); i.type = 'file'; i.accept = TYPES.join(',');
    i.addEventListener('change', function () { if (i.files[0]) present(i.files[0]); });
    i.click();
  }

  function onData(payload, p, kind, topic) {
    if (topic !== 'doc' || !p || payload.byteLength > 1000) return;
    var m; try { m = JSON.parse(new TextDecoder().decode(payload)); } catch (e) { return; }
    if (!m) return;
    if (m.op === 'ask') { if (doc && doc.mine && hooks.admitted().some(function (x) { return x.identity === p.identity; })) sendFile([p.identity]); return; }
    if (!hooks.isMod(p) || typeof m.id !== 'string') return;
    if (m.op === 'stop') { if (want && want.id === m.id) want = null; if (doc && doc.id === m.id && doc.owner === p.identity) close(); return; }
    if (m.op === 'ink' || m.op === 'clear' || m.op === 'dot') {
      if (!want || want.id !== m.id || want.owner !== p.identity || !Number.isInteger(m.page)) return;
      var pages = marks[m.id] = marks[m.id] || {};
      if (m.op === 'clear') delete pages[m.page];
      else {
        if (!Array.isArray(m.pts) || m.pts.length > 62 || !m.pts.every(Number.isInteger)) return;
        if (m.op === 'dot') { if (doc && doc.id === m.id && m.page === doc.view) dot(m.pts); return; }
        var list = pages[m.page] = pages[m.page] || []; if (list.length < 500) list.push(m.pts);
      }
      return paintInk();
    }
    if (m.op !== 'page' || !Number.isInteger(m.page) || m.page < 1) return;
    want = { id: m.id, owner: p.identity, page: m.page };
    if (doc && doc.id === m.id && doc.owner === p.identity) {
      var following = doc.view === doc.page;
      doc.page = Math.min(doc.pages, m.page); if (following) doc.view = doc.page; paint();
    }
  }
  async function onFile(reader, from) {
    var r = room, info = reader.info, p = r && r.remoteParticipants.get(from.identity);
    if (!p || !hooks.isMod(p) || TYPES.indexOf(info.mimeType) < 0 || !(info.size <= MAX_BYTES)) return;
    try {
      hooks.flash('Receiving slides\u2026');
      var parts = await reader.readAll(), file = new File(parts, info.name, { type: info.mimeType });
      if (r !== room || !want || want.id !== info.name || file.size > MAX_BYTES) return;   // stopped or replaced meanwhile
      var d = await open(file, info.name, p.identity, false);
      if (r !== room || !want || want.id !== d.id) return;
      d.page = d.view = Math.min(d.pages, want.page);
      show(d);
    } catch (e) { console.warn(e); hooks.flash('Could not open the slides'); }
  }
  function onLeft(p) { if (doc && doc.owner === p.identity) close(); }

  function attach(r, sdk, h) {
    detach(); room = r; hooks = h;
    r.on(sdk.RoomEvent.DataReceived, onData).on(sdk.RoomEvent.ParticipantDisconnected, onLeft);
    r.unregisterByteStreamHandler('doc-file'); r.registerByteStreamHandler('doc-file', onFile);
    // Late joiners get whatever is on screen. The presenter may not have heard of us yet, so ask more than once.
    [0, 2000, 5000].forEach(function (ms) { setTimeout(function () { if (room === r && !want) send({ op: 'ask' }); }, ms); });
  }
  function detach() { close(); want = null; room = null; marks = {}; }

  window.GenesisLivePresent = { attach: attach, detach: detach, pick: pick, present: present, stop: stopPresenting, active: function () { return !!doc; }, repaint: paint };
  window.addEventListener('resize', paint);
})();
