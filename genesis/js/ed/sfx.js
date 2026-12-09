/* Genesis Editor Pro: built-in sound effects. Synthesised in the browser (no files, no downloads), rendered to a WAV and imported like any audio clip. */
(function (root) {
  'use strict';
  const SR = 44100;
  /* each effect: [name, seconds, fn(t, dur) -> sample in -1..1] */
  const env = (t, a, d) => Math.min(1, t / a) * Math.exp(-t / d);
  const noise = () => Math.random() * 2 - 1;
  const EFFECTS = [
    ['Whoosh', 0.9, (t, d) => { const k = Math.sin(Math.PI * t / d); return noise() * k * k * 0.55 * (0.4 + 0.6 * Math.sin(2 * Math.PI * (200 + 1800 * t / d) * t * 0.002)); }],
    ['Pop', 0.18, (t) => Math.sin(2 * Math.PI * (520 - 2400 * t) * t) * env(t, 0.002, 0.04) * 0.9],
    ['Ding', 1.2, (t) => (Math.sin(2 * Math.PI * 1318 * t) + 0.4 * Math.sin(2 * Math.PI * 2637 * t) + 0.2 * Math.sin(2 * Math.PI * 3951 * t)) * env(t, 0.003, 0.35) * 0.45],
    ['Click', 0.08, (t) => noise() * env(t, 0.0005, 0.006) * 0.9],
    ['Riser', 2.0, (t, d) => { const k = t / d; return (Math.sin(2 * Math.PI * (120 + 1400 * k * k) * t) * 0.35 + noise() * 0.25 * k) * k; }],
    ['Impact', 1.4, (t) => (Math.sin(2 * Math.PI * (70 - 30 * Math.min(1, t * 2)) * t) * 0.85 + noise() * 0.5 * Math.exp(-t / 0.03)) * env(t, 0.002, 0.3)],
    ['Notification', 0.7, (t) => { const f = t < 0.15 ? 880 : 1175; return Math.sin(2 * Math.PI * f * t) * env(t % 0.15, 0.004, 0.12) * 0.55 * (t < 0.7 ? 1 : 0); }],
    ['Laser', 0.45, (t) => Math.sin(2 * Math.PI * (1800 * Math.exp(-t * 9) + 150) * t) * env(t, 0.002, 0.2) * 0.6],
    ['Applause', 2.2, (t, d) => { let s = 0; for (let i = 0; i < 3; i++) s += (Math.random() < 0.012 ? noise() : 0) * 3; return (noise() * 0.18 + s * 0.2) * Math.min(1, t / 0.2) * Math.min(1, (d - t) / 0.6); }],
    ['Heartbeat', 1.6, (t) => { const b = (u) => Math.sin(2 * Math.PI * 55 * u) * Math.exp(-u / 0.07); return (b(t % 0.8) + 0.7 * b(Math.max(0, (t % 0.8) - 0.22))) * 0.9; }]
  ];
  function wav(samples) {
    const n = samples.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
    return b;
  }
  function make(i) {
    const e = EFFECTS[i]; if (!e) return null; const n = Math.floor(e[1] * SR), s = new Float32Array(n), fade = Math.floor(0.01 * SR);
    for (let k = 0; k < n; k++) { let x = e[2](k / SR, e[1]); if (k > n - fade) x *= (n - k) / fade; s[k] = x; }
    let pk = 0; for (let k = 0; k < n; k++) pk = Math.max(pk, Math.abs(s[k])); if (pk > 0.0001) { const g = 0.9 / pk; for (let k = 0; k < n; k++) s[k] *= g; }
    const blob = new Blob([wav(s)], { type: 'audio/wav' }); return { blob, name: e[0] + ' (effect).wav', dur: e[1], samples: s };
  }
  root.EdSfx = { EFFECTS: EFFECTS.map((e) => ({ name: e[0], dur: e[1] })), make, wav, SR };
  if (typeof module !== 'undefined') module.exports = root.EdSfx;
})(typeof window !== 'undefined' ? window : globalThis);
