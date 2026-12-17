const assert = require('assert'), T = require('../../js/audio/truepeak.js'), L = require('../../js/audio/loudness.js');
const fs = 48000;
/* speech-like: bursts of band-limited noise with a spiky component, deterministic */
function sig(seconds, level, seedv) {
  let s = seedv || 1; const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 - 0.5; };
  const n = Math.round(seconds * fs), a = new Float32Array(n), b = new Float32Array(n);
  /* noise limited to 14 kHz with a 129-tap windowed sinc, as real programme material is after a codec */
  const FT = 129, fc = 14000 / fs, h = []; for (let k = 0; k < FT; k++) { const m = k - (FT - 1) / 2; h.push((m === 0 ? 2 * fc : Math.sin(2 * Math.PI * fc * m) / (Math.PI * m)) * (0.42 - 0.5 * Math.cos(2 * Math.PI * k / (FT - 1)) + 0.08 * Math.cos(4 * Math.PI * k / (FT - 1)))); }
  const raw = new Float32Array(n + FT); for (let i = 0; i < raw.length; i++) raw[i] = r() * 2;
  const nz = new Float32Array(n); for (let i = 0; i < n; i++) { let acc = 0; for (let k = 0; k < FT; k++) acc += raw[i + k] * h[k]; nz[i] = acc; }
  for (let i = 0; i < n; i++) {
    const t = i / fs, env = Math.max(0, Math.sin(2 * Math.PI * 2.3 * t)) ** 0.5 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.37 * t));
    const lp = nz[i], ph = i % 9973, click = ph < 96 ? 2.5 * (0.5 - 0.5 * Math.cos(2 * Math.PI * ph / 96)) * Math.sin(2 * Math.PI * 6000 * ph / fs) : 0; /* a peaky burst, band-limited like real audio */
    a[i] = (lp * 2 * env + click * env) * level; b[i] = (lp * 1.6 * env + 0.3 * Math.sin(2 * Math.PI * 220 * t) * env + click * env * 0.7) * level;
  }
  return [a, b];
}
/* independent reference: 16x brute-force windowed sinc, 64 taps each side, around every sample above 0.5 of the peak */
function refTruePeakDb(chs) {
  let pk = 0; chs.forEach((x) => x.forEach((v) => { if (Math.abs(v) > pk) pk = Math.abs(v); }));
  const W = 64, U = 16; let best = pk;
  chs.forEach((x) => { for (let i = W; i < x.length - W; i++) { if (Math.abs(x[i]) < pk * 0.5 && Math.abs(x[i + 1]) < pk * 0.5) continue;
    for (let p = 1; p < U; p++) { let s = 0; const f = p / U; for (let j = -W + 1; j <= W; j++) { const t = f - j, w = 0.5 + 0.5 * Math.cos(Math.PI * t / W); s += x[i + j] * (Math.abs(t) < 1e-9 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t)) * w; } if (Math.abs(s) > best) best = Math.abs(s); } } });
  return 20 * Math.log10(best);
}
/* a pure inter-sample peak: two equal samples at 0.9 around a zero crossing of a fs/4 tone sit below the real peak */
const tone = new Float32Array(4800); for (let i = 0; i < tone.length; i++) tone[i] = Math.sin(2 * Math.PI * (fs / 4) * i / fs + Math.PI / 4) * 0.99;
const sampleDb = 20 * Math.log10(Math.max(...tone.map(Math.abs))), tpDb = T.truePeakDb([tone]);
assert(tpDb > sampleDb + 2.5, 'true peak of a fs/4 tone at 45 degrees is about 3 dB above its samples: ' + sampleDb + ' vs ' + tpDb);
const targets = [['youtube', -14, -1], ['podcast', -16, -1], ['ebu', -23, -1], ['atsc', -24, -2]];
for (const [name, lufs, tp] of targets) for (const [secs, lvl] of [[20, 0.35], [20, 0.12], [12, 1.2]]) {
  const x = sig(secs, lvl, secs * 7 + Math.round(lvl * 100)), r = T.matchLoudness(x, fs, lufs, tp), got = L.measure(x, fs), ref = refTruePeakDb(x);
  assert(Math.abs(got - lufs) <= 1, name + ' level ' + lvl + ': ' + got.toFixed(2) + ' LUFS vs target ' + lufs + ' (' + r.reason + ')');
  console.log('  own', r.tpDb.toFixed(3), 'ref', ref.toFixed(3)); assert(ref <= tp + 0.1, name + ' level ' + lvl + ': reference true peak ' + ref.toFixed(2) + ' dBTP over ' + tp);
  console.log(name, 'level', lvl, '->', got.toFixed(2), 'LUFS,', ref.toFixed(2), 'dBTP (own meter', r.tpDb.toFixed(2) + '), reduction up to', r.maxReductionDb.toFixed(1), 'dB');
}
/* too quiet to reach the target within the safe boost: says so, and does not boost past it */
const quiet = sig(15, 0.02, 5), rq = T.matchLoudness(quiet, fs, -14, -1);
assert(!rq.reached && /quiet/.test(rq.reason) && rq.gainDb <= 15.001, 'quiet mix is reported, not forced');
const q = [new Float32Array(fs * 3), new Float32Array(fs * 3)]; assert.strictEqual(T.matchLoudness(q, fs, -14, -1).reason, 'silent');
console.log('s42 loudness ok');
