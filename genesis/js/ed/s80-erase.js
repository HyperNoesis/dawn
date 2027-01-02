/* Step 7: object removal for tripod shots. Paint over the thing, LaMa fills it in from one frame, and the fill stays
   put on every clip cut from that file. Clip data: c.fill = [{x,y,w,h: source fractions, src: picture with alpha}].
   The fill is laid on the source picture, so crop, zoom, colour and export all treat it as part of the footage. */
(function (root) {
  'use strict';
  const SIZE = 512;
  const MODEL = 'https://media.githubusercontent.com/media/opencv/opencv_zoo/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/inpainting_lama/inpainting_lama_2025jan.onnx';
  const SHA = '7df918ac3921d3daf0aae1d219776cf0dc4e4935f035af81841b40adcf74fdf2';

  /* the part of the frame the model sees: a square round the paint, with room around it to copy from */
  function region(box, sw, sh) {
    const side = Math.max(256, Math.max(box.w, box.h) * 2), w = Math.round(Math.min(side, sw)), h = Math.round(Math.min(side, sh));
    const at = (mid, len, max) => Math.round(Math.max(0, Math.min(max - len, mid - len / 2)));
    return { x: at(box.x + box.w / 2, w, sw), y: at(box.y + box.h / 2, h, sh), w, h };
  }
  function bounds(a, w, h) {
    let l = w, t = h, r = -1, b = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[y * w + x] > 0) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    return r < 0 ? null : { x: l, y: t, w: r - l + 1, h: b - t + 1 };
  }
  /* grow (take = max) or soften (take = mean) a mask by n pixels, one direction at a time */
  function spread(a, w, h, n, mean) {
    const pass = (src, step, len, lines, next) => {
      const out = new Float32Array(src.length);
      for (let j = 0; j < lines; j++) for (let i = 0; i < len; i++) {
        let v = 0, c = 0;
        for (let k = Math.max(0, i - n); k <= Math.min(len - 1, i + n); k++) { const s = src[j * next + k * step]; v = mean ? v + s : Math.max(v, s); c++; }
        out[j * next + i * step] = mean ? v / c : v;
      }
      return out;
    };
    return pass(pass(a, 1, w, h, w), w, h, w, 1);
  }

  const api = { region, bounds, spread, MODEL, SHA };
  root.EdS80 = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  const E = root.EdEngine, U = root.EdUI; if (!E) return;
  const doc = root.document, canvas = (w, h) => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };

  /* ---------- drawing ---------- */
  const pictures = new Map();
  function picture(url) {
    let p = pictures.get(url);
    if (!p) { const img = new root.Image(); img.src = url; p = { img, ready: img.decode().catch(() => {}) }; pictures.set(url, p); }
    return p;
  }
  const size = (s) => [s.videoWidth || s.naturalWidth || s.width, s.videoHeight || s.naturalHeight || s.height];
  function lay(x, fills, w, h) { fills.forEach((f) => { const p = picture(f.src).img; if (p.complete && p.naturalWidth) x.drawImage(p, f.x * w, f.y * h, f.w * w, f.h * h); }); }

  const P = E.prototype, src = P._src, ready = P._ready;
  P._src = function (c, t) {
    const el = src.call(this, c, t); if (!el || !c.fill || !c.fill.length) return el;
    const [w, h] = size(el); if (!w || !h) return el;
    const all = this._filled || (this._filled = new Map()); let cv = all.get(c.id);
    if (!cv) { cv = canvas(w, h); all.set(c.id, cv); }
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    cv.naturalWidth = w; cv.naturalHeight = h; /* the blurred backdrop reads these */
    const x = cv.getContext('2d'); x.clearRect(0, 0, w, h); x.drawImage(el, 0, 0, w, h); lay(x, c.fill, w, h);
    return cv;
  };
  /* export and still renders wait until every fill is decoded */
  P._ready = async function (ents, tok) {
    const waits = []; if (this.p && root.EdEdit) root.EdEdit.walk(this.p, (c) => (c.fill || []).forEach((f) => waits.push(picture(f.src).ready)));
    await Promise.all(waits); return ready.call(this, ents, tok);
  };

  if (!U || !U.hooks) return;
  const { S, M, h, edit, toast, modal } = U;

  /* ---------- the model ---------- */
  let worker = null, jobs = 0;
  const stop = () => { if (worker) worker.terminate(); worker = null; };
  function run(image, mask, progress) {
    if (!worker) worker = new root.Worker('js/ed/s80-erase-worker.js');
    const id = ++jobs, w = worker;
    return new Promise((ok, no) => {
      w.onmessage = (e) => { const d = e.data; if (d.id !== id) return; if (d.progress != null) progress(d.progress); else if (d.error) { stop(); no(new Error(d.error)); } else ok(d.out); };
      w.onerror = () => { stop(); no(new Error('worker')); };
      w.postMessage({ id, url: MODEL, sha: SHA, image, mask }, [image.buffer, mask.buffer]);
    });
  }

  /* one fill from a frame (full size canvas) and the paint (any size canvas, painted pixels have alpha) */
  async function makeFill(frame, paint, progress) {
    const W = frame.width, H = frame.height, px = paint.getContext('2d').getImageData(0, 0, paint.width, paint.height).data;
    const a = new Float32Array(paint.width * paint.height); for (let i = 0; i < a.length; i++) a[i] = px[i * 4 + 3] > 0 ? 1 : 0;
    const b = bounds(a, paint.width, paint.height); if (!b) return null;
    const k = W / paint.width, r = region({ x: b.x * k, y: b.y * k, w: b.w * k, h: b.h * k }, W, H);
    const pic = canvas(SIZE, SIZE), px2 = pic.getContext('2d'); px2.drawImage(frame, r.x, r.y, r.w, r.h, 0, 0, SIZE, SIZE);
    const msk = canvas(SIZE, SIZE), mx = msk.getContext('2d'); mx.drawImage(paint, r.x / k, r.y / k, r.w / k, r.h / k, 0, 0, SIZE, SIZE);
    const rgb = px2.getImageData(0, 0, SIZE, SIZE).data, m = mx.getImageData(0, 0, SIZE, SIZE).data, N = SIZE * SIZE;
    const image = new Float32Array(3 * N); let hole = new Float32Array(N);
    for (let i = 0; i < N; i++) { for (let c = 0; c < 3; c++) image[c * N + i] = rgb[i * 4 + c] / 255; hole[i] = m[i * 4 + 3] > 0 ? 1 : 0; }
    hole = spread(hole, SIZE, SIZE, 5); /* a little wider than the paint, so no rim of the object is left */
    const soft = spread(hole, SIZE, SIZE, 4, true);
    const out = await run(image, hole.slice(), progress);
    const full = canvas(SIZE, SIZE), fx = full.getContext('2d'), d = fx.createImageData(SIZE, SIZE);
    for (let i = 0; i < N; i++) { for (let c = 0; c < 3; c++) d.data[i * 4 + c] = out[c * N + i]; d.data[i * 4 + 3] = Math.round(255 * soft[i]); }
    fx.putImageData(d, 0, 0);
    const cut = bounds(soft, SIZE, SIZE), small = canvas(cut.w, cut.h);
    small.getContext('2d').drawImage(full, cut.x, cut.y, cut.w, cut.h, 0, 0, cut.w, cut.h);
    return { x: (r.x + cut.x * r.w / SIZE) / W, y: (r.y + cut.y * r.h / SIZE) / H, w: cut.w * r.w / SIZE / W, h: cut.h * r.h / SIZE / H, src: small.toDataURL('image/webp', 0.95) };
  }
  api.makeFill = makeFill;

  /* every clip cut from the same file shows the same thing in the same place */
  function sameFile(c) { const all = []; root.EdEdit.walk(S.p, (k) => { if (k.assetId === c.assetId && (k.type === 'video' || k.type === 'image')) all.push(k); }); return all; }

  /* ---------- the screen ---------- */
  async function open(clip) {
    const c = clip || (S.sel && (M.findClip(S.p, S.sel) || {}).c); if (!c) return;
    S.eng.pause && S.eng.pause();
    if (S.eng.t < c.start || S.eng.t >= c.start + c.dur) { U.seekTo(c.start + 0.01); }
    let el = null; for (let i = 0; i < 100 && !el; i++) { el = src.call(S.eng, c, S.eng.t); if (el && S.eng.pool) { const p = S.eng.pool.get(c.id); if (p && p.el.seeking) el = null; } if (!el) await new Promise((r) => setTimeout(r, 50)); }
    if (!el) { toast('The picture is not ready yet'); return; }
    const [W, H] = size(el), raw = canvas(W, H); raw.getContext('2d').drawImage(el, 0, 0, W, H);
    const k = Math.min(1, 720 / Math.max(W, H)), vw = Math.max(1, Math.round(W * k)), vh = Math.max(1, Math.round(H * k));
    const view = canvas(vw, vh), paint = canvas(vw, vh); view.className = 'er-view'; paint.className = 'er-paint';
    const frame = () => { const f = canvas(W, H), x = f.getContext('2d'); x.drawImage(raw, 0, 0); lay(x, c.fill || [], W, H); return f; };
    const show = async () => { await Promise.all((c.fill || []).map((f) => picture(f.src).ready)); view.getContext('2d').drawImage(frame(), 0, 0, vw, vh); reset.disabled = !(c.fill || []).length; };

    const x = paint.getContext('2d'); let last = null, painted = false, busy = false, m = null; const gone = new AbortController();
    const brush = h('input', { type: 'range', min: 2, max: 20, value: 7, class: 'er-size', 'aria-label': 'Brush size' });
    const at = (e) => { const b = paint.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * vw, (e.clientY - b.top) / b.height * vh]; };
    const stroke = (to) => {
      x.strokeStyle = x.fillStyle = '#4f7cff'; x.lineCap = x.lineJoin = 'round'; x.lineWidth = brush.value / 100 * Math.min(vw, vh);
      x.beginPath(); x.moveTo(last[0], last[1]); x.lineTo(to[0] + 0.01, to[1]); x.stroke(); last = to; painted = true; go.disabled = busy;
    };
    paint.onpointerdown = (e) => { if (busy) return; paint.setPointerCapture(e.pointerId); last = at(e); stroke(last); };
    paint.onpointermove = (e) => { if (last) stroke(at(e)); };
    paint.onpointerup = paint.onpointercancel = () => { last = null; };

    const go = h('button', { type: 'button', class: 'btn key', 'data-act': 'er-go', disabled: true }, 'Erase');
    const reset = h('button', { type: 'button', class: 'btn', 'data-act': 'er-reset' }, 'Reset');
    const done = h('button', { type: 'button', class: 'btn', 'data-act': 'er-done', onclick: () => m.close() }, 'Done');
    const wipe = () => { x.clearRect(0, 0, vw, vh); painted = false; go.disabled = true; };
    reset.onclick = () => { edit(() => sameFile(c).forEach((q) => { delete q.fill; })); wipe(); show(); };
    go.onclick = async () => {
      if (!painted || busy) return;
      busy = true; go.disabled = reset.disabled = true; go.textContent = 'Erasing…';
      try {
        /* the model comes through Downloads: progress here, Pause and Continue there, and it is never started again from zero */
        const D = root.caches && root.GenesisDownloads;
        if (D && !(await D.has('erase'))) await D.ensure('erase', { keep: true, signal: gone.signal, onProgress: (s) => { go.textContent = s.status === 'downloading' ? 'Getting ' + s.pct + '%' : s.status === 'done' ? 'Erasing…' : 'Download ' + (s.status === 'error' ? 'needs you' : 'paused at ' + s.pct + '%'); } });
        if (!m.card.isConnected) return;
        const fill = await makeFill(frame(), paint, (pc) => { go.textContent = pc < 100 ? 'Getting ' + pc + '%' : 'Erasing…'; });
        if (!m.card.isConnected) return;
        if (fill) { edit(() => sameFile(c).forEach((q) => { q.fill = (q.fill || []).concat([fill]).slice(-8); })); wipe(); }
      } catch (e) { if (m.card.isConnected) toast(e.message === 'download' ? 'The download did not finish. Try again.' : /cancelled|^Stopped/.test(e.message) ? 'The download was cancelled.' : 'This phone could not run the eraser.'); }
      finally { busy = false; go.textContent = 'Erase'; go.disabled = !painted; await show(); }
    };
    m = modal([h('div', { class: 'er-stage', style: 'aspect-ratio:' + vw + '/' + vh + ';width:min(100%,calc(58vh*' + (vw / vh).toFixed(4) + '))' }, view, paint), brush, h('div', { class: 'mbtns' }, reset, done, go)], { lock: true, onClose: () => { gone.abort(); stop(); } });
    m.card.classList.add('er-card');
    await show();
    try { const kept = root.caches && await (await root.caches.open('genesis-models-v1')).match(MODEL); if (!kept && !busy) go.textContent = 'Erase · 93 MB'; } catch (_) { /* no cache here: the button stays plain */ }
  }
  api.open = open;

  U.hooks.clipActions.push((c, out) => { if (c.type === 'video' || c.type === 'image') out.push(['eraser', 'Erase', 'wand', () => open(c)]); });
})(typeof self !== 'undefined' ? self : this);
