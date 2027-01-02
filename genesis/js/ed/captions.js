/* Genesis Editor Pro: automatic captions. Speech to text runs ON THE DEVICE with Whisper (transformers.js in a module worker);
   the model downloads once (about 40 to 80 MB) and is cached by the browser. Pure helpers (grouping, timing, styles) are unit-tested in Node. */
(function (root) {
  'use strict';
  const M = root.EdModel || (typeof require !== 'undefined' ? require('./model.js') : null);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- words -> caption lines ---------- */
  /* words: [{ text, start, end }] in seconds of SOURCE time. Breaks on a pause, on line length, on line duration and after sentence ends. */
  function group(words, o) {
    o = Object.assign({ maxChars: 30, maxDur: 3.4, gap: 0.55, maxWords: 8 }, o || {});
    const ws = (words || []).map((w) => ({ text: String(w.text || '').trim(), start: +w.start, end: +w.end })).filter((w) => w.text && isFinite(w.start) && isFinite(w.end)).sort((a, b) => a.start - b.start);
    const out = []; let cur = null;
    const flush = () => { if (cur && cur.words.length) { cur.text = cur.words.map((w) => w.text).join(' ').replace(/\s+([,.!?;:])/g, '$1'); out.push(cur); } cur = null; };
    ws.forEach((w, i) => {
      if (w.end < w.start) w.end = w.start + 0.2;
      if (cur) {
        const last = cur.words[cur.words.length - 1], len = cur.words.reduce((n, x) => n + x.text.length + 1, 0) + w.text.length;
        const endsSentence = /[.!?]$/.test(last.text) && cur.words.length >= 3;
        if (w.start - last.end > o.gap || len > o.maxChars || w.end - cur.start > o.maxDur || cur.words.length >= o.maxWords || endsSentence) flush();
      }
      if (!cur) cur = { start: w.start, end: w.end, words: [] };
      cur.words.push(w); cur.end = w.end; void i;
    });
    flush();
    /* never overlap, give each line a readable minimum, let it linger a moment after the last word */
    for (let i = 0; i < out.length; i++) {
      const c = out[i], nxt = out[i + 1], want = Math.max(c.end + 0.18, c.start + 0.5), cap = nxt ? nxt.start - 0.02 : Infinity;
      c.end = Math.max(c.start + 0.2, Math.min(want, cap));
    }
    return out;
  }
  /* A segment-level result (no word times) is spread over its duration word by word. */
  function spreadSegments(segs) {
    const out = [];
    (segs || []).forEach((s) => { const ts = String(s.text || '').trim().split(/\s+/).filter(Boolean); if (!ts.length) return; const a = +s.start, b = Math.max(+s.end, a + 0.3), per = (b - a) / ts.length; ts.forEach((t, i) => out.push({ text: t, start: a + i * per, end: a + (i + 1) * per })); });
    return out;
  }
  /* transformers.js returns chunks [{ text, timestamp: [s, e|null] }] */
  function fromChunks(chunks, total) {
    const out = []; (chunks || []).forEach((c, i) => {
      const t = c.timestamp || [], s = +t[0], nx = chunks[i + 1] && chunks[i + 1].timestamp ? +chunks[i + 1].timestamp[0] : NaN; let e = t[1] == null ? (isFinite(nx) ? nx : (total || s + 0.4)) : +t[1];
      if (!isFinite(s)) return; if (!isFinite(e) || e <= s) e = s + 0.3; out.push({ text: String(c.text || '').trim(), start: s, end: e });
    }); return out.filter((w) => w.text);
  }

  /* ---------- looks ---------- */
  const STYLES = [
    { id: 'classic', n: 'Classic', t: { size: 20, color: '#ffffff', bg: '#000000', bgOp: 0.6, bold: true }, aIn: 'none', aOut: 'none', aLoop: 'none', aDur: 0.2, y: 0.34 },
    { id: 'bold', n: 'Bold', t: { size: 28, color: '#ffffff', stroke: '#000000', strokeW: 5, bold: true, font: 'Impact, Haettenschweiler, sans-serif' }, aIn: 'pop', aOut: 'none', aLoop: 'none', aDur: 0.25, y: 0.3 },
    { id: 'words', n: 'Word by word', t: { size: 24, color: '#ffffff', stroke: '#17130D', strokeW: 4, bold: true }, aIn: 'words', aOut: 'none', aLoop: 'none', aDur: 0.6, y: 0.3 },
    { id: 'karaoke', n: 'Karaoke', t: { size: 24, color: '#ffffff', stroke: '#17130D', strokeW: 4, bold: true, kara: '#FFD400' }, aIn: 'none', aOut: 'none', aLoop: 'none', aDur: 0.2, y: 0.3 },
    { id: 'gold', n: 'Gold', t: { size: 22, color: '#D6AD70', stroke: '#17130D', strokeW: 4, bold: true }, aIn: 'fade', aOut: 'none', aLoop: 'none', aDur: 0.2, y: 0.34 },
    { id: 'neon', n: 'Neon', t: { size: 24, color: '#ffffff', glow: '#00E5FF', bold: true }, aIn: 'fade', aOut: 'none', aLoop: 'none', aDur: 0.2, y: 0.3 },
    { id: 'minimal', n: 'Minimal', t: { size: 18, color: '#ffffff', bold: false, stroke: '#000000', strokeW: 2 }, aIn: 'none', aOut: 'none', aLoop: 'none', aDur: 0.15, y: 0.38 }
  ];
  const styleOf = (id) => STYLES.find((s) => s.id === id) || STYLES[0];
  function applyStyle(c, st) { c.text = Object.assign({}, c.text, { stroke: '', bg: '', glow: '', kara: '', grad: null, outlines: null, bubble: '', curve: 0 }, st.t); c.aIn = st.aIn; c.aOut = st.aOut; c.aLoop = st.aLoop; c.aDur = st.aDur; c.tf.y = st.y; }

  /* ---------- place caption lines on the timeline ----------
     lines are in source time of `clip`; M.ltAt maps source time to the clip's local time (speed, curve and reverse aware).
     Lines outside the part of the source that is on the timeline are dropped; lines crossing an edge are trimmed. */
  function place(clip, lines, styleId) {
    const st = styleOf(styleId), out = [];
    lines.forEach((ln) => {
      let a = M.ltAt(clip, ln.start), b = M.ltAt(clip, ln.end); if (b < a) { const t = a; a = b; b = t; }
      a = Math.max(0, a); b = Math.min(clip.dur, b); if (b - a < 0.15) return;
      const c = M.textClip(clip.start + a, ln.text, {}); c.dur = b - a; applyStyle(c, st); c.cap = clip.id;
      /* F317: keep when each word is said, measured from the caption's start */
      if (ln.words && !clip.rev && ln.words.length === ln.text.split(/\s+/).length) c.words = ln.words.map((w) => [clamp(M.ltAt(clip, w.start) - a, 0, c.dur), clamp(M.ltAt(clip, w.end) - a, 0, c.dur)]);
      out.push(c);
    });
    return out;
  }

  /* ---------- audio: decode the used part of a clip to 16 kHz mono ---------- */
  async function decode16k(blob, from, span) {
    const AC = root.AudioContext || root.webkitAudioContext, ac = new AC();
    try {
      const buf = await ac.decodeAudioData(await blob.arrayBuffer()), SR = 16000, a = clamp(from, 0, buf.duration), len = Math.max(1, Math.floor(Math.min(span, buf.duration - a) * SR));
      const oc = new OfflineAudioContext(1, len, SR), src = oc.createBufferSource(); src.buffer = buf; src.connect(oc.destination); src.start(0, a); const r = await oc.startRendering(); return r.getChannelData(0).slice();
    } finally { try { ac.close(); } catch (_) { /* ignore */ } }
  }

  /* ---------- transcription ---------- */
  const MODELS = [['tiny', 'Fast', 'onnx-community/whisper-tiny'], ['base', 'Better', 'onnx-community/whisper-base']];
  const LANGS = [['auto', 'Auto'], ['english', 'English'], ['french', 'French'], ['spanish', 'Spanish'], ['portuguese', 'Portuguese'], ['arabic', 'Arabic'], ['hausa', 'Hausa'], ['yoruba', 'Yoruba'], ['swahili', 'Swahili'], ['igbo', 'Igbo'], ['german', 'German'], ['italian', 'Italian'], ['dutch', 'Dutch'], ['russian', 'Russian'], ['turkish', 'Turkish'], ['hindi', 'Hindi'], ['urdu', 'Urdu'], ['indonesian', 'Indonesian'], ['chinese', 'Chinese'], ['japanese', 'Japanese'], ['korean', 'Korean']];
  let worker = null, seq = 0, injected = null; const pending = new Map(), downloading = new Set();
  function getWorker() {
    if (worker) return worker;
    worker = new Worker('js/ed/whisper-worker.js', { type: 'module' });
    worker.onmessage = (e) => { const m = e.data, p = pending.get(m.id); if (!p) return; if (m.progress) { p.onProgress && p.onProgress(m.progress); return; } pending.delete(m.id); if (m.error) p.rej(new Error(m.error)); else p.res(m); };
    worker.onerror = (e) => { const err = new Error((e && e.message) || 'The caption engine could not start'); pending.forEach((p) => p.rej(err)); pending.clear(); try { worker.terminate(); } catch (_) { /* ignore */ } worker = null; };
    return worker;
  }
  /* The speech model comes through js/downloads.js, so it shows its progress, can be paused and is never started again from zero.
     Returns what to tell the worker: which kind of model is on this phone. */
  async function fetchModel(size, o) {
    const D = root.GenesisDownloads, pack = 'captions-' + size, gate = () => (root.EdNet && !o.ready && !D ? root.EdNet.gate('The caption model', 'about ' + (size === 'base' ? '100' : '65') + ' MB') : null);
    if (!D) { await gate(); return {}; }
    if (!(await D.has(pack))) {
      await gate();
      const stop = new AbortController(); downloading.add(stop);
      try {
        await D.ensure(pack, { keep: o.keep, then: o.then, here: o.here, signal: stop.signal, onProgress: (s) => { if (o.onProgress && s.status !== 'done') o.onProgress({ stage: 'download', pct: s.pct / 100, text: s.status === 'downloading' ? 'Downloading the speech model (once): ' + s.pct + '%' : 'Speech model: ' + s.line, status: s.status, line: s.line }); } });
      } finally { downloading.delete(stop); }
    }
    return { prefer: (await D.variant(pack)) || undefined, stored: await D.has(pack) };
  }
  /* o: { model: 'tiny'|'base', lang: 'auto'|name, onProgress({stage, pct, text}), keep: wait through a failed download, then } -> { words, device, segmentsOnly } */
  async function transcribe(audio, o) {
    o = o || {}; if (injected) return injected(audio, o);
    if (typeof Worker === 'undefined') throw new Error('This browser cannot run the caption engine.');
    const id = ++seq, pickM = MODELS.find((m) => m[0] === (o.model || 'tiny')) || MODELS[0], model = pickM[2];
    const have = await fetchModel(pickM[0], o);
    const r = await new Promise((res, rej) => { pending.set(id, { res, rej, onProgress: o.onProgress }); getWorker().postMessage(Object.assign({ id, audio, model, lang: o.lang && o.lang !== 'auto' ? o.lang : null, task: o.task || 'transcribe' }, have), [audio.buffer]); });
    return { words: r.segmentsOnly ? spreadSegments(r.segments) : fromChunks(r.chunks, audio.length / 16000), device: r.device, segmentsOnly: !!r.segmentsOnly };
  }
  const setTranscriber = (fn) => { injected = fn; };
  /* Drops the engine and whatever it is working on; the next call starts a fresh one. */
  function stop() {
    downloading.forEach((s) => s.abort()); downloading.clear();   // stops waiting; the download itself carries on
    pending.forEach((p) => p.rej(new Error('Stopped'))); pending.clear();
    if (worker) { try { worker.terminate(); } catch (_) { /* ignore */ } worker = null; }
  }

  /* Full run for one clip: decode what is on the timeline, transcribe, group, place. Returns { clips, words }. */
  async function captionClip(clip, blob, o) {
    o = o || {}; const span = clip.dur * clip.speed, audio = await decode16k(blob, clip.in, clip.rev ? span : span);
    const r = await transcribe(audio, o); const words = r.words.map((w) => ({ text: w.text, start: w.start + clip.in, end: w.end + clip.in }));
    const lines = group(words, o.group); return { clips: place(clip, lines, o.style), list: words, words: words.length, lines: lines.length, device: r.device, segmentsOnly: r.segmentsOnly };
  }

  root.EdCaptions = { group, spreadSegments, fromChunks, STYLES, styleOf, applyStyle, place, decode16k, transcribe, stop, setTranscriber, hasOwnTranscriber: () => !!injected, captionClip, MODELS, LANGS };
  if (typeof module !== 'undefined') module.exports = root.EdCaptions;
})(typeof window !== 'undefined' ? window : globalThis);
