/* Genesis end card: an optional animated ending after the video (off by default; the person turns it on).
   Pure drawing, no assets: a gold ring draws itself, the wordmark rises in, then a short line fades up. */
(function (g) {
  'use strict';
  const S = 2.4, ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3), seg = (t, a, b) => ease((t - a) / (b - a));
  /* three looks: background top, background bottom, accent, words */
  const STYLES = { gold: ['#0b0d12', '#17130c', '#e8c48a', '#fff6e2'], night: ['#0a0c24', '#2a1b5c', '#9d8cff', '#ffffff'], light: ['#fbf7ee', '#eadfc6', '#a9772f', '#17130c'] };
  function draw(x, o, t, w, h) {
    const [top, bottom, accent, ink] = STYLES[o && o.style] || STYLES.gold, u = Math.min(w, h), cx = w / 2, cy = h / 2 - u * 0.06;
    const name = String((o && o.name) || '').trim().slice(0, 32);
    x.save(); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.globalAlpha = seg(t, 0, 0.35);
    const bg = x.createLinearGradient(0, 0, w, h); bg.addColorStop(0, top); bg.addColorStop(1, bottom); x.fillStyle = bg; x.fillRect(0, 0, w, h);
    /* soft light behind the mark */
    const glow = x.createRadialGradient(cx, cy, 0, cx, cy, u * 0.6); glow.addColorStop(0, accent + '40'); glow.addColorStop(1, accent + '00'); x.fillStyle = glow; x.fillRect(0, 0, w, h);
    x.globalAlpha = 1;
    const r = u * 0.16, p = seg(t, 0.1, 0.95), pop = 1 + 0.05 * Math.sin(Math.PI * seg(t, 0.95, 1.35));
    x.lineCap = 'round'; x.strokeStyle = accent; x.lineWidth = Math.max(3, u * 0.012);
    x.beginPath(); x.arc(cx, cy, r * pop, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2); x.stroke();
    /* a ripple leaves the ring as it closes */
    const rp = seg(t, 0.95, 1.7); if (rp > 0 && rp < 1) { x.globalAlpha = (1 - rp) * 0.5; x.lineWidth = Math.max(1, u * 0.004); x.beginPath(); x.arc(cx, cy, r * (1 + rp * 0.7), 0, Math.PI * 2); x.stroke(); }
    const wm = seg(t, 0.5, 1.1); x.globalAlpha = wm; x.fillStyle = ink; x.font = '700 ' + Math.round(u * 0.058) + 'px system-ui,sans-serif'; x.fillText('Genesis', cx, cy + (1 - wm) * u * 0.03, r * 1.5);
    const nm = seg(t, 0.95, 1.5);
    if (name) { x.globalAlpha = nm; x.font = '800 ' + Math.round(u * 0.062) + 'px system-ui,sans-serif'; x.fillText(name, cx, cy + r + u * 0.11 + (1 - nm) * u * 0.03, w * 0.86); }
    x.globalAlpha = seg(t, 1.2, 1.75) * 0.85; x.fillStyle = accent; x.font = '500 ' + Math.round(u * 0.032) + 'px system-ui,sans-serif'; x.fillText('Made with Genesis', cx, cy + r + u * (name ? 0.19 : 0.1));
    x.restore();
  }
  const api = { SECONDS: S, STYLES, draw }; g.EdOutro = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
