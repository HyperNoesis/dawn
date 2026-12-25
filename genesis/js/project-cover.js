/* Project pictures for Home and Library: the cover the person chose, else a frame of their own video or image,
   else the Genesis Studio cover. Also the small "title and cover" editor. */
(function (root) {
  'use strict';
  const DEFAULT = 'assets/covers/genesis-studio.jpg';
  const memo = new Map();
  const toJpeg = (src, w, h) => { const c = document.createElement('canvas'); c.width = 360; c.height = Math.round(360 * h / w) || 202; c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.78); };
  async function fromImage(blob) { const b = await createImageBitmap(blob); try { return toJpeg(b, b.width, b.height); } finally { b.close(); } }
  async function fromVideo(blob, fractions) {
    const url = URL.createObjectURL(blob), v = document.createElement('video'), out = [];
    const wait = (name, ms) => new Promise((r) => { const done = () => { v.removeEventListener(name, done); clearTimeout(t); r(); }; const t = setTimeout(done, ms); v.addEventListener(name, done); });
    try {
      v.muted = true; v.playsInline = true; v.preload = 'auto'; const ready = wait('loadeddata', 6000); v.src = url; await ready;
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
  const limit = (p) => Promise.race([p, new Promise((r) => setTimeout(r, 20000, ''))]);   // one bad file must not hold up the rest
  let queue = Promise.resolve();   // one video decodes at a time, so phones stay responsive
  function takeThumb(id, storage) {
    const job = queue.then(() => limit((async () => {
      const r = await storage.getRecording(id); if (!r) return '';
      if (r.meta && r.meta.thumb && (r.meta.picked || await score(r.meta.thumb).catch(() => 0) >= BLANK)) return r.meta.thumb;
      const thumb = await best(r.blob); if (thumb) await storage.updateRecordingMeta(id, { thumb }); return thumb;
    })())).catch(() => '');
    queue = job; return job;
  }
  async function editTake(id, storage, done) {
    const el = (tag, props, ...kids) => { const n = Object.assign(document.createElement(tag), props || {}); n.append(...kids); return n; };
    const r = await storage.getRecording(id); if (!r) return;
    let cover = (r.meta && r.meta.thumb) || '';
    const dlg = el('dialog', { className: 'pc-dlg' }), row = el('div', { className: 'pc-row' }), file = el('input', { type: 'file', accept: 'image/*', ariaLabel: 'Choose a picture from your phone' });
    const add = (url) => { const b = el('button', { type: 'button', ariaLabel: 'Use this picture' }, el('img', { src: url, alt: '' })); b.onclick = () => { cover = url; row.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); }; b.setAttribute('aria-pressed', String(url === cover)); row.append(b); return b; };
    file.onchange = async () => { const f = file.files[0]; if (f) add(await fromImage(f)).click(); };
    const close = () => { dlg.close(); dlg.remove(); };
    const save = el('button', { type: 'button', className: 'pc-save', textContent: 'Save', onclick: async () => { if (cover) await storage.updateRecordingMeta(id, { thumb: cover, picked: true }); close(); if (done) done(cover); } });
    dlg.append(el('h3', { textContent: 'Cover' }), row, file, el('div', { className: 'pc-btns' }, el('button', { type: 'button', textContent: 'Cancel', onclick: close }), save));
    document.body.append(dlg); dlg.showModal(); if (cover) add(cover);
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
    let cover = p.cover || '';
    const pick = (url, btn) => { cover = url; row.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === btn))); };
    const add = (url) => { const b = el('button', { type: 'button', ariaLabel: 'Use this picture' }, el('img', { src: url, alt: '' })); b.setAttribute('aria-pressed', String(url === cover)); b.onclick = () => pick(url, b); row.append(b); return b; };
    const file = el('input', { type: 'file', accept: 'image/*', ariaLabel: 'Choose a picture from your phone' });
    file.onchange = async () => { const f = file.files[0]; if (!f) return; try { const u = await fromImage(f); pick(u, add(u)); } catch (_) { file.value = ''; } };
    const cancel = el('button', { type: 'button', textContent: 'Cancel' }), save = el('button', { type: 'button', className: 'pc-save', textContent: 'Save' });
    const close = () => { dlg.close(); dlg.remove(); };
    cancel.onclick = close; dlg.addEventListener('cancel', () => dlg.remove());
    save.onclick = async () => { p.name = name.value.trim() || p.name; if (cover) p.cover = cover; await store.putProject(p); close(); done(); };
    dlg.append(el('h3', { textContent: 'Title and cover' }), name, el('p', { textContent: 'Pick the moment people see first' }), row, file, el('div', { className: 'pc-btns' }, cancel, save));
    document.body.append(dlg); dlg.showModal();
    if (cover) add(cover);
    for (const id of mediaIds(p).slice(0, 3)) { try { (await frames(await media(id, store), [0.1, 0.35, 0.6, 0.85])).forEach(add); } catch (_) { /* skip */ } }
    if (!row.children.length) add(DEFAULT);
  }
  root.GenesisCover = { of, edit, frames, best, takeThumb, editTake, DEFAULT };
})(window);
