/* Step 2.16 F532: smooth a sampled subject path and write editable transform keyframes. */
(function (root) {
  'use strict';
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function cleanSamples(samples) {
    return (Array.isArray(samples) ? samples : []).filter((p) => p && Number.isFinite(+p.t) && Number.isFinite(+p.x) && Number.isFinite(+p.y))
      .map((p) => ({ t: Math.max(0, +p.t), x: clamp(+p.x, 0, 1), y: clamp(+p.y, 0, 1) }))
      .sort((a, b) => a.t - b.t);
  }
  function smoothPoints(samples, strength) {
    const rows = cleanSamples(samples), amount = clamp(Number(strength) || 0, 0, 1);
    if (rows.length < 3 || amount === 0) return rows;
    const radius = Math.max(1, Math.round(amount * 4));
    return rows.map((p, i) => {
      let sx = 0, sy = 0, sw = 0;
      for (let j = Math.max(0, i - radius); j <= Math.min(rows.length - 1, i + radius); j++) {
        const weight = radius + 1 - Math.abs(i - j); sx += rows[j].x * weight; sy += rows[j].y * weight; sw += weight;
      }
      return { t: p.t, x: sx / sw, y: sy / sw };
    });
  }
  function subjectOffset(x, y, sourceRatio, canvasRatio) {
    const r = (Number(sourceRatio) > 0 && Number(canvasRatio) > 0) ? Number(sourceRatio) / Number(canvasRatio) : 1;
    const ow = Math.max(1, r), oh = Math.max(1, 1 / r);
    return { x: clamp((0.5 - x) * ow, -(ow - 1) / 2, (ow - 1) / 2), y: clamp((0.5 - y) * oh, -(oh - 1) / 2, (oh - 1) / 2) };
  }
  function reframeOffsets(samples, sourceRatio, canvasRatio, strength) {
    return smoothPoints(samples, strength).map((p) => {
      const o = subjectOffset(p.x, p.y, sourceRatio, canvasRatio);
      return { t: p.t, x: o.x, y: o.y, subjectX: p.x, subjectY: p.y };
    });
  }
  function applyKeyframes(clip, samples, sourceRatio, canvasRatio, strength) {
    if (!clip || !clip.tf) throw new TypeError('A video clip is required');
    const points = reframeOffsets(samples, sourceRatio, canvasRatio, strength);
    if (points.length < 2) return [];
    clip.fit = 'fill'; clip.motion = undefined; delete clip.motion;
    clip.tf.x = points[0].x; clip.tf.y = points[0].y; clip.tf.s = 1;
    clip.kf = clip.kf || {};
    clip.kf.x = points.map((p) => ({ t: clamp(p.t, 0, clip.dur), v: p.x }));
    clip.kf.y = points.map((p) => ({ t: clamp(p.t, 0, clip.dur), v: p.y }));
    return points;
  }
  const API = { cleanSamples, smoothPoints, reframeOffsets, applyKeyframes };
  root.EdReframeTrack = API;
  if (typeof module !== 'undefined') module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
