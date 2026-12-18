'use strict';
const assert = require('assert');
const L = require('../../js/ed/s47-tts-logic.js');

/* voices */
assert.ok(L.VOICES.length >= 24 && L.VOICES.every((v) => v.id && v.name && v.engine === 'kokoro' && (v.ph === 'en' || v.ph === 'en-us')));
assert.strictEqual(new Set(L.VOICES.map((v) => v.id)).size, L.VOICES.length, 'unique ids');
assert.strictEqual(L.voiceById('af_heart').quality, 'Best'); assert.strictEqual(L.voiceById('bm_lewis').quality, 'Fair'); assert.strictEqual(L.voiceById('am_adam'), null);
assert.strictEqual(L.voiceById(L.DEFAULT_VOICE).accent, 'US'); assert.strictEqual(L.voiceById('bf_emma').ph, 'en');
assert.strictEqual(L.VOICES[0].quality, 'Best', 'best voices come first');

/* languages are honest */
assert.strictEqual(L.langCode('french'), 'fr'); assert.strictEqual(L.langCode('yoruba'), 'yo'); assert.strictEqual(L.langCode('auto'), '');
assert.ok(L.hasVoiceFor('en') && L.hasVoiceFor('auto') && L.hasVoiceFor('') && !L.hasVoiceFor('fr') && !L.hasVoiceFor('yo'));

/* clamps */
assert.strictEqual(L.clampSpeed(5), 1.6); assert.strictEqual(L.clampSpeed(0.1), 0.6); assert.strictEqual(L.clampSpeed('x'), 1); assert.strictEqual(L.clampPitch(40), 6); assert.strictEqual(L.clampPitch(-2.4), -2);

/* normalise */
assert.strictEqual(L.normalise('Hello 😀 world — it’s “fine”'), 'Hello world, it\'s "fine"');
assert.strictEqual(L.normalise('Dr. Smith & Mr. Jones got 50% off'), 'Doctor Smith and Mister Jones got 50 percent off');
assert.strictEqual(L.normalise('see https://x.com/a?b=1 now'), 'see link now');
assert.strictEqual(L.normalise('a\n\n\n\nb'), 'a\n\nb');
assert.strictEqual(L.normalise(null), '');

/* captions as heard */
assert.strictEqual(L.cleanCaption('Ada: hello there ❤️', 'Ada'), 'hello there');
assert.strictEqual(L.cleanCaption('Speaker 2: what is that'), 'what is that');
assert.strictEqual(L.cleanCaption('oh S***, that is d*** good'), 'oh beep, that is beep good');
assert.strictEqual(L.cleanCaption('Note: keep this'), 'Note: keep this', 'a normal colon stays');

/* splitting */
let s = L.splitText('One. Two! Three?');
assert.deepStrictEqual(s.map((x) => x.t), ['One.', 'Two!', 'Three?']); assert.ok(s.every((x) => x.gap >= 0.3));
s = L.splitText('Short bit, then another short bit.'); assert.strictEqual(s.length, 1, 'one flowing piece');
const long = ('word '.repeat(120)).trim() + '.'; s = L.splitText(long, 100); assert.ok(s.length >= 6 && s.every((x) => x.t.length <= 100), s.map((x) => x.t.length));
assert.strictEqual(s.map((x) => x.t).join(' ').replace(/\s+/g, ' '), long, 'nothing lost or doubled');
s = L.splitText('First para here.\n\nSecond para here.'); assert.strictEqual(s.length, 2); assert.ok(s[0].gap >= 0.55, 'paragraph pause');
assert.deepStrictEqual(L.splitText('   '), []); assert.deepStrictEqual(L.splitText('...'), [], 'nothing sayable');
s = L.splitText('A ' + 'long,clause '.repeat(40), 80); assert.ok(s.every((x) => x.t.length <= 80));
assert.ok(L.estimate('one two three four five six', 1) > 2 && L.estimate('one two three four five six', 2) < L.estimate('one two three four five six', 1));

/* audio */
const rate = 1000;
const a = new Float32Array(300); for (let i = 100; i < 200; i++) a[i] = 0.5 * Math.sin(i);
const t = L.trimSilence(a, rate, 0.004, 10); assert.ok(t.length >= 100 && t.length <= 125, t.length);
assert.strictEqual(L.trimSilence(new Float32Array(50), rate).length, 0);
const j = L.join([{ samples: new Float32Array(100).fill(0.1), gap: 0.5 }, { samples: new Float32Array(50).fill(0.2), gap: 9 }], rate);
assert.strictEqual(j.length, 100 + 500 + 50, 'last gap dropped'); assert.strictEqual(j[99], Math.fround(0.1)); assert.strictEqual(j[300], 0); assert.strictEqual(j[620], Math.fround(0.2));
const lv = L.levelTo(new Float32Array([0.1, -0.2]), 0.7); assert.ok(Math.abs(L.peak(lv) - 0.7) < 1e-6); assert.strictEqual(L.levelTo(new Float32Array(4).fill(0.001), 0.7)[0], Math.fround(0.001), 'near silence untouched');
const w = L.wavBytes(new Float32Array(2400).fill(0.5), 24000), dv = new DataView(w.buffer);
assert.strictEqual(String.fromCharCode(...w.slice(0, 4)), 'RIFF'); assert.strictEqual(String.fromCharCode(...w.slice(8, 12)), 'WAVE'); assert.strictEqual(dv.getUint32(24, true), 24000); assert.strictEqual(dv.getUint16(22, true), 1);
assert.strictEqual(dv.getUint32(40, true), 4800); assert.strictEqual(w.length, 44 + 4800); assert.strictEqual(dv.getInt16(44, true), 0, 'fade in'); assert.ok(dv.getInt16(44 + 2400, true) > 16000); assert.strictEqual(dv.getInt16(44 + 4798, true), 0, 'fade out');
assert.strictEqual(new DataView(L.wavBytes(new Float32Array([9, -9, 0, 0]), 8000).buffer).getInt16(46, true) <= 32767, true, 'clips, never wraps');

/* captions to speech planning */
const plan = L.planCaptions([{ id: 'b', start: 4, dur: 1.5, text: 'two' }, { id: 'a', start: 0, dur: 2, text: 'one' }, { id: 'c', start: 9, dur: 1, text: '  ' }, { id: 'd', start: 10, dur: 1, text: '...' }, { id: 'e', start: 12, dur: 2, text: 'last' }]);
assert.deepStrictEqual(plan.map((p) => p.id), ['a', 'b', 'e'], 'sorted, empty and unsayable dropped');
assert.strictEqual(plan[0].room, 4, 'a line may run until the next caption starts'); assert.strictEqual(plan[1].room, 8, 'b reaches the next real caption, not the empty ones'); assert.strictEqual(plan[2].room, 2, 'last: its own length');
assert.deepStrictEqual(L.fit(2, 3, true), { speed: 1, dur: 2, over: false });
let f = L.fit(3, 2, true); assert.ok(Math.abs(f.speed - 1.5) < 1e-9 && Math.abs(f.dur - 2) < 1e-9 && !f.over, JSON.stringify(f));
f = L.fit(6, 2, true); assert.strictEqual(f.speed, 1.5); assert.ok(f.over && Math.abs(f.dur - 4) < 1e-9, 'does not squash speech past 1.5x');
f = L.fit(6, 2, false); assert.deepStrictEqual(f, { speed: 1, dur: 6, over: false }, 'fit off leaves it alone');
assert.strictEqual(L.fit(2.01, 2, true).speed, 1, 'tiny overrun ignored');
console.log('s47-tts: all passed');

/* phonemes: with a stand-in phonemizer always; with the real one (npm i phonemizer) when it is installed */
(async () => {
  const fake = async (t, ph) => [ph + ':' + t.trim().toUpperCase()];
  assert.strictEqual(await L.toPhonemes('Hello, world.', 'en-us', fake), 'en-us:HELLO, en-us:WORLD.', 'punctuation kept in place, words phonemized');
  assert.strictEqual(await L.toPhonemes('Wait (what) now', 'en', fake), 'en:WAIT «en:WHAT» en:NOW');
  let real = null; try { real = (await import('phonemizer')).phonemize; } catch (_) { /* optional */ }
  if (real) {
    const us = await L.toPhonemes('Hello, this is how I sound.', 'en-us', real), uk = await L.toPhonemes('Hello, this is how I sound.', 'en', real);
    assert.ok(us.startsWith('həlˈoʊ, ðɪs ɪz hˌaʊ aɪ sˈaʊnd'), us); assert.ok(uk.startsWith('həlˈəʊ,'), uk); assert.ok(us.endsWith('.'), us);
    const many = await L.toPhonemes('Ninety nine, Dr. Smith said "wow" (really).', 'en-us', real); assert.ok(many.length > 20 && !/[A-Z]/.test(many.replace(/[«»]/g, '')) , many);
    for (const v of L.VOICES) assert.ok((await L.toPhonemes(L.SAMPLE, v.ph, real)).length > 30, v.id);
    console.log('s47-tts: real phonemizer checks passed');
  } else console.log('s47-tts: phonemizer not installed, real-phoneme checks skipped');
  console.log('s47-tts: phoneme tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
