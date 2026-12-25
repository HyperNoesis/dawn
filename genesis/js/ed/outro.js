/* Genesis end card: the animated ending after the video. On by default, one tap turns it off.
   Arranged like a sign-off: the Genesis logo and name side by side, then the person's name, then a small line. */
(function (g) {
  'use strict';
  const S = 2.4, ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3), seg = (t, a, b) => ease((t - a) / (b - a));
  /* three looks: background top, background bottom, accent, words */
  const STYLES = { gold: ['#0b0d12', '#17130c', '#e8c48a', '#fff6e2'], night: ['#0a0c24', '#2a1b5c', '#9d8cff', '#ffffff'], light: ['#fbf7ee', '#eadfc6', '#a9772f', '#17130c'] };
  let logo = null;
  if (typeof Image !== 'undefined') { logo = new Image(); logo.src = 'assets/genesis-q.svg'; }
  function draw(x, o, t, w, h) {
    const [top, bottom, accent, ink] = STYLES[o && o.style] || STYLES.gold, u = Math.min(w, h), cx = w / 2, cy = h / 2;
    const name = String((o && o.name) || '').trim().slice(0, 32);
    x.save(); x.textBaseline = 'middle';
    x.globalAlpha = seg(t, 0, 0.3);
    const bg = x.createLinearGradient(0, 0, w, h); bg.addColorStop(0, top); bg.addColorStop(1, bottom); x.fillStyle = bg; x.fillRect(0, 0, w, h);
    const glow = x.createRadialGradient(cx, cy, 0, cx, cy, u * 0.55); glow.addColorStop(0, accent + '2e'); glow.addColorStop(1, accent + '00'); x.fillStyle = glow; x.fillRect(0, 0, w, h);
    /* the lockup: logo pops in, the name slides out from beside it */
    const size = u * 0.15, gap = u * 0.035, inL = seg(t, 0.15, 0.75), inW = seg(t, 0.45, 1.05);
    x.font = '700 ' + Math.round(u * 0.1) + 'px system-ui,sans-serif'; x.textAlign = 'left';
    const full = size + gap + x.measureText('Genesis').width, left = cx - full / 2, sc = 0.7 + 0.3 * inL;
    const lx = left + size / 2 + (1 - inW) * (full - size) / 2;
    x.globalAlpha = inL;
    if (o && o.style === 'light') { x.fillStyle = ink; x.beginPath(); x.arc(lx, cy, size * 0.62 * sc, 0, Math.PI * 2); x.fill(); }
    if (logo && logo.complete && logo.naturalWidth) { const lh = size * sc, lw = lh * logo.naturalWidth / logo.naturalHeight; x.drawImage(logo, lx - lw / 2, cy - lh / 2, lw, lh); }
    else { x.strokeStyle = accent; x.lineWidth = size * 0.14; x.beginPath(); x.arc(lx, cy, size * 0.4 * sc, 0, Math.PI * 2); x.stroke(); }
    x.globalAlpha = inW; x.fillStyle = ink; x.fillText('Genesis', left + size + gap + (1 - inW) * u * 0.05, cy);
    x.textAlign = 'center';
    if (name) { const nm = seg(t, 0.95, 1.5); x.globalAlpha = nm; x.font = '600 ' + Math.round(u * 0.052) + 'px system-ui,sans-serif'; x.fillText(name, cx, cy + size + (1 - nm) * u * 0.03, w * 0.86); }
    x.globalAlpha = seg(t, 1.15, 1.7) * 0.85; x.fillStyle = accent; x.font = '500 ' + Math.round(u * 0.032) + 'px system-ui,sans-serif'; x.fillText('by Rejuvini', cx, cy + size + u * (name ? 0.085 : 0));
    x.restore();
  }
  const api = { SECONDS: S, STYLES, draw }; g.EdOutro = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
