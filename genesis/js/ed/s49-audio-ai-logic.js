/* Step 3.11 logic (pure, Node-tested): mood and length music filter (F353), auto montage to music (F359), fit music to video length (F360),
   echo and room-reverb reduction (F372), vocal isolation (F381), vocal removal (F382).
   F372, F381 and F382 are classic signal processing (spectral subtraction, stereo centre extraction), not neural models:
   they work best on clear recordings and on stereo music with a centred voice. The UI says so. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- F353: mood and length ---------- */
  const MOODS = [
    { id: 'happy', label: 'Happy', query: 'upbeat happy' }, { id: 'calm', label: 'Calm', query: 'calm ambient chill' },
    { id: 'sad', label: 'Sad', query: 'sad melancholy piano' }, { id: 'epic', label: 'Epic', query: 'epic cinematic orchestral' },
    { id: 'energy', label: 'Energetic', query: 'energetic dance electronic' }, { id: 'dark', label: 'Dark', query: 'dark tense' },
    { id: 'romantic', label: 'Romantic', query: 'romantic soft' }, { id: 'funky', label: 'Funky', query: 'funk groove' }];
  const LENGTHS = [{ id: 'any', label: 'Any length' }, { id: 'short', label: 'Under 1 min', max: 60 }, { id: 'mid', label: '1 to 3 min', min: 60, max: 180 },
    { id: 'long', label: 'Over 3 min', min: 180 }, { id: 'fit', label: 'Fits my video' }];
  /* tracks with an unknown length (0) are kept, since ccMixter does not always report it */
  function filterByLength(tracks, lengthId, videoDur) {
    const L = LENGTHS.find((x) => x.id === lengthId); if (!L || L.id === 'any') return tracks;
    return tracks.filter((t) => {
      const d = +t.duration || 0; if (!d) return true;
      if (L.id === 'fit') return !(videoDur > 0) || d >= videoDur - 1;
      return (L.min == null || d >= L.min) && (L.max == null || d < L.max);
    });
  }

  /* ---------- F360: fit music to video length ---------- */
  /* avail: playable seconds of the music from its start point. Returns pieces [{in, dur}] covering target seconds.
     Longer music is trimmed; shorter music repeats from its start point. The caller adds a fade out to the last piece. */
  function fitPlan(avail, inT, target) {
    avail = +avail; target = +target; inT = +inT || 0;
    if (!(avail > 0.2) || !(target > 0.2)) return [];
    const out = []; let left = target;
    while (left > 0.05 && out.length < 60) { const d = Math.min(avail, left); out.push({ in: inT, dur: d }); left -= d; }
    return out;
  }
  /* end of the picture: the latest end among clips that are not audio */
  function videoEnd(p) {
    let e = 0; (p.tracks || []).forEach((tr) => (tr.clips || []).forEach((c) => { if (c.type !== 'audio') e = Math.max(e, c.start + c.dur); })); return e;
  }

  /* ---------- F359: auto montage ---------- */
  /* beats: timeline seconds. Segments run beat to beat, at least minSeg long. sources: [{key, type, srcDur}] used in rotation.
     Returns [{key, start, dur, in, speed}]. A source shorter than its segment plays slower (not below 0.25x) rather than leaving a gap. */
  function planMontage(beats, lo, hi, sources, minSeg) {
    if (!sources || !sources.length || !(hi > lo + 0.3)) return [];
    minSeg = minSeg || 0.8; const edges = [lo]; let last = lo;
    (beats || []).slice().sort((a, b) => a - b).forEach((t) => { if (t > lo + 0.05 && t < hi - 0.05 && t - last >= minSeg) { edges.push(t); last = t; } });
    if (hi - last < minSeg * 0.6 && edges.length > 1) edges.pop();
    edges.push(hi);
    const used = {}, out = [];
    for (let i = 0; i < edges.length - 1; i++) {
      const s = sources[i % sources.length], dur = edges[i + 1] - edges[i], sd = +s.srcDur || 0;
      let inT = 0, speed = 1;
      if (s.type === 'video' && sd > 0) {
        if (sd < dur) speed = clamp(sd / dur, 0.25, 1);
        const need = dur * speed, from = used[s.key] || 0; inT = from + need <= sd + 1e-6 ? from : 0; used[s.key] = inT + need;
      }
      out.push({ key: s.key, start: edges[i], dur, in: inT, speed });
    }
    return out;
  }

  /* ---------- FFT and STFT ---------- */
  function fft(re, im, inv) {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len <<= 1) {
      const a = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < len / 2; k++) {
          const u = i + k, v = u + len / 2, xr = re[v] * cr - im[v] * ci, xi = re[v] * ci + im[v] * cr;
          re[v] = re[u] - xr; im[v] = im[u] - xi; re[u] += xr; im[u] += xi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
    if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
  const N = 2048, H = 512, WIN = (() => { const w = new Float32Array(N); for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N); return w; })();
  function stft(x) {
    const frames = Math.max(1, Math.ceil((x.length + N) / H)), re = [], im = [];
    for (let f = 0; f < frames; f++) {
      const r = new Float64Array(N), m = new Float64Array(N), o = f * H - N + H; // first frame ends at one hop, so the start is covered
      for (let i = 0; i < N; i++) { const p = o + i; if (p >= 0 && p < x.length) r[i] = x[p] * WIN[i]; }
      fft(r, m, false); re.push(r); im.push(m);
    }
    return { re, im, len: x.length };
  }
  function istft(S) {
    const out = new Float32Array(S.len), norm = new Float32Array(S.len);
    for (let f = 0; f < S.re.length; f++) {
      const r = Float64Array.from(S.re[f]), m = Float64Array.from(S.im[f]); fft(r, m, true); const o = f * H - N + H;
      for (let i = 0; i < N; i++) { const p = o + i; if (p >= 0 && p < S.len) { out[p] += r[i] * WIN[i]; norm[p] += WIN[i] * WIN[i]; } }
    }
    for (let i = 0; i < S.len; i++) if (norm[i] > 1e-6) out[i] /= norm[i];
    return out;
  }

  /* ---------- F372: echo and room-reverb reduction (late-reverb spectral subtraction) ----------
     The late reverb in each frame is estimated as the decayed power of an earlier frame (about 60 ms back) using the room's RT60,
     then subtracted. amount 0 to 1. Returns a new Float32Array. */
  function dereverb(x, sr, amount, rt60) {
    amount = clamp(+amount || 0, 0, 1); if (!amount) return Float32Array.from(x);
    rt60 = rt60 || 0.5; const S = stft(x), D = Math.max(2, Math.round(0.06 * sr / H)), a = Math.exp(-2 * (3 * Math.LN10 / rt60) * (D * H / sr));
    const P = S.re.map((r, f) => { const m = S.im[f], p = new Float64Array(N / 2 + 1); for (let k = 0; k <= N / 2; k++) p[k] = r[k] * r[k] + m[k] * m[k]; return p; });
    const floor = 0.12, g = S.re.map(() => new Float64Array(N / 2 + 1));
    for (let f = 0; f < P.length; f++) for (let k = 0; k <= N / 2; k++) {
      const late = f >= D ? a * P[f - D][k] * 1.6 : 0, pw = P[f][k];
      g[f][k] = pw > 1e-14 ? Math.sqrt(Math.max(floor * floor, 1 - amount * late / pw)) : 1;
    }
    /* smooth the gain across frequency, which keeps the bubbly "musical noise" down */
    for (let f = 0; f < g.length; f++) { const s = Float64Array.from(g[f]); for (let k = 1; k < N / 2; k++) g[f][k] = (s[k - 1] + 2 * s[k] + s[k + 1]) / 4; }
    for (let f = 0; f < S.re.length; f++) for (let k = 0; k <= N / 2; k++) {
      const v = g[f][k]; S.re[f][k] *= v; S.im[f][k] *= v; if (k && k < N / 2) { S.re[f][N - k] *= v; S.im[f][N - k] *= v; }
    }
    return istft(S);
  }

  /* ---------- F381 / F382: centre-channel vocal isolation and removal ----------
     Bin by bin, how close left and right are in level and phase decides how "centred" the sound is. Lead vocals usually sit in the centre. */
  function stereoDepth(L, R) {
    let m = 0, s = 0; const n = Math.min(L.length, R.length);
    for (let i = 0; i < n; i++) { const a = (L[i] + R[i]) / 2, b = (L[i] - R[i]) / 2; m += a * a; s += b * b; }
    return m > 0 ? s / m : 0;
  }
  function centre(L, R, mode, strength) {
    const p = 1 + 2 * clamp(strength == null ? 0.6 : strength, 0, 1), A = stft(L), B = stft(R);
    for (let f = 0; f < A.re.length; f++) for (let k = 0; k <= N / 2; k++) {
      const lr = A.re[f][k], li = A.im[f][k], rr = B.re[f][k], ri = B.im[f][k], pl = lr * lr + li * li, pr = rr * rr + ri * ri;
      const c = pl + pr > 1e-14 ? clamp(2 * (lr * rr + li * ri) / (pl + pr), 0, 1) : 1, m = Math.pow(c, p), v = mode === 'isolate' ? m : 1 - m;
      [A, B].forEach((S) => { S.re[f][k] *= v; S.im[f][k] *= v; if (k && k < N / 2) { S.re[f][N - k] *= v; S.im[f][N - k] *= v; } });
    }
    return [istft(A), istft(B)];
  }
  const isolateVocals = (L, R, strength) => centre(L, R, 'isolate', strength), removeVocals = (L, R, strength) => centre(L, R, 'remove', strength);

  /* ---------- WAV writer (16-bit PCM) ---------- */
  function wavBytes(channels, sr) {
    const ch = channels.length, n = channels[0].length, v = new DataView(new ArrayBuffer(44 + n * ch * 2));
    const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, n * ch * 2, true);
    let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++, o += 2) v.setInt16(o, Math.round(clamp(channels[c][i], -1, 1) * 32767), true);
    return v.buffer;
  }

  const api = { MOODS, LENGTHS, filterByLength, fitPlan, videoEnd, planMontage, fft, stft, istft, dereverb, stereoDepth, isolateVocals, removeVocals, wavBytes };
  root.EdAudioAiLogic = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
