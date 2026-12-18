'use strict';
const assert = require('assert'), A = require('../../js/ed/s49-audio-ai-logic.js');
const sr = 16000, db = (a, b) => 10 * Math.log10(a / b);
const energy = (x, a, b) => { let s = 0; for (let i = Math.floor(a * sr); i < Math.min(x.length, Math.floor(b * sr)); i++) s += x[i] * x[i]; return s; };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 1073741823.5 - 1; };

/* F353 */
assert(A.MOODS.length >= 8 && A.MOODS.every((m) => m.query));
const tr = [{ duration: 30 }, { duration: 100 }, { duration: 240 }, { duration: 0 }];
assert.strictEqual(A.filterByLength(tr, 'short').length, 2); assert.strictEqual(A.filterByLength(tr, 'mid').length, 2);
assert.strictEqual(A.filterByLength(tr, 'long').length, 2); assert.strictEqual(A.filterByLength(tr, 'fit', 90).length, 3); assert.strictEqual(A.filterByLength(tr, 'any').length, 4);

/* F360 */
let f = A.fitPlan(100, 0, 40); assert.deepStrictEqual(f, [{ in: 0, dur: 40 }]);
f = A.fitPlan(30, 2, 100); assert.strictEqual(f.length, 4); assert(Math.abs(f.reduce((s, p) => s + p.dur, 0) - 100) < 1e-9); assert(f.every((p) => p.in === 2));
assert.deepStrictEqual(A.fitPlan(0, 0, 10), []);
assert.strictEqual(A.videoEnd({ tracks: [{ clips: [{ type: 'video', start: 1, dur: 4 }, { type: 'audio', start: 0, dur: 99 }] }] }), 5);

/* F359 */
const beats = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5]; // 0.5 s apart
const mp = A.planMontage(beats, 0, 6, [{ key: 'a', type: 'video', srcDur: 20 }, { key: 'b', type: 'image' }, { key: 'c', type: 'video', srcDur: 0.5 }], 1);
assert(mp.length >= 5 && mp.every((s) => s.dur >= 0.55));
assert(Math.abs(mp[0].start) < 1e-9 && Math.abs(mp[mp.length - 1].start + mp[mp.length - 1].dur - 6) < 1e-9, 'covers the whole song');
mp.forEach((s, i) => { if (i) assert(Math.abs(s.start - (mp[i - 1].start + mp[i - 1].dur)) < 1e-9, 'no gaps'); });
assert.deepStrictEqual(mp.map((s) => s.key).slice(0, 4), ['a', 'b', 'c', 'a']);
const short = mp.find((s) => s.key === 'c'); assert(short.speed < 1 && short.speed >= 0.25, 'short source plays slower');
assert(mp.filter((s) => s.key === 'a')[1].in > 0, 'video source moves on between uses');
assert.deepStrictEqual(A.planMontage([], 0, 0.1, [{ key: 'a' }]), []);

/* FFT round trip */
const t0 = Float32Array.from({ length: 5000 }, () => rnd() * 0.5), back = A.istft(A.stft(t0));
let maxErr = 0; for (let i = 0; i < t0.length; i++) maxErr = Math.max(maxErr, Math.abs(t0[i] - back[i])); assert(maxErr < 1e-4, 'stft round trip ' + maxErr);

/* F372: noise bursts through a 0.5 s RT60 room */
const len = 4 * sr, dry = new Float32Array(len); for (let b = 0; b < 3; b++) for (let i = 0; i < 0.15 * sr; i++) dry[Math.floor((0.2 + b * 1.2) * sr) + i] = rnd() * 0.5;
const irN = Math.floor(0.6 * sr), ir = new Float32Array(irN); for (let i = 1; i < irN; i++) ir[i] = rnd() * Math.exp(-3 * Math.LN10 * (i / sr) / 0.5) * 0.12; ir[0] = 1;
const wet = new Float32Array(len); for (let i = 0; i < len; i++) if (dry[i]) for (let k = 0; k < irN && i + k < len; k++) wet[i + k] += dry[i] * ir[k];
const out = A.dereverb(wet, sr, 1, 0.5);
const tailB = energy(wet, 0.2 + 0.15 + 0.2, 0.2 + 0.15 + 0.7), tailA = energy(out, 0.2 + 0.15 + 0.2, 0.2 + 0.15 + 0.7);
const direct = energy(out, 0.25, 0.3) / energy(wet, 0.25, 0.3);
assert(db(tailB, tailA) >= 3, 'tail reduced by ' + db(tailB, tailA).toFixed(1) + ' dB'); assert(direct > 0.5, 'direct sound kept ' + direct.toFixed(2));
const same = A.dereverb(wet, sr, 0); assert.strictEqual(same[1234], wet[1234], 'amount 0 is a pass-through');

/* F381 / F382: 440 Hz voice in the centre, 880 Hz guitar on the left only */
const n2 = 3 * sr, L = new Float32Array(n2), R = new Float32Array(n2);
for (let i = 0; i < n2; i++) { const v = 0.4 * Math.sin(2 * Math.PI * 440 * i / sr), g = 0.4 * Math.sin(2 * Math.PI * 880 * i / sr + 1); L[i] = v + g; R[i] = v; }
const tone = (x, hz) => { let c = 0, s = 0; for (let i = sr / 2; i < 2.5 * sr; i++) { const a = 2 * Math.PI * hz * i / sr; c += x[i] * Math.cos(a); s += x[i] * Math.sin(a); } return c * c + s * s; };
assert(A.stereoDepth(L, R) > 0.05 && A.stereoDepth(L, L) === 0);
const iso = A.isolateVocals(L, R, 0.7), rem = A.removeVocals(L, R, 0.7);
assert(db(tone(iso[0], 440), tone(iso[0], 880)) > 15, 'isolate keeps voice: ' + db(tone(iso[0], 440), tone(iso[0], 880)).toFixed(1));
assert(Math.abs(db(tone(iso[0], 440), tone(L, 440))) < 3, 'voice level kept');
assert(db(tone(rem[0], 880), tone(rem[0], 440)) > 15, 'remove drops voice: ' + db(tone(rem[0], 880), tone(rem[0], 440)).toFixed(1));
assert(Math.abs(db(tone(rem[0], 880), tone(L, 880))) < 3, 'guitar level kept');

/* WAV */
const w = A.wavBytes([new Float32Array([0, 1, -1, 0.5]), new Float32Array(4)], sr); assert.strictEqual(w.byteLength, 44 + 16); assert.strictEqual(new DataView(w).getInt16(46, true), 0);
assert.strictEqual(new DataView(w).getInt16(48, true), 32767);
console.log('s49 audio ai: ok');
