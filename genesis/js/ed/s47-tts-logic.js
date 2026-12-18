/* Step 3.12, the pure part (no DOM, no model). Voice catalogue, text clean-up and splitting, WAV encoding,
   and the planning that fits spoken captions into their slots. Controls and engine: s47-tts.js, tts-worker.js.
   F386 text to speech, F388 voice list, F389 speed and pitch, F391 captions to speech. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* Kokoro-82M v1.0 (Apache-2.0). id, name, accent, gender, overall grade from the model card.
     The two weakest voices (am_adam, am_santa) are left out on purpose. */
  const RAW = [
    ['af_heart', 'Heart', 'US', 'Female', 'A'], ['af_bella', 'Bella', 'US', 'Female', 'A-'], ['af_nicole', 'Nicole', 'US', 'Female', 'B-'],
    ['bf_emma', 'Emma', 'UK', 'Female', 'B-'], ['af_kore', 'Kore', 'US', 'Female', 'C+'], ['af_sarah', 'Sarah', 'US', 'Female', 'C+'], ['af_aoede', 'Aoede', 'US', 'Female', 'C+'],
    ['am_fenrir', 'Fenrir', 'US', 'Male', 'C+'], ['am_michael', 'Michael', 'US', 'Male', 'C+'], ['am_puck', 'Puck', 'US', 'Male', 'C+'],
    ['bm_george', 'George', 'UK', 'Male', 'C'], ['bm_fable', 'Fable', 'UK', 'Male', 'C'], ['bf_isabella', 'Isabella', 'UK', 'Female', 'C'],
    ['af_alloy', 'Alloy', 'US', 'Female', 'C'], ['af_nova', 'Nova', 'US', 'Female', 'C'], ['af_sky', 'Sky', 'US', 'Female', 'C-'],
    ['bm_lewis', 'Lewis', 'UK', 'Male', 'D+'], ['am_echo', 'Echo', 'US', 'Male', 'D'], ['am_eric', 'Eric', 'US', 'Male', 'D'], ['am_liam', 'Liam', 'US', 'Male', 'D'], ['am_onyx', 'Onyx', 'US', 'Male', 'D'],
    ['bm_daniel', 'Daniel', 'UK', 'Male', 'D'], ['bf_alice', 'Alice', 'UK', 'Female', 'D'], ['bf_lily', 'Lily', 'UK', 'Female', 'D'], ['af_jessica', 'Jessica', 'US', 'Female', 'D'], ['af_river', 'River', 'US', 'Female', 'D']];
  const tier = (g) => (/^[AB]/.test(g) ? 'Best' : /^C/.test(g) ? 'Good' : 'Fair');
  const VOICES = RAW.map(([id, name, accent, gender, grade]) => ({ id, name, lang: 'en', accent, gender, grade, quality: tier(grade), engine: 'kokoro', ph: accent === 'UK' ? 'en' : 'en-us' }));
  const voiceById = (id) => VOICES.find((v) => v.id === id) || null;
  const DEFAULT_VOICE = 'af_heart';

  /* languages a voice exists for. Spanish, French and the rest are NOT offered: the phoneme step this engine uses only knows English. */
  const LANGS = [['en', 'English']];
  const NAMES = { english: 'en', french: 'fr', spanish: 'es', portuguese: 'pt', arabic: 'ar', german: 'de', italian: 'it', dutch: 'nl', russian: 'ru', turkish: 'tr', hindi: 'hi', urdu: 'ur', indonesian: 'id', chinese: 'zh', japanese: 'ja', korean: 'ko', yoruba: 'yo', hausa: 'ha', igbo: 'ig', swahili: 'sw' };
  const langCode = (x) => { x = String(x || '').toLowerCase(); return NAMES[x] || (x.length === 2 ? x : ''); };
  const langName = (code) => { for (const k in NAMES) if (NAMES[k] === code) return k.charAt(0).toUpperCase() + k.slice(1); return code; };
  const hasVoiceFor = (code) => !code || code === 'auto' || LANGS.some((l) => l[0] === code);

  const SAMPLE = 'Hello, this is how I sound. Add me to your video.';
  const SPEED = { min: 0.6, max: 1.6, def: 1 }, PITCH = { min: -6, max: 6, def: 0 }, MAX_FIT = 1.5, RATE = 24000, MAX_CHARS = 240;
  const clampSpeed = (v) => clamp(Math.round((+v || 1) * 100) / 100, SPEED.min, SPEED.max);
  const clampPitch = (v) => clamp(Math.round(+v || 0), PITCH.min, PITCH.max);

  /* ---------- text ---------- */
  const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\u200D\u20E3]/gu;
  function normalise(text) {
    let s = String(text == null ? '' : text);
    s = s.replace(EMOJI, ' ').replace(/https?:\/\/\S+|www\.\S+/gi, ' link ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D\u00AB\u00BB]/g, '"').replace(/\u2026/g, '...').replace(/\s*[\u2013\u2014]\s*/g, ', ')
      .replace(/\bDr\.(?=\s+[A-Z])/g, 'Doctor').replace(/\bMr\.(?=\s+[A-Z])/g, 'Mister').replace(/\bMs\.(?=\s+[A-Z])/g, 'Miss').replace(/\bMrs\.(?=\s+[A-Z])/g, 'Missus')
      .replace(/&/g, ' and ').replace(/%/g, ' percent').replace(/@/g, ' at ').replace(/#(?=\w)/g, ' hashtag ').replace(/\+/g, ' plus ').replace(/[<>{}\[\]|\\^~`_*=]/g, ' ')
      .replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    return s;
  }
  /* a caption as it should be heard: no speaker label, no emoji, starred swear words become a beep */
  function cleanCaption(str, label) {
    let s = String(str == null ? '' : str);
    if (label && s.startsWith(label + ': ')) s = s.slice(label.length + 2);
    else s = s.replace(/^(Speaker \d+|[A-Z][\w ]{0,18}): (?=\S)/, (m, who) => (/^Speaker \d+$/.test(who) ? '' : m));
    s = s.replace(/\b\w+\*+\w*/g, 'beep');
    return normalise(s).replace(/\n/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const pauseAfter = (t) => (/[.!?]["')]*$/.test(t) ? 0.32 : /\.\.\.$/.test(t) ? 0.4 : /[;:]$/.test(t) ? 0.16 : /,$/.test(t) ? 0.1 : 0.06);
  /* pieces the model can say in one go (it reads at most about 500 phonemes). Each piece knows its pause. */
  function splitText(text, max) {
    max = max || MAX_CHARS; const out = [];
    const paras = normalise(text).split(/\n+/).map((x) => x.trim()).filter(Boolean);
    paras.forEach((para, pi) => {
      const sents = para.match(/[^.!?]+(?:\.{3}|[.!?])+["')]*|[^.!?]+$/g) || [para], pieces = [];
      sents.map((x) => x.trim()).filter(Boolean).forEach((sn) => {
        if (sn.length <= max) { pieces.push(sn); return; }
        let rest = sn;
        while (rest.length > max) {
          let cut = Math.max(rest.lastIndexOf(', ', max), rest.lastIndexOf('; ', max), rest.lastIndexOf(': ', max));
          if (cut < max * 0.4) cut = rest.lastIndexOf(' ', max);
          if (cut < 1) cut = max;
          pieces.push(rest.slice(0, cut + 1).trim()); rest = rest.slice(cut + 1).trim();
        }
        if (rest) pieces.push(rest);
      });
      /* join short neighbours so the voice keeps its flow */
      let cur = '';
      pieces.forEach((pc) => { if (cur && (cur + ' ' + pc).length <= max * 0.7 && !/[.!?]$/.test(cur)) cur += ' ' + pc; else { if (cur) out.push({ t: cur, gap: pauseAfter(cur) }); cur = pc; } });
      if (cur) out.push({ t: cur, gap: pauseAfter(cur) });
      if (out.length && pi < paras.length - 1) out[out.length - 1].gap = Math.max(out[out.length - 1].gap, 0.55);
    });
    return out.filter((o) => /[A-Za-z0-9\u00C0-\uFFFF]/.test(o.t));
  }
  const words = (s) => (String(s).match(/[\p{L}\p{N}']+/gu) || []).length;
  /* about 2.6 words a second at normal speed */
  const estimate = (text, speed) => Math.max(0.4, words(text) / 2.6 / clampSpeed(speed));

  /* ---------- audio ---------- */
  function peak(a) { let m = 0; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > m) m = v; } return m; }
  function trimSilence(a, rate, thresh, keepMs) {
    thresh = thresh == null ? 0.004 : thresh; const keep = Math.round(((keepMs == null ? 30 : keepMs) / 1000) * rate); let s = 0, e = a.length;
    while (s < e && Math.abs(a[s]) < thresh) s++; while (e > s && Math.abs(a[e - 1]) < thresh) e--;
    if (s >= e) return new Float32Array(0);
    return a.slice(Math.max(0, s - keep), Math.min(a.length, e + keep));
  }
  function join(parts, rate) {
    rate = rate || RATE; let n = 0; parts.forEach((p, i) => { n += p.samples.length; if (i < parts.length - 1) n += Math.round((p.gap || 0) * rate); });
    const out = new Float32Array(n); let o = 0;
    parts.forEach((p, i) => { out.set(p.samples, o); o += p.samples.length; if (i < parts.length - 1) o += Math.round((p.gap || 0) * rate); });
    return out;
  }
  function levelTo(a, target) { const m = peak(a); if (m < 0.01) return a; const g = target / m, o = new Float32Array(a.length); for (let i = 0; i < a.length; i++) o[i] = a[i] * g; return o; }
  /* mono 16-bit PCM WAV; short fades at both ends so a clip never clicks */
  function wavBytes(a, rate) {
    rate = rate || RATE; const n = a.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * 2, true);
    const f = Math.min(Math.round(rate * 0.006), n >> 1);
    for (let i = 0; i < n; i++) { let x = a[i]; if (i < f) x *= i / f; else if (i >= n - f) x *= (n - 1 - i) / f; v.setInt16(44 + i * 2, Math.round(clamp(x, -1, 1) * 32767), true); }
    return new Uint8Array(buf);
  }

  /* ---------- captions to speech (F391) ---------- */
  /* items: [{ id, start, dur, text }] in any order. Each line may run until the next caption starts. */
  function planCaptions(items) {
    const list = items.map((x) => ({ id: x.id, start: +x.start || 0, dur: +x.dur || 0, text: String(x.text || '').trim() })).filter((x) => x.text && /[\p{L}\p{N}]/u.test(x.text)).sort((a, b) => a.start - b.start);
    return list.map((x, i) => { const next = list[i + 1]; return { id: x.id, text: x.text, start: x.start, room: Math.max(x.dur, next ? next.start - x.start : 0) }; });
  }
  /* how to place speech that lasts `len` seconds into `room` seconds. Speeds up (pitch kept) up to maxFit; beyond that it overlaps and says so. */
  function fit(len, room, on, maxFit) {
    maxFit = maxFit || MAX_FIT; if (!on || !(room > 0) || len <= room + 0.02) return { speed: 1, dur: len, over: false };
    const need = len / room, sp = Math.min(need, maxFit);
    return { speed: Math.round(sp * 1000) / 1000, dur: len / sp, over: need > maxFit + 1e-6 };
  }


  /* ---------- phonemes (same steps as kokoro-js, so the model gets what it was trained on) ---------- */
  const PUNCT = ';:,.!?\u00A1\u00BF\u2014\u2026"\u00AB\u00BB\u201C\u201D(){}[]';
  const PUNCT_RE = new RegExp('(\\s*[' + PUNCT.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ']+\\s*)+', 'g');
  function splitKeep(s, re) { const out = []; let at = 0; for (const m of s.matchAll(re)) { if (at < m.index) out.push({ match: false, text: s.slice(at, m.index) }); if (m[0].length) out.push({ match: true, text: m[0] }); at = m.index + m[0].length; } if (at < s.length) out.push({ match: false, text: s.slice(at) }); return out; }
  /* phonemize(text, 'en-us' | 'en') is the phonemizer package's function; passed in so this file stays free of imports */
  async function toPhonemes(text, ph, phonemize) {
    const s = normalise(text).replace(/\n/g, ' ').replace(/\(/g, '\u00AB').replace(/\)/g, '\u00BB').replace(/[\u201C\u201D]/g, '"'), us = ph === 'en-us';
    const parts = splitKeep(s, PUNCT_RE);
    const joined = (await Promise.all(parts.map(async (p) => (p.match ? p.text : (await phonemize(p.text, ph)).join(' '))))).join('');
    let o = joined.replace(/k\u0259k\u02C8o\u02D0\u0279o\u028A/g, 'k\u02C8o\u028Ak\u0259\u0279o\u028A').replace(/k\u0259k\u02C8\u0254\u02D0\u0279\u0259\u028A/g, 'k\u02C8\u0259\u028Ak\u0259\u0279\u0259\u028A')
      .replace(/\u02B2/g, 'j').replace(/r/g, '\u0279').replace(/x/g, 'k').replace(/\u026C/g, 'l').replace(/(?<=[a-z\u0279\u02D0])(?=h\u02C8\u028Cnd\u0279\u026Ad)/g, ' ').replace(/ z(?=[;:,.!?\u00A1\u00BF\u2014\u2026"\u00AB\u00BB\u201C\u201D ]|$)/g, 'z');
    if (us) o = o.replace(/(?<=n\u02C8a\u026An)ti(?!\u02D0)/g, 'di');
    return o.trim();
  }

  const api = { toPhonemes, VOICES, voiceById, DEFAULT_VOICE, LANGS, langCode, langName, hasVoiceFor, SAMPLE, SPEED, PITCH, MAX_FIT, RATE, MAX_CHARS, clampSpeed, clampPitch,
    normalise, cleanCaption, splitText, words, estimate, peak, trimSilence, join, levelTo, wavBytes, planCaptions, fit };
  root.EdTTSLogic = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
