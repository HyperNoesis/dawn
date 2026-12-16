/* F501 Lottie import. A lottie clip is a sticker whose shape carries the animation JSON; preview and export both call draw().
   Uses the light canvas player, which has no expressions, so an imported file cannot run code. */
(function (g) {
  'use strict';
  const MAX = 600000, cache = new WeakMap();
  function check(text) {
    if (text.length > MAX) return { error: 'That Lottie file is too large (600 KB limit).' };
    let d; try { d = JSON.parse(text); } catch (_) { return { error: 'That is not a Lottie JSON file.' }; }
    if (!d || !Array.isArray(d.layers) || !(d.w > 0 && d.h > 0 && d.fr > 0 && d.op > (d.ip || 0))) return { error: 'That is not a Lottie JSON file.' };
    if ((d.assets || []).some((a) => a.p && !String(a.p).startsWith('data:'))) return { error: 'This Lottie needs separate image files, which are not supported.' };
    return { data: d };
  }
  const frameAt = (d, t) => (t * d.fr) % (d.op - (d.ip || 0));
  function draw(x, data, t, w) {
    if (!data || !g.lottie) return 0;
    let e = cache.get(data);
    if (!e) {
      const cv = document.createElement('canvas'), k = 720 / Math.max(data.w, data.h);
      cv.width = Math.round(data.w * k); cv.height = Math.round(data.h * k);
      const anim = g.lottie.loadAnimation({ renderer: 'canvas', autoplay: false, loop: false, animationData: JSON.parse(JSON.stringify(data)), rendererSettings: { context: cv.getContext('2d'), clearCanvas: true } });
      e = { cv, anim }; cache.set(data, e);
    }
    e.anim.goToAndStop(frameAt(data, t), true);
    const h = w * data.h / data.w; x.drawImage(e.cv, -w / 2, -h / 2, w, h); return h;
  }
  const api = { check, frameAt, draw }; g.EdLottie = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
