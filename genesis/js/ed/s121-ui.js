/* Step 1.21 (beat-CapCut items), the page part: command palette and remappable shortcuts (B12), safe areas (B16),
   battery and heat saver (B32), download consent with sizes (B30), "Your content" page (B02), filler and retake picking (B10),
   offline start (B01). Uses EdUI's public surface; pure logic is in s121-logic.js. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.Ed121; if (!U || !L) return;
  const S = U.S, M = U.M, h = U.h, $ = U.$, doc = root.document;
  const read = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* private mode: the choice lasts until reload */ } };
  const inStudio = () => !!S.p && !$('#studio').hidden;

  /* ---------- B01: the editor registers the offline cache itself; before this only some other Genesis pages did ---------- */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => { /* works online without it */ });

  /* ---------- B12: commands ---------- */
  const KEY_STORE = 'genesis.keys';
  const overrides = () => read(KEY_STORE, {});
  const map = () => L.keymap(overrides());
  const click = (sel) => () => { const b = $(sel); if (b) b.click(); };

  /* Every command there is right now. Ids are stable, so a shortcut can be given to any of them. */
  function commands() {
    const K = U.kit, out = [], seen = new Set();
    const add = (id, label, run, keywords, can) => { if (seen.has(id)) return; seen.add(id); out.push({ id, label, run, keywords: keywords || '', can }); };
    add('play', 'Play or pause', K.togglePlay, 'start stop');
    add('split', 'Split the selected clip at the playhead', K.splitSelected, 'cut');
    add('del', 'Delete the selected clip', K.deleteSelected, 'remove');
    add('undo', 'Undo', K.undo); add('redo', 'Redo', K.redo);
    add('copy', 'Copy clips', K.copyClip, '', () => !!(U.selClip() || (S.multi && S.multi.length)));
    add('paste', 'Paste clips', K.pasteClip, '', () => !!S.clip);
    add('export', 'Export video', click('#btnExport'), 'save mp4 render download');
    add('marker', 'Add or remove a marker', K.addMarker);
    add('fit', 'Fit the whole project in the timeline', K.zoomFit, 'zoom');
    add('zoomin', 'Zoom the timeline in', () => K.zoomBy(1.35)); add('zoomout', 'Zoom the timeline out', () => K.zoomBy(1 / 1.35));
    const P = root.EdProTools;
    add('back1', 'Play backwards (again for faster)', () => (P ? P.shuttle('j') : K.step(-1)), 'rewind shuttle'); add('pause', 'Pause', () => (P ? P.shuttle('k') : K.pause()), 'shuttle'); add('playf', 'Play forwards (again for faster)', () => (P ? P.shuttle('l') : K.play()), 'shuttle');
    if (P) { const Q = P.cmd;
      add('splitall', ...Q.splitall); add('cut', ...Q.cut); add('ripple', ...Q.ripple); add('disable', ...Q.disable); add('group', ...Q.group); add('ungroup', ...Q.ungroup); add('link', ...Q.link); add('unlink', ...Q.unlink); add('magnet', ...Q.magnet); add('rangein', ...Q.rangein); add('rangeout', ...Q.rangeout); add('rangeclear', ...Q.rangeclear); add('prevcut', ...Q.prevcut); add('nextcut', ...Q.nextcut);
    }
    if (root.EdEditUI) { const X = root.EdEditUI.cmd; add('blade', ...X.blade); add('loop', ...X.loop); add('history', ...X.history); Object.keys(X).forEach((id) => { if (id !== 'blade' && id !== 'loop' && id !== 'history') add(id, ...X[id]); }); }
    add('prevframe', 'Previous frame', () => K.step(-1 / 30)); add('nextframe', 'Next frame', () => K.step(1 / 30));
    add('palette', 'Search commands', openPalette); add('help', 'Help', click('#btnHelp'), 'shortcuts tour');
    add('keys', 'Change keyboard shortcuts', openKeys, 'remap bindings');
    add('safe', 'Safe areas for TikTok, Reels, Shorts, YouTube', openSafe, 'guides captions covered text');
    add('saver', 'Battery and heat saver', openSaver, 'performance slow phone');
    add('content', 'Your content and privacy', openContent, 'terms rights upload');
    add('media', 'Add media', () => U.openTool('media'), 'import video photo music');
    add('rename', 'Rename project', click('#pname'));
    add('history', 'Version history and templates', click('#btnHist'));
    add('full', 'Full screen', click('#btnFull')); add('snap', 'Snapping on or off', click('#btnSnap'), 'magnet');
    add('addhome', 'Close project', click('#btnClose'), 'home back exit');
    const acts = K.actions();
    if (acts) acts.forEach((a) => add(a[0], a[1], a[3] || (() => U.openTool(a[0])), 'clip'));
    K.ROOT.forEach((r) => add('tool:' + r[0], 'Open ' + r[1], () => { if (r[0] === 'overlay') U.openTool('media', { overlay: true }); else U.openTool(r[0]); }, 'panel'));
    if ($('#btnRoom') && !$('#btnRoom').hidden) add('room', 'Change the room behind you', click('#btnRoom'), 'background swap');
    /* B12: tools other modules add to the toolbar are commands too. Found again by name when run, because the bar is redrawn. */
    const nameOf = (b) => { const sp = b.querySelectorAll('span'); return sp.length ? sp[sp.length - 1].textContent.trim() : ''; };
    const have = out.map((c) => c.label.toLowerCase());
    document.querySelectorAll('#tools .tool:not(.ew-more-trigger)').forEach((b) => {
      const label = nameOf(b), l = label.toLowerCase();
      if (!l || l === 'back' || have.some((n) => n === l || n === 'open ' + l || n.startsWith(l + ' '))) return;
      add('bar:' + l, label, () => { const x = Array.from(document.querySelectorAll('#tools .tool')).find((y) => nameOf(y) === label); if (x) x.click(); }, 'toolbar');
    });
    return out;
  }

  /* Returns true when the key was one of ours. ui.js has already ruled out typing fields and open dialogs. */
  function onKey(e) {
    const id = L.commandFor(map(), L.comboOf(e)); if (!id) return false;
    const c = commands().find((x) => x.id === id); if (!c || (c.can && !c.can())) return false;
    e.preventDefault(); c.run(); return true;
  }
  const keyText = (id, m) => ((m || map())[id] || []).map(L.label).join(', ');

  function openPalette() {
    if (!inStudio() || $('.modal')) return;
    const list = commands().filter((c) => c.id !== 'palette' && (!c.can || c.can())), m2 = map(); let found = list, sel = 0, m = null;
    const input = h('input', { class: 'txt', type: 'search', placeholder: 'Describe what you want to do', 'aria-label': 'Search commands', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'palList' });
    const box = h('div', { class: 'pal-list', id: 'palList', role: 'listbox', 'aria-label': 'Commands' });
    const run = (c) => { m.close(); c.run(); };
    /* under the commands: stickers and sounds that match the same words */
    const stick = h('div', { class: 'grid em' }), sounds = h('div', { class: 'pal-sounds' }); let timer = 0, asked = null;
    function extras(q) {
      const emo = (root.EdCaptionLogic && root.EdCaptionLogic.EMO) || [];
      const list = q ? emo.filter((x) => x[0].split(' ').some((k) => k.startsWith(q))).map((x) => x[1]) : root.EdModel.STICKERS.slice(0, 8);
      stick.innerHTML = ''; list.slice(0, 8).forEach((ch) => stick.append(h('button', { class: 'tile e', onclick: () => { m.close(); U.edit(() => { const c = root.EdModel.stickerClip(U.S.eng.t, ch); root.EdModel.addClip(U.S.p, c); U.S.sel = c.id; }); } }, ch)));
      if (!list.length) stick.append(h('p', { class: 'mut' }, 'No sticker matches.'));
      if (q === asked) return; asked = q; clearTimeout(timer);
      sounds.innerHTML = ''; sounds.append(h('p', { class: 'mut' }, 'Searching'));
      timer = setTimeout(async () => {
        try {
          const items = root.EdMusicLogic ? await root.EdMusicLogic.searchTracks(q, '', 0) : [];
          if (q !== asked) return; sounds.innerHTML = '';
          items.slice(0, 4).forEach((t) => sounds.append(h('button', { class: 'pal-item', onclick: () => { m.close(); U.openTool('audio'); setTimeout(() => { const i = document.querySelector('#sheet input[type=search]'); if (i) { i.value = t.title; i.dispatchEvent(new Event('input', { bubbles: true })); } }, 200); } }, h('span', null, t.title), h('kbd', null, t.artist))));
          if (!items.length) sounds.append(h('p', { class: 'mut' }, 'No music found.'));
        } catch (_) { if (q === asked) { sounds.innerHTML = ''; sounds.append(h('p', { class: 'mut' }, 'Music needs a connection.')); } }
      }, 400);
    }
    const draw = () => {
      box.innerHTML = '';
      found.forEach((c, i) => box.append(h('button', { class: 'pal-item' + (i === sel ? ' on' : ''), role: 'option', id: 'pal' + i, 'aria-selected': String(i === sel), 'data-cmd': c.id, onclick: () => run(c) }, h('span', null, c.label), h('kbd', null, keyText(c.id, m2)))));
      if (!found.length) box.append(h('p', { class: 'mut' }, 'No command matches. Try another word, or select a clip for clip commands.'));
      input.setAttribute('aria-activedescendant', found.length ? 'pal' + sel : '');
      extras(input.value.trim().toLowerCase());
      const on = box.children[sel]; if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest' });
    };
    input.addEventListener('input', () => { found = L.filterCommands(list, input.value); sel = 0; draw(); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (found.length) { sel = (sel + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length; draw(); } }
      else if (e.key === 'Enter') { e.preventDefault(); if (found[sel]) run(found[sel]); }
    });
    m = U.modal([input, box, h('h4', null, 'Sounds'), sounds, h('h4', null, 'Stickers'), stick]); m.card.classList.add('palcard'); draw(); setTimeout(() => input.focus(), 40);
  }

  function openKeys() {
    if ($('.modal')) return;
    let waiting = null, m = null; const body = h('div', { class: 'keys-list' }), note = h('p', { class: 'mut', 'aria-live': 'polite' }, 'Choose Change, then press the new keys. Esc cancels.');
    const names = () => { const o = {}; commands().forEach((c) => { o[c.id] = c.label; }); return o; };
    const draw = () => {
      const m2 = map(), all = commands(); body.innerHTML = '';
      all.forEach((c) => body.append(h('div', { class: 'keys-row' }, h('span', null, c.label), h('kbd', null, waiting === c.id ? 'Press keys…' : keyText(c.id, m2) || 'None'),
        h('button', { class: 'chip', 'data-key': c.id, 'aria-label': 'Change shortcut for ' + c.label, onclick: () => { waiting = c.id; draw(); } }, 'Change'),
        h('button', { class: 'chip', 'aria-label': 'Remove shortcut for ' + c.label, disabled: !(m2[c.id] || []).length, onclick: () => { write(KEY_STORE, L.assign(overrides(), c.id, '').overrides); draw(); } }, 'Clear'))));
    };
    const grab = (e) => {
      if (!waiting) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); waiting = null; draw(); return; }
      const combo = L.comboOf(e); if (!combo || e.key === 'Tab') return;
      e.preventDefault(); e.stopImmediatePropagation();
      const r = L.assign(overrides(), waiting, combo); write(KEY_STORE, r.overrides);
      note.textContent = L.label(combo) + ' now does: ' + names()[waiting] + (r.taken ? '. It no longer does: ' + (names()[r.taken] || r.taken) + '.' : '.');
      waiting = null; draw();
    };
    root.addEventListener('keydown', grab, true);
    m = U.modal([h('h3', null, 'Keyboard shortcuts'), note, body, h('div', { class: 'mbtns' },
      h('button', { class: 'btn', 'data-act': 'keys-reset', onclick: () => { write(KEY_STORE, {}); note.textContent = 'Shortcuts are back to the defaults.'; draw(); } }, 'Reset all'),
      h('button', { class: 'btn key', onclick: () => m.close() }, 'Done'))], { onClose: () => root.removeEventListener('keydown', grab, true) });
    draw();
  }

  /* ---------- B16: safe areas. An overlay on the page, never part of the picture, so it cannot be exported. ---------- */
  const SAFE_STORE = 'genesis.safe';
  let guides = null, warn = null, measure = null;
  const current = () => L.platform(read(SAFE_STORE, ''));
  function drawGuides() {
    const wrap = $('#cvWrap'), p = current(); if (!wrap) return;
    if (!guides) {
      guides = h('div', { class: 'safe-guides', 'aria-hidden': 'true' }); wrap.append(guides);
      warn = h('button', { class: 'safe-warn', 'data-act': 'safe-warn', hidden: true, onclick: openSafe }, 'Text may be covered'); $('#stage').append(warn);
    }
    const on = !!p && inStudio() && p.ratio === S.p.ratio;
    guides.hidden = !on; warn.hidden = true; if (!on) return;
    if (guides.dataset.p !== p.id) { guides.dataset.p = p.id; guides.innerHTML = ''; p.zones.forEach(([x, y, w, ht, name]) => guides.append(h('div', { class: 'safe-zone', style: 'left:' + x * 100 + '%;top:' + y * 100 + '%;width:' + w * 100 + '%;height:' + ht * 100 + '%' }, h('span', null, name)))); }
    const hits = [];
    Object.keys(S.eng.boxes || {}).forEach((id) => { const f = M.findClip(S.p, id); if (f && f.c.type === 'text' && L.covered(S.eng.boxes[id], p, S.eng.w, S.eng.h).length) hits.push(f.c); });
    if (hits.length) { warn.hidden = false; warn.textContent = 'Text is under ' + p.name + ' buttons'; }
  }
  /* Every text and caption on the timeline, measured at its middle, without touching the preview. */
  function scan(p) {
    if (!p || !S.p || p.ratio !== S.p.ratio) return [];
    measure = measure || doc.createElement('canvas'); measure.width = S.eng.w; measure.height = S.eng.h;
    const stand = Object.create(S.eng); stand.x = measure.getContext('2d'); stand.cv = measure; stand.boxes = {};
    const found = [];
    S.p.tracks.forEach((t) => { if (t.hidden) return; t.clips.forEach((c) => {
      if (c.type !== 'text') return; const at = c.start + c.dur / 2; stand.boxes = {}; stand._text(c, at);
      const where = L.covered(stand.boxes[c.id], p, stand.w, stand.h); if (where.length) found.push({ clip: c, at, where });
    }); });
    return found;
  }
  function openSafe() {
    if (!inStudio() || $('.modal')) return; let m = null; const out = h('div', { class: 'safe-list', 'aria-live': 'polite' }), chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Platform' });
    const draw = () => {
      const cur = read(SAFE_STORE, ''); chips.innerHTML = ''; out.innerHTML = '';
      [{ id: '', name: 'Off' }].concat(L.PLATFORMS).forEach((p) => chips.append(h('button', { class: 'chip' + (cur === p.id ? ' on' : ''), 'aria-pressed': String(cur === p.id), 'data-safe': p.id || 'off', disabled: p.ratio && p.ratio !== S.p.ratio, onclick: () => { write(SAFE_STORE, p.id); draw(); drawGuides(); } }, p.name)));
      const p = current(); if (!p) return;
      if (p.ratio !== S.p.ratio) { out.append(h('p', { class: 'mut' }, p.name + ' guides are for ' + p.ratio + ' projects.')); return; }
      const bad = scan(p); if (!bad.length) { out.append(h('p', null, 'No text or captions are covered.')); return; }
      out.append(h('p', null, bad.length + ' text item' + (bad.length === 1 ? ' is' : 's are') + ' partly covered. Tap one to go there.'));
      bad.forEach((b) => out.append(h('button', { class: 'chip', 'data-act': 'safe-go', onclick: () => { m.close(); U.seekTo(b.at); U.selectClip(b.clip.id); } }, '"' + String(b.clip.text.str).slice(0, 28) + '" · ' + b.where.join(', '))));
    };
    m = U.modal([h('h3', null, 'Safe areas'), h('p', { class: 'mut' }, 'Shaded parts are where each app puts its own buttons. These are close estimates; check one post on your phone. Guides never appear in the exported video.'), chips, out, h('div', { class: 'mbtns' }, h('button', { class: 'btn key', onclick: () => m.close() }, 'Done'))]);
    draw();
  }

  /* ---------- B32: saver. Changes the preview only: export sets its own size and frame rate. ---------- */
  const SAVER_STORE = 'genesis.saver';
  const state = { level: null, charging: true, slow: false }, gaps = [];
  let saving = false, lastTick = 0;
  const mode = () => read(SAVER_STORE, 'auto');
  function applySaver() {
    if (!S.eng) return;
    const on = L.saverActive(mode(), state), pqScale = { half: 0.5, quarter: 0.25 }[read('genesis.previewq', 'full')] || 1; /* F146 preview quality */
    const want = Math.max(160, Math.round((on ? L.SAVER_LONG : L.FULL_LONG) * pqScale));
    S.eng.maxFps = on ? L.SAVER_FPS : 0;
    if (on !== saving && S.p && !S.eng.exact) { saving = on; S.eng.setSize(want); S.eng.refresh(); if (mode() === 'auto' && on) U.toast('Preview quality lowered to save battery. Export is not affected'); }
    else if (S.p && !S.eng.exact && S.eng.long !== want) { S.eng.setSize(want); S.eng.refresh(); }
    const n = $('#saverTag'); if (n) n.hidden = !on;
  }
  let hooked = null;
  /* The engine only exists once a project has been opened, so it is hooked then (once). */
  function hookEngine() {
    if (!S.eng || hooked === S.eng) return; hooked = S.eng;
    const drew = S.eng.onDrew; S.eng.onDrew = function () { if (drew) drew.apply(this, arguments); if (!this.playing) drawGuides(); };
    const prev = S.eng.onTick;
    S.eng.onTick = function (t, done) {
      const now = performance.now();
      if (!done && lastTick && !doc.hidden && !saving) { gaps.push(now - lastTick); if (gaps.length > 60) gaps.shift(); if (!state.slow && L.isSlow(gaps)) { state.slow = true; setTimeout(applySaver, 0); } }
      lastTick = done ? 0 : now; if (prev) prev.apply(this, arguments);
    };
  }
  if (navigator.getBattery) navigator.getBattery().then((b) => {
    const sync = () => { state.level = b.level; state.charging = b.charging; applySaver(); };
    b.addEventListener('levelchange', sync); b.addEventListener('chargingchange', sync); sync();
  }).catch(() => {});
  /* A still frame or a thumbnail taken from the preview must not be small just because the saver is on. */
  async function atFullSize(fn) {
    const was = S.eng.long; if (was >= L.FULL_LONG) return fn();
    S.eng.setSize(L.FULL_LONG); try { await S.eng.renderAt(S.eng.t); return await fn(); } finally { S.eng.setSize(was); S.eng.refresh(); }
  }
  function openSaver() {
    if ($('.modal')) return; let m = null; const chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Saver' });
    const draw = () => { chips.innerHTML = ''; [['auto', 'Automatic'], ['on', 'Always on'], ['off', 'Off']].forEach(([id, name]) => chips.append(h('button', { class: 'chip' + (mode() === id ? ' on' : ''), 'aria-pressed': String(mode() === id), 'data-saver': id, onclick: () => { write(SAVER_STORE, id); state.slow = false; gaps.length = 0; applySaver(); draw(); } }, name))); };
    m = U.modal([h('h3', null, 'Battery and heat saver'), h('p', { class: 'mut' }, 'Shows a smaller, slower preview so the phone works less. Your exported video is always full quality. Automatic turns it on when the battery is at 20% or less, or when playback cannot keep up.'), chips, h('div', { class: 'mbtns' }, h('button', { class: 'btn key', onclick: () => m.close() }, 'Done'))]);
    const pqChips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Preview quality' });
    const drawPq = () => { pqChips.innerHTML = ''; [['full', 'Full'], ['half', 'Half'], ['quarter', 'Quarter']].forEach(([id, name]) => pqChips.append(h('button', { class: 'chip' + (read('genesis.previewq', 'full') === id ? ' on' : ''), 'data-pq': id, 'aria-pressed': String(read('genesis.previewq', 'full') === id), onclick: () => { write('genesis.previewq', id); drawPq(); applySaver(); } }, name))); };
    drawPq(); chips.after(pqChips); /* F146: manual preview quality, export unaffected */
    draw();
  }

  /* ---------- B30: nothing downloads without saying how big it is ---------- */
  const OK_STORE = 'genesis.models.ok';
  async function allow(id) {
    const info = L.MODELS[id]; if (!info) return true;
    const D = root.GenesisDownloads; let mb = info.mb;
    if (D && D.ids().includes(id)) { if (await D.has(id)) return true; mb = Math.round((await D.left(id, true)) / 1e6) || info.mb; }   // already here: nothing to ask
    const had = read(OK_STORE, {}); if (had[id]) return true;
    const saveData = !!(navigator.connection && navigator.connection.saveData);
    const ok = await U.confirmBox('Download about ' + mb + ' MB?', info.name + '. It downloads once, then works on this device without using data again.' + (saveData ? ' Your phone has data saver on.' : ''), 'Download');
    if (ok) { had[id] = true; write(OK_STORE, had); }
    return !!ok;
  }
  const declined = () => Object.assign(new Error('Download not started. Nothing was fetched.'), { cancelled: true });
  if (root.EdCaptions) {
    const run = root.EdCaptions.captionClip;
    root.EdCaptions.captionClip = async function (clip, blob, o) { if (!root.EdCaptions.hasOwnTranscriber() && !(await allow('captions-' + ((o && o.model) || 'tiny')))) throw declined(); return run.apply(this, arguments); };
  }
  if (root.EdCutout) {
    const run = root.EdCutout.run;
    root.EdCutout.run = async function (o) { if (!(o && o.provider) && !(await allow('cutout-preview'))) throw declined(); return run.apply(this, arguments); };
  }
  if (root.EdExport) {
    const open = root.EdExport.openCutouts;
    root.EdExport.openCutouts = async function (eng) {
      const gpuCut = (c) => { const r = root.EdCutout && root.EdCutout.get(c.assetId); return !!(r && r.gpu && c.type === 'video'); };   /* cut out on the GPU service: no on-device model to download */
      const needs = eng.p.tracks.some((t) => !t.hidden && t.clips.some((c) => c.cutout && c.cutout.on && !gpuCut(c)));
      if (needs && !(await allow('cutout-export'))) throw declined(); return open.apply(this, arguments);
    };
  }

  /* ---------- B02: what happens to your content, in plain words ---------- */
  const PROMISES = [
    ['Your work is yours', 'We claim no ownership of your videos, photos, sound or text, and no licence to use them.'],
    ['Editing happens on your device', 'Importing, editing and exporting do not upload your files.'],
    ['No training on your content', 'We do not use your files to train AI models.'],
    ['Captions and cutout', 'They run on your device. The models are downloaded to you; your sound and picture are not sent out. The one exception is Studio quality cutout, which sends the clip to the GPU service only when you tap it and confirm.'],
    ['When something does leave', 'Only when you choose it: sharing a video to another app, or saving to your library while signed in to a Genesis account, which stores a copy online.'],
    ['Deleting', 'Projects live in this browser. Deleting a project here, or clearing site data, removes it. Keep a project file if you want a copy.']
  ];
  function openContent() {
    if ($('.modal')) return; let m = null;
    m = U.modal([h('h3', null, 'Your content'), h('div', { class: 'promises' }, PROMISES.map(([t, b]) => h('section', null, h('h4', null, t), h('p', null, b)))),
      h('p', { class: 'mut' }, 'Draft wording, not yet checked by a lawyer.'), h('div', { class: 'mbtns' }, h('a', { class: 'btn', href: 'terms.html' }, 'Full terms'), h('button', { class: 'btn key', onclick: () => m.close() }, 'Done'))]);
  }

  /* ---------- B10: pick fillers and retakes inside "Edit by words"; the person reviews, then cuts ---------- */
  function helpWords(card) {
    const list = card.querySelector('.words'), cut = card.querySelector('[data-act=cut-words]'); if (!list || !cut || card.querySelector('.words-pick')) return;
    const words = Array.from(list.querySelectorAll('.word')).map((b) => ({ i: +b.dataset.i, el: b }));
    const c = S.p.tracks.flatMap((t) => t.clips).filter((x) => x.assetId && root.EdTranscript.forClip(S.p, x).length);
    const clip = c.find((x) => { const w = root.EdTranscript.forClip(S.p, x); return w.length === words.length && w.every((y, k) => y.i === words[k].i); }); if (!clip) return;
    const heard = root.EdTranscript.forClip(S.p, clip), note = h('p', { class: 'mut small', 'aria-live': 'polite' }, 'Picked words are only marked. Check them, then cut.');
    const pick = (ids, what) => { let n = 0; words.forEach((w) => { if (ids.has(w.i) && w.el.getAttribute('aria-pressed') !== 'true') { w.el.click(); n++; } }); note.textContent = n ? n + ' word' + (n === 1 ? '' : 's') + ' picked as ' + what + '. Check them, then cut.' : 'No ' + what + ' found. The speech model sometimes leaves fillers out of the text.'; };
    list.before(h('div', { class: 'chips words-pick' }, h('button', { class: 'chip', 'data-act': 'pick-fillers', onclick: () => pick(L.findFillers(heard), 'filler words') }, 'Pick filler words'),
      h('button', { class: 'chip', 'data-act': 'pick-retakes', onclick: () => pick(L.findRetakes(heard), 'retakes') }, 'Pick retakes')), note);
  }
  new MutationObserver((recs) => recs.forEach((r) => r.addedNodes.forEach((n) => { if (n.classList && n.classList.contains('modal')) helpWords(n); }))).observe(doc.body, { childList: true });

  /* ---------- page ---------- */
  const style = doc.createElement('style');
  style.textContent = '.safe-guides{position:absolute;inset:0;pointer-events:none;z-index:3}.safe-zone{position:absolute;background:rgba(214,173,112,.18);border:1px dashed rgba(214,173,112,.8);box-sizing:border-box;overflow:hidden}'
    + '.safe-zone span{font-size:.625rem;color:#fff;background:rgba(0,0,0,.6);padding:0 4px}.safe-warn{position:absolute;left:8px;top:8px;z-index:4;min-height:44px;padding:0 12px;border-radius:10px;border:1px solid #D6AD70;background:#1b1712;color:#fff;font:inherit;font-size:.8125rem}'
    + '.pal-list,.keys-list,.safe-list,.promises{max-height:50vh;overflow:auto;display:flex;flex-direction:column;gap:4px;margin-top:8px}.pal-item{display:flex;justify-content:space-between;gap:12px;align-items:center;min-height:44px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;text-align:left;flex:none}'
    + '.pal-item.on,.pal-item:hover{background:rgba(214,173,112,.18)}.pal-item kbd,.keys-row kbd{font:inherit;font-size:.75rem;opacity:.75}.keys-row{display:grid;grid-template-columns:minmax(0,1fr) auto auto auto;gap:8px;align-items:center;min-height:44px}.promises h4{margin:8px 0 2px}.promises p{margin:0}'
    + '#saverTag{font-size:.6875rem;opacity:.8;border:1px solid currentColor;border-radius:6px;padding:2px 6px;white-space:nowrap}';
  doc.head.append(style);
  const top = $('#btnExport');
  if (top) {
    top.before(h('button', { id: 'saverTag', class: 'btn sm', hidden: true, 'aria-label': 'Saver is on. Change', onclick: openSaver }, 'Saver'));
    top.before(h('button', { id: 'btnCmd', class: 'ibtn', 'aria-label': 'Search commands', title: 'Search commands', onclick: openPalette }, h('span', { class: 'ic', 'aria-hidden': 'true' }, '⌘')));
  }
  const hb = $('#btnNew'); if (hb) hb.before(h('button', { id: 'btnContent', class: 'btn sm', onclick: openContent }, 'Your content'));
  setInterval(() => { if (inStudio()) { hookEngine(); applySaver(); drawGuides(); } }, 1000);

  root.Ed121UI = { setHot: (hot) => { state.hot = !!hot; applySaver(); }, onKey, commands, openPalette, openKeys, openSafe, openSaver, openContent, scan, allow, atFullSize, applySaver, state, keyText };
})(window);
