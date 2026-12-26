/* Rejuvini as a sphere of light: no frame around it. It draws in while you talk, swells and churns when it answers.
   The Rejuvini mark lives inside it and moves with the same state and the same voice. */
(function (root) {
  'use strict';
  const d = root.document, S = 260;
  const TONE = { listen: ['#8fe6ff', '#3b6cff', '#0b1a66', 0.92], think: ['#b3c5ff', '#4a5cf0', '#0e1458', 0.92], speak: ['#ffd998', '#4e7bff', '#172a7a', 1.08], idle: ['#9db5ff', '#2f55d4', '#0a1650', 0.92] };
  const MARK = { listen: 'listening', think: 'thinking', speak: 'speaking', idle: 'idle' };
  if (!d.querySelector('script[src$="rejuvini-mark.js"]')) { const s = d.createElement('script'); s.src = 'assets/brand/rejuvini/rejuvini-mark.js'; d.head.append(s); }
  function make(host, orb, opts) {
    const o = opts || {};
    let glow = null; if (o.edge !== false) { glow = d.createElement('div'); glow.className = 'gv-edge'; d.body.append(glow); }
    const cv = d.createElement('canvas'), dpr = Math.min(2, root.devicePixelRatio || 1); cv.width = cv.height = S * dpr; orb.replaceChildren(cv);
    const mark = d.createElement('rejuvini-mark'); mark.setAttribute('aria-hidden', 'true'); if (o.edge === false) mark.setAttribute('size', '40'); orb.append(mark);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const still = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let level = 0, shown = 0, size = 0.9, t = 0, seen = false;
    const disc = (x, y, r, fill) => { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
    const radial = (x, y, r0, r1, stops) => { const gr = g.createRadialGradient(x, y, r0, x, y, r1); stops.forEach((s) => gr.addColorStop(s[0], s[1])); return gr; };
    function draw() {
      if (cv.isConnected) seen = true; else if (seen || !host.isConnected) { if (glow) glow.remove(); return; }
      const mode = orb.dataset.mode || 'idle', c = TONE[mode] || TONE.idle;
      t += still ? 0 : mode === 'speak' ? 0.034 : mode === 'think' ? 0.045 : 0.014;
      const fake = mode === 'speak' ? 0.4 + 0.35 * Math.sin(t * 7) * Math.sin(t * 2.9) : 0.05 + 0.04 * Math.sin(t * 2.2);
      shown += ((level || fake) - shown) * 0.18; level *= 0.9;
      if (mark.getAttribute('state') !== (MARK[mode] || 'idle')) mark.setAttribute('state', MARK[mode] || 'idle');
      if (mark.render) mark.level = !still && (mode === 'speak' || mode === 'listen') ? shown : null;
      size += (c[3] + (mode === 'speak' ? shown * 0.2 : 0) - size) * 0.12;
      const R = 80 * size, m = S / 2;
      g.clearRect(0, 0, S, S); g.globalCompositeOperation = 'source-over';
      disc(m, m, m, radial(m, m, R * 0.8, m, [[0, c[1] + '88'], [0.45, c[1] + '2a'], [1, c[1] + '00']]));   // halo
      g.save(); g.beginPath(); g.arc(m, m, R, 0, Math.PI * 2); g.clip();
      disc(m, m, R, radial(m - R * 0.3, m - R * 0.35, R * 0.05, R * 1.35, [[0, c[0]], [0.45, c[1]], [1, c[2]]]));
      g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 4; k++) {   // currents inside the sphere
        const a = t * (1 + k * 0.45) * (k % 2 ? -1 : 1) + k * 1.7, reach = R * (0.38 + shown * 0.3), x = m + Math.cos(a) * reach, y = m + Math.sin(a * 1.3) * reach * 0.8;
        disc(x, y, R, radial(x, y, 0, R * 0.72, [[0, c[k % 2] + '77'], [1, c[k % 2] + '00']]));
      }
      for (let k = 0; k < 3; k++) {   // bands of light sweeping round: the shimmer
        g.strokeStyle = '#ffffff' + (k ? '2e' : '55'); g.lineWidth = R * (0.05 - k * 0.012); g.beginPath();
        const from = t * (2.2 - k * 0.6) * (k % 2 ? -1 : 1) + k * 2.1; g.ellipse(m, m, R * (0.86 - k * 0.16), R * (0.4 + 0.2 * Math.sin(t + k)), from / 2, from, from + 1.9); g.stroke();
      }
      for (let k = 0; k < 14; k++) {   // glints
        const a = k * 2.4 + t * (k % 2 ? 0.5 : -0.35), r = R * (0.2 + ((k * 37) % 70) / 100), tw = Math.pow(Math.max(0, Math.sin(t * 3 + k * 1.9)), 3);
        if (tw > 0.02) { const x = m + Math.cos(a) * r, y = m + Math.sin(a) * r; disc(x, y, 1 + tw * 3, radial(x, y, 0, 1 + tw * 3, [[0, '#ffffffee'], [1, '#ffffff00']])); }
      }
      g.globalCompositeOperation = 'source-over';
      disc(m, m, R, radial(m - R * 0.15, m - R * 0.2, R * 0.55, R * 1.18, [[0, '#00000000'], [1, '#08031fb0']]));   // round edge
      g.restore();
      disc(m - R * 0.34, m - R * 0.42, R * 0.34, radial(m - R * 0.34, m - R * 0.42, 0, R * 0.34, [[0, '#ffffffe6'], [1, '#ffffff00']]));   // shine
      g.strokeStyle = c[0] + '66'; g.lineWidth = 1.2; g.beginPath(); g.arc(m, m, R - 0.6, 0.15, Math.PI * 0.9); g.stroke();
      if (glow) glow.style.boxShadow = 'inset 0 0 ' + Math.round(24 + shown * 55) + 'px ' + Math.round(1 + shown * 7) + 'px ' + c[1] + '77';
      root.requestAnimationFrame(draw);
    }
    root.requestAnimationFrame(draw);
    return { level: (v) => { level = Math.max(level, Math.min(1, v * 6)); }, remove: () => { if (glow) glow.remove(); cv.remove(); mark.remove(); } };
  }
  root.GenesisOrb = { make };
})(window);
