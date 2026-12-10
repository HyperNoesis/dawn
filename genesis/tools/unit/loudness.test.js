const assert = require('assert'), path = require('path');
const { measure } = require(path.join(__dirname, '..', '..', 'js', 'audio', 'loudness.js'));
const sine = (amp, fs, sec, f) => { const a = new Float32Array(fs * sec); for (let i = 0; i < a.length; i++) a[i] = amp * Math.sin(2 * Math.PI * f * i / fs); return a; };
for (const fs of [48000, 44100]) {
  const full = measure([sine(1, fs, 6, 997)], fs);                 // mono full-scale sine: mean square 0.5 = -3.01 LUFS (K-weighting is ~0 dB at 997 Hz)
  assert.ok(Math.abs(full - (-3.01)) < 0.1, 'full scale ' + full);
  const a23 = 0.5 * 0 + Math.pow(10, -23 / 20);                 // EBU Tech 3341 case: stereo 997 Hz at -23 dBFS reads -23.0 LUFS
  assert.ok(Math.abs(measure([sine(a23, fs, 6, 997), sine(a23, fs, 6, 997)], fs) - (-23)) < 0.1, 'EBU -23');
  const m20 = measure([sine(0.1, fs, 6, 997)], fs);                // -20 dB lower
  assert.ok(Math.abs((full - m20) - 20) < 0.05, 'gain relationship ' + (full - m20));
  const stereo = measure([sine(0.1, fs, 6, 997), sine(0.1, fs, 6, 997)], fs);
  assert.ok(Math.abs((stereo - m20) - 3.01) < 0.1, 'two channels add 3 dB');
}
assert.strictEqual(measure([new Float32Array(48000 * 2)], 48000), -Infinity, 'silence');
assert.strictEqual(measure([sine(1, 48000, 0.2, 997)], 48000), -Infinity, 'shorter than one block');
// gating: loud tone + long near-silence must not drag the result down
const fs = 48000, a = new Float32Array(fs * 12); a.set(sine(0.1, fs, 4, 997)); for (let i = fs * 4; i < a.length; i++) a[i] = 1e-5 * Math.sin(i);
assert.ok(Math.abs(measure([a], fs) - measure([sine(0.1, fs, 4, 997)], fs)) < 0.3, 'gate ignores silence');
console.log('loudness: ok');
