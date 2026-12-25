/* Genesis end card: an optional animated ending after the video (off by default; the person turns it on).
   Pure drawing, no assets: a gold ring draws itself, the wordmark rises in, then a short line fades up. */
(function (g) {
  'use strict';
  const S = 2.4, ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3), seg = (t, a, b) => ease((t - a) / (b - a));
  function draw(x, o, t, w, h) {
    const u = Math.min(w, h), cx = w / 2, cy = h / 2 - u * 0.04, fade = seg(t, 0, 0.35);
    x.save(); x.globalAlpha = fade;
    const bg = x.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#0b0d12'); bg.addColorStop(1, '#17130c'); x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.globalAlpha = 1;
    const r = u * 0.16, p = seg(t, 0.15, 1.0);
    x.lineCap = 'round'; x.strokeStyle = '#e8c48a'; x.lineWidth = Math.max(3, u * 0.012);
    x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); x.stroke();
    const wm = seg(t, 0.55, 1.2); x.globalAlpha = wm; x.fillStyle = '#fff6e2'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '700 ' + Math.round(u * 0.085) + 'px system-ui,sans-serif'; x.fillText('Genesis', cx, cy + (1 - wm) * u * 0.03);
    const tg = seg(t, 1.1, 1.7); x.globalAlpha = tg * 0.8; x.fillStyle = '#e8c48a'; x.font = '500 ' + Math.round(u * 0.032) + 'px system-ui,sans-serif';
    x.fillText(o && o.text ? String(o.text).slice(0, 40) : 'Made with Genesis', cx, cy + r + u * 0.09);
    x.restore();
  }
  const api = { SECONDS: S, draw }; g.EdOutro = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
