/* Genesis end card: the animated ending after the video. On by default, one tap turns it off.
   Arranged like a sign-off: the Genesis logo and name side by side, then the person's name, then a small line. */
(function (g) {
  'use strict';
  const S = 2.4, ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3), seg = (t, a, b) => ease((t - a) / (b - a));
  /* three looks: background top, background bottom, accent, words */
  const STYLES = { gold: ['#000000', '#000000', '#e8c48a', '#ffffff'], night: ['#0a0c24', '#2a1b5c', '#9d8cff', '#ffffff'], light: ['#fbf7ee', '#eadfc6', '#a9772f', '#17130c'] };
  let logo = null;
  if (typeof Image !== 'undefined') { logo = new Image(); logo.src = 'assets/genesis-q.svg'; }
  function draw(x, o, t, w, h) {
    const [top, bottom, accent, ink] = STYLES[o && o.style] || STYLES.gold, u = Math.min(w, h), cx = w / 2, cy = h / 2;
    const name = String((o && o.name) || '').trim().slice(0, 32);
    x.save(); x.textBaseline = 'middle';
    x.globalAlpha = seg(t, 0, 0.3);
    const bg = x.createLinearGradient(0, 0, w, h); bg.addColorStop(0, top); bg.addColorStop(1, bottom); x.fillStyle = bg; x.fillRect(0, 0, w, h);
    /* stacked sign-off on a plain background: the Genesis logo, the word under it, then the person's name */
    const size = u * 0.2, inL = seg(t, 0.15, 0.75), inW = seg(t, 0.45, 1.05), sc = 0.7 + 0.3 * inL, ly = cy - u * 0.09, wy = cy + u * 0.09;
    x.globalAlpha = inL;
    if (o && o.style === 'light') { x.fillStyle = ink; x.beginPath(); x.arc(cx, ly, size * 0.62 * sc, 0, Math.PI * 2); x.fill(); }
    if (logo && logo.complete && logo.naturalWidth) { const lh = size * sc, lw = lh * logo.naturalWidth / logo.naturalHeight; x.drawImage(logo, cx - lw / 2, ly - lh / 2, lw, lh); }
    else { x.strokeStyle = accent; x.lineWidth = size * 0.14; x.beginPath(); x.arc(cx, ly, size * 0.4 * sc, 0, Math.PI * 2); x.stroke(); }
    x.textAlign = 'center'; x.globalAlpha = inW; x.fillStyle = ink; x.font = '700 ' + Math.round(u * 0.09) + 'px system-ui,sans-serif'; x.fillText('Genesis', cx, wy + (1 - inW) * u * 0.03);
    if (name) { const nm = seg(t, 0.95, 1.5); x.globalAlpha = nm; x.font = '600 ' + Math.round(u * 0.045) + 'px system-ui,sans-serif'; x.fillText(name, cx, wy + u * 0.09, w * 0.86); }
    x.globalAlpha = seg(t, 1.15, 1.7) * 0.85; x.fillStyle = accent; x.font = '500 ' + Math.round(u * 0.032) + 'px system-ui,sans-serif'; x.fillText('by Rejuvini', cx, wy + u * (name ? 0.16 : 0.085));
    x.restore();
  }
  const api = { SECONDS: S, STYLES, draw }; g.EdOutro = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
