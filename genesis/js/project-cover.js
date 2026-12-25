/* Project pictures for Home and Library: the cover the person chose, else a frame of their own video or image,
   else the Genesis Studio cover. Also the small "title and cover" editor. */
(function (root) {
  'use strict';
  const DEFAULT = 'assets/covers/genesis-studio.jpg';
  const memo = new Map();
  const toJpeg = (src, w, h) => { const c = document.createElement('canvas'); c.width = 640; c.height = Math.round(640 * h / w) || 360; c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.78); };
  async function fromImage(blob) { const b = await createImageBitmap(blob); try { return toJpeg(b, b.width, b.height); } finally { b.close(); } }
  async function fromVideo(blob, fractions) {
    const url = URL.createObjectURL(blob), v = document.createElement('video'), out = [];
    const wait = (name, ms) => new Promise((r) => { const done = () => { v.removeEventListener(name, done); clearTimeout(t); r(); }; const t = setTimeout(done, ms); v.addEventListener(name, done); });
    try {
      v.muted = true; v.playsInline = true; v.preload = 'auto'; const ready = wait('loadeddata', 6000); v.src = url; await ready;
      if (!isFinite(v.duration)) { const tu = wait('timeupdate', 1500); try { v.currentTime = 1e101; } catch (_) { /* keep going */ } await tu; try { v.currentTime = 0; } catch (_) { /* keep going */ } await wait('seeked', 800); }   // recorder files have no length until the end is visited
      for (const f of fractions) {
        if (!v.videoWidth) break;
        /* phone recordings often report no duration: fall back to the first second */
        const d = isFinite(v.duration) && v.duration > 0 ? v.duration : 2, seeked = wait('seeked', 1500); v.currentTime = Math.max(0.05, d * f); await seeked;
        out.push(toJpeg(v, v.videoWidth, v.videoHeight));
      }
    } finally { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
    return out;
  }
  /* A good moment, not just the first one: the well-lit, detailed frame (black, blank and flat ones score low). */
  async function score(url) {
    const im = new Image(); im.src = url; await im.decode();
    const w = 64, h = 36, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, h);
    const p = g.getImageData(0, 0, w, h).data, l = []; for (let i = 0; i < p.length; i += 4) l.push(0.3 * p[i] + 0.6 * p[i + 1] + 0.1 * p[i + 2]);
    const mean = l.reduce((a, b) => a + b, 0) / l.length; let edge = 0; for (let i = 1; i < l.length; i++) edge += Math.abs(l[i] - l[i - 1]);
    return (edge / l.length) * (1 - Math.min(1, Math.abs(mean - 125) / 125));
  }
  async function best(blob) {
    const all = await frames(blob, [0.12, 0.3, 0.5, 0.7, 0.88]); let top = '', high = -1;
    for (const u of all) { const s = await score(u); if (s > high) { high = s; top = u; } }
    if (high >= BLANK) return top;
    for (const u of await playing(blob)) { const s = await score(u); if (s > high) { high = s; top = u; } }
    return high >= BLANK ? top : '';   // never keep a black or empty picture as a cover
  }
  const BLANK = 0.5;
  /* some phone recordings (recovered ones especially) cannot be seeked: play them silently and take frames as they go */
  async function playing(blob) {
    if (!blob || !/^video\//.test(blob.type)) return [];
    const url = URL.createObjectURL(blob), v = document.createElement('video'), out = [];
    try {
      v.muted = true; v.playsInline = true; v.src = url; await Promise.race([v.play(), new Promise((_, no) => setTimeout(no, 3000))]);   // a damaged file may never start
      for (let i = 0; i < 6; i++) { await new Promise((r) => setTimeout(r, 500)); if (v.videoWidth) out.push(toJpeg(v, v.videoWidth, v.videoHeight)); }
    } catch (_) { /* this file cannot be played here */ } finally { v.pause(); v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); }
    return out;
  }
  async function fromUrl(url) {
    const v = document.createElement('video'); v.crossOrigin = 'anonymous'; v.muted = true; v.playsInline = true; v.preload = 'metadata';
    try {
      await new Promise((ok, no) => { const t = setTimeout(no, 6000); v.onseeked = () => { clearTimeout(t); ok(); }; v.onerror = no; v.onloadedmetadata = () => { v.currentTime = 1; }; v.src = url; });
      const u = toJpeg(v, v.videoWidth, v.videoHeight); return await score(u) >= BLANK ? u : '';
    } finally { v.removeAttribute('src'); v.load(); }
  }
  const limit = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 20000, ''))]);   // one bad file must not hold up the rest
  let queue = Promise.resolve();   // one video decodes at a time, so phones stay responsive
  function takeThumb(id, storage) {
    const job = queue.then(() => limit((async () => {
      if (storage.getRecordingUrl) {   /* cloud take: read just the frames needed, not the whole file */
        const u = await storage.getRecordingUrl(id).catch(() => ''), quick = u ? await fromUrl(u).catch(() => '') : '';
        if (quick) { await storage.updateRecordingMeta(id, { thumb: quick }).catch(() => {}); return quick; }
      }
      const r = await storage.getRecording(id); if (!r) return '';
      if (r.meta && r.meta.thumb && (r.meta.picked || await score(r.meta.thumb).catch(() => 0) >= BLANK)) return r.meta.thumb;
      const thumb = await best(r.blob); if (thumb) await storage.updateRecordingMeta(id, { thumb }); return thumb;
    })())).catch(() => '');
    queue = job; return job;
  }
  /* Genesis' own covers: drawn here, so every take and project can have a finished cover even with no usable video frame. */
  const LOOKS = [['#17130c', '#e8c48a', '#fff6e2'], ['#12163a', '#6a5cff', '#ffffff'], ['#0b0d12', '#2a2f3d', '#e8c48a'], ['#ff8a4c', '#c2306a', '#ffffff'], ['#062b24', '#1fa37a', '#eafff6'], ['#f6f1e6', '#e3d6b8', '#17130c']];
  const plain = new Map();   // titled cover -> the same design without the title, used when the person writes their own words
  function arts(title) {
    const name = String(title || 'Genesis').slice(0, 48);
    return LOOKS.map(([a, b, ink], i) => {
      const w = 640, h = 360, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.globalAlpha = 0.16; g.strokeStyle = ink; g.lineWidth = 2; for (let r = 1; r <= 4; r++) { g.beginPath(); g.arc(i % 2 ? w * 0.82 : w * 0.18, h * 0.3, r * 62, 0, 7); g.stroke(); } g.globalAlpha = 1;
      g.fillStyle = ink; g.textBaseline = 'alphabetic'; g.font = '700 26px system-ui,sans-serif'; g.globalAlpha = 0.85; g.fillText('GENESIS', 36, 56); g.globalAlpha = 1;
      let size = 54; g.font = '800 ' + size + 'px system-ui,sans-serif'; const max = w - 72, words = name.split(/\s+/), lines = [''];
      for (const t of words) { const cur = lines[lines.length - 1], tryL = cur ? cur + ' ' + t : t; if (g.measureText(tryL).width > max && cur) lines.push(t); else lines[lines.length - 1] = tryL; }
      if (lines.length > 3) { lines.length = 3; lines[2] = lines[2].replace(/.{1,3}$/, '...'); }
      const clean = c.toDataURL('image/jpeg', 0.82); g.fillStyle = ink;
      const y0 = h - 36 - (lines.length - 1) * 62; lines.forEach((l, k) => g.fillText(l, 36, y0 + k * 62, max));
      const out = c.toDataURL('image/jpeg', 0.82); plain.set(out, clean); return out;
    });
  }
  /* the person's own words on any cover picture: big, readable, on a soft shade */
  async function stamp(url, text) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean); if (!url || !words.length) return url;
    await null; url = plain.get(url) || url;
    const im = new Image(); im.src = url; await im.decode();
    const w = im.naturalWidth || 640, h = im.naturalHeight || 360, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(im, 0, 0, w, h);
    const size = Math.round(Math.min(w, h) * 0.13), pad = Math.round(w * 0.06), max = w - pad * 2; g.font = '900 ' + size + 'px system-ui,sans-serif';
    const lines = ['']; for (const t of words) { const cur = lines[lines.length - 1], next = cur ? cur + ' ' + t : t; if (cur && g.measureText(next).width > max) lines.push(t); else lines[lines.length - 1] = next; }
    lines.length = Math.min(lines.length, 3);
    const lh = size * 1.12, top = h - pad - lines.length * lh, shade = g.createLinearGradient(0, top - lh, 0, h); shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,.78)'); g.fillStyle = shade; g.fillRect(0, top - lh, w, h);
    g.textBaseline = 'top'; g.lineJoin = 'round'; g.lineWidth = size * 0.12; g.strokeStyle = 'rgba(0,0,0,.55)'; g.fillStyle = '#fff';
    lines.forEach((l, i) => { g.strokeText(l, pad, top + i * lh, max); g.fillText(l, pad, top + i * lh, max); });
    return c.toDataURL('image/jpeg', 0.84);
  }
  /* words box with a live preview; get() returns the chosen picture and the words */
  function wordsBox(initial) {
    const input = Object.assign(document.createElement('input'), { className: 'pc-words', value: initial || '', maxLength: 60, placeholder: 'Words on your cover (optional)', ariaLabel: 'Words on your cover' });
    const view = Object.assign(document.createElement('img'), { className: 'pc-preview', alt: 'Cover preview', hidden: true });
    let url = '', turn = 0;
    const paint = async () => { const n = ++turn, out = await stamp(url, input.value).catch(() => url); if (n !== turn) return; view.hidden = !out; if (out) view.src = out; };
    input.oninput = paint;
    return { input, view, show: (u) => { url = u; paint(); } };
  }
  async function editTake(id, storage, done) {
    const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); n.append(...kids); return n; };
    const r = await storage.getRecording(id); if (!r) return;
    const meta = r.meta || {}; let cover = meta.thumbBase || meta.thumb || ''; const words = wordsBox(meta.thumbText);
    const dlg = el('dialog', { className: 'pc-dlg' }), row = el('div', { className: 'pc-row' }), file = el('input', { type: 'file', accept: 'image/*', ariaLabel: 'Choose a picture from your phone' });
    const add = (url) => { const b = el('button', { type: 'button', ariaLabel: 'Use this picture' }, el('img', { src: url, alt: '' })); b.onclick = () => { cover = url; words.show(url); dlg.querySelectorAll('.pc-row button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }; b.setAttribute('aria-pressed', String(url === cover)); row.append(b); return b; };
    file.onchange = async () => { const f = file.files[0]; if (f) add(await fromImage(f)).click(); };
    const close = () => { dlg.close(); dlg.remove(); };
    const save = el('button', { type: 'button', className: 'pc-save', textContent: 'Save', onclick: async () => { const out = await stamp(cover, words.input.value).catch(() => cover); if (cover) await storage.updateRecordingMeta(id, { thumb: out, thumbBase: cover, thumbText: words.input.value.trim(), picked: true }); close(); if (done) done(out); } });
    const art = el('div', { className: 'pc-row' }); art.add = (url) => { const b = el('button', { type: 'button', ariaLabel: 'Use this Genesis cover' }, el('img', { src: url, alt: '' })); b.onclick = () => { cover = url; words.show(url); dlg.querySelectorAll('.pc-row button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }; art.append(b); };
    dlg.append(el('h3', { textContent: 'Cover' }), words.view, words.input, el('p', { textContent: 'From your video' }), row, el('p', { textContent: 'Genesis covers' }), art, file, el('div', { className: 'pc-btns' }, el('button', { type: 'button', textContent: 'Cancel', onclick: close }), save));
    document.body.append(dlg); dlg.showModal(); if (cover) { add(cover); words.show(cover); }
    arts((r.meta && (r.meta.title || r.meta.name)) || 'My take').forEach(art.add);
    (await frames(r.blob, [0.1, 0.35, 0.6, 0.85]).catch(() => [])).forEach(add);
  }
  function mediaIds(p) {
    const c = p.creator || {}, takes = (c.takes || []).slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).map((t) => t.id);
    return [...new Set([c.activeTakeId, ...takes, ...Object.keys(p.assets || {})].filter(Boolean))];
  }
  async function frames(blob, fractions) {
    if (!blob) return [];
    if (/^image\//.test(blob.type)) return [await fromImage(blob)];
    if (/^audio\//.test(blob.type)) return [];
    return fromVideo(blob, fractions);
  }
  /* a file in the project, or a Studio take kept with the recordings */
  async function media(id, store) {
    let a = null; try { a = await store.getAsset(id); } catch (_) { /* not a project file */ }
    if (a && a.blob) return a.blob;
    const r = root.VS && root.VS.storage ? await root.VS.storage.getRecording(id) : null;
    return r && r.blob;
  }
  async function auto(p, store) {
    for (const id of mediaIds(p)) {
      try { const f = await limit(best(await media(id, store))); if (f) return f; } catch (_) { /* try the next file */ }
    }
    const kept = p.thumb && await score(p.thumb).catch(() => 0) >= BLANK;   // an old black thumbnail is not a cover
    return kept ? p.thumb : DEFAULT;
  }
  function of(p, store) {
    if (p.cover) return Promise.resolve(p.cover);
    const key = p.id + ':' + (p.updated || 0);
    if (!memo.has(key)) memo.set(key, auto(p, store).catch(() => p.thumb || DEFAULT));
    return memo.get(key);
  }
  async function edit(p, store, done) {
    const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); n.append(...kids); return n; };
    const dlg = el('dialog', { className: 'pc-dlg' }), name = el('input', { value: p.name || '', maxLength: 80, ariaLabel: 'Title' }), row = el('div', { className: 'pc-row' });
    let cover = p.coverBase || p.cover || ''; const words = wordsBox(p.coverText);
    const pick = (url, btn) => { cover = url; words.show(url); dlg.querySelectorAll('.pc-row button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn))); };
    const add = (url) => { const b = el('button', { type: 'button', ariaLabel: 'Use this picture' }, el('img', { src: url, alt: '' })); b.setAttribute('aria-pressed', String(url === cover)); b.onclick = () => pick(url, b); row.append(b); return b; };
    const file = el('input', { type: 'file', accept: 'image/*', ariaLabel: 'Choose a picture from your phone' });
    file.onchange = async () => { const f = file.files[0]; if (!f) return; try { const u = await fromImage(f); pick(u, add(u)); } catch (_) { file.value = ''; } };
    const cancel = el('button', { type: 'button', textContent: 'Cancel' }), save = el('button', { type: 'button', className: 'pc-save', textContent: 'Save' });
    const close = () => { dlg.close(); dlg.remove(); };
    cancel.onclick = close; dlg.addEventListener('cancel', () => dlg.remove());
    save.onclick = async () => { p.name = name.value.trim() || p.name; if (cover) { p.cover = await stamp(cover, words.input.value).catch(() => cover); p.coverBase = cover; p.coverText = words.input.value.trim(); } await store.putProject(p); close(); done(); };
    const art = el('div', { className: 'pc-row' }); const addArt = (url) => { const b = el('button', { type: 'button', ariaLabel: 'Use this Genesis cover' }, el('img', { src: url, alt: '' })); b.onclick = () => pick(url, b); art.append(b); };
    dlg.append(el('h3', { textContent: 'Title and cover' }), name, words.view, words.input, el('p', { textContent: 'Pick the moment people see first' }), row, el('p', { textContent: 'Genesis covers' }), art, file, el('div', { className: 'pc-btns' }, cancel, save));
    document.body.append(dlg); dlg.showModal();
    arts(p.name || 'My project').forEach(addArt);
    if (cover) { add(cover); words.show(cover); }
    for (const id of mediaIds(p).slice(0, 3)) { try { (await frames(await media(id, store), [0.1, 0.35, 0.6, 0.85])).forEach(add); } catch (_) { /* skip */ } }
    if (!row.children.length) add(DEFAULT);
  }
  root.GenesisCover = { of, edit, frames, best, takeThumb, editTake, arts, stamp, DEFAULT };
})(window);
