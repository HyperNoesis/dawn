/* Step 2.2: project media bin. F038 paste, F040/F041 screen (and camera) recording, F046 folders, F047 search, F048 sort, F050 favourites,
   F051 used marks, F052 source preview with in/out, F058 transparent video, F061 file details, F063 preview-copy size. */
(function (root) {
  'use strict';
  const SIZES = [['0', 'Off'], ['960', '540p'], ['1280', '720p'], ['1706', '960p']];
  const usage = (p) => { const n = {}; p.tracks.forEach((t) => t.clips.forEach((c) => { if (c.assetId) n[c.assetId] = (n[c.assetId] || 0) + 1; })); return n; };
  function select(assets, o) {
    const q = String(o.q || '').toLowerCase().trim();
    const list = assets.filter((a) => !a.wm && !a.bg && (!q || String(a.name || '').toLowerCase().includes(q)) && (!o.fav || a.fav) && (!o.kind || a.kind === o.kind) && (q || !o.folder || a.bin === o.folder));
    const by = { name: (a, b) => String(a.name).localeCompare(String(b.name), undefined, { numeric: true }), date: (a, b) => (b.added || 0) - (a.added || 0), length: (a, b) => (b.dur || 0) - (a.dur || 0) };
    return list.sort(by[o.sort] || by.date);
  }
  /* The part of the source to add. Always inside the file and at least 0.1 s long. */
  function range(dur, a, b) { const s = Math.max(0, Math.min(a || 0, Math.max(0, dur - 0.1))), e = Math.max(s + 0.1, Math.min(b == null ? dur : b, dur)); return { in: s, dur: e - s }; }
  /* Codec names found in the container headers (MP4 four-character codes, WebM codec ids). */
  function codecs(text) {
    const map = { avc1: 'H.264', hvc1: 'HEVC', hev1: 'HEVC', av01: 'AV1', vp09: 'VP9', mp4a: 'AAC', V_VP9: 'VP9', V_VP8: 'VP8', V_AV1: 'AV1', A_OPUS: 'Opus', A_VORBIS: 'Vorbis' };
    return Array.from(new Set(Object.keys(map).filter((k) => text.includes(k)).map((k) => map[k])));
  }
  const proxyLong = () => { const v = root.localStorage && localStorage.getItem('genesis.proxyLong'); return v == null ? 1280 : Number(v); };

  const videoFor = (blob) => new Promise((res, rej) => {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
    const to = setTimeout(() => rej(new Error('timeout')), 10000);
    v.onloadeddata = () => { clearTimeout(to); res(v); }; v.onerror = () => { clearTimeout(to); rej(new Error('unreadable')); };
    v.src = URL.createObjectURL(blob);
  });
  const release = (v) => { const u = v.src; v.removeAttribute('src'); v.load(); URL.revokeObjectURL(u); };
  /* True when a WebM has see-through pixels, so it must not get a preview copy (the copy would turn them black). */
  async function hasAlpha(blob) {
    if (!/webm/i.test(blob.type || '')) return false;
    let v; try {
      v = await videoFor(blob); const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(v, 0, 0, 64, 64);
      const d = x.getImageData(0, 0, 64, 64).data; for (let i = 3; i < d.length; i += 4) if (d[i] < 250) return true; return false;
    } catch (_) { return false; } finally { if (v) release(v); }
  }
  async function details(blob, a) {
    const half = 1 << 21, dec = new TextDecoder('latin1');
    const head = dec.decode(await blob.slice(0, half).arrayBuffer()), tail = blob.size > half ? dec.decode(await blob.slice(-half).arrayBuffer()) : '';
    const rows = [['Type', blob.type || 'unknown'], ['Size', (blob.size / 1e6).toFixed(1) + ' MB'], ['Codec', codecs(head + tail).join(', ') || 'not reported']];
    if (a.w) rows.push(['Picture', a.w + ' × ' + a.h]);
    if (a.dur) rows.push(['Length', a.dur.toFixed(2) + ' s']);
    if (a.kind === 'video') {
      let v; try {
        v = await videoFor(blob);
        if (root.VideoFrame) { const f = new VideoFrame(v); const cs = f.colorSpace; f.close(); rows.push(['Colour', [cs.primaries, cs.transfer, cs.matrix].filter(Boolean).join(' / ') || 'not reported']); }
        if (v.requestVideoFrameCallback) {
          const times = await new Promise((res) => { const t = []; const step = (_, m) => { t.push(m.mediaTime); if (t.length < 20 && !v.ended) v.requestVideoFrameCallback(step); else res(t); }; v.requestVideoFrameCallback(step); v.play().catch(() => res(t)); setTimeout(() => res(t), 3000); });
          const gaps = times.slice(1).map((t, i) => t - times[i]).filter((g) => g > 0).sort((x, y) => x - y);
          if (gaps.length) rows.push(['Frame rate', 'about ' + Math.round(1 / gaps[gaps.length >> 1]) + ' fps']);
        }
      } catch (_) { /* leave those rows out */ } finally { if (v) release(v); }
    }
    return rows;
  }

  const view = { q: '', sort: 'date', fav: false, folder: '', kind: '' }; /* F049 kind: '' | video | photo | audio */
  function build(body) {
    const U = root.EdUI, { h, S, M, Store, modal, askText, toast } = U;
    const list = h('div'), chips = h('div', { class: 'chips' });
    const q = h('input', { class: 'txt', type: 'search', placeholder: 'Search project media', value: view.q, 'aria-label': 'Search project media', oninput: (e) => { view.q = e.target.value; draw(); } });
    const recBar = h('div', { class: 'chips' }, h('button', { class: 'chip', onclick: () => record(false) }, 'Record screen'), h('button', { class: 'chip', onclick: () => record(true) }, 'Screen + camera'));
    const proxy = h('div', { class: 'chips' });
    const drawProxy = () => { proxy.innerHTML = ''; proxy.append(h('span', { class: 'mut' }, 'Preview copies: '), ...SIZES.map(([v, n]) => h('button', { class: 'chip' + (proxyLong() === Number(v) ? ' on' : ''), onclick: () => { localStorage.setItem('genesis.proxyLong', v); drawProxy(); toast('Applies to preview copies made from now on'); } }, n))); };
    function draw() {
      const all = Object.values(S.p.assets).filter((a) => a.kind !== 'font'), folders = Array.from(new Set(all.map((a) => a.bin).filter(Boolean))).sort(), used = usage(S.p);
      if (!folders.includes(view.folder)) view.folder = '';
      chips.innerHTML = '';
      [['date', 'Newest'], ['name', 'Name'], ['length', 'Longest']].forEach(([k, n]) => chips.append(h('button', { class: 'chip' + (view.sort === k ? ' on' : ''), onclick: () => { view.sort = k; draw(); } }, n)));
      chips.append(h('button', { class: 'chip' + (view.fav ? ' on' : ''), 'aria-pressed': String(view.fav), onclick: () => { view.fav = !view.fav; draw(); } }, 'Favourites'));
      [['', 'All'], ['video', 'Video'], ['photo', 'Photos'], ['audio', 'Audio']].forEach(([k, label]) => chips.append(h('button', { class: 'chip' + (view.kind === k ? ' on' : ''), 'data-kind': k || 'all', 'aria-pressed': String(view.kind === k), onclick: () => { view.kind = k; draw(); } }, label)));
      folders.forEach((f) => chips.append(h('button', { class: 'chip' + (view.folder === f ? ' on' : ''), onclick: () => { view.folder = view.folder === f ? '' : f; draw(); } }, '📁 ' + f)));
      list.innerHTML = '';
      const shown = select(all, view);
      shown.forEach((a) => list.append(h('button', { class: 'mitem', 'data-asset': a.id, onclick: () => open(a) }, (a.fav ? '★ ' : '') + (a.name || 'Clip') + ' · ' + a.kind + (a.dur ? ' · ' + a.dur.toFixed(1) + ' s' : '') + (used[a.id] ? ' · used ' + used[a.id] + '×' : ' · not used'))));
      if (!shown.length) list.append(h('p', { class: 'mut' }, all.length ? 'Nothing matches.' : 'Files you add to this project show here.'));
    }
    const saved = () => { U.queueSave(); draw(); };
    async function open(a) {
      const blob = S.blobs[a.id]; if (!blob) { toast('That file is missing from this device'); return; }
      const url = URL.createObjectURL(blob); let inT = 0, outT = null, m;
      const el = h(a.kind === 'image' ? 'img' : a.kind === 'audio' ? 'audio' : 'video', { src: url, controls: true, playsinline: true, style: 'width:100%;max-height:36vh' });
      const label = h('p', { class: 'mut' }), show = () => { const r = range(a.dur || 3, inT, outT); label.textContent = a.kind === 'image' ? '' : 'From ' + r.in.toFixed(2) + ' s, length ' + r.dur.toFixed(2) + ' s'; };
      const add = () => {
        const r = range(a.dur || 3, inT, outT);
        U.edit(() => {
          const t = S.eng.t, c = a.kind === 'image' ? M.baseClip({ type: 'image', assetId: a.id, start: t, dur: 3 }) : M.baseClip({ type: a.kind, assetId: a.id, start: t, dur: r.dur, in: r.in });
          M.addClip(S.p, c); S.sel = c.id;
        });
        m.close();
      };
      const info = h('div');
      m = modal([h('h3', null, a.name || 'Clip'), el, label,
        a.kind === 'image' ? '' : h('div', { class: 'chips' }, h('button', { class: 'chip', onclick: () => { inT = el.currentTime; show(); } }, 'Set in'), h('button', { class: 'chip', onclick: () => { outT = el.currentTime; show(); } }, 'Set out')),
        h('div', { class: 'chips' }, h('button', { class: 'chip', onclick: (e) => { a.fav = !a.fav; e.target.textContent = a.fav ? 'Unfavourite' : 'Favourite'; saved(); } }, a.fav ? 'Unfavourite' : 'Favourite'),
          h('button', { class: 'chip', onclick: async () => { const n = await askText('Folder (leave empty to remove)', a.bin || ''); if (n === null) return; if (n) a.bin = n.slice(0, 40); else delete a.bin; saved(); } }, 'Folder'),
          h('button', { class: 'chip', onclick: async () => { info.innerHTML = 'Reading…'; const rows = await details(blob, a); info.innerHTML = ''; rows.forEach(([k, v]) => info.append(h('p', { class: 'mut' }, k + ': ' + v))); } }, 'Details')),
        info, h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => m.close() }, 'Close'), h('button', { class: 'btn key', onclick: add }, 'Add at playhead'))], { onClose: () => URL.revokeObjectURL(url) });
      show();
    }
    body.append(q, chips, list, recBar, proxy); draw(); drawProxy();
    Promise.all(Object.values(S.p.assets).filter((a) => !a.added).map(async (a) => { const r = await root.GenesisStore.shared().getAsset(a.id); if (r) a.added = r.created; })).then(draw).catch(() => undefined);
  }

  async function record(withCamera) {
    const U = root.EdUI, { h, S, modal, toast } = U, md = navigator.mediaDevices;
    if (!md || !md.getDisplayMedia || !root.MediaRecorder) { toast('This browser cannot record the screen. Try a desktop browser.'); return; }
    let screen, cam = null;
    try {
      screen = await md.getDisplayMedia({ video: true, audio: true });
      if (withCamera) cam = await md.getUserMedia({ video: true, audio: true });
    } catch (_) { if (screen) screen.getTracks().forEach((t) => t.stop()); toast('Recording was not allowed'); return; }
    const make = (stream) => { const chunks = [], r = new MediaRecorder(stream); r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); }; const done = new Promise((res) => { r.onstop = () => res(new Blob(chunks, { type: (r.mimeType || 'video/webm').split(';')[0] })); }); r.start(1000); return { r, done }; };
    const recs = [make(screen)]; if (cam) recs.push(make(cam));
    let m, stopped = false;
    const stop = async () => {
      if (stopped) return; stopped = true; m.close();
      recs.forEach((x) => { if (x.r.state !== 'inactive') x.r.stop(); });
      const blobs = await Promise.all(recs.map((x) => x.done));
      [screen, cam].forEach((s) => s && s.getTracks().forEach((t) => t.stop()));
      const at = S.eng.t, name = 'Screen ' + new Date().toLocaleTimeString();
      await U.importBlobs([{ blob: blobs[0], name }], { at });
      if (blobs[1]) await U.importBlobs([{ blob: blobs[1], name: name + ' camera' }], { at, overlay: true });
    };
    m = modal([h('h3', null, 'Recording…'), h('div', { class: 'mbtns' }, h('button', { class: 'btn key', onclick: stop }, 'Stop'))], { lock: true });
    screen.getVideoTracks()[0].onended = stop;
  }

  if (root.document) document.addEventListener('paste', (e) => {
    const U = root.EdUI; if (!U || !U.S.p || document.querySelector('#studio').hidden || /INPUT|TEXTAREA/.test((e.target && e.target.tagName) || '')) return;
    const files = Array.from((e.clipboardData && e.clipboardData.files) || []).filter((f) => f.type.startsWith('image/'));
    if (files.length) { e.preventDefault(); U.importBlobs(files.map((f) => ({ blob: f, name: f.name || 'Pasted image' }))); }
  });

  root.EdBin = { usage, select, range, codecs, proxyLong, hasAlpha, details, build };
  if (typeof module !== 'undefined') module.exports = root.EdBin;
})(typeof window !== 'undefined' ? window : globalThis);
