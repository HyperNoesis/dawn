/* B24: true-peak measurement (4x oversampling, as in ITU-R BS.1770 Annex 2), a look-ahead true-peak limiter, and loudness matching to a platform target.
   Pure, no DOM. Channels are Float32Arrays of equal length. Needs GenesisLoudness.measure for the LUFS reading. */
(function (root) {
  'use strict';
  const UP = 8, SIDE = 8; /* 8x oversampling, 16 taps per phase, Blackman-windowed sinc. BS.1770 uses 4x; 4x can read up to 0.7 dB low on a worst-case signal, 8x about 0.2 dB */
  const sinc = (t) => (Math.abs(t) < 1e-9 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t));
  const win = (t) => (Math.abs(t) >= SIDE ? 0 : 0.42 + 0.5 * Math.cos(Math.PI * t / SIDE) + 0.08 * Math.cos(2 * Math.PI * t / SIDE));
  /* KER[p-1][j+SIDE-1] weights x[i+j] for the point p/UP after sample i, j = -(SIDE-1) .. SIDE */
  const KER = []; for (let p = 1; p < UP; p++) { const k = []; for (let j = -(SIDE - 1); j <= SIDE; j++) { const t = p / UP - j; k.push(sinc(t) * win(t)); } KER.push(k); }
  const db = (v) => (v > 0 ? 20 * Math.log10(v) : -Infinity);
  const lin = (d) => Math.pow(10, d / 20);

  /* Largest absolute value near each sample i: the sample itself and the 3 points after it. */
  function envelope(chs, floor) {
    const n = chs[0].length, env = new Float32Array(n); floor = floor || 0;
    chs.forEach((x) => {
      for (let i = 0; i < n; i++) {
        const ai = Math.abs(x[i]); if (ai > env[i]) env[i] = ai;
        /* where no nearby sample is anywhere near the level that matters, the points between them cannot reach it either */
        if (floor && Math.max(ai, i > 0 ? Math.abs(x[i - 1]) : 0, i + 1 < n ? Math.abs(x[i + 1]) : 0, i + 2 < n ? Math.abs(x[i + 2]) : 0) < floor) continue;
        for (let p = 0; p < UP - 1; p++) {
          const k = KER[p]; let s = 0;
          for (let j = -(SIDE - 1), q = 0; j <= SIDE; j++, q++) { const a = i + j; if (a >= 0 && a < n) s += x[a] * k[q]; }
          const v = Math.abs(s); if (v > env[i]) env[i] = v;
        }
      }
    });
    return env;
  }
  function truePeakDb(chs) { let sp = 0; chs.forEach((x) => { for (let i = 0; i < x.length; i++) { const v = Math.abs(x[i]); if (v > sp) sp = v; } }); const e = envelope(chs, sp * 0.2); let m = 0; for (let i = 0; i < e.length; i++) if (e[i] > m) m = e[i]; return db(m); }

  /* In place. The gain at every sample never exceeds what that sample's true peak needs, and it eases in over `ms` before a peak. */
  function limit(chs, fs, ceilDb, ms) {
    const n = chs[0].length, ceil = lin(ceilDb), N = Math.max(8, Math.round((ms || 5) * fs / 1000)), env = envelope(chs, ceil * 0.25);
    const need = new Float32Array(n); let hit = false;
    for (let i = 0; i < n; i++) { if (env[i] > ceil) { need[i] = ceil / env[i]; hit = true; } else need[i] = 1; }
    if (!hit) return { limited: false, maxReductionDb: 0 };
    /* N quiet samples are put in front so every window is whole. Sliding minimum of need[k .. k+N-1], then a moving average of N of those:
       each averaged value is a minimum that covers sample i, so the gain at i is never above what i needs. */
    const nn = n + N, np = new Float32Array(nn).fill(1); np.set(need, N);
    const m = new Float32Array(nn), dq = new Int32Array(nn); let head = 0, tail = 0;
    for (let k = nn - 1; k >= 0; k--) {
      while (tail > head && np[dq[tail - 1]] >= np[k]) tail--; dq[tail++] = k;
      while (dq[head] > k + N - 1) head++; m[k] = np[dq[head]];
    }
    const pre = new Float64Array(nn + 1); for (let i = 0; i < nn; i++) pre[i + 1] = pre[i] + m[i];
    let minG = 1; const g = new Float32Array(n);
    for (let i = 0; i < n; i++) { const e = i + N, v = (pre[e + 1] - pre[e + 1 - N]) / N; g[i] = v; if (v < minG) minG = v; }
    chs.forEach((x) => { for (let i = 0; i < n; i++) x[i] *= g[i]; });
    return { limited: true, maxReductionDb: -db(minG) };
  }

  const PLATFORMS = [
    { id: 'youtube', name: 'YouTube', lufs: -14, tp: -1 }, { id: 'tiktok', name: 'TikTok', lufs: -14, tp: -1 }, { id: 'reels', name: 'Instagram Reels', lufs: -14, tp: -1 },
    { id: 'spotify', name: 'Spotify and music', lufs: -14, tp: -1 }, { id: 'podcast', name: 'Podcasts', lufs: -16, tp: -1 },
    { id: 'ebu', name: 'Broadcast EBU R128', lufs: -23, tp: -1 }, { id: 'atsc', name: 'Broadcast ATSC A/85', lufs: -24, tp: -2 }
  ];

  /* Brings the mix to `target` LUFS with no true peak above `tp` dBTP. Edits the arrays in place. */
  function matchLoudness(chs, fs, target, tp, o) {
    o = o || {}; const meas = o.measure || (root.GenesisLoudness && root.GenesisLoudness.measure); if (!meas) throw new Error('loudness meter missing');
    const maxUp = o.maxUp == null ? 15 : o.maxUp, before = meas(chs, fs);
    if (!isFinite(before)) return { before, after: before, gainDb: 0, tpDb: truePeakDb(chs), reached: false, reason: 'silent' };
    let gainDb = Math.min(maxUp, target - before), y = null, after = before, red = 0;
    for (let pass = 0; pass < 4; pass++) {
      const g = lin(gainDb); y = chs.map((c) => { const r = new Float32Array(c.length); for (let i = 0; i < c.length; i++) r[i] = c[i] * g; return r; });
      const lim = limit(y, fs, tp - 0.1); red = lim.maxReductionDb; after = meas(y, fs);
      const diff = target - after; if (Math.abs(diff) <= 0.2 || (diff > 0 && gainDb >= maxUp)) break;
      gainDb = Math.min(maxUp, gainDb + diff);
    }
    chs.forEach((c, k) => c.set(y[k]));
    return { before, after, gainDb, tpDb: truePeakDb(chs), reached: Math.abs(after - target) <= 1, maxReductionDb: red, reason: Math.abs(after - target) <= 1 ? '' : (gainDb >= maxUp ? 'too quiet to raise safely' : 'peaks too high for this target') };
  }

  const api = { truePeakDb, limit, matchLoudness, PLATFORMS, envelope };
  root.GenesisTruePeak = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
