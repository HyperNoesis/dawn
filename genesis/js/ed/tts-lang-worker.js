/* Genesis Editor Pro: text to speech in other languages, in a worker (F387). Piper voices (VITS models, run with the onnxruntime-web already
   shipped in vendor/ort), phoneme ids from piper-phonemize (eSpeak NG data for every language, loaded from a CDN as a separate script, not bundled).
   Voice models and configs come from the Hugging Face hub and are kept in the browser cache, so a voice works offline after its first download.
   Message in:  { id, op: 'load', voice } or { id, op: 'speak', text, voice, speed }   (voice is an id from s57-lang-logic.js)
   Messages out: { id, progress: { stage, pct, text } } ... then { id, audio: Float32Array, rate } or { id, loaded: true } or { id, error } */
importScripts('s47-tts-logic.js', 's57-lang-logic.js');
const L = self.EdTTSLogic, X = self.EdLangVoices;
const BASE = new URL('../../', self.location.href).href;
const PHON = ['https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/', 'https://unpkg.com/@diffusionstudio/piper-wasm@1.0.0/build/'];
let phonBase = null, ortReady = false, cur = null;   // cur = { id, cfg, session }

function loadPhonemizer() {
  if (phonBase) return;
  let err = null;
  for (const b of PHON) { try { importScripts(b + 'piper_phonemize.js'); if (typeof self.createPiperPhonemize === 'function') { phonBase = b; return; } } catch (e) { err = e; } }
  throw new Error('The language engine could not be downloaded (phonemes). Check your connection and try again.' + (err && err.message ? ' (' + err.message + ')' : ''));
}
function loadOrt() {
  if (ortReady) return;
  importScripts(BASE + 'vendor/ort/ort.min.js');
  self.ort.env.wasm.wasmPaths = { mjs: BASE + 'vendor/ort/ort-wasm-simd-threaded.js', wasm: BASE + 'vendor/ort/ort-wasm-simd-threaded.wasm' };
  self.ort.env.wasm.numThreads = 1; self.ort.env.wasm.proxy = false;
  ortReady = true;
}

/* fetch with the browser cache; reports progress for the big model file */
async function cached(url, post, label) {
  let cache = null; try { cache = await caches.open('piper-voices'); const hit = await cache.match(url); if (hit) return hit.arrayBuffer(); } catch (_) { /* no cache here */ }
  const r = await fetch(url); if (!r.ok) throw new Error('A voice file could not be downloaded (' + r.status + ')');
  const total = +r.headers.get('content-length') || 0, rd = r.body && r.body.getReader(), chunks = []; let got = 0;
  if (rd) { for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; if (total && post) post({ stage: 'download', pct: got / total, text: label }); } }
  const buf = rd ? await new Blob(chunks).arrayBuffer() : await r.arrayBuffer();
  if (cache) { try { await cache.put(url, new Response(buf.slice(0), { headers: r.headers })); } catch (_) { /* not cached */ } }
  return buf;
}

async function voice(id, post) {
  if (cur && cur.id === id) return cur;
  const v = X.voiceById(id); if (!v) throw new Error('That voice is not available.');
  post({ stage: 'engine', pct: 0, text: 'Loading the voice engine' });
  loadOrt(); loadPhonemizer();
  const cfg = JSON.parse(new TextDecoder().decode(await cached(v.config, null, '')));
  const bytes = new Uint8Array(await cached(v.model, post, 'Downloading the ' + (X.LANG_NAMES[v.lang] || '') + ' voice (once)'));
  if (bytes.byteLength < 1000000) throw new Error('The voice file is too small to be a voice. Try again.');
  if (cur && cur.session) { try { await cur.session.release(); } catch (_) { /* gone */ } }
  cur = null;
  const session = await self.ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  cur = { id, cfg, session }; return cur;
}

/* one engine instance prints one JSON line per text, in order; if the count is off, ask again one text at a time */
async function phonemeIds(espeakVoice, texts) {
  const run = (list) => new Promise((resolve, reject) => {
    const lines = [];
    self.createPiperPhonemize({ print: (s) => lines.push(s), printErr: () => {}, locateFile: (f) => phonBase + f }).then((m) => {
      try { m.callMain(['-l', espeakVoice, '--input', JSON.stringify(list.map((t) => ({ text: t }))), '--espeak_data', '/espeak-ng-data']); } catch (e) { if (!(e && (e.status === 0 || /ExitStatus|exit\(0\)/.test(String(e))))) { reject(e); return; } }
      resolve(X.parsePhonemeLines(lines));
    }, reject);
  });
  let ids = await run(texts);
  if (ids.length !== texts.length) { ids = []; for (const t of texts) { const one = await run([t]); ids.push(one[0] || []); } }
  return ids;
}

async function say(v, ids, speed) {
  const { cfg, session } = v, T = self.ort.Tensor, n = ids.length;
  const feeds = { input: new T('int64', BigInt64Array.from(ids, (x) => BigInt(x)), [1, n]), input_lengths: new T('int64', BigInt64Array.from([BigInt(n)]), [1]), scales: new T('float32', Float32Array.from(X.scalesFor(cfg, speed)), [3]) };
  if (X.needsSpeaker(cfg)) feeds.sid = new T('int64', BigInt64Array.from([0n]), [1]);
  const res = await session.run(feeds), out = res.output || res[session.outputNames[0]];
  return Float32Array.from(out.data);
}

self.onmessage = async (e) => {
  const { id, op, text, voice: vid, speed } = e.data, post = (progress) => self.postMessage({ id, progress });
  try {
    const v = await voice(vid, post);
    if (op === 'load') { self.postMessage({ id, loaded: true }); return; }
    const sp = L.clampSpeed(speed), pcs = X.pieces(text, L);
    if (!pcs.length) throw new Error('There is nothing to say. Type some words first.');
    post({ stage: 'speak', pct: 0, text: 'Preparing the words' });
    const rate = X.rateOf(v.cfg), ids = await phonemeIds((v.cfg.espeak && v.cfg.espeak.voice) || 'en', pcs.map((p) => p.t)), parts = [];
    for (let i = 0; i < pcs.length; i++) {
      if (!ids[i] || !ids[i].length) continue;
      post({ stage: 'speak', pct: i / pcs.length, text: pcs.length > 1 ? 'Speaking ' + (i + 1) + ' of ' + pcs.length : 'Speaking' });
      parts.push({ samples: L.trimSilence(await say(v, ids[i], sp), rate), gap: pcs[i].gap / sp });
    }
    if (!parts.length) throw new Error('This voice could not read those words. Try different words.');
    const audio = L.levelTo(L.join(parts, rate), 0.7);
    if (audio.length < rate * 0.05) throw new Error('The voice made no sound for that text. Try different words.');
    self.postMessage({ id, audio, rate }, [audio.buffer]);
  } catch (err) { self.postMessage({ id, error: (err && err.message) || String(err) }); }
};
