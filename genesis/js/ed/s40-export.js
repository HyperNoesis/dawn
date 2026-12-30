/* 2.19: F578 HEVC, F579 AV1, F586 bitrate, F592 queue, F593 several ratios, F596 M4A/MP3, F597 GIF, F600 cover editor. */
(function (g) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const MBPS = { min: 0.5, max: 80 };
  const cleanMbps = (v) => { const n = parseFloat(v); return isFinite(n) && n > 0 ? clamp(n, MBPS.min, MBPS.max) : null; };
  const fileBase = (name) => String(name || '').replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'video';
  /* B15: a ratio with its own layout changes exports as its variant; otherwise the master with the ratio changed */
  const ratioCopy = (p, ratio) => { if (g.Ed42V && p.variants && p.variants[ratio]) return g.Ed42V.variantProject(p, ratio); const c = JSON.parse(JSON.stringify(p)); c.ratio = ratio; delete c.variants; return g.EdModel ? g.EdModel.reaim(c) : c; };
  const gifSize = (w, h, width) => { const gw = Math.min(width, w) & ~1; return { w: Math.max(2, gw), h: Math.max(2, Math.round(h * gw / w) & ~1) }; };
  const floatTo16 = (f) => { const o = new Int16Array(f.length); for (let i = 0; i < f.length; i++) { const v = clamp(f[i], -1, 1); o[i] = v < 0 ? v * 32768 : v * 32767; } return o; };

  /* ---------- GIF ---------- */
  /* median cut over a 15-bit histogram: returns up to 256 colours and a lookup from 15-bit colour to palette index */
  function quantize(rgba) {
    const hist = new Uint32Array(32768), n = rgba.length / 4, keys = new Uint16Array(n);
    for (let i = 0, j = 0; i < n; i++, j += 4) { const k = ((rgba[j] >> 3) << 10) | ((rgba[j + 1] >> 3) << 5) | (rgba[j + 2] >> 3); keys[i] = k; hist[k]++; }
    const used = []; for (let k = 0; k < 32768; k++) if (hist[k]) used.push(k);
    const ch = (k, c) => (k >> (10 - 5 * c)) & 31;
    const box = (list) => { let count = 0, best = 0, range = -1; for (const k of list) count += hist[k]; for (let c = 0; c < 3; c++) { let lo = 31, hi = 0; for (const k of list) { const v = ch(k, c); if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo > range) { range = hi - lo; best = c; } } return { list, count, axis: best, score: list.length > 1 ? count * (range + 1) : 0 }; };
    const boxes = [box(used)];
    while (boxes.length < 256) {
      let at = -1, top = 0; boxes.forEach((b, i) => { if (b.score > top) { top = b.score; at = i; } }); if (at < 0) break;
      const b = boxes[at]; b.list.sort((x, y) => ch(x, b.axis) - ch(y, b.axis));
      let acc = 0, cut = 0; while (cut < b.list.length - 1) { acc += hist[b.list[cut]]; cut++; if (acc >= b.count / 2) break; }
      boxes.splice(at, 1, box(b.list.slice(0, cut)), box(b.list.slice(cut)));
    }
    const palette = new Uint8Array(768), lut = new Uint8Array(32768);
    boxes.forEach((b, i) => { const s = [0, 0, 0]; for (const k of b.list) { lut[k] = i; for (let c = 0; c < 3; c++) s[c] += ch(k, c) * hist[k]; } for (let c = 0; c < 3; c++) palette[i * 3 + c] = Math.round((s[c] / (b.count || 1)) * 255 / 31); });
    const index = new Uint8Array(n); for (let i = 0; i < n; i++) index[i] = lut[keys[i]];
    return { palette, index };
  }
  function lzw(index) {
    const out = [], CLEAR = 256, END = 257; let size = 9, next = 258, cur = 0, bits = 0, dict = new Map();
    const emit = (code) => { cur |= code << bits; bits += size; while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; } };
    emit(CLEAR); let prefix = index[0];
    for (let i = 1; i < index.length; i++) {
      const k = index[i], key = prefix * 256 + k, hit = dict.get(key);
      if (hit !== undefined) { prefix = hit; continue; }
      emit(prefix);
      if (next < 4096) { dict.set(key, next); if (next === (1 << size) && size < 12) size++; next++; }
      else { emit(CLEAR); dict = new Map(); size = 9; next = 258; }
      prefix = k;
    }
    emit(prefix); emit(END); if (bits) out.push(cur & 255);
    return out;
  }
  function gifWriter(w, h) {
    const parts = [], u16 = (v) => [v & 255, (v >> 8) & 255], str = (s) => Array.from(s, (c) => c.charCodeAt(0));
    parts.push(new Uint8Array([...str('GIF89a'), ...u16(w), ...u16(h), 0x70, 0, 0, 0x21, 0xff, 11, ...str('NETSCAPE2.0'), 3, 1, 0, 0, 0]));
    return {
      frame(rgba, delayCs) {
        const q = quantize(rgba), data = lzw(q.index), blocks = [];
        for (let i = 0; i < data.length; i += 255) { const b = data.slice(i, i + 255); blocks.push(b.length, ...b); }
        parts.push(new Uint8Array([0x21, 0xf9, 4, 4, ...u16(delayCs), 0, 0, 0x2c, 0, 0, 0, 0, ...u16(w), ...u16(h), 0x87]), q.palette, new Uint8Array([8, ...blocks, 0]));
      },
      finish() { parts.push(new Uint8Array([0x3b])); return parts; }
    };
  }
  /* GIF delays are whole centiseconds: spread the rounding so the total stays right */
  const gifDelay = (i, fps) => Math.round((i + 1) * 100 / fps) - Math.round(i * 100 / fps);

  const api = { MBPS, cleanMbps, fileBase, ratioCopy, gifSize, floatTo16, quantize, lzw, gifWriter, gifDelay };
  g.Ed40 = api; if (typeof module !== 'undefined') module.exports = api;

  const U = g.EdUI; if (!U || !U.PANELS) return;
  const { h, S, M, toast } = U;
  const queue = [];
  const chip = (label, onclick, on, extra) => h('button', Object.assign({ class: 'chip' + (on ? ' on' : ''), onclick }, extra || {}), label);
  const sect = (t) => h('div', { class: 'sect' }, t);
  const save = (blob, name) => { const a = h('a', { href: URL.createObjectURL(blob), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const link = (blob, name, label) => h('a', { class: 'btn key', href: URL.createObjectURL(blob), download: name }, label);
  const span = (o) => { const full = M.duration(S.p), O = g.EdExportOpts; return (o.inT != null || o.outT != null) ? O.clampRange(o.inT, o.outT, full) : { start: 0, end: full, duration: full }; };

  /* a locked progress dialog with Cancel; job(progress, state) resolves to whatever it made */
  async function progress(title, job) {
    const bar = h('div', { class: 'bar' }, h('i')), note = h('p', { class: 'mut' }, 'Keep this screen open until it finishes.'), state = { cancelled: false, stop: null };
    const m = U.modal([h('h3', null, title), bar, note, h('div', { class: 'mbtns' }, h('button', { class: 'btn', 'data-act': 'cancel', onclick: () => { state.cancelled = true; if (state.stop) state.stop(); } }, 'Cancel'))], { lock: true });
    let wl = null; try { wl = await navigator.wakeLock.request('screen'); } catch (_) { /* optional */ }
    try { return await job((v, t) => { bar.firstChild.style.width = (v * 100) + '%'; if (t) note.textContent = t; }, state); }
    finally { m.close(); if (wl && wl.release) wl.release(); }
  }
  /* render with another project (a snapshot or another ratio) without touching the open one or its autosave */
  async function onProject(p, fn) {
    const eng = S.eng, keep = eng.p, long = eng.long; eng.pause(); eng.setProxy(false); eng.p = p; eng.setSize(long);
    try { return await fn(eng); } finally { eng.p = keep; eng.setSize(long); eng.setProxy(true); await eng.renderAt(eng.t); U.updPlay(); }
  }

  /* ---------- F592 queue, F593 ratios ---------- */
  function queueItem(o, ratio) {
    const p = ratioCopy(S.p, ratio || S.p.ratio), E = g.EdExport, r = M.ratioOf(p.ratio), long = E.longSide(o.res, r);
    const opt = { long, fps: o.fps, bitrate: o.mbps ? o.mbps * 1e6 : E.bitrateFor(long, o.res, o.fps, o.q), codecName: o.codec || undefined, persist: false };
    if (o.includeMusicCredits != null) opt.includeMusicCredits = o.includeMusicCredits;
    if (o.inT != null || o.outT != null) { const rg = span(o); opt.range = { start: rg.start, end: rg.end }; }
    return { p, opt, label: p.ratio + ' · ' + o.res + 'p · ' + o.fps + ' fps' + (o.codec ? ' · ' + o.codec.toUpperCase() : ''), name: fileBase(p.name) + '_' + p.ratio.replace(':', 'x') + '_' + o.res + 'p.mp4', blob: null, error: '' };
  }
  async function runQueue() {
    const todo = queue.filter((x) => !x.blob);
    if (!todo.length) { toast('Nothing waiting in the queue'); return; }
    await progress('Exporting ' + todo.length + ' video' + (todo.length > 1 ? 's' : '') + '…', async (prog, state) => {
      for (let i = 0; i < todo.length && !state.cancelled; i++) {
        const it = todo[i], opt = Object.assign({}, it.opt, { onProgress: (v) => prog((i + v) / todo.length, (i + 1) + ' of ' + todo.length + ': ' + it.label) });
        state.stop = () => { if (opt.cancel) opt.cancel(false); };
        try { it.error = ''; it.blob = await onProject(it.p, (eng) => g.EdExport.exportMp4(eng, opt)); } catch (e) { it.error = e && e.message ? e.message : String(e); }
      }
    });
    showQueue();
  }
  function showQueue() {
    let m; const list = h('div', { 'data-ctl': 'queue' });
    const fill = () => {
      list.textContent = '';
      if (!queue.length) list.append(h('p', { class: 'mut' }, 'The queue is empty.'));
      queue.forEach((it) => list.append(h('div', { class: 'sfxrow', 'data-q': it.label }, h('div', { class: 'nm' }, h('b', null, it.label), h('span', { class: 'mut small' }, it.blob ? (it.blob.size / 1e6).toFixed(1) + ' MB' : it.error || 'Waiting')),
        it.blob ? link(it.blob, it.name, 'Save') : '', h('button', { class: 'btn', onclick: () => { queue.splice(queue.indexOf(it), 1); fill(); } }, 'Remove'))));
    };
    fill();
    m = U.modal([h('h3', null, 'Export queue'), h('p', { class: 'mut' }, 'Each item keeps the edit as it was when you added it. The queue is cleared if you close the app.'), list,
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'), h('button', { class: 'btn key', 'data-act': 'run-queue', onclick: () => { m.close(); runQueue(); } }, 'Export waiting'))]);
  }

  /* ---------- F596 audio only ---------- */
  let lame = null;
  const loadLame = () => (g.lamejs ? Promise.resolve(g.lamejs) : (lame = lame || new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'vendor/lamejs/lamejs.iife.js'; s.onload = () => ok(g.lamejs); s.onerror = () => { lame = null; no(new Error('Could not load the MP3 encoder.')); }; document.head.append(s); })));
  async function encodeMp3(buf, prog, state) {
    const L = await loadLame(), enc = new L.Mp3Encoder(2, buf.sampleRate, 192), a = floatTo16(buf.getChannelData(0)), b = floatTo16(buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0)), parts = [];
    for (let i = 0, n = 0; i < a.length; i += 1152, n++) { const d = enc.encodeBuffer(a.subarray(i, i + 1152), b.subarray(i, i + 1152)); if (d.length) parts.push(new Uint8Array(d)); if (n % 200 === 0) { if (state.cancelled) return null; prog(0.5 + 0.5 * i / a.length); await new Promise((r) => setTimeout(r, 0)); } }
    const end = enc.flush(); if (end.length) parts.push(new Uint8Array(end));
    return new Blob(parts, { type: 'audio/mpeg' });
  }
  const aacOk = async () => { try { return !!g.AudioEncoder && !!g.Mp4Muxer && (await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 })).supported; } catch (_) { return false; } };
  async function encodeM4a(buf) {
    const target = new g.Mp4Muxer.ArrayBufferTarget(), muxer = new g.Mp4Muxer.Muxer({ target, fastStart: 'in-memory', audio: { codec: 'aac', numberOfChannels: 2, sampleRate: 48000 } });
    let err = null; const enc = new AudioEncoder({ output: (c, meta) => muxer.addAudioChunk(c, meta), error: (e) => { err = e; } });
    enc.configure({ codec: 'mp4a.40.2', sampleRate: 48000, numberOfChannels: 2, bitrate: 192000 });
    const L = buf.getChannelData(0), R = buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0);
    for (let i = 0; i < L.length; i += 48000) { const n = Math.min(48000, L.length - i), d = new Float32Array(n * 2); d.set(L.subarray(i, i + n), 0); d.set(R.subarray(i, i + n), n); const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(i * 1e6 / 48000), data: d }); enc.encode(ad); ad.close(); }
    await enc.flush(); enc.close(); if (err) throw err; muxer.finalize();
    return new Blob([target.buffer], { type: 'audio/mp4' });
  }
  async function exportAudio(o, kind) {
    try {
      const rg = span(o), ranged = o.inT != null || o.outT != null;
      const blob = await progress('Exporting sound…', async (prog, state) => {
        const buf = await g.EdExport.mixAudio(S.eng, rg.end, (v) => prog(v * 0.5), ranged ? rg : null);
        if (!buf) throw new Error('This video has no sound.');
        const out = kind === 'mp3' ? await encodeMp3(buf, prog, state) : await encodeM4a(buf);
        return state.cancelled ? null : out;
      });
      if (blob) done('Your sound is ready', blob, fileBase(S.p.name) + '.' + kind, h('audio', { src: URL.createObjectURL(blob), controls: true }));
    } catch (e) { toast(e.message || 'Could not export the sound'); }
  }
  function done(title, blob, name, preview) {
    let m; m = U.modal([h('h3', null, title), h('p', { class: 'mut' }, (blob.size / 1e6).toFixed(2) + ' MB'), preview, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Done'), link(blob, name, 'Save to device'))]);
  }

  /* ---------- F597 GIF ---------- */
  const GIF_MAX = 15;
  async function exportGif(o, width, fps) {
    try {
      const rg = span(o), len = Math.min(GIF_MAX, rg.duration), n = Math.max(1, Math.round(len * fps));
      const blob = await progress('Making GIF…', async (prog, state) => onProject(S.p, async (eng) => {
        const size = gifSize(eng.w, eng.h, width), cv = h('canvas', { width: size.w, height: size.h }), x = cv.getContext('2d', { willReadFrequently: true }), gif = gifWriter(size.w, size.h);
        eng.exact = true;
        try {
          for (let i = 0; i < n && !state.cancelled; i++) { await eng.renderAt(rg.start + i / fps); x.drawImage(eng.cv, 0, 0, size.w, size.h); gif.frame(x.getImageData(0, 0, size.w, size.h).data, gifDelay(i, fps)); prog((i + 1) / n); await new Promise((r) => setTimeout(r, 0)); }
        } finally { eng.exact = false; }
        return state.cancelled ? null : new Blob(gif.finish(), { type: 'image/gif' });
      }));
      if (blob) done('Your GIF is ready', blob, fileBase(S.p.name) + '.gif', h('img', { src: URL.createObjectURL(blob), alt: 'GIF preview', class: 'rvid' }));
    } catch (e) { toast(e.message || 'Could not make the GIF'); }
  }

  /* ---------- F599 transparent background: PNG frames in a ZIP ---------- */
  const ALPHA_MAX = 900;
  async function exportAlpha(o, fps) {
    try {
      const rg = span(o), n = Math.max(1, Math.min(ALPHA_MAX, Math.round(rg.duration * fps)));
      const blob = await progress('Making transparent frames…', async (prog, state) => onProject(S.p, async (eng) => {
        const zip = g.EdZip.writer(), long = Math.min(eng.long, 1920), base = fileBase(S.p.name); eng.setSize(long); eng.transparent = true; eng.exact = true;
        try {
          for (let i = 0; i < n && !state.cancelled; i++) {
            await eng.renderAt(Math.min(M.duration(S.p) - 1e-3, rg.start + i / fps));
            const png = await new Promise((r) => eng.cv.toBlob(r, 'image/png')); if (!png) throw new Error('This phone could not save a frame');
            zip.add(base + '_' + String(i + 1).padStart(5, '0') + '.png', new Uint8Array(await png.arrayBuffer())); prog((i + 1) / n, 'Frame ' + (i + 1) + ' of ' + n); await new Promise((r) => setTimeout(r, 0));
          }
        } finally { eng.transparent = false; eng.exact = false; }
        return state.cancelled ? null : new Blob(zip.finish(), { type: 'application/zip' });
      }));
      if (blob) done('Your transparent frames are ready', blob, fileBase(S.p.name) + '_alpha.zip', h('p', { class: 'mut' }, n + ' PNG frames at ' + fps + ' fps with a clear background. Drop them into any editor as an image sequence. Sound is not included.'));
    } catch (e) { toast(e.message || 'Could not make the transparent frames'); }
  }

  /* ---------- F600 cover and thumbnail editor ---------- */
  async function coverEditor() {
    const st = { t: S.eng.t, ratio: S.p.ratio, text: '', size: 9, y: 80, color: '#ffffff' }, full = M.duration(S.p);
    const frame = h('canvas'), view = h('canvas', { class: 'rvid', 'data-ctl': 'cover', style: 'max-height:42vh;width:auto;max-width:100%' }); let m, busy = false, again = false;
    const paint = () => {
      const r = M.ratioOf(st.ratio), W = r.w >= r.h ? 1280 : Math.round(1280 * r.w / r.h), H = r.w >= r.h ? Math.round(1280 * r.h / r.w) : 1280; view.width = W; view.height = H;
      const x = view.getContext('2d'), k = Math.max(W / frame.width, H / frame.height); x.drawImage(frame, (W - frame.width * k) / 2, (H - frame.height * k) / 2, frame.width * k, frame.height * k);
      if (!st.text) return; const fs = W * st.size / 100; x.font = '800 ' + fs + 'px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.lineWidth = fs * 0.14; x.strokeStyle = 'rgba(0,0,0,.75)'; x.fillStyle = st.color;
      const lines = []; let line = ''; st.text.split(/\s+/).forEach((word) => { const next = line ? line + ' ' + word : word; if (line && x.measureText(next).width > W * 0.9) { lines.push(line); line = word; } else line = next; }); lines.push(line);
      lines.forEach((l, i) => { const y = H * st.y / 100 + (i - (lines.length - 1) / 2) * fs * 1.15; x.strokeText(l, W / 2, y, W * 0.94); x.fillText(l, W / 2, y, W * 0.94); });
    };
    const grab = async () => {
      if (busy) { again = true; return; } busy = true;
      do { again = false; await S.eng.renderAt(clamp(st.t, 0, Math.max(0, full - 0.001))); frame.width = S.eng.cv.width; frame.height = S.eng.cv.height; frame.getContext('2d').drawImage(S.eng.cv, 0, 0); } while (again);
      busy = false; paint();
    };
    const range = (label, key, min, max, step, after) => { const i = h('input', { type: 'range', min, max, step, value: st[key], 'aria-label': label }); i.addEventListener('input', () => { st[key] = +i.value; after(); }); return h('label', { class: 'rng' }, h('span', null, label), i); };
    const txt = h('input', { class: 'txt', maxlength: 80, placeholder: 'Title on the cover', 'aria-label': 'Cover title', oninput: () => { st.text = txt.value.trim(); paint(); } });
    const col = h('input', { type: 'color', value: st.color, 'aria-label': 'Title colour', oninput: () => { st.color = col.value; paint(); } });
    const ratios = h('div', { class: 'chips' }), drawRatios = () => { ratios.textContent = ''; Array.from(new Set([S.p.ratio, '16:9', '9:16', '1:1', '4:5'])).forEach((r) => ratios.append(chip(r, () => { st.ratio = r; drawRatios(); paint(); }, st.ratio === r))); };
    const out = (type, ext) => view.toBlob((b) => (b ? save(b, fileBase(S.p.name) + '_cover.' + ext) : toast('Could not save the cover')), type, 0.92);
    drawRatios();
    m = U.modal([h('h3', null, 'Cover and thumbnail'), view, range('Frame', 't', 0, Math.max(0.1, full), 0.05, grab), txt, range('Text size', 'size', 4, 18, 0.5, paint), range('Text position', 'y', 8, 92, 1, paint), h('div', { class: 'chips' }, col), ratios,
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'), h('button', { class: 'btn', 'data-act': 'cover-use', onclick: async () => { U.edit(() => { S.p.cover = view.toDataURL('image/jpeg', 0.82); }); m.close(); try { await U.Store.putProject(S.p); toast('Set as the project cover'); } catch (_) { toast('Could not save. Storage may be full.'); } } }, 'Use for project'), h('button', { class: 'btn', onclick: () => out('image/png', 'png') }, 'PNG'), h('button', { class: 'btn key', onclick: () => out('image/jpeg', 'jpg') }, 'JPG'))]);
    m.card.classList.add('exsheet'); await grab();
  }

  g.EdCover = coverEditor;

  /* ---------- the extra rows in the Export sheet ---------- */
  const gifOpt = { width: 480, fps: 10 }, picked = new Set(), support = {};
  async function codecsFor(ratio) {
    if (support[ratio]) return support[ratio];
    const out = {}, r = M.ratioOf(ratio), E = g.EdExport;
    for (const name of ['avc', 'hevc', 'av1']) for (const res of [2160, 1440, 1080, 720, 540, 480]) { const L = E.longSide(res, r), w = (r.w >= r.h ? L : res) & ~1, ht = (r.w >= r.h ? res : L) & ~1; if (await E.pickVideoCodec(w, ht, 30, 8e6, name)) { out[name] = res; break; } }
    return (support[ratio] = out);
  }
  api.panel = function (o, ctx) {
    const box = h('div', { 'data-ctl': 'ex219' }), redraw = ctx.draw;
    if (ctx.mp4) {
      const musicCredits = g.EdMusicLogic && g.EdMusicLogic.creditsForProject ? g.EdMusicLogic.creditsForProject(S.p) : '';
      if (musicCredits) {
        if (o.includeMusicCredits == null) o.includeMusicCredits = true;
        const creditFile = new Blob([musicCredits + '\\n'], { type: 'text/plain;charset=utf-8' });
        const creditToggle = chip(
          o.includeMusicCredits ? 'End-card credits: On' : 'End-card credits: Off',
          () => { o.includeMusicCredits = !o.includeMusicCredits; redraw(); },
          !!o.includeMusicCredits,
          { 'data-act': 'music-credits' }
        );
        const copyCredits = chip('Copy music credits', async () => {
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(musicCredits);
            else {
              const field = h('textarea', { value: musicCredits, readonly: true });
              field.style.position = 'fixed'; field.style.opacity = '0'; document.body.append(field); field.select();
              const ok = document.execCommand && document.execCommand('copy'); field.remove();
              if (!ok) throw new Error('Clipboard access is unavailable.');
            }
            toast('Music credits copied for your video description.');
          } catch (_) { toast('Could not copy music credits. Save the text file instead.'); }
        });
        box.append(
          sect('Music attribution'),
          h('p', { class: 'mut small' }, o.includeMusicCredits
            ? 'Genesis will add a visible credits card to the final 5 seconds of this MP4. Save the matching text file for your video description.'
            : 'The visible credits card is off. You still need to provide the required attribution when publishing this video.'),
          h('div', { class: 'chips' }, creditToggle, copyCredits, link(creditFile, fileBase(S.p.name) + '_music-credits.txt', 'Save credits'))
        );
      }
      const codecRow = h('div', { class: 'chips', 'data-ctl': 'codec' });
      const rate = h('input', { type: 'number', class: 'numfld', min: MBPS.min, max: MBPS.max, step: 0.5, placeholder: 'Auto', value: o.mbps || '', 'aria-label': 'Bitrate in Mbps', onchange: () => { o.mbps = cleanMbps(rate.value); redraw(); } });
      const p3On = () => { try { return localStorage.getItem('genesis.ed.p3') === '1'; } catch (e) { return false; } };
      if (window.matchMedia && window.matchMedia('(color-gamut: p3)').matches) box.append(sect('Colour'), h('div', { class: 'chips' }, chip(p3On() ? 'Wide colour (P3): on' : 'Wide colour (P3): off', p3On(), () => { try { localStorage.setItem('genesis.ed.p3', p3On() ? '0' : '1'); } catch (e) { return; } U.toast('Reload the editor to apply.'); redraw(); })));
      box.append(sect('Codec'), codecRow, sect('Bitrate (Mbps)'), h('div', { class: 'chips' }, rate, o.mbps ? chip('Auto', () => { o.mbps = null; redraw(); }) : ''));
      codecsFor(S.p.ratio).then((s) => {
        if (o.codec && !(s[o.codec] >= o.res)) o.codec = '';
        codecRow.append(chip('Auto', () => { o.codec = ''; redraw(); }, !o.codec));
        [['avc', 'H.264'], ['hevc', 'HEVC'], ['av1', 'AV1']].forEach(([id, label]) => { if (s[id] >= o.res) codecRow.append(chip(label, () => { o.codec = id; redraw(); }, o.codec === id, { 'data-codec': id })); });
        const no = [['hevc', 'HEVC'], ['av1', 'AV1']].filter(([id]) => !(s[id] >= o.res)).map((x) => x[1]);
        if (no.length) codecRow.after(h('p', { class: 'mut' }, 'This device cannot encode ' + no.join(' or ') + ' at ' + o.res + 'p.'));
      });
      box.append(sect('Several shapes at once'), h('div', { class: 'chips', 'data-ctl': 'ratios' }, ['9:16', '16:9', '1:1', '4:5'].map((r) => chip(r, () => { if (picked.has(r)) picked.delete(r); else picked.add(r); redraw(); }, picked.has(r))),
        picked.size ? h('button', { class: 'chip', 'data-act': 'batch', onclick: () => { picked.forEach((r) => queue.push(queueItem(o, r))); ctx.close(); runQueue(); } }, 'Export ' + picked.size) : ''));
      box.append(sect('Queue'), h('div', { class: 'chips' }, chip('Add to queue', () => { queue.push(queueItem(o)); toast('Added to the queue'); redraw(); }, false, { 'data-act': 'queue-add' }), queue.length ? chip('Open queue (' + queue.length + ')', () => { ctx.close(); showQueue(); }, false, { 'data-act': 'queue-open' }) : ''));
    }
    const m4a = chip('M4A', () => { ctx.close(); exportAudio(o, 'm4a'); }, false, { 'data-act': 'm4a', hidden: true });
    aacOk().then((y) => { m4a.hidden = !y; });
    box.append(sect('Sound only'), h('div', { class: 'chips' }, m4a, chip('MP3', () => { ctx.close(); exportAudio(o, 'mp3'); }, false, { 'data-act': 'mp3' })));
    const len = span(o).duration;
    box.append(sect('GIF'), h('div', { class: 'chips' }, [320, 480, 640].map((w) => chip(w + ' px', () => { gifOpt.width = w; redraw(); }, gifOpt.width === w)), [8, 10, 15].map((f) => chip(f + ' fps', () => { gifOpt.fps = f; redraw(); }, gifOpt.fps === f)),
      chip('Make GIF', () => { ctx.close(); exportGif(o, gifOpt.width, gifOpt.fps); }, false, { 'data-act': 'gif' })));
    if (len > GIF_MAX) box.append(h('p', { class: 'mut' }, 'A GIF holds the first ' + GIF_MAX + ' seconds. Set In and Out to choose which part.'));
    const afps = Math.min(30, o.fps || 30), alen = Math.min(span(o).duration, ALPHA_MAX / afps);
    box.append(sect('Transparent background'), h('div', { class: 'chips' }, chip('PNG frames (ZIP)', () => { ctx.close(); exportAlpha(o, afps); }, false, { 'data-act': 'alpha' })),
      h('p', { class: 'mut' }, 'Empty areas stay clear, so it works as an overlay in another editor. ' + (span(o).duration > alen ? 'Holds the first ' + Math.floor(alen) + ' seconds; set In and Out to choose which part. ' : '') + 'MP4 cannot be transparent.'));
    box.append(sect('Cover'), h('div', { class: 'chips' }, chip('Make a cover or thumbnail', () => { ctx.close(); coverEditor(); }, false, { 'data-act': 'cover' })));
    return box;
  };
})(typeof window !== 'undefined' ? window : globalThis);
