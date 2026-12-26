/* "Rejuvini" heard on the phone itself. Listens through the plain microphone, which makes no chime (the browser's speech service does),
   and only when someone is speaking turns that short clip into text with a small on-device model. Audio does not leave the phone here. */
(function (root) {
  'use strict';
  const NAME = /(re|ri|ray|ra|ree|le|li|de)?(ju|joo|jo|ja|du|dju)(v|b|w)(i|e|a|ee)+n(igh|ai|ay|ate|ile|ie|ee|i|y|e)?/;
  const squash = (t) => String(t).toLowerCase().replace(/9/g, 'nine').replace(/[^a-z]/g, '');
  /* The name is said "ri-JOO-vee-nye", so engines often write the end as nine, night or nile. */
  const SOUNDS = /(r[aei]{1,2}(j|g|dg)[eouiw]{1,3}(v|f|b)[aeiouy]{0,3}n)|((ju|joo|jew)(v|b)[a-z]{0,3}(nigh|nine|nile|nai|ny))|(rejoice(v|b)[iey])/;
  let learned = [];   // what this phone writes when its owner says the name
  const learn = (list) => { learned = (list || []).map(squash).filter((x) => x.length >= 4); };
  const mine = (w) => learned.some((x) => w === x || (x.length >= 7 && Math.abs(w.length - x.length) <= 1 && distance(w, x) <= 1));
  /* Speech engines do not know the name, so near misses count too: up to two letters off "rejuvini" across one to three words. */
  const TARGETS = ['rejuvini', 'rejuveni', 'rejovini', 'regivini', 'rejuvani'];
  function distance(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length];
  }
  const near = (w) => w.length >= 6 && w.length <= 11 && /^[rl]/.test(w) && TARGETS.some((t) => distance(w, t) <= 2);
  /* -> null when the name was not said, else whatever was said after it */
  function match(text) {
    const words = String(text || '').trim().split(/\s+/);
    for (let end = 0; end < words.length; end++) {
      const sofar = squash(words.slice(0, end + 1).join(''));
      let hit = NAME.test(sofar) || SOUNDS.test(sofar);
      for (let from = Math.max(0, end - 3); !hit && from <= end; from++) { const w = squash(words.slice(from, end + 1).join('')); hit = (end - from < 3 && near(w)) || mine(w); }
      if (hit) return words.slice(end + 1).join(' ').replace(/^[^a-z0-9]+/i, '');
    }
    return null;
  }
  function resample(f32, from) {
    const step = from / 16000, out = new Float32Array(Math.floor(f32.length / step));
    for (let i = 0; i < out.length; i++) out[i] = f32[Math.floor(i * step)];
    return out;
  }
  /* A big model file on a weak network: when the data stops arriving, ask again for only the missing part.
     It is also placed inside the worker below, so it must not use anything from outside itself. */
  function steadyFetch(real, wait, tries) {
    return async function (input, init) {
      const url = String((input && input.url) || input);
      if (!/\.onnx(\?|$)/.test(url)) return real(input, init);
      /* what has already arrived is kept on the phone in pieces, so leaving the page never sends the bar backwards */
      let box = null; try { box = await caches.open('rejuvini-parts'); } catch (_) { box = null; }
      const key = (at) => url + (url.indexOf('?') < 0 ? '?' : '&') + 'part=' + at;
      const saved = []; let got = 0, total = 0;
      if (box) {
        for (let hit = await box.match(key(0)); hit; hit = await box.match(key(got))) { const b = new Uint8Array(await hit.arrayBuffer()); if (!b.length) break; saved.push(b); got += b.length; }
        const t = await box.match(key('total')); if (t) total = Number(await t.text()) || 0;
      }
      let stop = null, reader = null, fails = 0, held = [], size = 0, kept = got;
      const keep = async () => {
        if (!box || !size) return;
        const all = new Uint8Array(size); let at = 0; held.forEach((h) => { all.set(h, at); at += h.length; });
        const from = kept; held = []; kept += size; size = 0;
        try { await box.put(key(from), new Response(all)); } catch (_) { box = null; }   // phone is full: carry on without saving
      };
      const limit = (p) => new Promise((ok, no) => {
        const t = setTimeout(() => { stop.abort(); no(new Error('stalled')); }, wait);
        p.then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); });
      });
      const open = async () => {
        stop = new AbortController();
        const headers = new Headers((init && init.headers) || {});
        headers.set('Range', 'bytes=' + got + '-');   // a range request also skips the service worker, so the file is not stored twice
        return limit(real(url, Object.assign({}, init, { headers, signal: stop.signal })));
      };
      if (!(total && got >= total)) {
        const first = await open();
        if (!first.ok) return first;
        if (got && first.status !== 206) { saved.length = 0; got = 0; kept = 0; }   // the server sent the whole file again
        const rest = Number(first.headers.get('content-length')) || 0;
        total = rest ? got + rest : 0;
        if (box && total) { try { await box.put(key('total'), new Response(String(total))); } catch (_) { box = null; } }
        reader = first.body.getReader();
      }
      const body = new ReadableStream({
        async pull(out) {
          if (saved.length) { out.enqueue(saved.shift()); return; }
          if (total && got >= total) { out.close(); return; }
          for (;;) {
            try {
              if (!reader) { const res = await open(); if (got && res.status !== 206) throw new Error('cannot resume'); reader = res.body.getReader(); }
              const { done, value } = await limit(reader.read());
              if (done) {
                if (total && got < total) throw new Error('cut short');
                await keep(); out.close(); return;
              }
              got += value.length; fails = 0; held.push(value.slice()); size += value.length;
              if (size >= 262144 || (total && got >= total)) await keep();
              out.enqueue(value); return;
            } catch (e) {
              if (stop) stop.abort();
              reader = null;
              if (++fails >= tries) { await keep(); out.error(e); return; }
              await new Promise((r) => setTimeout(r, Math.min(wait, 1000 * fails)));
            }
          }
        }
      });
      const headers = { 'content-type': 'application/octet-stream' };
      if (total) headers['content-length'] = String(total);
      return new Response(body, { status: 200, headers });
    };
  }

  /* true when both model files are already stored on this phone */
  async function installed() {
    try {
      const keys = (await (await root.caches.open('transformers-cache')).keys()).map((r) => r.url);
      return ['encoder_model_quantized.onnx', 'decoder_model_merged_quantized.onnx'].every((f) => keys.some((u) => u.includes('whisper-tiny.en') && u.endsWith(f)));
    } catch (_) { return false; }
  }

  const WORKER = `
    self.fetch = (${steadyFetch.toString()})(self.fetch.bind(self), 20000, 8);
    let asr;
    onmessage = async (e) => {
      try {
        if (!asr) {
          const { pipeline } = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1');
          const files = {};
          const progress_callback = (p) => {
            if (p.status !== 'progress' || !p.total) return;
            files[p.file] = [p.loaded, p.total];
            const all = Object.values(files);
            postMessage({ loaded: all.reduce((n, f) => n + f[0], 0), total: all.reduce((n, f) => n + f[1], 0) });
          };
          asr = pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', { dtype: 'q8', device: 'wasm', progress_callback });
          asr.then(() => postMessage({ ready: true }), (err) => postMessage({ failed: String(err) }));
        }
        if (!e.data.audio) return;
        const out = await (await asr)(e.data.audio);
        postMessage({ text: out.text });
      } catch (err) { postMessage({ failed: String(err) }); }
    };`;

  const spawn = () => new root.Worker(URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })), { type: 'module' });
  const SIZE = 41e6;   // about what the model weighs, so the bar does not jump as each file starts
  /* Fetch the model ahead of time, without touching the microphone. on(state, percent): 'downloading' | 'ready' | 'failed'. */
  function download(on) {
    const MARK = 'genesis.ai.silent.pct';   // the furthest the bar has reached, so it never goes back
    let worker = null, best = 0; try { best = Number(root.localStorage.getItem(MARK)) || 0; } catch (_) { /* private mode */ }
    const end = (state) => {
      if (worker) worker.terminate(); worker = null;
      if (state === 'ready') { try { root.localStorage.removeItem(MARK); root.caches.delete('rejuvini-parts'); } catch (_) { /* nothing kept */ } }
      on(state, state === 'ready' ? 100 : best);
    };
    try {
      worker = spawn();
      worker.onmessage = (e) => {
        if (e.data.ready) end('ready');
        else if (e.data.failed) end('failed');
        else if (e.data.total) { best = Math.max(best, Math.min(99, Math.round((100 * e.data.loaded) / Math.max(SIZE, e.data.total)))); try { root.localStorage.setItem(MARK, best); } catch (_) { /* private mode */ } on('downloading', best); }
      };
      worker.onerror = () => end('failed');
      on('downloading', best); worker.postMessage({});
    } catch (_) { end('failed'); }
    return { cancel: () => { if (worker) worker.terminate(); worker = null; } };
  }

  function create(opts) {
    let stream = null, ctx = null, node = null, src = null, worker = null, opening = false, waiting = false, next = null;
    let floor = 0.006, parts = [], lead = [], voiced = 0, silent = 0;
    const say = (s) => { if (opts.status) opts.status(s); };
    function brain() {
      if (worker) return worker;
      worker = spawn();
      worker.onmessage = (e) => {
        if (e.data.ready) { say('ready'); return; }
        if (e.data.total) return;
        waiting = false;
        const queued = next; next = null;
        if (e.data.failed) { say('failed'); worker.terminate(); worker = null; return; }
        const rest = match(e.data.text); if (rest !== null) opts.heard(rest); else if (queued) send(queued);
      };
      say('loading'); worker.postMessage({});
      return worker;
    }
    function send(audio) { waiting = true; brain().postMessage({ audio }, [audio.buffer]); }
    function hear(e) {
      const data = new Float32Array(e.inputBuffer.getChannelData(0));
      let sum = 0; for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
      const level = Math.sqrt(sum / data.length), loud = level > Math.max(0.005, floor * 1.7), sec = data.length / ctx.sampleRate;
      if (!parts.length) {
        if (!loud) { floor = floor * 0.95 + level * 0.05; lead = [data]; return; }
        parts = lead.concat([data]); lead = []; voiced = sec; silent = 0; return;
      }
      parts.push(data);
      if (loud) { voiced += sec; silent = 0; } else silent += sec;
      if (silent < 0.45 && parts.length * sec < 4.5) return;   // a pause, or a long noisy stretch
      const clip = parts, long = voiced; parts = [];
      if (long < 0.15) return;
      const all = new Float32Array(clip.reduce((n, a) => n + a.length, 0)); let at = 0; clip.forEach((a) => { all.set(a, at); at += a.length; });
      const audio = resample(all, ctx.sampleRate); if (waiting) { next = audio; return; } send(audio);
    }
    async function start() {
      if (stream || opening) { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
      opening = true;
      try {
        const got = await root.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        if (!opts.wanted()) { got.getTracks().forEach((t) => t.stop()); return; }
        stream = got; const AC = root.AudioContext || root.webkitAudioContext; ctx = new AC(); ctx.resume().catch(() => {});
        src = ctx.createMediaStreamSource(stream); node = ctx.createScriptProcessor(4096, 1, 1); node.onaudioprocess = hear; src.connect(node); node.connect(ctx.destination);
        brain();
      } catch (err) { if (err && err.name === 'NotAllowedError') say('denied'); }
      finally { opening = false; }
    }
    function stop() {
      if (node) { node.onaudioprocess = null; node.disconnect(); src.disconnect(); }
      if (stream) stream.getTracks().forEach((t) => t.stop());
      if (ctx && ctx.state !== 'closed') ctx.close().catch(() => {});
      stream = ctx = node = src = null; parts = []; lead = []; next = null;
    }
    return { start, stop, state: () => (ctx ? ctx.state : 'off') };
  }
  const api = { create, match, download, installed, steadyFetch, learn, squash };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GenesisWake = api;
})(typeof window !== 'undefined' ? window : globalThis);
