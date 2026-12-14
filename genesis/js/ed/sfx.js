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
  /* ---------- the generated library: tones, motion, percussion, interface, game and ambience families ---------- */
  const TAU = 2 * Math.PI, sin = (f, t) => Math.sin(TAU * f * t), sq = (f, t) => (sin(f, t) >= 0 ? 0.5 : -0.5);
  const sweep = (f0, f1, t, d) => Math.sin(TAU * (f0 * t + (f1 - f0) * t * t / (2 * d)));
  const notes = (list, step, voice, decay) => (t) => { let s = 0; for (let i = 0; i < list.length; i++) { const u = t - i * step; if (u >= 0) s += voice(list[i], u) * Math.min(1, u / 0.004) * Math.exp(-u / decay); } return s * 0.5; };
  const bell = (f, u) => sin(f, u) + 0.35 * sin(f * 2.76, u) + 0.15 * sin(f * 5.4, u);
  const soft = (f, u) => sin(f, u) + 0.2 * sin(f * 2, u);
  const chip = (f, u) => sq(f, u);
  const C = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 987.77, 1046.5];
  const at = (...i) => i.map((k) => C[k]);
  const CHIMES = [['Success', at(0, 2, 4, 7), 0.09, soft, 0.3], ['Level up', at(0, 2, 4, 2, 4, 7), 0.07, chip, 0.12], ['Coin', [987.77, 1318.5], 0.07, chip, 0.18], ['Error', [220, 207.65], 0.14, chip, 0.2], ['Message', at(4, 7), 0.11, bell, 0.25], ['Doorbell', [659.25, 523.25], 0.4, bell, 0.6], ['Magic', at(0, 1, 2, 3, 4, 5, 6, 7), 0.05, bell, 0.35], ['Game over', at(4, 3, 2, 0), 0.2, chip, 0.25], ['Unlock', at(2, 5, 7), 0.06, soft, 0.2], ['Reveal', at(0, 4, 7), 0.02, bell, 0.9], ['Countdown', [880, 880, 880, 1760], 0.5, soft, 0.15], ['Sparkle', [2093, 2637, 3136, 2794, 3520], 0.06, bell, 0.2], ['Bonus', at(0, 4, 2, 5, 4, 7), 0.08, soft, 0.2], ['Alarm', [988, 784, 988, 784, 988, 784], 0.18, chip, 0.3], ['Ringtone', at(4, 6, 7, 6, 4, 6, 7), 0.12, soft, 0.2], ['Wrong answer', [196, 155.56], 0.18, chip, 0.3], ['Correct answer', at(2, 7), 0.12, soft, 0.35], ['Power up', at(0, 1, 2, 3, 4, 5, 7), 0.045, chip, 0.1], ['Power down', at(7, 5, 4, 3, 2, 1, 0), 0.06, chip, 0.12], ['Harp', at(0, 2, 4, 7, 4, 2), 0.09, soft, 0.6]];
  CHIMES.forEach(([n, f, step, voice, decay]) => EFFECTS.push([n, Math.min(3, f.length * step + decay * 3), notes(f, step, voice, decay)]));
  const swell = (t, d) => Math.pow(Math.sin(Math.PI * t / d), 2);
  [['Fast swish', 0.3, 0.9], ['Slow swoosh', 1.6, 0.25], ['Air pass', 1.1, 0.12], ['Sword swing', 0.35, 0.65], ['Page turn', 0.45, 0.4]].forEach(([n, d, c]) => { let y = 0; EFFECTS.push([n, d, (t) => { if (t === 0) y = 0; y += c * (noise() - y); return y * swell(t, d); }]); });
  [['Rise short', 0.8, 200, 1600], ['Rise long', 3, 80, 1800], ['Fall short', 0.6, 1600, 150], ['Fall long', 2.4, 1800, 60], ['Slide whistle up', 0.7, 500, 1700], ['Slide whistle down', 0.7, 1700, 400], ['Zap', 0.25, 3000, 100], ['Siren sweep', 1.8, 600, 1200], ['Boing', 0.5, 140, 420], ['Bubble', 0.16, 300, 1100], ['Drip', 0.12, 1400, 600], ['Sci fi scan', 1.2, 300, 2400]].forEach(([n, d, a, b]) => EFFECTS.push([n, d, (t) => sweep(a, b, t, d) * Math.min(1, t / 0.01) * Math.min(1, (d - t) / (d * 0.35))]));
  [['Kick', 0.45, 150, 45, 0.12, 0.1], ['Deep boom', 2.2, 80, 28, 0.6, 0.15], ['Snare', 0.3, 220, 180, 0.07, 0.8], ['Tom', 0.5, 200, 110, 0.14, 0.1], ['Wood knock', 0.12, 620, 500, 0.02, 0.15], ['Metal hit', 1.1, 830, 820, 0.25, 0.25], ['Punch hit', 0.22, 130, 60, 0.05, 0.6], ['Slam', 0.9, 95, 40, 0.18, 0.9], ['Hi hat', 0.09, 8000, 8000, 0.02, 1], ['Clap', 0.2, 1100, 900, 0.035, 0.95]].forEach(([n, d, a, b, decay, grit]) => EFFECTS.push([n, d, (t) => (sweep(a, b, t, d) * (1 - grit) + noise() * grit) * env(t, 0.001, decay)]));
  [['Tap', 0.05, 1800], ['Soft tap', 0.07, 900], ['Toggle on', 0.1, 1300], ['Toggle off', 0.1, 700], ['Key press', 0.06, 2600], ['Select', 0.09, 1000], ['Back', 0.12, 520], ['Camera shutter', 0.16, 3200]].forEach(([n, d, f]) => EFFECTS.push([n, d, (t) => (soft(f, t) * 0.6 + noise() * 0.25) * env(t, 0.0008, d / 5) + (n === 'Camera shutter' && t > 0.08 ? noise() * env(t - 0.08, 0.001, 0.015) : 0)]));
  [['Rain', 6, 0.55, 0.004], ['Wind', 6, 0.02, 0], ['Ocean waves', 8, 0.08, 0], ['Fire crackle', 6, 0.04, 0.0015], ['Vinyl crackle', 6, 0.006, 0.001], ['Room tone', 6, 0.012, 0], ['Static', 3, 1, 0], ['Deep drone', 6, 0.003, 0]].forEach(([n, d, c, pops]) => {
    let y = 0; EFFECTS.push([n, d, (t) => { if (t === 0) y = 0; y += c * (noise() - y); const tide = n === 'Ocean waves' ? 0.35 + 0.65 * Math.pow(Math.sin(Math.PI * t / 4), 2) : n === 'Wind' ? 0.6 + 0.4 * Math.sin(TAU * 0.23 * t) : 1; return (y * tide * 3 + (pops && Math.random() < pops ? noise() * 0.8 : 0) + (n === 'Deep drone' ? sin(55, t) * 0.3 + sin(82.5, t) * 0.2 : 0)) * Math.min(1, t / 0.3, (d - t) / 0.3); }]);
  });
  const names = EFFECTS.map((e) => ({ name: e[0], dur: e[1] }));
  root.EdSfx = { EFFECTS: names, make, wav, SR };
  if (typeof module !== 'undefined') module.exports = root.EdSfx;
})(typeof window !== 'undefined' ? window : globalThis);
