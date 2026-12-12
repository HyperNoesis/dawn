// @ts-check
/* Frame-exact seeking: seek to the previous keyframe, decode forward to the target. Pure over a decoder interface:
 *   decoder.decodeRange(fromSample, toSample, onFrame(sampleIndex, frame)) -> Promise   (flushes/reconfigures on its own)
 * `index` = { frames: N, keyframes: sorted sample indices that are sync samples }. Frame numbers are presentation order. */

export function planSeek(index, target) {
  const k = index.keyframes; let lo = 0, hi = k.length - 1, from = 0;
  if (target < 0 || target >= index.frames) throw new RangeError('frame out of range');
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (k[mid] <= target) { from = k[mid]; lo = mid + 1; } else hi = mid - 1; }
  return { from, count: target - from + 1 };
}

export function createFrameServer({ decoder, index, cache, bytesPerFrame = 1, lookahead = 8, maxForwardGap = 24 }) {
  let pos = -1, decodedFrames = 0, seeks = 0; /* pos = last frame delivered by the decoder */
  async function frameAt(n) {
    const hit = cache.get(n); if (hit) return hit;
    let from;
    if (pos >= 0 && n > pos && n - pos <= maxForwardGap && planSeek(index, n).from <= pos + 1) from = pos + 1; // keep decoding forward, no seek
    else { from = planSeek(index, n).from; seeks++; }
    const to = Math.min(index.frames - 1, n + lookahead);
    await decoder.decodeRange(from, to, (i, frame) => { decodedFrames++; pos = i; cache.put(i, frame, bytesPerFrame, n); });
    const f = cache.get(n); if (!f) throw new Error('decoder did not produce frame ' + n);
    return f;
  }
  return { frameAt, stats: () => ({ decodedFrames, seeks, position: pos }), reset() { pos = -1; } };
}
