/* Genesis Editor Pro: text to speech in a worker. Kokoro-82M (Apache-2.0) through transformers.js from jsDelivr, the model and voices
   from the Hugging Face hub (both cached by the browser, so it works offline after the first time), phonemes from the CMU dictionary (en-g2p.js).
   Message in:  { id, op: 'load' } or { id, op: 'speak', text, voice, speed }
   Messages out: { id, progress: { stage, pct, text } } ... then { id, audio: Float32Array, rate, device } or { id, loaded: true, device } or { id, error } */
importScripts('s47-tts-logic.js', 'en-g2p.js');
const L = self.EdTTSLogic;
const LIBS = ['https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1', 'https://unpkg.com/@huggingface/transformers@3.8.1/dist/transformers.min.js', 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js'];
const REPO = 'onnx-community/Kokoro-82M-v1.0-ONNX', VOICE_URL = (v) => 'https://huggingface.co/' + REPO + '/resolve/main/voices/' + v + '.bin';
let T = null, tok = null, model = null, phonemize = null, device = 'wasm', loading = null;
const voices = new Map();

async function firstImport(list, what) {
  let err = null; for (const u of list) { try { return await import(u); } catch (e) { err = e; } }
  throw new Error('The speech engine could not be downloaded (' + what + '). Check your connection and try again.' + (err && err.message ? ' (' + err.message + ')' : ''));
}

function engine(post, stored) {
  if (model && tok && phonemize) return Promise.resolve();
  if (loading) return loading;
  loading = (async () => {
    post({ stage: 'engine', pct: 0, text: 'Loading the voice engine' });
    if (!T) T = await firstImport(LIBS, 'transformers');
    if (!phonemize) {
      const r = await fetch(new URL('../../vendor/cmudict/en.txt', self.location.href));
      if (!r.ok) throw new Error('The pronunciation list could not be loaded.');
      phonemize = self.EdG2P.make(await r.text());
    }
    const files = {};
    const progress_callback = (p) => {
      if (p && p.file && typeof p.loaded === 'number' && p.total) { files[p.file] = [p.loaded, p.total]; let l = 0, t = 0; for (const k in files) { l += files[k][0]; t += files[k][1]; } post(stored ? { stage: 'engine', pct: t ? l / t : 0, text: 'Opening the voices' } : { stage: 'download', pct: t ? l / t : 0, text: 'Downloading the voices (once)' }); }
    };
    /* the small quantised model on the CPU path: about 90 MB, works on every phone that can run the editor */
    tok = await T.AutoTokenizer.from_pretrained(REPO, { progress_callback });
    model = await T.StyleTextToSpeech2Model.from_pretrained(REPO, { dtype: 'q8', device: 'wasm', progress_callback });
    device = 'wasm';
  })();
  return loading.catch((e) => { loading = null; tok = model = null; throw e; });
}

/* a voice is 511 style vectors of 256 numbers; kept in the browser's cache after the first fetch */
async function voiceData(id) {
  if (voices.has(id)) return voices.get(id);
  const url = VOICE_URL(id); let cache = null, buf = null;
  try { cache = await caches.open('kokoro-voices'); const hit = await cache.match(url); if (hit) buf = await hit.arrayBuffer(); } catch (_) { /* no cache here */ }
  if (!buf) {
    const r = await fetch(url); if (!r.ok) throw new Error('The voice "' + id + '" could not be downloaded (' + r.status + ')');
    buf = await r.arrayBuffer(); if (cache) { try { await cache.put(url, new Response(buf.slice(0), { headers: r.headers })); } catch (_) { /* not cached */ } }
  }
  const f = new Float32Array(buf); voices.set(id, f); return f;
}

async function say(text, v, speed) {
  const ph = await L.toPhonemes(text, v.ph, phonemize);
  const { input_ids } = tok(ph, { truncation: true });
  const at = 256 * Math.min(Math.max(input_ids.dims.at(-1) - 2, 0), 509), data = await voiceData(v.id);
  const out = await model({ input_ids, style: new T.Tensor('float32', data.slice(at, at + 256), [1, 256]), speed: new T.Tensor('float32', [speed], [1]) });
  return Float32Array.from(out.waveform.data);
}

self.onmessage = async (e) => {
  const { id, op, text, voice, speed, stored } = e.data, post = (progress) => self.postMessage({ id, progress });
  try {
    await engine(post, stored);
    if (op === 'load') { self.postMessage({ id, loaded: true, device }); return; }
    const v = L.voiceById(voice) || L.voiceById(L.DEFAULT_VOICE), sp = L.clampSpeed(speed), pieces = L.splitText(text);
    if (!pieces.length) throw new Error('There is nothing to say. Type some words first.');
    const parts = [];
    for (let i = 0; i < pieces.length; i++) {
      post({ stage: 'speak', pct: i / pieces.length, text: pieces.length > 1 ? 'Speaking ' + (i + 1) + ' of ' + pieces.length : 'Speaking' });
      const raw = await say(pieces[i].t, v, sp);
      parts.push({ samples: L.trimSilence(raw, L.RATE), gap: pieces[i].gap / sp });
    }
    const audio = L.levelTo(L.join(parts, L.RATE), 0.7);
    if (audio.length < L.RATE * 0.05) throw new Error('The voice made no sound for that text. Try different words.');
    self.postMessage({ id, audio, rate: L.RATE, device }, [audio.buffer]);
  } catch (err) { self.postMessage({ id, error: (err && err.message) || String(err) }); }
};
