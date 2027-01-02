/* Rejuvini Director, on screen: a few pieces to tap, an eye, a sentence and a wand. Footage is measured and listened to here on
   the device. With the eye on, and only then, small stills of chosen moments go to the AI server so the Director
   can see what is in them. A sentence the phone cannot read goes there as text. The files themselves never leave.
   The thinking is in s75-director-logic.js. */
(function (root) {
  'use strict';
  const U = root.EdUI, D = root.EdDirectLogic, d = root.document;
  if (!U || !D || !d) return;
  const S = U.S, M = U.M, h = U.h;
  const PIECES = [['film', 'Film', '🎬'], ['pulse', 'Pulse', '⚡'], ['memory', 'Memory', '🌅'], ['clean', 'Clean', '✨']];
  const LENGTHS = [15, 30, 60];
  const measured = new Map();
  const MEASURE = 2;                                 // bump when the way a frame is measured changes
  const STOPPED = { name: 'AbortError' };
  let draft = null, draftFor = '', running = false;

  /* true when the event arrived, false when it timed out */
  const wait = (el, ev, ms) => new Promise((ok) => { const done = (fired) => { clearTimeout(t); ok(fired); }, t = setTimeout(() => done(false), ms || 5000); el.addEventListener(ev, () => done(true), { once: true }); });
  const check = (signal) => { if (signal.aborted) throw STOPPED; };
  /* lets Cancel cut a slow wait short. Only for work that does not touch the project. */
  const until = (signal, promise) => new Promise((ok, no) => {
    if (signal.aborted) { no(STOPPED); return; }
    const stop = () => no(STOPPED); signal.addEventListener('abort', stop, { once: true });
    promise.then(ok, no).finally(() => signal.removeEventListener('abort', stop));
  });
  const picture = () => M.mainTrack(S.p).clips.filter((c) => (c.type === 'video' || c.type === 'image') && S.p.assets[c.assetId] && !c.freeze);
  const settings = () => {
    if (draftFor !== S.p.id || !draft) { draftFor = S.p.id; draft = Object.assign(D.defaults(), { ratio: D.RATIOS.includes(S.p.ratio) ? S.p.ratio : '9:16' }, S.p.director && S.p.director.settings); }
    return draft;
  };

  /* The footage to cut from: what is on the timeline now, plus what an earlier pass left out.
     A file that was used and has since been removed by hand stays removed. */
  function sources() {
    const kept = (S.p.director && S.p.director.sources) || [], used = (S.p.director && S.p.director.used) || [];
    const now = picture().map((c) => c.assetId);
    return Array.from(new Set(kept.concat(now))).filter((id) => S.p.assets[id] && S.blobs[id] && (now.includes(id) || !used.includes(id)))
      .map((id) => ({ assetId: id, kind: S.p.assets[id].kind === 'image' ? 'image' : 'video', dur: Number(S.p.assets[id].dur) || 3, w: S.p.assets[id].w, h: S.p.assets[id].h }));
  }

  /* What was measured is saved on the asset, so it survives a reload. Assets are outside Undo. */
  function saved(assetId) {
    const m = S.p.assets[assetId] && S.p.assets[assetId].measure;
    return m && m.v === MEASURE && Array.isArray(m.s) && m.s.length ? { samples: m.s.map((p) => ({ t: p[0], score: p[1], x: p[2], y: p[3] })), cuts: m.c || [] } : null;
  }
  const known = (assetId) => saved(assetId) || measured.get(assetId);
  const stepsFor = (src, videos) => (known(src.assetId) || src.kind === 'image' ? 1 : D.sampleCount(src.dur, videos));

  /* Answers { samples, cuts } */
  async function measure(src, videos, signal, tick) {
    check(signal);
    const ready = known(src.assetId);
    if (ready) { tick(1); return ready; }
    const size = 48, cv = d.createElement('canvas'); cv.width = cv.height = size;
    const g = cv.getContext('2d', { willReadFrequently: true }), url = URL.createObjectURL(S.blobs[src.assetId]), samples = [], lums = [], cuts = [];
    let video = null, clean = true;
    const look = (el, previous) => { g.drawImage(el, 0, 0, size, size); return D.frame(g.getImageData(0, 0, size, size).data, size, size, previous); };
    const take = (el, t) => { const f = look(el, lums[lums.length - 1]); lums.push(f.lum); samples.push({ t, score: D.score(f), x: f.x, y: f.y }); tick(1); };
    try {
      if (src.kind === 'image') { const img = new Image(); const loaded = wait(img, 'load'); img.src = url; clean = await until(signal, loaded); take(img, 0); }
      else {
        const v = video = d.createElement('video'); v.muted = true; v.preload = 'auto';
        const loaded = wait(v, 'loadeddata', 8000); v.src = url; clean = await until(signal, loaded);
        const seek = async (t) => { const seeked = wait(v, 'seeked', 3000); v.currentTime = t; if (!await until(signal, seeked)) clean = false; };
        const lumAt = async (t) => { await seek(t); return look(v).lum; };
        const n = D.sampleCount(src.dur, videos);
        for (let i = 0; i < n; i++) { const t = src.dur * (i + 0.5) / n; await seek(t); take(v, t); }
        /* boundaries: the ends are looked at too, so a cut near the start or finish is not missed */
        const first = Math.min(0.05, samples[0].t / 2), last = Math.max(src.dur - 0.1, samples[n - 1].t);
        const times = [first].concat(samples.map((p) => p.t), last), seen = [await lumAt(first)].concat(lums, [await lumAt(last)]);
        const jumps = [];
        for (let i = 1; i < times.length; i++) { const by = D.change(seen[i - 1], seen[i]); if (by > D.JUMP) jumps.push({ i, by }); }
        jumps.sort((a, b) => b.by - a.by);
        const most = Math.max(2, Math.min(12, Math.floor(48 / Math.max(1, videos))));
        for (let k = 0; k < jumps.length; k++) {
          const i = jumps[k].i;
          if (k < most) { const found = await D.findCut(times[i - 1], seen[i - 1], times[i], seen[i], lumAt); if (found) cuts.push(found); }
          else if (jumps[k].by > D.JUMP * 2) cuts.push([times[i - 1], times[i]]);       // no time to narrow it: keep clear of the whole gap
        }
      }
    } catch (e) { if (e === STOPPED) throw e; clean = false; /* an unreadable file still gets a place, with an average score */ }
    finally { if (video) { video.removeAttribute('src'); video.load(); } URL.revokeObjectURL(url); }
    const result = { samples, cuts };
    measured.set(src.assetId, result);
    /* a file that stalled is not saved, so a later session measures it again */
    if (clean && samples.length) {
      const r = (v) => +v.toFixed(3);
      S.p.assets[src.assetId].measure = { v: MEASURE, s: samples.map((p) => [r(p.t), r(p.score), r(p.x), r(p.y)]), c: cuts.map((c) => c.map(r)) };
      U.queueSave();
    }
    return result;
  }
  const peaksOf = async (assetId) => { try { return await U.Store.peaks(assetId, S.blobs[assetId]); } catch (_) { return null; } };
  const audible = async (src) => { if (src.kind !== 'video') return false; const pk = await peaksOf(src.assetId); return !!pk && pk.length > 0 && Array.prototype.reduce.call(pk, (n, v) => n + Math.abs(v), 0) / pk.length > 0.04; };

  /* A built-in CC0 track in the style's mood, so the finished video needs no credit. */
  async function soundtrack(st, signal) {
    const L = root.EdMusicLogic; if (!L || !st.music) return null;
    const moods = (D.STYLES[st.style] || D.STYLES.film).moods, found = [];
    for (const mood of moods) (await until(signal, L.searchTracks('', mood, 0))).forEach((t) => { if (t.provider === 'Genesis') found.push(t); });
    if (!found.length) return null;
    const track = found[st.song % found.length];
    const known = (S.p.director && S.p.director.tracks) || {};
    let assetId = known[track.id];
    if (!assetId || !S.p.assets[assetId] || !S.blobs[assetId]) {
      const file = await until(signal, L.downloadTrack(track));
      if (!await U.importBlobs([{ blob: file.blob, name: file.name }], { audio: true, at: 0 })) return null;
      const clip = S.sel && M.findClip(S.p, S.sel); if (!clip) return null;
      assetId = clip.c.assetId; M.removeClip(S.p, clip.c.id); S.sel = null;
      S.p.assets[assetId].music = { provider: 'Genesis', providerId: String(track.providerId), title: track.title, artist: track.artist, licence: 'CC0', addedAt: Date.now() };
    }
    const pk = await peaksOf(assetId);
    return { assetId, id: track.id, dur: Number(S.p.assets[assetId].dur) || track.duration || 60, beats: pk ? M.detectBeats(pk) : [] };
  }

  /* ---- seeing ---- */
  const CONSENT = 'genesis.ai.vision.v1';            // shared with Rejuvini chat: a no there is a no here
  const ASKED = 'genesis.director.eye.v1';           // chat asks about fewer pictures, so the Director asks its own question once
  const SIGHT = 1, TILE = 384, COLS = 4;
  const stored = (k, v) => { try { if (v === undefined) return root.localStorage.getItem(k); root.localStorage.setItem(k, v); } catch (_) { /* private mode */ } return null; };
  const eye = () => (stored(CONSENT) === '0' ? 'off' : stored(CONSENT) === '1' && stored(ASKED) === '1' ? 'on' : 'ask');
  const setEye = (yes) => { stored(CONSENT, yes ? '1' : '0'); stored(ASKED, '1'); };
  async function reachable() {
    const A = root.GenesisAI, V = root.VS || {};
    if (!A || !A.gatewayUrl() || root.navigator.onLine === false) return false;
    /* a sign-in check that stalls must not hold up the edit */
    try { return !!(V.auth && await Promise.race([V.auth.getAccessToken(), new Promise((ok) => setTimeout(ok, 5000, null))])); } catch (_) { return false; }
  }
  /* Answers true or false, and remembers it. Closing the question is a no for now only. */
  function askEye() {
    return new Promise((ok) => {
      let m; const answer = (yes) => { setEye(yes); ok(yes); m.close(); };
      const pick = (yes) => h('button', { type: 'button', class: 'dr-yn' + (yes ? ' yes' : ''), 'data-act': yes ? 'eye-yes' : 'eye-no', onclick: () => answer(yes) }, U.I(yes ? 'eye' : 'eyeoff', 20), yes ? 'Yes' : 'No');
      m = U.modal([h('div', { class: 'dr-ask', role: 'dialog', 'aria-label': 'Let the Director see' }, U.I('eye', 40), h('p', null, 'Send a few small stills to Google so I can see your footage?'), h('div', null, pick(false), pick(true)))], { onClose: () => ok(false) });
    });
  }

  /* notes are saved on the asset like measurements: [time, quality, keep, x, y, what], -1 for no point */
  const recall = (assetId) => {
    const v = S.p.assets[assetId] && S.p.assets[assetId].sight;
    return v && v.v === SIGHT && Array.isArray(v.n) ? v.n.map((e) => ({ t: e[0], q: e[1], keep: !!e[2], x: e[3] < 0 ? null : e[3], y: e[4] < 0 ? null : e[4], what: e[5] || '' })) : [];
  };
  function remember(assetId, found) {
    const r = (v) => (v === null ? -1 : +v.toFixed(3));
    S.p.assets[assetId].sight = { v: SIGHT, n: recall(assetId).concat(found).slice(-60).map((n) => [r(n.t), n.q, n.keep ? 1 : 0, r(n.x), r(n.y), n.what]) };
    U.queueSave();
  }

  /* One file open at a time. at(file, t) answers a drawable picture of it there, or null. */
  function reader(signal) {
    let open = null;
    const shut = () => { if (!open) return; if (open.el.tagName === 'VIDEO') { open.el.removeAttribute('src'); open.el.load(); } URL.revokeObjectURL(open.url); open = null; };
    const at = async (src, t) => {
      const video = src.kind === 'video';
      if (!open || open.id !== src.assetId) {
        shut();
        const el = video ? d.createElement('video') : new Image(), url = URL.createObjectURL(S.blobs[src.assetId]);
        if (video) { el.muted = true; el.preload = 'auto'; }
        const loaded = wait(el, video ? 'loadeddata' : 'load', 8000); el.src = url;
        open = { id: src.assetId, el, url, ok: false };
        open.ok = await until(signal, loaded);
      }
      if (!open.ok) return null;
      if (video && Math.abs(open.el.currentTime - t) > 0.001) { const seeked = wait(open.el, 'seeked', 3000); open.el.currentTime = t; if (!await until(signal, seeked)) return null; }
      return open.el;
    };
    return { at, shut };
  }

  /* Where a shot has to be cropped hard enough to lose someone, look at it a few times and follow what moves.
     All on the device. Ticks add up to 1. A shot that cannot be read keeps its still framing. */
  async function track(made, list, signal, tick) {
    if (!D.follow) return;
    const [rw, rh] = made.ratio.split(':').map(Number), size = 48, looks = 9;
    const cv = d.createElement('canvas'); cv.width = cv.height = size;
    const g = cv.getContext('2d', { willReadFrequently: true }), frames = reader(signal);
    try {
      for (const shot of made.shots) {
        check(signal);
        const src = list[shot.src], R = src.w > 0 && src.h > 0 ? (src.w / src.h) / (rw / rh) : 1;
        if (src.kind === 'video' && shot.dur >= 1.2 && Math.max(R, 1 / R) > 1.15) {
          const lums = [];
          for (let i = 0; i < looks; i++) {
            const el = await frames.at(src, shot.in + Math.min(shot.dur - 0.05, shot.dur * i / (looks - 1)) * shot.speed);
            if (!el) break;
            g.drawImage(el, 0, 0, size, size); lums.push(D.frame(g.getImageData(0, 0, size, size).data, size, size).lum);
          }
          const path = lums.length === looks && D.follow(lums, size);
          if (path) shot.path = path;
        }
        tick(1 / made.shots.length);
      }
    } finally { frames.shut(); }
  }

  /* The chosen moments as numbered tiles, eight to a picture: one request carries all eight. */
  async function sheets(media, picks, signal, tick) {
    /* the picks come file by file, so only one file is open at a time */
    const out = [], frames = reader(signal);
    try {
      for (let start = 0; start < picks.length; start += D.SHEET) {
        const group = picks.slice(start, start + D.SHEET), cv = d.createElement('canvas'), tiles = [];
        cv.width = TILE * Math.min(COLS, group.length); cv.height = TILE * Math.ceil(group.length / COLS);
        const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
        for (const pick of group) {
          const el = await frames.at(media[pick.src], pick.t); tick();
          const w = el && (el.videoWidth || el.naturalWidth), tall = el && (el.videoHeight || el.naturalHeight);
          if (!w || !tall) continue;
          const i = tiles.length, left = (i % COLS) * TILE, top = Math.floor(i / COLS) * TILE, k = TILE / Math.max(w, tall), dw = w * k, dh = tall * k;
          g.drawImage(el, left + (TILE - dw) / 2, top + (TILE - dh) / 2, dw, dh);
          g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(left + 1.5, top + 1.5, TILE - 3, TILE - 3);
          g.fillStyle = '#000'; g.fillRect(left, top, 54, 42);
          g.fillStyle = '#fff'; g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(i + 1), left + 27, top + 22);
          tiles.push({ pick, x: (TILE - dw) / 2 / TILE, y: (TILE - dh) / 2 / TILE, w: dw / TILE, h: dh / TILE });
        }
        if (tiles.length) out.push({ tiles, data: cv.toDataURL('image/jpeg', 0.72).split(',')[1] });
      }
    } finally { frames.shut(); }
    return out;
  }

  const QUESTION = (n) => 'This picture is a grid of ' + n + ' numbered tiles. Each tile is a still from footage someone wants cut into a video. Judge every tile. For each give: n (its number); what (2 to 5 plain words for what is shown); q (0 to 10, how much a viewer would want to watch this moment: a clear subject, faces and feeling, action and beautiful light score high; an empty wall, floor, ceiling or a dull or badly framed view scores low); keep (false only if unusable: very blurred, lens covered, shot from a pocket or by accident, nearly black); x and y (the centre of the main subject inside its own tile, 0 to 1 from the tile\'s left and top edge; leave both out when there is no clear subject). Do not identify anyone. Reply {"moments":[{"n":1,"what":"","q":5,"keep":true,"x":0.5,"y":0.5}]} with one entry for every tile.';

  /* Shows the model what it has not seen yet and saves its notes. Answers '' when all went well, else 'unseen' or
     'limit'. Never stops the edit: whatever cannot be seen is judged by the numbers. */
  async function look(media, shot, signal, progress) {
    const picks = D.choose(media, shot);
    if (!picks.length) return '';
    try {
      let drawn = 0;
      const made = await sheets(media, picks, signal, () => progress(0.4 * ++drawn / picks.length));
      if (!made.length) return 'unseen';
      check(signal);
      let back = 0, failed = '';
      await until(signal, Promise.all(made.map(async (sheet) => {
        try {
          const r = await root.GenesisAI.complete({ task: 'assist', prompt: QUESTION(sheet.tiles.length), image: sheet.data, json: true, signal, timeoutMs: 45000 });
          if (signal.aborted) return;
          const found = new Map();
          D.notes(r.json, sheet.tiles.length).forEach((e) => {
            const tile = sheet.tiles[e.n - 1], id = media[tile.pick.src].assetId;
            found.set(id, (found.get(id) || []).concat({ t: tile.pick.t, q: e.q, keep: e.keep, x: D.onPicture(e.x, tile.x, tile.w), y: D.onPicture(e.y, tile.y, tile.h), what: e.what }));
          });
          if (!found.size) failed = failed || 'unseen';
          found.forEach((list, id) => remember(id, list));
        } catch (e) { failed = e && e.code === 'daily_limit' ? 'limit' : failed || 'unseen'; }
        progress(0.4 + 0.6 * ++back / made.length);
      })));
      return failed;
    } catch (e) { if (e === STOPPED) throw e; return 'unseen'; }
  }

  /* A ring that fills, with a cross in the middle. No words, no numbers. */
  function ring(cancel) {
    const fill = h('i', { class: 'dr-ring', role: 'progressbar', 'aria-label': 'Directing', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' });
    const stop = h('button', { type: 'button', class: 'dr-stop', 'data-act': 'direct-cancel', 'aria-label': 'Cancel' }, U.I('x', 26));
    const m = U.modal([h('div', { class: 'dr-wait' }, fill, stop)], { lock: true });
    const press = () => { stop.disabled = true; cancel(); };
    stop.addEventListener('click', press);
    stop.addEventListener('keydown', (e) => { if (e.key === 'Escape') press(); });
    stop.focus();
    let shown = 0;
    return { close: m.close, set: (part) => { shown = Math.max(shown, Math.min(1, part)); fill.style.setProperty('--p', shown); fill.setAttribute('aria-valuenow', String(Math.round(shown * 100))); } };
  }

  /* ---- listening ---- */
  /* Speech to text on the device, so cuts fall between sentences. Nothing is sent. The words are kept on the
     asset like the measurements, so a file is only listened to once. */
  const HEARD = 1, TOO_BIG = 250e6, TOO_LONG = 900, PEAKS_MAX = 90e6, NOTED = 'genesis.director.ear.v2';
  const heardOn = (assetId) => {
    const kept = S.p.assets[assetId] && S.p.assets[assetId].heard;
    return kept && kept.v === HEARD && Array.isArray(kept.w) ? kept.w.map((w) => ({ start: w[0], end: w[1], text: w[2] })) : null;
  };
  const toHear = (src) => !!root.EdCaptions && src.kind === 'video' && !heardOn(src.assetId) && src.dur <= TOO_LONG && S.blobs[src.assetId].size <= TOO_BIG;
  const hearSteps = (src) => (toHear(src) ? Math.min(60, Math.max(3, Math.ceil(src.dur / 3))) : 0);
  /* a model that never answers must not hold the edit: give up when nothing has moved for a long while */
  const patient = (signal, ms, start) => new Promise((ok, no) => {
    let t; const arm = () => { clearTimeout(t); t = setTimeout(() => no(new Error('No answer')), ms); };
    arm();
    until(signal, start(arm)).then(ok, no).finally(() => clearTimeout(t));
  });
  /* The speech model is optional. Without it the Director still cuts, only not between sentences. It asks once,
     and this edit goes ahead either way: a yes downloads in the background for next time. */
  async function canListen() {
    const C = root.EdCaptions, D = root.caches && root.GenesisDownloads;
    if (C.hasOwnTranscriber()) return true;
    if (!D) return false;
    if (await D.has('captions-tiny')) return true;
    const at = D.get('captions-tiny');
    if (!stored(NOTED) && !(at && at.ok && at.status !== 'off')) {
      stored(NOTED, '1');
      if (await D.ask('captions-tiny', 'Optional. It lets the Director cut between sentences. This edit is made now, without it.')) D.start('captions-tiny');
    }
    return false;
  }
  /* Answers false when the speech model could not be had: the edit then goes ahead without it. */
  async function listen(list, signal, tick) {
    const C = root.EdCaptions; let ready = false;
    for (const src of list) {
      const steps = hearSteps(src); if (!steps) continue;
      const blob = S.blobs[src.assetId]; let audio = null, part = 0;
      const to = (now) => { tick((now - part) * steps); part = now; };
      if (blob.size > PEAKS_MAX || await until(signal, audible(src))) {        // no loudness for very big files: just try
        try { audio = await until(signal, C.decode16k(blob, 0, src.dur)); }
        catch (e) { if (e === STOPPED) throw e; }                             // this file's sound cannot be read
      }
      if (audio) {
        const seconds = audio.length / 16000, began = Date.now();
        /* the engine says nothing while it listens, so the ring creeps at a guess of the pace */
        const creep = setInterval(() => to(Math.max(part, 0.9 * (1 - Math.exp((began - Date.now()) / (1000 * (5 + seconds / 3)))))), 500);
        try {
          const got = await patient(signal, 90000 + seconds * 4000, (alive) => C.transcribe(audio, { model: 'tiny', lang: 'auto', ready, onProgress: (m) => {
            alive();
          } }));
          ready = true;
          const round = (v) => Math.round(v * 100) / 100;
          S.p.assets[src.assetId].heard = { v: HEARD, w: D.spoken(got.words, src.dur).map((w) => [round(w.start), round(w.end), w.text]) };
        } catch (e) {
          if (C.stop) C.stop();
          if (e === STOPPED) throw e;
          return false;
        } finally { clearInterval(creep); }
      }
      to(1);
    }
    return true;
  }

  /* ---- your style ---- */
  const MINE = 'genesis.director.style.v1';
  const mineSaved = () => { if (!D.useStyle) return null; try { const v = JSON.parse(stored(MINE) || 'null'); return D.useStyle(v) ? v : null; } catch (_) { return null; } };
  /* a logo small enough to keep on the device with the style */
  async function shrink(blob) {
    const img = await root.createImageBitmap(blob), k = Math.min(1, 480 / Math.max(img.width, img.height)), cv = d.createElement('canvas');
    cv.width = Math.max(1, Math.round(img.width * k)); cv.height = Math.max(1, Math.round(img.height * k));
    cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); img.close();
    const png = cv.toDataURL('image/png');
    return png.length < 600000 ? png : cv.toDataURL('image/webp', 0.9);
  }
  /* the Brand kit on this device is where a first style starts from */
  async function brandKit() {
    const out = {}, B = root.EdBrands && root.EdBrands.brands(root.localStorage);
    if (!B) return out;
    try { const kit = JSON.parse(stored(B.kitKey(B.active())) || '{}'); out.font = kit.font || ''; out.color = kit.color || ''; } catch (_) { /* none */ }
    try {
      const rec = await new Promise((ok) => {
        const r = root.indexedDB.open('genesis-brand', 1); r.onupgradeneeded = () => r.result.createObjectStore('media'); r.onerror = () => ok(null);
        r.onsuccess = () => { const tx = r.result.transaction('media', 'readonly'), q = tx.objectStore('media').get(B.slotKey(B.active(), 'logo')); tx.oncomplete = () => { r.result.close(); ok(q.result); }; tx.onerror = () => ok(null); };
      });
      if (rec) out.logo = await shrink(rec.blob);
    } catch (_) { /* no logo */ }
    return out;
  }
  /* The font, colour and logo for this edit, or null. The logo is brought into the project once. */
  async function brandFor(st) {
    if (!st.mine || !st.brand) return null;
    const saved = mineSaved(), out = { font: st.brand.font, color: st.brand.color };
    if (!saved || !saved.logo) return out;
    const kept = S.p.director && S.p.director.logo;
    out.stamp = saved.stamp;
    if (kept && kept.stamp === saved.stamp && S.p.assets[kept.assetId] && S.blobs[kept.assetId]) { out.logo = kept.assetId; return out; }
    const type = saved.logo.slice(5, saved.logo.indexOf(';')), bytes = Uint8Array.from(root.atob(saved.logo.split(',')[1]), (c) => c.charCodeAt(0));
    const had = new Set(Object.keys(S.p.assets));
    if (!await U.importBlobs([{ blob: new Blob([bytes], { type }), name: type === 'image/webp' ? 'logo.webp' : 'logo.png' }], { overlay: true })) return out;
    out.logo = Object.keys(S.p.assets).find((id) => !had.has(id));
    S.p.tracks.forEach((t) => { t.clips = t.clips.filter((c) => c.assetId !== out.logo); }); S.sel = null;    // the edit places it
    return out;
  }
  /* What goes into the piece: a colour, a font and a logo. Everything else is how the pieces are set now. */
  async function styleSheet(changed) {
    const had = mineSaved(), from = had || await brandKit();
    let color = from.color || '', logo = from.logo || '', m;
    const colour = h('input', { type: 'color', class: 'dr-colour', value: color || '#ffffff', 'aria-label': 'Colour' });
    colour.addEventListener('input', () => { color = colour.value; });
    const fonts = [['Auto', '']].concat(M.FONTS, from.font && !M.FONTS.some((f) => f[1] === from.font) ? [['Brand', from.font]] : []);
    const face = h('select', { class: 'dr-font', 'aria-label': 'Font' }, fonts.map(([name, css]) => h('option', { value: css }, name)));
    face.value = from.font || '';
    const mark = h('button', { type: 'button', class: 'dr-logo', 'data-act': 'style-logo' });
    const paint = () => { mark.replaceChildren(...(logo ? [h('img', { src: logo, alt: '' }), h('b', { 'aria-hidden': 'true' }, '×')] : [U.I('plus', 24)])); mark.setAttribute('aria-label', logo ? 'Remove logo' : 'Add logo'); };
    mark.addEventListener('click', () => {
      if (logo) { logo = ''; paint(); return; }
      const input = h('input', { type: 'file', class: 'dr-logo-file', accept: 'image/png,image/jpeg,image/webp', hidden: true });
      input.addEventListener('change', async () => { const file = input.files[0]; input.remove(); if (!file) return; try { logo = await shrink(file); paint(); } catch (_) { U.toast('That picture did not open'); } });
      d.body.append(input); input.click();
    });
    paint();
    const save = h('button', { type: 'button', class: 'dr-keep', 'data-act': 'style-save', 'aria-label': 'Save my style', onclick: () => {
      const kept = Object.assign(D.keepStyle(settings(), { font: face.value, color, logo }), { stamp: Date.now() }), text = JSON.stringify(kept);
      stored(MINE, text);
      if (stored(MINE) !== text) { U.toast('No room to save it on this device'); return; }
      draft = D.useStyle(kept, settings()); m.close(); changed(); U.toast('★ Saved');
    } }, U.I('check', 24));
    const drop = had ? h('button', { type: 'button', class: 'dr-drop', 'data-act': 'style-delete', 'aria-label': 'Delete my style', onclick: () => {
      stored(MINE, ''); if (settings().mine) draft = D.dropStyle(settings(), settings().style); m.close(); changed();
    } }, U.I('trash', 22)) : null;
    m = U.modal([h('div', { class: 'dr-save', role: 'dialog', 'aria-label': 'My style' }, h('div', null, colour, face, mark), h('div', null, drop, save))]);
    m.card.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); m.close(); } });
  }

  /* ---- say anything ---- */
  /* Words the phone cannot read go as text, with file lengths and, only with the eye on, the short notes about
     what is in them. Never a picture or a file. Answers { settings, changed, shots } or { failed }. */
  async function hear(words, st, list, signal) {
    try {
      const r = await until(signal, root.GenesisAI.complete({ task: 'assist', prompt: D.question(words, st, list), json: true, signal, timeoutMs: 30000 }));
      return D.readAnswer(r.json, words, st, list) || { failed: 'unread' };
    } catch (e) {
      if (e === STOPPED) throw e;
      return { failed: { daily_limit: 'limit', sign_in: 'signin', offline: 'offline' }[e && e.code] || 'unread' };
    }
  }

  async function restyle(st) {
    const brand = await brandFor(st);
    D.restyle(M, S.p, st, Object.keys(S.p.assets).map((id) => ({ assetId: id, words: heardOn(id), dur: S.p.assets[id].dur })), root.EdCaptions, brand);
    return brand && brand.logo ? { stamp: brand.stamp, assetId: brand.logo } : S.p.director && S.p.director.logo;
  }

  /* Everything before a clip moves: measure the files and listen to them, look at them if the eye is on, and put a sentence the phone
     cannot read to the model. Then `act` does its part under the same ring. words are '' when a take was picked. */
  async function pass(words, picked, extra, act) {
    if (running) return 'stopped';
    const read = D.readBrief(words, settings()), list = sources();
    if (!list.length) return false;
    running = true;
    const control = new AbortController(), signal = control.signal;
    let shown = null;
    try {
      /* D.choose and D.question are missing only when an older cached planner is paired with this screen */
      const can = !!D.choose, news = !!words && !!D.question && !read.restyleOnly;
      const online = !picked && can && (eye() !== 'off' || (news && !read.hit.length)) && await reachable();
      /* a take was already looked at when it was drawn */
      const send = online && eye() !== 'off' && (eye() === 'on' || await askEye()), use = can && eye() === 'on';
      const hears = !picked && !!D.spoken && list.some(toHear), deafToSpeech = hears && !await canListen();
      shown = ring(() => control.abort());
      const videos = list.filter((src) => src.kind === 'video').length;
      /* a take was already listened to when it was drawn */
      const listens = !picked && !!D.spoken && !deafToSpeech, ears = listens ? list.reduce((n, src) => n + hearSteps(src), 0) : 0;
      const eyes = send ? 8 : 0, total = list.reduce((n, src) => n + stepsFor(src, videos), 0) + extra + eyes + ears;
      let steps = 0, missed = '', heard = null, deaf = '', unheard = deafToSpeech;
      const tick = (n) => { steps += n; shown.set(steps / total); };
      for (const src of list) Object.assign(src, await measure(src, videos, signal, tick));
      if (D.spoken) {                                      // an older cached planner cannot use words
        if (listens) unheard = !await listen(list, signal, tick);
        list.forEach((src) => { src.words = heardOn(src.assetId) || []; });
      }
      if (use) {
        list.forEach((src) => { src.seen = recall(src.assetId); });
        let part = 0;
        if (send) missed = await look(list, D.shotOf(read.settings), signal, (now) => { tick((now - part) * eyes); part = now; });
        else if (!picked) missed = 'unseen';
        list.forEach((src) => { src.seen = recall(src.assetId); });
      }
      let st = picked ? picked.settings : read.settings;
      if (news && (!read.hit.length || D.namesSeen(words, list))) {
        if (!online) deaf = root.navigator.onLine === false ? 'offline' : 'signin';
        else {
          heard = await hear(words, st, list, signal);
          if (heard.failed) { deaf = heard.failed; heard = null; }
          /* what the phone did read is the person's own word and stands */
          else st = read.hit.reduce((all, k) => Object.assign(all, { [k]: read.settings[k] }), Object.assign({}, heard.settings));
        }
      }
      draft = st;
      return await act({ read, list, st, heard, deaf, unheard, missed, use, signal, tick });
    } catch (e) {
      if (e === STOPPED) return 'stopped';
      throw e;
    } finally { running = false; if (shown) shown.close(); }
  }

  const planned = (st, shots, list, beats) => (shots && D.validate(D.planFrom(st, shots, list, beats), list)) || D.validate(D.plan(st, list, beats), list);
  const sameFiles = (was, list) => !!was && was.length === list.length && list.every((src) => was.includes(src.assetId));

  /* One edit. Everything it does is a single Undo. Cancel, or a failure, puts the project back as it was.
     Returns false with nothing to cut and 'stopped' after Cancel. 'huh-…' means the words could not be read and
     nothing was touched; 'deaf-…' that they could not be read and the pieces were used. When done otherwise: true,
     'unheard' (no speech model), or with the eye on 'seen', 'unseen' (it could not look) or 'limit' (today's AI
     requests are used up).
     picked: a take already chosen, { settings, shots }. */
  async function direct(words, picked) {
    if (running) return 'stopped';
    const finisher = () => {
      const before = M.snap(S.p), depth = S.hist.u.length;
      return () => { S.hist.u.length = Math.min(S.hist.u.length, depth); S.hist.push(before); S.sel = null; U.changed(); U.fitStage(); U.seekTo(0); };
    };
    const quick = D.readBrief(words, settings());
    if (S.p.director && words && quick.restyleOnly) {
      const finish = finisher(), st = draft = quick.settings;
      const logo = await restyle(st);
      S.p.director = Object.assign({}, S.p.director, { settings: st, logo });
      finish(); return true;
    }
    return pass(words, picked, 4, async ({ read, list, st, heard, deaf, unheard, missed, use, signal, tick }) => {
      const prior = S.p.director;
      /* a sentence nobody could read must not recut an edit the person may have worked on */
      if (deaf && !read.hit.length && prior && sameFiles(prior.sources, list)) return 'huh-' + deaf;
      const before = M.snap(S.p), undoWas = S.hist.u.slice(), redoWas = S.hist.r.slice(), selWas = S.sel, finish = finisher();
      const had = new Set(Object.keys(S.p.assets));
      /* take back anything the pass added along the way (the soundtrack) */
      const revert = () => {
        const added = Object.keys(S.p.assets).filter((id) => !had.has(id));
        if (!added.length && M.snap(S.p) === before) return;
        added.forEach((id) => { delete S.p.assets[id]; delete S.blobs[id]; Promise.resolve(U.Store.delMedia(id)).catch(() => {}); });
        M.restore(S.p, before); S.hist.u = undoWas; S.hist.r = redoWas; S.sel = selWas; U.changed(); U.fitStage();
      };
      /* asked for colour, transitions or a title only: the cuts stay as they are */
      if (heard && prior && !heard.shots && heard.changed.concat(read.hit).every((k) => D.LOOK_KEYS.includes(k))) {
        const logo = await restyle(st);
        S.p.director = Object.assign({}, prior, { settings: st, logo });
        finish(); return true;
      }
      let built = false;
      try {
        /* a track that cannot be fetched (no network) must not cost the person the edit */
        let music = null, silent = false;
        try { music = await soundtrack(st, signal); } catch (e) { if (e === STOPPED) throw e; silent = true; }
        tick(2);
        check(signal);
        const made = planned(st, picked ? picked.shots : heard && heard.shots, list, music ? music.beats : []);
        if (!made) return false;
        await track(made, list, signal, tick);
        if (music) { for (const src of list) if (await until(signal, audible(src))) { music.duck = true; break; } }
        const brand = await brandFor(st);
        check(signal);
        D.build(M, S.p, made, list, music, st.captions ? root.EdCaptions : null, D.STYLES[st.style] && D.STYLES[st.style].cap, brand);
        S.p.director = { settings: st, sources: list.map((s) => s.assetId), used: Array.from(new Set(made.shots.map((s) => list[s.src].assetId))),
          tracks: Object.assign({}, prior && prior.tracks, music ? { [music.id]: music.assetId } : {}),
          logo: brand && brand.logo ? { stamp: brand.stamp, assetId: brand.logo } : prior && prior.logo };
        built = true; tick(1);
        finish();
        if (deaf) return 'deaf-' + deaf;
        if (silent) return 'silent';
        if (missed === 'limit') return missed;
        return unheard ? 'unheard' : use && list.some((src) => src.seen.length) ? 'seen' : missed || true;
      } finally { if (!built) revert(); }
    });
  }

  /* ---- three takes ---- */
  const TINT = { cine: 'contrast(1.1) saturate(.85) sepia(.15)', punch: 'contrast(1.25) saturate(1.35)', sunset: 'sepia(.35) saturate(1.35) hue-rotate(-8deg)',
    vivid: 'saturate(1.35)', noir: 'grayscale(1) contrast(1.2)' };
  /* the first shot of a take, framed and tinted as it will be */
  async function poster(made, list, frames) {
    const [rw, rh] = made.ratio.split(':').map(Number), k = 240 / Math.max(rw, rh), cv = d.createElement('canvas');
    cv.width = Math.round(rw * k); cv.height = Math.round(rh * k);
    const shot = made.shots[0], src = list[shot.src];
    const el = await frames.at(src, src.kind === 'video' ? shot.in + shot.dur * shot.speed / 2 : 0);
    const w = el && (el.videoWidth || el.naturalWidth), tall = el && (el.videoHeight || el.naturalHeight);
    if (w && tall) {
      const fill = Math.max(cv.width / w, cv.height / tall), cw = cv.width / fill, ch = cv.height / fill, aim = shot.aim || { x: 0.5, y: 0.5 };
      const inside = (v, most) => Math.min(Math.max(0, v), most);
      cv.getContext('2d').drawImage(el, inside(aim.x * w - cw / 2, w - cw), inside(aim.y * tall - ch / 2, tall - ch), cw, ch, 0, 0, cv.width, cv.height);
    }
    cv.style.filter = TINT[made.look.filter] || 'none';
    return cv;
  }
  /* Three takes on the same wish. Nothing changes until one is tapped. Answers { done, takes }. */
  async function drafts(words) {
    const takes = [];
    const done = await pass(words, null, 3, async ({ read, list, st, heard, deaf, unheard, signal, tick }) => {
      const frames = reader(signal);
      try {
        for (const [i, one] of D.variants(st, read.hit.concat(heard ? heard.changed : [])).entries()) {
          const shots = i === 0 && heard ? heard.shots : null, made = planned(one, shots, list, []);
          if (made) takes.push({ settings: one, shots, made, picture: await poster(made, list, frames) });
          tick(1);
        }
      } finally { frames.shut(); }
      return deaf ? 'deaf-' + deaf : unheard ? 'unheard' : true;
    });
    return { done, takes };
  }
  /* A picture, the rhythm of its cuts as blocks, the feel and the seconds. */
  function choosePane(takes, pick) {
    let m;
    const tiles = takes.map((take, i) => {
      const piece = take.settings.mine ? ['mine', 'Mine', '★'] : PIECES.find((x) => x[0] === take.settings.style) || PIECES[0], secs = Math.round(take.made.shots.reduce((n, c) => n + c.dur, 0));
      const beat = h('span', { class: 'dr-beat', 'aria-hidden': 'true' }, take.made.shots.slice(0, 48).map((c) => h('i', { style: 'flex-grow:' + c.dur.toFixed(2) })));
      return h('button', { type: 'button', class: 'dr-take', 'data-take': String(i), 'aria-label': piece[1] + ', ' + secs + ' seconds, ' + take.made.shots.length + ' shots',
        onclick: () => { m.close(); pick(take); } }, take.picture, beat, h('small', { 'aria-hidden': 'true' }, piece[2] + ' ' + secs + 's'));
    });
    m = U.modal([h('div', { class: 'dr-takes', role: 'dialog', 'aria-label': 'Three takes' }, tiles)]);
    m.card.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); m.close(); } });
    tiles[0].focus({ preventScroll: true });
  }

  /* ---- the pieces ---- */
  const DONE = { seen: 'Done 👁 · ↶ to go back', unseen: 'Done without seeing · ↶ to go back', limit: 'Done without seeing: today’s AI is used up',
    'deaf-offline': 'Done with your pieces: you’re offline', 'deaf-signin': 'Done with your pieces · sign in so I get more', 'deaf-limit': 'Done with your pieces: today’s AI is used up',
    'deaf-unread': 'Done with your pieces · ↶ to go back', silent: 'Done, without music · ↶ to go back',
    unheard: 'Done without listening · ↶ to go back' };
  const UNREAD = { 'huh-offline': 'You’re offline. Try “faster” or “warmer”', 'huh-signin': 'Sign in so I get that, or try “faster”', 'huh-limit': 'Today’s AI is used up. Try “faster” or “warmer”',
    'huh-unread': 'Didn’t catch that. Try “faster” or “warmer”' };
  const addFootage = () => {
    const input = h('input', { type: 'file', accept: 'video/*,image/*', multiple: true, hidden: true });
    input.addEventListener('change', async () => { const files = [...input.files]; input.remove(); if (!files.length) return; await U.importBlobs(files.map((f) => ({ blob: f, name: f.name })), {}); U.openTool('director'); });
    d.body.append(input); input.click();
  };
  function row(cls, items, chosen, pick) {
    const box = h('div', { class: 'dr-row ' + cls, role: 'radiogroup' });
    items.forEach(([value, label, inside]) => {
      const b = h('button', { type: 'button', class: 'dr-piece', role: 'radio', 'data-v': value, 'aria-label': label, 'aria-checked': String(value === chosen) }, inside);
      b.addEventListener('click', () => { box.querySelectorAll('.dr-piece').forEach((n) => n.setAttribute('aria-checked', String(n === b))); pick(value); });
      box.append(b);
    });
    return box;
  }

  U.PANELS.director = {
    title: 'Direct', keep: true,
    build(body) {
      const st = settings();
      if (!sources().length) {
        const add = h('button', { type: 'button', class: 'dr-add', 'aria-label': 'Add photos and videos' }, U.I('plus', 34));
        add.addEventListener('click', addFootage);
        body.append(h('div', { class: 'dr' }, add));
        return;
      }
      const say = h('input', { type: 'text', class: 'dr-say', maxlength: 400, placeholder: 'Say it…', 'aria-label': 'Describe the edit', autocomplete: 'off' });
      const go = h('button', { type: 'button', class: 'dr-go', 'data-act': 'direct', 'aria-label': 'Direct' }, U.I('wand', 28));
      const three = h('button', { type: 'button', class: 'dr-three', 'data-act': 'direct-three', 'aria-label': 'Show three takes' }, h('i'), h('i'), h('i'));
      const tell = (done) => {
        paint();
        if (done === 'stopped') { U.openTool('director'); U.toast('Stopped'); }
        else if (!done) U.toast('Add photos or videos first');
        else if (UNREAD[done]) U.toast(UNREAD[done]);              // nothing changed: stay here and try other words
        else { U.closeTool(); U.toast(DONE[done] || 'Done · ↶ to go back'); }
      };
      const busy = async (work) => {
        if (go.disabled) return; go.disabled = three.disabled = true;
        try { await work(); }
        catch (e) { U.toast((e && e.message) || 'That did not work. Try again.'); }
        finally { go.disabled = three.disabled = false; }
      };
      const run = () => busy(async () => tell(await direct(say.value.trim())));
      three.addEventListener('click', () => busy(async () => {
        const { done, takes } = await drafts(say.value.trim());
        if (done === 'stopped' || !done) { tell(done); return; }
        if (!takes.length) { U.toast('That did not work. Try again.'); return; }
        paint();
        if (String(done).startsWith('deaf-')) U.toast(UNREAD['huh-' + done.slice(5)]);
        else if (done === 'unheard') U.toast('Couldn’t listen to the sound this time');
        choosePane(takes, (take) => busy(async () => tell(await direct('', take))));
      }));
      const see = h('button', { type: 'button', class: 'dr-eye', 'data-act': 'direct-eye' });
      const paint = () => {
        const state = eye();
        see.replaceChildren(U.I(state === 'off' ? 'eyeoff' : 'eye', 22));
        see.setAttribute('aria-pressed', String(state === 'on')); see.setAttribute('aria-label', 'Let the Director see your footage');
      };
      see.addEventListener('click', async () => {
        if (eye() === 'on') { setEye(false); U.toast('Eye off: no pictures are sent'); }
        else if (!await reachable()) U.toast(root.navigator.onLine === false ? 'You’re offline' : 'Sign in so I can see');
        else await askEye();
        paint();
      });
      paint();
      go.addEventListener('click', run);
      /* preventDefault: the ring takes focus on its cross, and the same Enter must not press it */
      say.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
      /* the pieces as the settings are now: a saved style moves all three rows at once */
      const sync = () => {
        const now = settings(), has = !!mineSaved(), on = { 'dr-styles': now.mine && has ? 'mine' : now.style, 'dr-shapes': now.ratio, 'dr-lengths': String(now.len) };
        Object.keys(on).forEach((cls) => wrap.querySelectorAll('.' + cls + ' .dr-piece').forEach((n) => n.setAttribute('aria-checked', String(n.dataset.v === on[cls]))));
        const mine = wrap.querySelector('.dr-piece[data-v="mine"]'); if (!mine) return;
        mine.querySelector('i').textContent = has ? '★' : '＋';
        mine.setAttribute('aria-label', !has ? 'Save my style' : now.mine ? 'My style, tap to change it' : 'My style');
      };
      const choose = (v) => {
        const now = settings(), saved = v === 'mine' && mineSaved();
        if (v !== 'mine') draft = D.dropStyle ? D.dropStyle(now, v) : Object.assign(now, { style: v });
        else if (saved && !now.mine) draft = D.useStyle(saved, now);
        else styleSheet(sync);
        sync();
      };
      const pieces = PIECES.concat(D.keepStyle ? [['mine', 'Mine', '＋']] : []).map(([id, name, glyph]) => [id, name, [h('i', { 'aria-hidden': 'true' }, glyph), h('small', null, name)]]);
      const wrap = h('div', { class: 'dr' },
        row('dr-styles', pieces, st.style, choose),
        row('dr-shapes', D.RATIOS.map((r) => [r, r, h('b', { style: 'aspect-ratio:' + r.replace(':', '/') })]), st.ratio, (v) => { settings().ratio = v; }),
        row('dr-lengths', LENGTHS.map((n) => [n, n + ' seconds', String(n)]), st.len, (v) => { settings().len = v; }),
        h('div', { class: 'dr-last' }, see, say, three, go));
      body.append(wrap); sync();
    }
  };

  const ROOT = U.kit && U.kit.ROOT;
  if (ROOT && !ROOT.some((r) => r[0] === 'director')) ROOT.unshift(['director', 'Direct', 'wand']);
  if (S.p && U.renderTools) U.renderTools();
  root.EdDirect = { direct, drafts, sources };
})(typeof window !== 'undefined' ? window : globalThis);
