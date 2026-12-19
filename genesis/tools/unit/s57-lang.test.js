'use strict';
/* F387 other languages: voice catalogue, routing, language-neutral text, Piper numbers. Run by tools/unit/run-all.js. */
const assert = require('assert');
const L = require('../../js/ed/s47-tts-logic.js'), X = require('../../js/ed/s57-lang-logic.js');
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

ok(X.VOICES.length === 15 && new Set(X.VOICES.map((v) => v.id)).size === 15, 'fifteen unique voices');
ok(X.VOICES.every((v) => v.id.startsWith('pp_') && v.engine === 'piper' && /^https:\/\/huggingface\.co\/rhasspy\/piper-voices\/resolve\/v1\.0\.0\/[a-z]{2}\/\w+\/\w+\/medium\/[\w-]+\.onnx$/.test(v.model) && v.config === v.model + '.json'), 'urls follow the piper-voices layout');
ok(X.VOICES.every((v) => v.id !== undefined && !L.voiceById(v.id)), 'no clash with the English voice ids');
ok(X.VOICES.every((v) => v.lic === null && v.heard === false), 'nothing is cleared yet');
ok(X.offered(false).length === 0 && X.offered(true).length === 15, 'only offered in preview until cleared');
const fake = Object.assign({}, X.VOICES[0], { lic: 'CC0', heard: true }); ok(X.cleared(fake) && !X.cleared(Object.assign({}, fake, { heard: false })) && !X.cleared(Object.assign({}, fake, { lic: null })), 'cleared needs licence and a listener');
ok(X.languages(false).length === 1 && X.languages(true).length === 13 && X.languages(true)[0][0] === 'en', 'language chips');
ok(X.hasVoiceFor('en', false) && X.hasVoiceFor('', false) && !X.hasVoiceFor('fr', false) && X.hasVoiceFor('fr', true) && !X.hasVoiceFor('yo', true) && !X.hasVoiceFor('ha', true) && !X.hasVoiceFor('ig', true), 'Yoruba, Hausa and Igbo have no voice');
ok(X.voiceById(X.defaultVoiceFor('fr', true)).gender === 'Female' && X.defaultVoiceFor('fr', false) === null, 'default voice per language');
ok(['pt-BR', 'pt_br', 'Portuguese', 'PT'].every((x) => X.langKey(x) === 'pt') && X.langKey('English') === 'en' && X.langKey('Klingon') === '' && X.langKey('') === '', 'language keys');
ok(Object.keys(X.LANG_NAMES).every((c) => X.SAMPLES[c]), 'a sample sentence per language');
ok(X.sampleFor(X.voiceById('pp_es_ES-davefx-medium'), 'x').startsWith('Hola') && X.sampleFor(null, 'fallback') === 'fallback', 'sample picks by voice');

/* text */
ok(X.clean('Hola 😀 https://x.com/a #hola') === 'Hola hola', 'emoji, links and hashes go');
ok(!/ and | percent| link /.test(X.clean('Tom & Jerry 50% https://a.b')), 'no English words are inserted');
const zh = X.pieces('你好。今天天气很好！我们走吧？', L); ok(zh.length >= 1 && zh.map((p) => p.t).join('').includes('今天天气很好'), 'Chinese full stops split sentences');
const hi = X.pieces('नमस्ते। यह एक परीक्षण है।', L); ok(hi.length >= 1 && hi.every((p) => /[\u0900-\u097F]/.test(p.t)), 'Hindi text survives');
ok(X.pieces('   😀  ', L).length === 0, 'nothing to say');
ok(X.pieces('Una frase. Otra frase más larga que la primera, con una coma. ¿Y una tercera?', L).length >= 1, 'Spanish splits');

/* what the model wants */
const cfg = { audio: { sample_rate: 22050 }, inference: { noise_scale: 0.667, length_scale: 1, noise_w: 0.8 }, num_speakers: 1 };
ok(X.scalesFor(cfg, 1).join() === '0.667,1,0.8' && Math.abs(X.scalesFor(cfg, 2)[1] - 1 / 1.6) < 1e-9 && Math.abs(X.scalesFor(cfg, 0.5)[1] - 1 / 0.6) < 1e-9, 'speed divides length_scale, clamped to 0.6..1.6');
ok(X.scalesFor({ inference: { length_scale: 1.2 } }, 1.2)[1] === 1 && X.scalesFor(null, 1)[1] === 1, 'defaults');
ok(!X.needsSpeaker(cfg) && X.needsSpeaker({ num_speakers: 4 }) && X.rateOf(cfg) === 22050 && X.rateOf({ audio: { sample_rate: 16000 } }) === 16000 && X.rateOf(null) === 22050, 'speaker and rate');
const lines = ['espeak noise', '{"phoneme_ids":[1,0,25,0,2]}', '', '{"phoneme_ids":[1,0,30,0,2],"x":1}', '{not json}'];
const ids = X.parsePhonemeLines(lines); ok(ids.length === 2 && ids[0].join() === '1,0,25,0,2' && ids[1][2] === 30, 'phoneme lines');
ok(X.parsePhonemeLines('{"phoneme_ids":[7]}\n{"phoneme_ids":[8]}').length === 2 && X.parsePhonemeLines(null).length === 0, 'phoneme lines from one string');
console.log('s57-lang: ' + n + ' checks passed');
