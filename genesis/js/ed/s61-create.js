/* F060 PDF pages as clips, F308 3D word art, F519 spot and red-eye fix, F574 photo templates, F568 template links. Logic: s61-logic.js. */
(function (root) {
  'use strict';
  const U = root.EdUI, L = root.EdS61; if (!U || !U.PANELS || !L) return;
  const { h, S, M, Store, toast, busy } = U;
  const clips = () => S.p.tracks.flatMap((t) => t.clips);
  const png = (cv) => new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error('This phone could not save the picture'))), 'image/png'));
  const canvas = (w, ht) => { const c = document.createElement('canvas'); c.width = w; c.height = ht; return c; };
  const pick = (accept, multiple, fn) => { const i = h('input', { type: 'file', accept, onchange: () => { if (i.files.length) fn([...i.files]); } }); if (multiple) i.multiple = true; i.click(); };
  const chips = (list, cur, set, attr) => h('div', { class: 'chips' }, list.map(([v, t]) => h('button', { class: 'chip' + (cur === v ? ' on' : ''), 'aria-pressed': String(cur === v), ['data-' + attr]: v, onclick: () => { set(v); U.renderSheet(); } }, t)));
  const pageSize = () => { const m = /(\d+)[:x](\d+)/.exec(S.p.ratio || '') || [0, 9, 16], a = +m[1] / +m[2]; return a >= 1 ? [1440, Math.round(1440 / a)] : [Math.round(1440 * a), 1440]; };
  const selected = () => { const f = S.sel && M.findClip(S.p, S.sel); return f && f.c; };

  /* Adds a picture as a clip, or swaps it into an existing clip (one undo step each way). `mark` sets fields on the clip. */
  async function place(blob, name, opt) {
    const had = new Set(clips().map((c) => c.id));
    await U.importBlobs([{ blob, name }], opt.overlay ? { overlay: true } : undefined);
    const nc = clips().find((c) => !had.has(c.id)); if (!nc) return false;
    if (opt.replace && root.EdBrand && root.EdBrand.replaceSource(S.p, opt.replace, nc.id)) { const of = M.findClip(S.p, opt.replace); if (of && opt.mark) opt.mark(of.c); S.sel = opt.replace; }
    else { if (opt.overlay) Object.assign(nc.tf, { s: 0.9, x: 0, y: 0 }); nc.dur = 5; if (opt.mark) opt.mark(nc); }
    U.changed(); return true;
  }

  /* ---------- F060: each PDF page becomes a picture on the main track ---------- */
  const MAX_PAGES = 30;
  async function addPdf(file) {
    const done = busy('Reading the PDF…'), items = []; let total = 0;
    try {
      const pdfjs = await import(new URL('vendor/pdfjs/pdf.min.mjs', document.baseURI).href);
      pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
      const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }), doc = await task.promise;
      total = doc.numPages;
      for (let n = 1; n <= Math.min(total, MAX_PAGES); n++) {
        const page = await doc.getPage(n), base = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 1440 / Math.max(base.width, base.height) }), cv = canvas(Math.round(vp.width), Math.round(vp.height));
        await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        items.push({ blob: await png(cv), name: file.name.replace(/\.pdf$/i, '') + ' page ' + n + '.png' });
      }
      await task.destroy();
    } catch (e) { toast(e && e.name === 'PasswordException' ? 'This PDF is locked with a password' : 'Could not read that PDF'); return; }
    finally { done(); }
    if (items.length) await U.importBlobs(items);
    if (total > MAX_PAGES) toast('Added the first ' + MAX_PAGES + ' of ' + total + ' pages');
  }
  U.PANELS.slides = {
    title: () => 'PDF slides',
    build(body) {
      body.append(h('p', { class: 'mut' }, 'Each page becomes a clip you can trim, move and add transitions to. For PowerPoint or Google Slides, save as PDF first.'),
        h('div', { class: 'mbtns' }, h('button', { class: 'btn key', 'data-act': 'pdf-pick', onclick: () => pick('application/pdf,.pdf', false, (f) => addPdf(f[0])) }, 'Choose a PDF')));
    },
  };

  /* ---------- F308: 3D word art (extruded lettering drawn to a picture) ---------- */
  const art = { text: 'WOW', face: '#ffd54a', side: '#b4541f', depth: 24, tilt: 'right' };
  function drawArt(cv, a) {
    const x = cv.getContext('2d'), W = cv.width, H = cv.height, lines = String(a.text || '').split('\n').slice(0, 3).map((s) => s.trim()).filter(Boolean);
    x.clearRect(0, 0, W, H); if (!lines.length) return false;
    const d = Math.round(a.depth * W / 1200), dx = a.tilt === 'left' ? -1 : a.tilt === 'right' ? 1 : 0;
    let size = H / (lines.length * 1.25); const font = (s) => '900 ' + s + 'px system-ui, "Arial Black", sans-serif';
    x.font = font(size); const wide = Math.max(...lines.map((l) => x.measureText(l).width)); size = Math.min(size, size * (W - d * 2 - 60) / wide);
    x.font = font(size); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
    lines.forEach((l, i) => {
      const y = H / 2 + (i - (lines.length - 1) / 2) * size * 1.15 - d / 2;
      x.fillStyle = a.side; for (let k = d; k > 0; k--) x.fillText(l, W / 2 + dx * k, y + k);
      x.lineWidth = Math.max(3, size * 0.035); x.strokeStyle = 'rgba(0,0,0,.45)'; x.strokeText(l, W / 2, y);
      x.fillStyle = a.face; x.fillText(l, W / 2, y);
    });
    return true;
  }
  U.PANELS.art3d = {
    title: () => '3D words', keep: true,
    build(body) {
      const c = selected(), cur = c && c.art3d; if (cur && art.from !== c.id) Object.assign(art, cur, { from: c.id });
      const cv = h('canvas', { width: 600, height: 340, 'data-ctl': 'art-preview', style: 'width:100%;max-width:420px;border-radius:12px;background:#222' });
      const redraw = () => drawArt(cv, art);
      const text = h('textarea', { class: 'txt', rows: 2, maxlength: 60, 'aria-label': 'Words', 'data-ctl': 'art-text', oninput: () => { art.text = text.value; redraw(); } }); text.value = art.text;
      const col = (k, label) => h('label', null, label + ' ', h('input', { type: 'color', value: art[k], 'aria-label': label, onchange: (e) => { art[k] = e.target.value; redraw(); } }));
      const go = async (replace) => {
        const big = canvas(1200, 680); if (!drawArt(big, art)) { toast('Type some words first'); return; }
        const spec = { text: art.text, face: art.face, side: art.side, depth: art.depth, tilt: art.tilt };
        await place(await png(big), '3D words.png', { overlay: true, replace, mark: (k) => { k.art3d = spec; k.label = spec.text.slice(0, 24); } });
      };
      body.append(text, h('div', { class: 'chips' }, col('face', 'Front'), col('side', 'Side')),
        chips([['left', 'Lean left'], ['down', 'Straight'], ['right', 'Lean right']], art.tilt, (v) => { art.tilt = v; }, 'tilt'),
        chips([[10, 'Shallow'], [24, 'Medium'], [48, 'Deep']], art.depth, (v) => { art.depth = v; }, 'depth'), cv,
        h('div', { class: 'mbtns' }, h('button', { class: 'btn key', 'data-act': 'art-add', onclick: () => go(cur ? c.id : null) }, cur ? 'Update these words' : 'Add 3D words')));
      redraw();
    },
  };

  /* ---------- F519: spot and red-eye fix on a photo clip ---------- */
  const fx = { mode: 'dust', size: 2 };
  U.PANELS.spotfix = {
    title: () => 'Spot fix', keep: true,
    build(body) {
      const c = selected(), blob = c && c.type === 'image' && S.blobs[c.assetId];
      if (!blob) { body.append(h('p', { class: 'mut', 'data-ctl': 'spot-none' }, 'Tap a photo clip on the timeline first. Spot fix works on photos, not video.')); return; }
      const cv = h('canvas', { 'data-ctl': 'spot-cv', style: 'width:100%;max-width:420px;touch-action:manipulation;border-radius:8px' }); let full, x, changed = 0;
      const save = h('button', { class: 'btn key', 'data-act': 'spot-save', disabled: true, onclick: async () => { save.disabled = true; await place(await png(full), 'Fixed photo.png', { overlay: (M.findClip(S.p, c.id) || {}).tr !== M.mainTrack(S.p), replace: c.id }); U.renderSheet(); } }, 'Save fix');
      createImageBitmap(blob).then((img) => {
        const k = Math.min(1, 2400 / Math.max(img.width, img.height)); full = canvas(Math.round(img.width * k), Math.round(img.height * k)); x = full.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, full.width, full.height);
        cv.width = full.width; cv.height = full.height; cv.getContext('2d').drawImage(full, 0, 0);
      }).catch(() => toast('Could not open that photo'));
      cv.onclick = (e) => {
        if (!x) return; const b = cv.getBoundingClientRect(), px = (e.clientX - b.left) / b.width * full.width, py = (e.clientY - b.top) / b.height * full.height, r = Math.max(3, Math.max(full.width, full.height) * fx.size / 200);
        const d = x.getImageData(0, 0, full.width, full.height), n = (fx.mode === 'eye' ? L.fixRedEye : L.healSpot)(d.data, full.width, full.height, px, py, r);
        if (!n) { toast(fx.mode === 'eye' ? 'No red found there' : 'Nothing to fix there'); return; }
        x.putImageData(d, 0, 0); cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); cv.getContext('2d').drawImage(full, 0, 0); changed++; save.disabled = false;
      };
      body.append(chips([['dust', 'Dust or blemish'], ['eye', 'Red-eye']], fx.mode, (v) => { fx.mode = v; }, 'mode'), chips([[1, 'Small'], [2, 'Medium'], [4, 'Large']], fx.size, (v) => { fx.size = v; }, 'size'),
        h('p', { class: 'mut' }, 'Tap the spot. Works best on small marks. Save when done.'), cv, h('div', { class: 'mbtns' }, save));
    },
  };

  /* ---------- F574: photo templates (collage and poster) ---------- */
  const ph = { layout: 'two', paper: '#ffffff', title: '', imgs: [] };
  function drawPhoto(cv) {
    const x = cv.getContext('2d'), W = cv.width, H = cv.height, poster = ph.layout === 'poster', gap = poster ? 0 : W * 0.025;
    x.fillStyle = ph.paper; x.fillRect(0, 0, W, H);
    L.cellRects(ph.layout, W, ph.title && !poster ? H * 0.88 : H, gap).forEach((r, i) => {
      const img = ph.imgs[i]; if (!img) { x.fillStyle = '#777'; x.fillRect(r.x, r.y, r.w, r.h); return; }
      const k = Math.max(r.w / img.width, r.h / img.height), sw = r.w / k, sh = r.h / k; x.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, r.x, r.y, r.w, r.h);
    });
    if (!ph.title) return;
    if (poster) { const g = x.createLinearGradient(0, H * 0.65, 0, H); g.addColorStop(0, 'transparent'); g.addColorStop(1, 'rgba(0,0,0,.8)'); x.fillStyle = g; x.fillRect(0, H * 0.65, W, H * 0.35); }
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = poster || ph.paper === '#111111' ? '#ffffff' : '#111111';
    x.font = '800 ' + Math.round(W * 0.08) + 'px system-ui, sans-serif'; x.fillText(ph.title, W / 2, H * (poster ? 0.9 : 0.94), W * 0.9);
  }
  U.PANELS.photo = {
    title: () => 'Collage and poster', keep: true,
    build(body) {
      const [W, H] = pageSize(), need = L.LAYOUTS[ph.layout].cells.length, cv = canvas(W, H); cv.dataset.ctl = 'photo-preview'; cv.style.cssText = 'max-width:100%;max-height:40vh;border-radius:8px';
      const title = h('input', { class: 'txt', type: 'text', maxlength: 40, placeholder: 'Title (optional)', 'aria-label': 'Poster title', value: ph.title, oninput: () => { ph.title = title.value; drawPhoto(cv); } });
      const choose = () => pick('image/*', true, async (files) => { try { ph.imgs = await Promise.all(files.slice(0, 4).map((f) => createImageBitmap(f))); } catch (_) { toast('One of those photos could not be opened'); } U.renderSheet(); });
      body.append(chips(Object.entries(L.LAYOUTS).map(([k, v]) => [k, v.n]), ph.layout, (v) => { ph.layout = v; }, 'layout'), chips([['#ffffff', 'White'], ['#111111', 'Black'], ['#f3e6d0', 'Cream']], ph.paper, (v) => { ph.paper = v; }, 'paper'), title, cv,
        h('div', { class: 'mbtns' }, h('button', { class: 'btn', 'data-act': 'photo-pick', onclick: choose }, 'Choose ' + need + (need === 1 ? ' photo' : ' photos')),
          h('button', { class: 'btn key', 'data-act': 'photo-add', disabled: ph.imgs.length < need, onclick: async () => { await place(await png(cv), (ph.title || 'Collage') + '.png', {}); } }, 'Add to video'),
          h('button', { class: 'btn', 'data-act': 'photo-save', disabled: ph.imgs.length < need, onclick: async () => { const u = URL.createObjectURL(await png(cv)), a = h('a', { href: u, download: 'genesis-collage.png' }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); } }, 'Save picture')));
      drawPhoto(cv);
    },
  };

  /* ---------- F568: share a template by link; open one that arrived ---------- */
  async function share(t) {
    const code = await L.encodeTemplate(t); if (!code) { toast('This template is too big to share as a link'); return; }
    const url = location.href.split('#')[0].split('?')[0] + '#tpl=' + code;
    try { if (navigator.share) await navigator.share({ title: t.name, url }); else { await navigator.clipboard.writeText(url); toast('Link copied'); } }
    catch (e) { if (!e || e.name !== 'AbortError') await U.askText('Copy this link', url); }
  }
  async function receive() {
    const m = /^#tpl=([A-Za-z0-9_-]+)$/.exec(location.hash); if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    const t = await L.decodeTemplate(m[1]); if (!t) { toast('That template link is damaged'); return; }
    if (!await U.confirmBox('Add shared template?', t.name, 'Add')) return;
    await Store.putTemplate(Object.assign(t, { id: M.uid('tpl'), created: Date.now(), cat: 'Mine', tags: ['shared'] })); toast('Template added. Find it in the Template gallery.');
  }
  root.EdShare = { share, receive };
  root.addEventListener('hashchange', receive); setTimeout(receive, 600);
})(typeof window !== 'undefined' ? window : globalThis);
