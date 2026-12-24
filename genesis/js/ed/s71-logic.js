/* F555/F556 pure logic: loudness of a voice track, per video frame, as how far the mouth opens (0..1). Tests: tools/unit/s71.test.js. */
(function (root) {
  'use strict';
  function mouthTrack(pcm, rate, fps, from, dur) {
    const n = Math.max(1, Math.round(dur * fps)), rms = [];
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, Math.floor((from + i / fps) * rate)), b = Math.min(pcm.length, Math.floor((from + (i + 1) / fps) * rate)); let s = 0;
      for (let k = a; k < b; k++) s += pcm[k] * pcm[k];
      rms.push(b > a ? Math.sqrt(s / (b - a)) : 0);
    }
    const peak = rms.slice().sort((x, y) => x - y)[Math.floor(n * 0.95)] || 0; let last = 0;
    return rms.map((v) => { const t = peak > 0.005 ? Math.min(1, Math.max(0, v / peak - 0.12) / 0.88) : 0; last += (t - last) * (t > last ? 0.7 : 0.45); return last < 0.01 ? 0 : last; });
  }
  const api = { mouthTrack };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.EdTalkLogic = api;
})(typeof window !== 'undefined' ? window : globalThis);
