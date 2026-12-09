/* Genesis Editor Pro: Whisper in a module worker (transformers.js from jsDelivr, model from the Hugging Face hub; both cached by the browser).
   Message in:  { id, audio: Float32Array (16 kHz mono), model, lang }
   Messages out: { id, progress: { stage, pct, text } } ... then { id, chunks, device } or { id, segments, segmentsOnly: true, device } or { id, error } */
const LIBS = ['https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1', 'https://unpkg.com/@huggingface/transformers@3.8.1/dist/transformers.min.js', 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js'];
let T = null, asr = null, asrKey = '', device = 'wasm';

async function engine(model, post) {
  const key = model; if (asr && asrKey === key) return asr;
  post({ stage: 'engine', pct: 0, text: 'Loading the caption engine' });
  if (!T) { let err = null; for (const u of LIBS) { try { T = await import(u); break; } catch (e) { err = e; } } if (!T) throw new Error('The caption engine could not be downloaded. Check your connection and try again.' + (err && err.message ? ' (' + err.message + ')' : '')); }
  const gpu = typeof navigator !== 'undefined' && navigator.gpu; let lastErr = null;
  for (const dev of gpu ? ['webgpu', 'wasm'] : ['wasm']) {
    try {
      const opts = dev === 'webgpu' ? { device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' } } : { device: 'wasm', dtype: 'q8' };
      const files = {};
      asr = await T.pipeline('automatic-speech-recognition', model, Object.assign({
        progress_callback: (p) => {
          if (p && p.file && typeof p.loaded === 'number' && p.total) { files[p.file] = [p.loaded, p.total]; let l = 0, t = 0; for (const k in files) { l += files[k][0]; t += files[k][1]; } post({ stage: 'download', pct: t ? l / t : 0, text: 'Downloading the speech model (once)' }); }
        }
      }, opts));
      asrKey = key; device = dev; return asr;
    } catch (e) { lastErr = e; asr = null; }
  }
  throw lastErr || new Error('The speech model could not be loaded');
}

self.onmessage = async (e) => {
  const { id, audio, model, lang } = e.data, post = (progress) => self.postMessage({ id, progress });
  try {
    const a = await engine(model, post); post({ stage: 'listen', pct: 0, text: 'Listening' });
    const base = { chunk_length_s: 30, stride_length_s: 5, task: 'transcribe' }; if (lang) base.language = lang;
    try {
      const r = await a(audio, Object.assign({ return_timestamps: 'word' }, base));
      self.postMessage({ id, chunks: r.chunks || [], device });
    } catch (werr) {
      /* some models lack word alignment: fall back to phrase times, spread over the words */
      const r = await a(audio, Object.assign({ return_timestamps: true }, base));
      self.postMessage({ id, segments: (r.chunks || []).map((c) => ({ text: c.text, start: (c.timestamp || [0])[0], end: (c.timestamp || [0, 0])[1] == null ? (c.timestamp || [0])[0] + 2 : c.timestamp[1] })), segmentsOnly: true, device });
    }
  } catch (err) { self.postMessage({ id, error: (err && err.message) || String(err) }); }
};
