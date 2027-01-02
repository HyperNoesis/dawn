/* Downloads: one place for every large file the app needs (speech models, voices, the eraser).
   What has arrived is kept on the phone in small pieces, so changing screens, closing the app or losing the signal never starts it again.
   Finished files go where the code that uses them already looks. App updates do not touch them; only the person can remove them. */
(function (root) {
  'use strict';
  const d = root.document;
  if (root.GenesisDownloads) return;

  const KEY = 'genesis.dl.v1', PARTS = 'rejuvini-parts', MODELS = 'genesis-models-v1', SPEECH = 'transformers-cache';
  const PIECE = 512 * 1024, STALL = 30000, TRIES = 6;
  const HF = 'https://huggingface.co/', LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@';
  /* the same address and fingerprint as js/ed/s80-erase.js (tests/downloads_e2e.py keeps them equal) */
  const ERASE = 'https://media.githubusercontent.com/media/opencv/opencv_zoo/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/inpainting_lama/inpainting_lama_2025jan.onnx';
  const ERASE_SHA = '7df918ac3921d3daf0aae1d219776cf0dc4e4935f035af81841b40adcf74fdf2';

  /* ---------- what can be downloaded. Sizes are a first guess, until the server says. ---------- */
  const file = (url, size, cache, type, more) => Object.assign({ url, size, cache: cache || SPEECH, type: type || 'application/octet-stream' }, more);
  const engine = (v, lib) => [
    file(LIB + v, lib, MODELS, 'text/javascript', { engine: true }),
    file(LIB + v + '/dist/ort-wasm-simd-threaded.jsep.mjs', 44484, MODELS, 'text/javascript', { engine: true }),
    file(LIB + v + '/dist/ort-wasm-simd-threaded.jsep.wasm', 21596019, MODELS, 'application/wasm', { engine: true })
  ];
  const repo = (id, list) => list.map(([name, size]) => file(HF + id + '/resolve/main/' + name, size, SPEECH, /json$/.test(name) ? 'application/json' : '', name === 'generation_config.json' ? { optional: true } : null));
  const whisper = (id, encoder, decoder) => repo(id, [['config.json', 2300], ['generation_config.json', 3700], ['preprocessor_config.json', 340], ['tokenizer_config.json', 283000], ['tokenizer.json', 2480000], encoder, decoder]);
  const Q8 = [['onnx/encoder_model_quantized.onnx', 10124910], ['onnx/decoder_model_merged_quantized.onnx', 30727765]];
  const captions = (id, cpu, gpu) => (variant) => engine('3.8.1', 888173).concat(whisper(id, ...(variant === 'gpu' ? gpu : cpu)));
  const KOKORO = 'onnx-community/Kokoro-82M-v1.0-ONNX';
  const PACKS = {
    'captions-tiny': { name: 'Captions speech model, fast', short: 'Speech model', about: 'For Auto captions.', gpu: true,
      files: captions('onnx-community/whisper-tiny', Q8, [['onnx/encoder_model.onnx', 32900000], ['onnx/decoder_model_merged_q4.onnx', 86700000]]) },
    'captions-base': { name: 'Captions speech model, better', short: 'Better speech model', about: 'Auto captions with fewer mistakes.', gpu: true,
      files: captions('onnx-community/whisper-base', [['onnx/encoder_model_quantized.onnx', 23200000], ['onnx/decoder_model_merged_quantized.onnx', 53500000]], [['onnx/encoder_model.onnx', 82500000], ['onnx/decoder_model_merged_q4.onnx', 123000000]]) },
    voices: { name: 'Text to speech voices', short: 'Voices', about: 'Reads your words out loud.',
      files: () => engine('3.8.1', 888173).concat(repo(KOKORO, [['config.json', 44], ['tokenizer_config.json', 113], ['tokenizer.json', 3500], ['onnx/model_quantized.onnx', 92361116]]), [file(HF + KOKORO + '/resolve/main/voices/af_heart.bin', 522240, 'kokoro-voices', '', { extra: true })]) },
    erase: { name: 'Object eraser', short: 'Eraser', about: 'Removes things from a picture.',
      files: () => [file(ERASE, 92591623, MODELS, '', { sha: ERASE_SHA })] },
    wake: { name: 'Beep-free “Rejuvini” listening', short: 'Beep-free listening', about: 'Your phone hears its name by itself.',
      files: () => engine('3.5.1', 849451).concat(whisper('Xenova/whisper-tiny.en', ...Q8)),
      off: () => ['genesis.ai.silent', 'genesis.ai.silent.want', 'genesis.ai.silent.have', 'genesis.ai.wake.backup'].forEach((k) => { try { root.localStorage.setItem(k, '0'); } catch (_) { /* private mode */ } }) }
  };
  const RUNNABLE = ['queued', 'downloading', 'waiting'], OPEN = RUNNABLE.concat(['paused', 'error']);

  const SAY = {
    network: 'Your connection kept dropping. Tap Continue when it is steadier. What has arrived is kept.',
    private: 'This browser window cannot keep downloads (private mode?). Open Genesis in your normal browser.',
    server: 'The download server has a problem right now. That is on our side, not your phone. Tap Continue later.',
    busy: 'The download server is busy. It is not your phone. Tap Continue in a few minutes.',
    missing: 'This file is not where it should be. That is on our side, not your phone.',
    damaged: 'The file got damaged on the way. Tap Continue to fetch it again.'
  };
  const fail = (why, more) => Object.assign(new Error(why), { why, more });
  const explain = (e) => {
    const why = (e && e.why) || (e && e.name === 'QuotaExceededError' ? 'space' : e && e.name === 'SecurityError' ? 'private' : 'network');
    return { code: why, error: why === 'space' ? 'Your phone is out of storage space. Free about ' + ((e && e.more) || 100) + ' MB, then tap Continue.' : SAY[why] };
  };

  /* ---------- remembered state, shared by every screen ---------- */
  let memory = {};
  const all = () => { try { return JSON.parse(root.localStorage.getItem(KEY)) || {}; } catch (_) { return memory; } };
  const get = (id) => all()[id] || null;
  const listeners = new Set();
  const on = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
  const tell = (id) => Array.from(listeners).forEach((f) => { try { f(id); } catch (e) { console.error(e); } });
  function set(id, patch) {
    const v = all(); v[id] = Object.assign({}, v[id], patch); memory = v;
    try { root.localStorage.setItem(KEY, JSON.stringify(v)); } catch (_) { /* private mode: remembered until the screen changes */ }
    tell(id);
  }

  /* ---------- which files, and whether they are already on the phone ---------- */
  let gpuAsk = null;
  const device = () => gpuAsk || (gpuAsk = (async () => { try { return root.navigator.gpu && await root.navigator.gpu.requestAdapter() ? 'gpu' : 'cpu'; } catch (_) { return 'cpu'; } })());
  const cached = async (f) => (await root.caches.open(f.cache)).match(f.url);
  const whole = async (files) => { for (const f of files) if (!f.engine && !f.optional && !f.extra && !(await cached(f))) return false; return true; };
  /* the kind of model to use here: one already on the phone wins, so nothing is ever fetched twice */
  async function variant(id) {
    if (!PACKS[id] || !PACKS[id].gpu) return '';
    const mine = await device(), other = mine === 'gpu' ? 'cpu' : 'gpu';
    try { if (await whole(PACKS[id].files(mine))) return mine; if (await whole(PACKS[id].files(other))) return other; } catch (_) { /* no cache */ }
    const s = get(id); return (s && OPEN.includes(s.status) && s.variant) || mine;
  }
  async function has(id) {
    if (!PACKS[id] || !root.caches) return false;
    try { return await whole(PACKS[id].files(await variant(id))); } catch (_) { return false; }
  }
  const partKey = (url, at) => url + (url.indexOf('?') < 0 ? '?' : '&') + 'part=' + at;
  async function dropParts(url) {
    const box = await root.caches.open(PARTS);
    for (const req of await box.keys()) if (req.url.startsWith(partKey(url, ''))) await box.delete(req);
  }
  /* how big one file is: what is stored, what the server said before, or asked now */
  async function sizeOf(f, guess) {
    const hit = await cached(f); if (hit) return Number(hit.headers.get('content-length')) || f.size;
    const t = await (await root.caches.open(PARTS)).match(partKey(f.url, 'total')); if (t) return Number(await t.text()) || f.size;
    if (guess || f.engine || f.size < 5e6 || root.navigator.onLine === false) return f.size;
    const stop = new AbortController(), timer = root.setTimeout(() => stop.abort(), 8000);
    try { const r = await root.fetch(f.url, { method: 'HEAD', cache: 'no-store', signal: stop.signal }), n = Number(r.headers.get('content-length')); return r.ok && n > 0 ? n : f.size; }
    catch (_) { return f.size; } finally { root.clearTimeout(timer); }
  }
  /* bytes still to fetch; guess: from what is known here, without asking the server */
  async function left(id, guess) {
    let n = 0;
    try { for (const f of PACKS[id].files(await variant(id))) if (!f.extra && !(await cached(f))) n += await sizeOf(f, guess); } catch (_) { return PACKS[id].files('cpu').reduce((a, f) => a + f.size, 0); }
    return n;
  }

  /* ---------- fetching ---------- */
  let current = null, pumping = false, leaving = false, marks = [];
  const within = (promise, stop) => new Promise((ok, no) => {
    const t = root.setTimeout(() => { stop.abort(); no(new Error('stalled')); }, STALL);
    promise.then((v) => { root.clearTimeout(t); ok(v); }, (e) => { root.clearTimeout(t); no(e); });
  });
  /* sit still until the time is up or the connection returns */
  function pause_for(ctl, ms) {
    if ((get(ctl.id) || {}).status === 'downloading') set(ctl.id, { status: 'waiting', code: root.navigator.onLine === false ? 'offline' : 'network', eta: 0 });
    return new Promise((ok, no) => {
      let t = 0;
      const clear = () => { root.clearTimeout(t); root.removeEventListener('online', go); ctl.stop.signal.removeEventListener('abort', quit); };
      const go = () => { clear(); if ((get(ctl.id) || {}).status === 'waiting') set(ctl.id, { status: 'downloading', code: '' }); ok(); };
      const quit = () => { clear(); no(new Error('stopped')); };
      if (ctl.stop.signal.aborted) { quit(); return; }
      root.addEventListener('online', go); ctl.stop.signal.addEventListener('abort', quit); t = root.setTimeout(go, ms);
    });
  }
  async function fetchFile(f, ctl, report) {
    const box = await root.caches.open(f.cache), parts = await root.caches.open(PARTS);
    let blobs = [], got = 0, total = 0;
    const restart = async () => { await dropParts(f.url); blobs = []; got = 0; total = 0; };
    for (let hit = await parts.match(partKey(f.url, 0)); hit; hit = await parts.match(partKey(f.url, got))) { const b = await hit.blob(); if (!b.size) break; blobs.push(b); got += b.size; }
    const told = await parts.match(partKey(f.url, 'total')); if (told) total = Number(await told.text()) || 0;
    if (total && got > total) await restart();
    report(got, total);
    let fails = 0, plain = false;
    while (!(total && got === total)) {
      while (root.navigator.onLine === false) await pause_for(ctl, 15000);
      if (ctl.stop.signal.aborted) throw new Error('stopped');
      const stop = new AbortController(), end = () => stop.abort(); ctl.stop.signal.addEventListener('abort', end);
      let held = [], size = 0;
      const keep = async () => {
        if (!size) return;
        const piece = new Blob(held), at = got - size; held = []; size = 0;
        try { await parts.put(partKey(f.url, at), new Response(piece)); } catch (_) { throw fail('space'); }
        blobs.push(piece);
      };
      try {
        /* a range request asks for the missing part only, and goes past the service worker so nothing is stored twice */
        const res = await within(root.fetch(f.url, { headers: plain ? {} : { Range: 'bytes=' + got + '-' }, signal: stop.signal, cache: 'no-store' }), stop);
        if (res.status === 416) { await restart(); if (++fails > 2) throw fail('server'); continue; }
        if (!res.ok) { if (res.status === 404 && f.optional) return 0; throw fail(res.status === 429 ? 'busy' : res.status >= 500 ? 'server' : 'missing'); }
        if (got && res.status !== 206) await restart();   // the server sent the whole file again
        const length = Number(res.headers.get('content-length')) || 0;
        if (length && !plain) { total = got + length; await parts.put(partKey(f.url, 'total'), new Response(String(total))); }
        const reader = res.body.getReader();
        for (;;) {
          const { done, value } = await within(reader.read(), stop);
          if (done) break;
          held.push(value); size += value.length; got += value.length; fails = 0;
          if (size >= PIECE) await keep();
          report(got, total);
        }
        await keep();
        if (!got || (total && got < total)) throw new Error('cut short');
        total = got;
      } catch (e) {
        stop.abort();
        if (e && e.why) throw e;   // a clear reason: trying again would not help
        await keep();
        if (ctl.stop.signal.aborted) throw e;
        if (!got && fails >= 2 && e && e.name === 'TypeError') plain = true;   // something on the way refuses partial requests
        if (++fails >= TRIES) throw fail('network');
        await pause_for(ctl, Math.min(30000, 1000 * Math.pow(2, fails - 1)));
      } finally { ctl.stop.signal.removeEventListener('abort', end); }
    }
    const body = new Blob(blobs, { type: f.type });
    if (f.sha) {
      const hex = Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256', await body.arrayBuffer())), (b) => b.toString(16).padStart(2, '0')).join('');
      if (hex !== f.sha) { await restart(); throw fail('damaged'); }
    }
    await box.put(f.url, new Response(body, { headers: { 'content-type': f.type, 'content-length': String(body.size) } }));
    await dropParts(f.url);
    return body.size;
  }
  async function room(need) {
    let q = null; try { q = await root.navigator.storage.estimate(); } catch (_) { return; }
    if (q && q.quota && q.quota - q.usage < need + 15e6) throw fail('space', Math.ceil((need + 15e6 - (q.quota - q.usage)) / 1e6));
  }
  function progress(ctl, got, total) {
    const s = get(ctl.id); if (!s || ctl.stop.signal.aborted) return;
    const now = Date.now(); marks = marks.filter((m) => now - m[0] < 12000); marks.push([now, got]);
    const span = now - marks[0][0], speed = span > 2000 ? (got - marks[0][1]) / span : 0;
    set(ctl.id, { got, total, pct: Math.max(s.pct || 0, Math.min(99, Math.floor((got / total) * 100))), eta: speed > 0 ? Math.round((total - got) / speed / 1000) : 0 });
  }
  async function job(id) {
    const ctl = { id, stop: new AbortController() }; current = ctl; marks = [];
    let over; ctl.ended = new Promise((r) => { over = r; });
    try {
      set(id, { status: 'downloading', error: '', code: '', eta: 0 });
      if (!root.caches) throw fail('private');
      const kind = await variant(id), files = PACKS[id].files(kind), sizes = [], got = [], done = [];
      for (const f of files) { const hit = !!(await cached(f)), n = await sizeOf(f); done.push(hit); sizes.push(n); got.push(hit ? n : 0); }
      const sum = (list) => list.reduce((a, b) => a + b, 0);
      set(id, { variant: kind, got: sum(got), total: sum(sizes) });
      const need = sizes.filter((_, i) => !done[i]);
      await room(sum(need) + Math.max(0, ...need));   // the biggest file is briefly there twice while it is put together
      let last = 0;
      for (let i = 0; i < files.length; i++) {
        if (done[i]) continue;
        const n = await fetchFile(files[i], ctl, (have, size) => { got[i] = have; if (size) sizes[i] = size; if (Date.now() - last > 400) { last = Date.now(); progress(ctl, sum(got), sum(sizes)); } });
        got[i] = sizes[i] = n; progress(ctl, sum(got), sum(sizes));
      }
      if (ctl.stop.signal.aborted) return;
      if (id === 'wake') { try { root.localStorage.setItem('genesis.ai.silent', '1'); } catch (_) { /* private mode */ } }   // asked for, so switched on
      const carry = stillHere(id);
      set(id, { status: 'done', got: sum(sizes), total: sum(sizes), pct: 100, eta: 0, unseen: !(get(id) || {}).auto });
      finished(id, carry);
    } catch (e) {
      if (ctl.stop.signal.aborted) return;   // paused, cancelled or the screen is changing: the state already says so
      set(id, Object.assign({ status: 'error', eta: 0 }, explain(e)));
      stopped(id);
    } finally { current = null; over(); }
  }

  /* ---------- the queue: one at a time, what the person asked for first, one screen at a time ---------- */
  const next = () => { const v = all(); return Object.keys(v).filter((k) => PACKS[k] && RUNNABLE.includes(v[k].status)).sort((a, b) => (v[a].auto ? 1 : 0) - (v[b].auto ? 1 : 0) || v[a].at - v[b].at)[0]; };
  function pump() {
    if (pumping || leaving || !next()) return;
    pumping = true;
    const loop = async () => { for (let id = next(); id && !leaving; id = next()) await job(id); };
    const locks = root.navigator.locks;
    (locks ? locks.request('genesis-downloads', loop) : loop()).catch((e) => console.error(e)).then(() => { pumping = false; if (next()) pump(); });
  }
  /* something the person asked for goes ahead of a background fetch */
  function giveWay() {
    if (!current) return;
    const id = next(), mine = get(current.id);
    if (id && id !== current.id && mine && mine.auto && !get(id).auto) { current.stop.abort(); set(current.id, { status: 'queued' }); }
  }
  const persist = () => { try { root.navigator.storage.persist().catch(() => {}); } catch (_) { /* not offered here */ } };
  function start(id, o) {
    o = o || {}; if (!PACKS[id]) return;
    const s = get(id);
    if (o.auto && s && s.status !== 'done') { pump(); return; }   // a background fetch never overrides what the person chose
    if (!o.auto) persist();
    const running = current && current.id === id && s && RUNNABLE.includes(s.status);
    set(id, { status: running ? s.status : 'queued', at: (s && OPEN.includes(s.status) && s.at) || Date.now(), auto: !!o.auto, ok: !o.auto, then: o.then || (s && s.then) || null, error: '', code: '', unseen: false });
    giveWay(); pump();
  }
  function pause(id) {
    if (!OPEN.includes((get(id) || {}).status)) return;
    if (current && current.id === id) current.stop.abort();
    set(id, { status: 'paused', eta: 0, error: '' }); pump();
  }
  /* cancel and remove: only ever because the person asked */
  async function remove(id) {
    if (!PACKS[id]) return;
    const busy = current && current.id === id ? current : null;
    if (busy) busy.stop.abort();
    set(id, { status: 'removing', got: 0, total: 0, pct: 0, eta: 0, error: '', unseen: false, then: null });
    if (PACKS[id].off) PACKS[id].off();
    if (busy) await busy.ended;   // let it finish writing before its pieces are deleted
    try {
      const inUse = new Set();
      for (const k of Object.keys(PACKS)) {
        if (k === id || !(OPEN.includes((get(k) || {}).status) || await has(k))) continue;
        PACKS[k].files('cpu').forEach((f) => { if (f.engine) inUse.add(f.url); });
      }
      const files = PACKS[id].gpu ? PACKS[id].files('cpu').concat(PACKS[id].files('gpu')) : PACKS[id].files('');
      for (const f of files) { await dropParts(f.url); if (!inUse.has(f.url)) await (await root.caches.open(f.cache)).delete(f.url); }
    } catch (_) { /* no cache here */ }
    set(id, { status: 'off' }); pump();
  }

  /* ---------- nothing is fetched without a yes: what it is, how big, and a way to say no ---------- */
  const asking = {};
  function ask(id, why) {
    if (!PACKS[id] || !d.body) return Promise.resolve(false);
    return asking[id] || (asking[id] = left(id, true).then((bytes) => new Promise((done) => {
      style();
      const box = el('dialog', 'gdl gdl-sheet'), inner = el('div', 'gdl-in'), acts = el('div', 'gdl-acts');
      const answer = (yes) => { box.returnValue = yes ? 'yes' : 'no'; box.close(); };
      acts.append(button('Download', () => answer(true), 'key'), button('Not now', () => answer(false)));
      inner.append(el('h2', '', 'Download about ' + mb(bytes) + '?'), el('h3', '', PACKS[id].name), el('p', 'gdl-note', why || PACKS[id].about), el('p', 'gdl-note', 'It downloads once and uses your data once. You can remove it later in Downloads.'), acts);
      box.append(inner);
      box.addEventListener('close', () => { const yes = box.returnValue === 'yes'; box.remove(); delete asking[id]; done(yes); });
      box.addEventListener('keydown', (e) => e.stopPropagation());
      d.body.append(box); box.showModal();
    })));
  }

  /* ---------- for features: get it, showing progress, then carry on ---------- */
  const waiting = {};   // id -> the features on this screen that are waiting for it
  const stillHere = (id) => Array.from(waiting[id] || []).some((w) => !w.here || w.here());
  /* Resolves true once the files are on the phone. Rejects on cancel, or on a failure unless o.keep (then it waits for Continue).
     o: { onProgress(info), signal, keep, auto, watch, here() (false: the person has moved on, so tell them), then: { label, url, project, tool } } */
  async function ensure(id, o) {
    o = o || {};
    if (!PACKS[id] || !root.caches || !root.ReadableStream) return false;   // the feature fetches for itself
    if (await has(id)) return true;
    const s0 = get(id), agreed = !!(s0 && s0.ok && (RUNNABLE.includes(s0.status) || (o.watch && OPEN.includes(s0.status))));
    if (!agreed && !(await ask(id))) throw new Error('Download cancelled. Nothing was fetched.');
    const me = { here: o.here }; (waiting[id] || (waiting[id] = new Set())).add(me);
    try {
      const before = get(id);
      if (o.watch && before && before.status === 'paused') pump(); else start(id, { then: o.then });
      await new Promise((ok, no) => {
        let off = () => {};
        const aborted = () => end(no, new Error('Stopped'));
        const end = (fn, value) => { off(); if (o.signal) o.signal.removeEventListener('abort', aborted); fn(value); };
        const look = (k) => {
          if (k && k !== id) return;
          const s = get(id);
          if (!s || s.status === 'off') { end(no, new Error('The download was cancelled.')); return; }
          if (o.onProgress) o.onProgress(info(id));
          if (s.status === 'done') end(ok);
          else if (s.status === 'error' && !o.keep) end(no, new Error(s.error));
        };
        off = on(look);
        if (o.signal) { if (o.signal.aborted) { aborted(); return; } o.signal.addEventListener('abort', aborted); }
        look();
      });
      return true;
    } finally { waiting[id].delete(me); }
  }

  /* ---------- words ---------- */
  const mb = (n) => { const v = (n || 0) / 1e6; return (v < 10 ? v.toFixed(1) : String(Math.round(v))) + ' MB'; };
  const timeLeft = (s) => (!s ? '' : s < 20 ? 'a few seconds left' : s < 90 ? 'about a minute left' : 'about ' + Math.round(s / 60) + ' min left');
  function line(s) {
    const of = s.total ? mb(s.got) + ' of ' + mb(s.total) : '';
    if (s.status === 'downloading') return s.got ? of + (s.eta ? ' · ' + timeLeft(s.eta) : '') : 'Starting…';
    if (s.status === 'queued') return 'Waiting its turn';
    if (s.status === 'waiting') return (s.code === 'offline' ? 'Waiting for your connection' : 'Your connection dipped, trying again') + (s.got ? ' · ' + mb(s.got) + ' kept' : '');
    if (s.status === 'paused') return 'Paused' + (of ? ' · ' + of + ' kept' : '');
    if (s.status === 'error') return s.error;
    if (s.status === 'done') return 'Saved on this phone' + (s.total ? ' · ' + mb(s.total) : '');
    return 'Not on this phone';
  }
  function info(id) { const s = get(id) || { status: 'off' }; return { id, status: s.status, pct: s.pct || 0, got: s.got || 0, total: s.total || 0, line: line(s), name: PACKS[id].name }; }

  /* ---------- screens ---------- */
  const CSS = `
.gdl,.gdl *{box-sizing:border-box}
.gdl{font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#f3efe7;letter-spacing:0;text-transform:none;text-align:left}
.gdl h2,.gdl h3,.gdl p{margin:0;color:inherit;font-family:inherit}
.gdl-btn{display:inline-flex;align-items:center;justify-content:center;min-height:44px;margin:0;padding:0 18px;border:1px solid rgba(243,239,231,.24);border-radius:12px;background:transparent;color:#f3efe7;font:600 14px/1.2 system-ui,sans-serif;text-decoration:none;cursor:pointer;width:auto}
.gdl-btn.key{background:#d2a565;border-color:#d2a565;color:#15100a}
.gdl-btn:focus-visible,.gdl-pill:focus-visible,.gdl-x:focus-visible{outline:2px solid #f3efe7;outline-offset:2px}
.gdl-pill{position:fixed;right:10px;top:calc(env(safe-area-inset-top,0px) + 62px);z-index:2147482000;display:flex;align-items:center;gap:8px;min-height:44px;max-width:min(270px,calc(100vw - 20px));margin:0;padding:5px 14px 5px 6px;border:1px solid rgba(210,165,101,.55);border-radius:99px;background:#15130f;box-shadow:0 8px 26px rgba(0,0,0,.45);font:600 13px/1.2 system-ui,sans-serif;cursor:pointer;width:auto}
.gdl-pill{padding:0;gap:0;cursor:grab;touch-action:none;user-select:none}
.gdl-pill button{display:flex;align-items:center;justify-content:center;gap:8px;min-height:48px;margin:0;border:0;background:transparent;color:inherit;font:inherit;cursor:inherit;width:auto}
.gdl-go{padding:0 4px 0 6px;min-width:0}.gdl-stop{flex:none;min-width:44px;padding:0;font-size:20px!important;opacity:.75}
.gdl-go span:last-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.gdl-ring{flex:none;display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:conic-gradient(#d2a565 var(--p),rgba(243,239,231,.16) 0)}
.gdl-ring b{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:#15130f;font-size:13px}
.gdl-sheet{width:min(560px,100%);max-width:100%;max-height:min(86vh,86dvh);margin:auto auto 0;padding:0;border:1px solid rgba(243,239,231,.14);border-bottom:0;border-radius:22px 22px 0 0;background:#15130f;overflow:auto;overscroll-behavior:contain}
.gdl-sheet::backdrop{background:rgba(0,0,0,.64)}
.gdl-in{display:flex;flex-direction:column;gap:12px;padding:16px 16px calc(20px + env(safe-area-inset-bottom,0px))}
.gdl-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
.gdl-top h2{font-size:21px;line-height:1.2}
.gdl-note{font-size:13px;line-height:1.5;opacity:.74}
.gdl-card{display:flex;flex-direction:column;gap:9px;padding:14px;border:1px solid rgba(243,239,231,.13);border-radius:16px;background:#1d1a15}
.gdl-card h3{font-size:15px;line-height:1.3}
.gdl-head{display:flex;justify-content:space-between;align-items:baseline;gap:10px}
.gdl-pct{font:700 15px system-ui,sans-serif;color:#d2a565;font-variant-numeric:tabular-nums}
.gdl-line{font-size:13px;line-height:1.45;font-variant-numeric:tabular-nums}
.gdl-card[data-state=error] .gdl-line{color:#ffb4a2}
.gdl-bar{height:8px;border-radius:99px;background:rgba(210,165,101,.2);overflow:hidden}
.gdl-bar i{display:block;height:100%;width:100%;background:#d2a565;transform-origin:left;transition:transform .35s linear}
.gdl-acts{display:flex;flex-wrap:wrap;gap:8px}
.gdl-banner{position:fixed;left:10px;right:10px;top:calc(env(safe-area-inset-top,0px) + 10px);z-index:2147482500;display:flex;flex-wrap:wrap;align-items:center;gap:8px;max-width:520px;margin:0 auto;padding:10px 10px 10px 16px;border:1px solid rgba(210,165,101,.6);border-radius:16px;background:#15130f;box-shadow:0 12px 34px rgba(0,0,0,.5)}
.gdl-banner p{flex:1 1 150px;font-size:14px;line-height:1.4;font-weight:600}
.gdl-x{flex:none;width:44px;height:44px;margin:0;padding:0;border:0;border-radius:12px;background:transparent;color:#f3efe7;font:400 22px/1 system-ui;cursor:pointer}
body:has(.recording) .gdl-pill,body:has(.recording) .gdl-banner{display:none}
@media (prefers-reduced-motion:reduce){.gdl-bar i{transition:none}}
`;
  const el = (tag, cls, text) => { const n = d.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const button = (text, fn, cls) => { const b = el('button', 'gdl-btn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.addEventListener('click', fn); return b; };
  let styled = false;
  const style = () => { if (styled || !d.head) return; styled = true; const s = el('style'); s.textContent = CSS; d.head.append(s); };

  /* follow up what the download was for, without leaving the screen when it is already the right one */
  function go(then) {
    const E = root.EdUI;
    if (then.tool && E && E.S && E.S.p && E.S.p.id === then.project && E.openTool) { E.openTool(then.tool); return; }
    root.location.href = then.url;
  }

  /* One pack: name, progress and the buttons that make sense now. It keeps itself up to date while it is on screen. */
  function card(id, opts) {
    opts = opts || {}; style();
    const pack = PACKS[id], node = el('section', 'gdl gdl-card'); node.dataset.pack = id;
    const head = el('div', 'gdl-head'), pct = el('span', 'gdl-pct'), bar = el('div', 'gdl-bar'), fill = el('i'), text = el('p', 'gdl-line'), acts = el('div', 'gdl-acts');
    head.append(el('h3', '', pack.name), pct); bar.append(fill); bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', pack.name); bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', '100');
    node.append(head); if (opts.about) node.append(el('p', 'gdl-note', pack.about)); node.append(bar, text, acts);
    let installed = false, bytes = 0, shown = '', seen = false, asked = false;
    const paint = () => {
      const s = get(id) || { status: 'off' };
      const state = installed ? 'done' : OPEN.includes(s.status) ? s.status : s.status === 'done' ? 'checking' : 'off';
      node.dataset.state = state;
      const open = OPEN.includes(state);
      bar.hidden = !open; pct.textContent = open ? (s.pct || 0) + '%' : '';
      fill.style.transform = 'scaleX(' + (s.pct || 0) / 100 + ')'; bar.setAttribute('aria-valuenow', String(s.pct || 0));
      const say = state === 'done' ? 'Saved on this phone' + (s.total ? ' · ' + mb(s.total) : '') : open ? line(s) : state === 'checking' ? '' : (bytes ? 'About ' + mb(bytes) + ' · not on this phone yet' : 'Not on this phone yet');
      if (text.textContent !== say) text.textContent = say;
      const key = state + (asked ? '?' : '');
      if (key === shown) return;   // leave the buttons alone between updates, so a tap is never lost
      shown = key; acts.textContent = '';
      if (asked) {
        acts.append(el('p', 'gdl-line', state === 'done' ? 'Remove it from this phone? You would have to download it again to use it.' : 'Stop and delete what has arrived?'),
          button(state === 'done' ? 'Yes, remove' : 'Yes, delete', () => { asked = false; installed = false; bytes = 0; remove(id).then(refresh); }), button('Keep it', () => { asked = false; paint(); }, 'key'));
      } else if (state === 'done') {
        if (opts.manage) acts.append(button('Remove', () => { asked = true; paint(); }));
      } else if (state === 'off') {
        acts.append(button('Download', () => start(id, { then: opts.then }), 'key'));
      } else if (open) {
        acts.append(state === 'paused' || state === 'error' ? button('Continue', () => start(id), 'key') : button('Pause', () => pause(id)), button('Cancel', () => { asked = true; paint(); }));
      }
      acts.hidden = !acts.childElementCount;
    };
    const refresh = async () => { installed = await has(id); if (!installed && !bytes && !OPEN.includes((get(id) || {}).status)) { bytes = await left(id, true); paint(); bytes = await left(id); } paint(); };
    let was = (get(id) || {}).status;
    const off = on((k) => {
      if (node.isConnected) seen = true; else if (seen) { off(); return; }
      if (k !== id) return;
      const now = (get(id) || {}).status;
      if (now !== was) { was = now; asked = false; if (now === 'done' || now === 'off') { refresh(); return; } installed = false; }
      paint();
    });
    paint(); refresh();
    return node;
  }

  let pill = null;
  /* the badge goes where the person drags it, and stays there on every screen */
  const POS = 'genesis.dl.pos';
  const spot = () => { try { return JSON.parse(root.localStorage.getItem(POS)); } catch (_) { return null; } };
  function settle() {
    const at = spot(); if (!pill || !at) return;
    const w = root.innerWidth, h = root.innerHeight, r = pill.getBoundingClientRect();
    Object.assign(pill.style, { left: (at.left ? 10 : Math.max(10, w - r.width - 10)) + 'px', right: 'auto', top: Math.min(h - r.height - 10, Math.max(10, at.y * h)) + 'px' });
  }
  function draggable(node) {
    let moved = false;
    node.addEventListener('pointerdown', (e) => {
      const r = node.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top, x0 = e.clientX, y0 = e.clientY; moved = false;
      const move = (ev) => {
        if (!moved && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 8) return; moved = true;
        Object.assign(node.style, { left: Math.min(root.innerWidth - r.width, Math.max(0, ev.clientX - dx)) + 'px', top: Math.min(root.innerHeight - r.height, Math.max(0, ev.clientY - dy)) + 'px', right: 'auto' });
      };
      const end = () => {
        root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', end); root.removeEventListener('pointercancel', end);
        if (!moved) return; const q = node.getBoundingClientRect();
        try { root.localStorage.setItem(POS, JSON.stringify({ left: q.left + q.width / 2 < root.innerWidth / 2, y: q.top / root.innerHeight })); } catch (_) { /* private mode */ }
        settle(); root.setTimeout(() => { moved = false; }, 0);
      };
      root.addEventListener('pointermove', move); root.addEventListener('pointerup', end); root.addEventListener('pointercancel', end);
    });
    node.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); } }, true);   // a drag is not a tap
  }
  root.addEventListener('resize', () => settle());
  function confirmStop(id) {
    const box = el('dialog', 'gdl gdl-sheet'), inner = el('div', 'gdl-in'), acts = el('div', 'gdl-acts');
    acts.append(button('Yes, cancel it', () => { box.close(); remove(id); }), button('Keep downloading', () => box.close(), 'key'));
    inner.append(el('h2', '', 'Cancel this download?'), el('p', 'gdl-note', PACKS[id].name + '. What has arrived will be deleted.'), acts);
    box.append(inner); box.addEventListener('close', () => box.remove()); d.body.append(box); box.showModal();
  }
  function paintPill() {
    const v = all(), ids = Object.keys(v).filter((k) => PACKS[k] && !v[k].auto && OPEN.includes(v[k].status));
    if (!ids.length || !d.body || d.getElementById('gdlPage')) { if (pill) { pill.remove(); pill = null; } return; }
    style();
    if (!pill) {
      pill = el('div', 'gdl gdl-pill'); const main = el('button', 'gdl-go'), stop = el('button', 'gdl-stop', '×'), ring = el('span', 'gdl-ring'); main.type = stop.type = 'button';
      ring.append(el('b')); main.append(ring, el('span')); pill.append(main, stop); stop.setAttribute('aria-label', 'Cancel download');
      main.addEventListener('click', open); stop.addEventListener('click', () => confirmStop(stop.dataset.pack)); draggable(pill); d.body.append(pill);
    }
    const id = ids.find((k) => v[k].status === 'downloading') || ids.find((k) => v[k].status === 'waiting') || ids[0], s = v[id], p = s.pct || 0;
    const ring = pill.querySelector('.gdl-ring'); pill.querySelector('.gdl-stop').dataset.pack = id;
    ring.style.setProperty('--p', p + '%');
    ring.firstChild.textContent = s.status === 'paused' ? '❚❚' : s.status === 'error' ? '!' : '↓';
    const words = s.status === 'error' ? 'Download needs you' : s.status === 'waiting' ? 'Waiting for signal · ' + p + '%' : s.status === 'paused' ? 'Paused · ' + p + '%' : PACKS[id].short + ' · ' + p + '%';
    const main = pill.querySelector('.gdl-go'); main.lastChild.textContent = words; main.setAttribute('aria-label', 'Downloads. ' + PACKS[id].name + ', ' + p + ' percent');
    pill.dataset.state = s.status; settle();
  }

  let sheet = null;
  function seenAll() { const v = all(); Object.keys(v).forEach((k) => { if (v[k].unseen) set(k, { unseen: false }); }); }
  function open() {
    if (sheet || !d.body) return;
    style(); unbanner();
    sheet = el('dialog', 'gdl gdl-sheet'); sheet.setAttribute('aria-label', 'Downloads');
    const box = el('div', 'gdl-in'), top = el('div', 'gdl-top'), shut = el('button', 'gdl-x', '×');
    shut.type = 'button'; shut.setAttribute('aria-label', 'Close'); shut.addEventListener('click', () => sheet.close());
    top.append(el('h2', '', 'Downloads'), shut);
    box.append(top, el('p', 'gdl-note', 'Downloads carry on while Genesis is open, on any screen. If you close the app they wait, then continue from the same place. App updates never remove them.'));
    const v = all(), rank = (k) => { const s = (v[k] || {}).status; return OPEN.includes(s) ? 0 : s === 'done' ? 1 : 2; };
    Object.keys(PACKS).sort((a, b) => rank(a) - rank(b)).forEach((k) => box.append(card(k, { manage: true, about: true })));
    if (root.Notification && root.Notification.permission === 'default') {
      const tellMe = button('Notify me when it’s done', () => root.Notification.requestPermission().then((p) => { tellMe.textContent = p === 'granted' ? 'You’ll be told when it’s done' : 'Notifications are off in your browser'; tellMe.disabled = true; }));
      box.append(tellMe);
    }
    const more = el('a', 'gdl-btn', 'Open the Downloads screen'); more.href = 'downloads.html';
    if (!d.getElementById('gdlPage')) box.append(more);
    sheet.append(box);
    sheet.addEventListener('close', () => { sheet.remove(); sheet = null; });
    sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
    sheet.addEventListener('keydown', (e) => e.stopPropagation());   // typing here must not drive the editor behind
    d.body.append(sheet); sheet.showModal(); seenAll();
  }

  let note = null, noteTimer = 0;
  function unbanner() { root.clearTimeout(noteTimer); if (note) { note.remove(); note = null; } }
  function banner(words, action, ms) {
    if (!d.body || sheet) return;
    style(); unbanner();
    note = el('div', 'gdl gdl-banner'); note.setAttribute('role', 'status');
    const shut = el('button', 'gdl-x', '×'); shut.type = 'button'; shut.setAttribute('aria-label', 'Close'); shut.addEventListener('click', () => { unbanner(); seenAll(); });
    note.append(el('p', '', words));
    if (action) note.append(button(action.label, () => { unbanner(); seenAll(); action.run(); }, 'key'));
    note.append(shut); d.body.append(note);
    if (ms) noteTimer = root.setTimeout(unbanner, ms);
  }
  const announce = (id) => {
    const then = (get(id) || {}).then;
    banner('✓ ' + PACKS[id].short + ' is ready', then ? { label: then.label, run: () => go(then) } : { label: 'See downloads', run: open });
  };
  function ping(id, words) {
    if (!d.hidden || !root.Notification || root.Notification.permission !== 'granted' || !root.navigator.serviceWorker) return;
    const then = (get(id) || {}).then;
    root.navigator.serviceWorker.ready.then((r) => r.showNotification('Genesis', { body: words, tag: 'dl-' + id, data: { url: (then && then.url) || 'home.html' } })).catch(() => {});
  }
  function finished(id, carry) {
    const s = get(id); if (!s || s.auto) return;
    if (carry) { set(id, { unseen: false }); banner('✓ ' + PACKS[id].short + ' is ready. Carrying on…', null, 4500); }
    else announce(id);
    ping(id, PACKS[id].short + ' is ready.');
  }
  function stopped(id) { const s = get(id); if (s && !s.auto) ping(id, PACKS[id].short + ': the download stopped. Open Genesis to continue.'); }

  /* ---------- across screens ---------- */
  /* a dropped connection is tried again by itself whenever there is reason to hope */
  const revive = () => { const v = all(); Object.keys(v).forEach((k) => { if (v[k].status === 'error' && v[k].code === 'network') set(k, { status: 'queued', error: '', code: '' }); }); pump(); };
  let snapshot = all();
  on(() => { snapshot = all(); paintPill(); });
  root.addEventListener('storage', (e) => {
    if (e.key !== KEY) return;
    const before = snapshot, now = all(); snapshot = now;
    if (current && !RUNNABLE.includes((now[current.id] || {}).status)) current.stop.abort(); else giveWay();
    Object.keys(now).forEach((id) => {
      tell(id);
      const a = before[id], b = now[id];
      if (PACKS[id] && b.status === 'done' && b.unseen && (!a || a.status !== 'done') && !d.hidden && !stillHere(id)) announce(id);
    });
    pump();
  });
  root.addEventListener('pagehide', () => { leaving = true; if (current) current.stop.abort(); });
  root.addEventListener('pageshow', (e) => { if (e.persisted) { leaving = false; pumping = false; pump(); } });
  root.addEventListener('online', revive);
  d.addEventListener('visibilitychange', () => { if (!d.hidden) revive(); });
  d.addEventListener('click', (e) => { const t = e.target.closest && e.target.closest('[data-open-downloads]'); if (t) { e.preventDefault(); open(); } });

  root.GenesisDownloads = { has, ask, variant, ensure, start, pause, remove, cancel: remove, get, info, on, card, open, left, files: (id, kind) => PACKS[id].files(kind), ids: () => Object.keys(PACKS) };

  function boot() {
    /* anything queued before the app asked first is dropped: nothing carries on that nobody said yes to */
    const was = all(); Object.keys(was).forEach((k) => { if (!was[k].ok && OPEN.includes(was[k].status)) set(k, { status: 'off' }); });
    paintPill(); revive();
    const v = all(), news = Object.keys(v).find((k) => PACKS[k] && v[k].status === 'done' && v[k].unseen);
    if (news) announce(news);
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', boot); else root.setTimeout(boot, 0);
})(window);
