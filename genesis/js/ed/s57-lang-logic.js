/* Step 3.12, F387 other languages: the pure part (no DOM, no model). Voice catalogue for the Piper voices, language routing,
   text clean-up that does not assume English, and the numbers the Piper model wants. Engine: tts-lang-worker.js. Panel: s47-tts.js.
   Piper voices run on the device (onnxruntime-web), so there is no server, no per-user cost and no quota.
   Every voice here is a PREVIEW until two things are written into its entry: `lic` (its licence, read from its model card on the
   Hugging Face hub) and `heard: true` (a speaker of the language listened to it). Until then it is only offered when the person
   turns on "Other languages (preview)". */
(function (root) {
  'use strict';
  const BASE = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/';
  /* [locale, voice, gender ('' = not known), accent label, path under the voice repo] */
  const RAW = [
    ['es_ES', 'davefx', 'Male', 'Spain', 'es/es_ES/davefx/medium/es_ES-davefx-medium'], ['es_MX', 'ald', 'Male', 'Mexico', 'es/es_MX/ald/medium/es_MX-ald-medium'],
    ['fr_FR', 'siwis', 'Female', 'France', 'fr/fr_FR/siwis/medium/fr_FR-siwis-medium'], ['de_DE', 'thorsten', 'Male', 'Germany', 'de/de_DE/thorsten/medium/de_DE-thorsten-medium'],
    ['it_IT', 'paola', 'Female', 'Italy', 'it/it_IT/paola/medium/it_IT-paola-medium'],
    ['pt_BR', 'faber', 'Male', 'Brazil', 'pt/pt_BR/faber/medium/pt_BR-faber-medium'], ['pt_BR', 'cadu', 'Male', 'Brazil', 'pt/pt_BR/cadu/medium/pt_BR-cadu-medium'],
    ['hi_IN', 'priyamvada', 'Female', 'India', 'hi/hi_IN/priyamvada/medium/hi_IN-priyamvada-medium'], ['hi_IN', 'pratham', 'Male', 'India', 'hi/hi_IN/pratham/medium/hi_IN-pratham-medium'],
    ['sw_CD', 'lanfrica', '', 'Congo', 'sw/sw_CD/lanfrica/medium/sw_CD-lanfrica-medium'], ['ar_JO', 'kareem', 'Male', 'Jordan', 'ar/ar_JO/kareem/medium/ar_JO-kareem-medium'],
    ['ru_RU', 'irina', 'Female', 'Russia', 'ru/ru_RU/irina/medium/ru_RU-irina-medium'], ['tr_TR', 'dfki', 'Male', 'Turkey', 'tr/tr_TR/dfki/medium/tr_TR-dfki-medium'],
    ['zh_CN', 'huayan', 'Female', 'China', 'zh/zh_CN/huayan/medium/zh_CN-huayan-medium'], ['pl_PL', 'gosia', 'Female', 'Poland', 'pl/pl_PL/gosia/medium/pl_PL-gosia-medium']];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const VOICES = RAW.map(([loc, name, gender, accent, path]) => ({
    id: 'pp_' + path.split('/').pop(), name: cap(name), lang: loc.slice(0, 2), locale: loc, accent, gender, quality: 'Preview', engine: 'piper',
    model: BASE + path + '.onnx', config: BASE + path + '.onnx.json', lic: null, heard: false
  }));
  const voiceById = (id) => VOICES.find((v) => v.id === id) || null;
  const isPiper = (id) => String(id || '').startsWith('pp_');
  /* a voice is shown by default only once its licence is recorded and a speaker of the language has heard it */
  const cleared = (v) => !!(v.lic && v.heard);
  const offered = (preview) => VOICES.filter((v) => preview || cleared(v));
  const LANG_NAMES = { es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', hi: 'Hindi', sw: 'Swahili', ar: 'Arabic', ru: 'Russian', tr: 'Turkish', zh: 'Chinese', pl: 'Polish' };
  /* [code, name] for the language chips: English first, then the ones that have an offered voice */
  function languages(preview) {
    const have = new Set(offered(preview).map((v) => v.lang));
    return [['en', 'English']].concat(Object.keys(LANG_NAMES).filter((c) => have.has(c)).map((c) => [c, LANG_NAMES[c]]));
  }
  const hasVoiceFor = (code, preview) => !code || code === 'auto' || code === 'en' || offered(preview).some((v) => v.lang === code);
  const defaultVoiceFor = (code, preview) => { const l = offered(preview).filter((v) => v.lang === code); return (l.find((v) => v.gender === 'Female') || l[0] || {}).id || null; };
  /* "pt-BR", "pt_br", "Portuguese" -> "pt" */
  function langKey(x) { x = String(x || '').toLowerCase().trim(); if (!x) return ''; const m = x.match(/^([a-z]{2})(?:[-_][a-z0-9]+)?$/); if (m) return m[1]; for (const c in LANG_NAMES) if (LANG_NAMES[c].toLowerCase() === x) return c; return x === 'english' ? 'en' : ''; }

  const SAMPLES = {
    es: 'Hola, así suena mi voz. Añádeme a tu vídeo.', fr: 'Bonjour, voici ma voix. Ajoutez-moi à votre vidéo.', de: 'Hallo, so klinge ich. Füge mich deinem Video hinzu.',
    it: 'Ciao, ecco come suono. Aggiungimi al tuo video.', pt: 'Olá, é assim que eu soo. Adicione-me ao seu vídeo.', hi: 'नमस्ते, मेरी आवाज़ ऐसी है। मुझे अपने वीडियो में जोड़ें।',
    sw: 'Habari, hivi ndivyo ninavyosikika. Niongeze kwenye video yako.', ar: 'مرحبا، هذا هو صوتي. أضفني إلى الفيديو الخاص بك.', ru: 'Привет, вот как я звучу. Добавьте меня в своё видео.',
    tr: 'Merhaba, sesim böyle. Beni videonuza ekleyin.', zh: '你好，这就是我的声音。把我加到你的视频里吧。', pl: 'Cześć, tak brzmię. Dodaj mnie do swojego filmu.'
  };
  const sampleFor = (v, fallback) => (v && SAMPLES[v.lang]) || fallback;

  /* ---------- text that does not assume English ---------- */
  const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2190}-\u{21FF}\u{2300}-\u{23FF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\uFE0F\u200D\u20E3]/gu;
  /* no English words are inserted ("and", "percent"), links are dropped, other full stops become . ? ! so sentences split the same way */
  function clean(text) {
    return String(text == null ? '' : text).replace(EMOJI, ' ').replace(/https?:\/\/\S+|www\.\S+/gi, ' ').replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D\u00AB\u00BB]/g, '"')
      .replace(/\u2026/g, '...').replace(/[\u3002\u0964\uFF0E]/g, '. ').replace(/[\uFF1F\u061F]/g, '? ').replace(/\uFF01/g, '! ').replace(/[\uFF0C\u060C\u3001]/g, ', ')
      .replace(/\s*[\u2013\u2014]\s*/g, ', ').replace(/[<>{}\[\]|\\^~`_*=#@]/g, ' ').replace(/[^\S\n]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  /* the same pieces and pauses as English (s47-tts-logic splitText), after the language-neutral clean-up */
  const pieces = (text, TL, max) => TL.splitText(clean(text), max);

  /* ---------- what the Piper model wants ---------- */
  /* scales = [noise_scale, length_scale, noise_w]. Longer length_scale is slower, so speed divides it. */
  function scalesFor(cfg, speed) {
    const inf = (cfg && cfg.inference) || {}, sp = Math.min(1.6, Math.max(0.6, +speed || 1));
    return [inf.noise_scale == null ? 0.667 : inf.noise_scale, (inf.length_scale == null ? 1 : inf.length_scale) / sp, inf.noise_w == null ? 0.8 : inf.noise_w];
  }
  const needsSpeaker = (cfg) => !!cfg && (cfg.num_speakers | 0) > 1;
  const rateOf = (cfg) => (cfg && cfg.audio && +cfg.audio.sample_rate) || 22050;
  /* piper-phonemize prints one JSON object per input text, in order; lines may carry other output too */
  function parsePhonemeLines(lines) {
    const out = [];
    String(Array.isArray(lines) ? lines.join('\n') : lines || '').split('\n').forEach((ln) => {
      ln = ln.trim(); if (!ln || ln[0] !== '{') return;
      try { const o = JSON.parse(ln); if (Array.isArray(o.phoneme_ids)) out.push(o.phoneme_ids.map((n) => n | 0)); } catch (_) { /* not ours */ }
    });
    return out;
  }
  /* about a minute of speech takes this much space; used for the download message */
  const DOWNLOAD_MB = 80;

  const api = { VOICES, voiceById, isPiper, cleared, offered, languages, hasVoiceFor, defaultVoiceFor, langKey, LANG_NAMES, SAMPLES, sampleFor, clean, pieces, scalesFor, needsSpeaker, rateOf, parsePhonemeLines, DOWNLOAD_MB };
  root.EdLangVoices = api; if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
