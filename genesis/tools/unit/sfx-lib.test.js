/* Sound library: every sound renders, is finite, audible, a sensible length, and unique; same id renders identically. */
const X = require('../../js/ed/sfx-lib.js');
const assert = require('assert');
const all = X.all();
assert(all.length >= 200, 'at least 200 sounds, got ' + all.length);
assert(X.cats().length >= 13, 'at least 13 categories');
const ids = new Set(), sums = new Set(); let bad = [];
const t0 = Date.now();
for (const s of all) {
  assert(!ids.has(s.id), 'duplicate id ' + s.id); ids.add(s.id);
  const r = X.render(s.id); let pk = 0, rms = 0, fin = true;
  for (let i = 0; i < r.samples.length; i++) { const v = r.samples[i]; if (!isFinite(v)) fin = false; pk = Math.max(pk, Math.abs(v)); rms += v * v; }
  rms = Math.sqrt(rms / r.samples.length);
  if (!fin || pk < 0.5 || pk > 0.95 || r.dur < 0.05 || r.dur > 12 || rms < 0.005) bad.push(s.id + ' fin=' + fin + ' pk=' + pk.toFixed(2) + ' rms=' + rms.toFixed(3) + ' dur=' + r.dur.toFixed(2));
  let h = 0; for (let i = 0; i < r.samples.length; i += 97) h = (h * 31 + Math.round(r.samples[i] * 1000)) | 0; sums.add(h + ':' + r.samples.length);
  if (Math.abs(r.dur - s.dur) > 0.35) bad.push('dur estimate off ' + s.id + ' ' + s.dur + ' vs ' + r.dur.toFixed(2));
}
const a = X.render(all[7].id).samples.slice(0, 500); X.render(all[8].id); const b = X.render(all[7].id).samples.slice(0, 500);
assert.deepStrictEqual(Array.from(a), Array.from(b), 'deterministic');
const w = Buffer.from(X.wav(X.render(all[0].id).samples)); assert(w.slice(0, 4).toString() === 'RIFF' && w.slice(8, 12).toString() === 'WAVE');
console.log(all.length + ' sounds, ' + X.cats().length + ' categories, ' + sums.size + ' distinct, ' + (Date.now() - t0) + ' ms');
if (bad.length) { console.log('PROBLEMS:\n' + bad.join('\n')); process.exit(1); }
console.log('sfx-lib OK');
