/* Original instrumental beats, synthesised on the device: no licence, no credit, works offline. Same style and length always give the same audio. */
(function (root) {
  'use strict';
  const SR = 32000;
  /* name, bpm, root MIDI note, chord roots (semitones), minor?, kick steps, snare steps, hat every n steps, swing */
  const STYLES = {
    afro: ['Afro bounce', 104, 45, [0, 5, 7, 5], true, [0, 3, 8, 11], [4, 10, 12], 2, 0.12], amapiano: ['Log drum', 112, 41, [0, 0, 5, 3], true, [0, 4, 8, 12], [12], 1, 0.1],
    trap: ['Trap', 140, 38, [0, 0, 8, 7], true, [0, 7, 10], [8], 1, 0], lofi: ['Lo-fi', 78, 48, [0, 9, 5, 7], false, [0, 7, 10], [4, 12], 2, 0.2],
    pop: ['Bright pop', 118, 48, [0, 7, 9, 5], false, [0, 8, 10], [4, 12], 2, 0], house: ['House', 124, 43, [0, 3, 8, 7], true, [0, 4, 8, 12], [4, 12], 2, 0],
    calm: ['Calm', 70, 50, [0, 5, 9, 7], false, [], [], 0, 0], drive: ['Drive', 132, 40, [0, 8, 3, 10], true, [0, 6, 8], [4, 12], 1, 0]
  };
  const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
  function generate(id, seconds) {
    const s = STYLES[id] || STYLES.pop, [, bpm, base, prog, minor, kick, snare, hat, swing] = s, step = 60 / bpm / 4, n = Math.round(SR * (seconds || 30)), out = new Float32Array(n);
    let seed = 7; const noise = () => ((seed = (seed * 16807) % 2147483647) / 1073741823.5) - 1;
    const add = (t, len, fn) => { const a = Math.round(t * SR), b = Math.min(n, a + Math.round(len * SR)); for (let i = a; i < b; i++) out[i] += fn((i - a) / SR, len); };
    const tone = (t, len, f, g, decay) => add(t, len, (x, l) => Math.sin(6.2832 * f * x) * g * Math.min(1, x * 200, (l - x) * 60) * Math.exp(-x * decay));
    for (let bar = 0; bar * step * 16 < n / SR; bar++) {
      const t0 = bar * step * 16, r = base + prog[bar % prog.length];
      [0, minor ? 3 : 4, 7].forEach((iv) => { tone(t0, step * 16, hz(r + 12 + iv), 0.07, 0.25); tone(t0, step * 16, hz(r + 24 + iv) * 1.003, 0.025, 0.4); });
      for (let i = 0; i < 16; i++) {
        const t = t0 + i * step + (i % 2 ? step * swing : 0);
        if (kick.includes(i)) add(t, 0.22, (x) => Math.sin(6.2832 * (48 * x + 2.6 * (1 - Math.exp(-x * 34)))) * 0.75 * Math.exp(-x * 17));
        if (snare.includes(i)) add(t, 0.16, (x) => (noise() * 0.28 + Math.sin(6.2832 * 190 * x) * 0.18) * Math.exp(-x * 26));
        if (hat && i % hat === 0) { let last = 0; add(t, 0.05, (x) => { const w = noise(), y = w - last; last = w; return y * (i % 4 ? 0.05 : 0.09) * Math.exp(-x * 90); }); }
        if (kick.length && (i === 0 || i === 6 || i === 10 || (id === 'amapiano' && i % 4 === 3))) tone(t, step * 3, hz(r - 12 + (i === 10 ? 7 : 0)), 0.3, 3);
        if (!kick.length && i % 4 === 0) tone(t, step * 6, hz(r + 24 + [0, 7, minor ? 3 : 4, 12][i / 4]), 0.08, 2.2);
      }
    }
    const fade = SR; for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i]) * Math.min(1, (n - i) / fade);
    return out;
  }
  function wav(pcm) {
    const b = new ArrayBuffer(44 + pcm.length * 2), d = new DataView(b), w = (o, t) => { for (let i = 0; i < t.length; i++) d.setUint8(o + i, t.charCodeAt(i)); };
    w(0, 'RIFF'); d.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, SR, true); d.setUint32(28, SR * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, pcm.length * 2, true);
    for (let i = 0; i < pcm.length; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
    return b;
  }
  const api = { SR, STYLES, generate, wav };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.EdBeats = api;
  const U = root.EdUI; if (!U || !U.PANELS) return;
  const { h, S, M } = U;
  let busy = false;
  U.PANELS.beats = {
    title: () => 'Beats',
    build(body) {
      body.append(h('small', { class: 'mut' }, 'Instrumentals made on your phone. Free to use, no credit needed. Added at the start of your video.'),
        h('div', { class: 'chips' }, ...Object.keys(STYLES).map((id) => h('button', { class: 'chip', 'data-beat': id, onclick: async () => {
          if (busy) return; busy = true; U.toast('Making the beat…');
          try { await new Promise((r) => setTimeout(r, 30)); const len = Math.min(180, Math.max(15, M.duration(S.p) || 30)); await U.importBlobs([{ blob: new Blob([wav(generate(id, len))], { type: 'audio/wav' }), name: STYLES[id][0] + ' beat.wav' }], { at: 0 }); }
          finally { busy = false; }
        } }, STYLES[id][0]))));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
