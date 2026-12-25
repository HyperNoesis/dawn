/* The living voice picture: a fluid orb that draws itself in while you talk and swells when Rejuvini answers, with a soft glow round the screen. */
(function (root) {
  'use strict';
  const d = root.document;
  const TONE = { listen: ['#5EEAD4', '#7C9CFF', 0.78], think: ['#B9A8FF', '#F5B86B', 0.9], speak: ['#C084FC', '#F5B86B', 1.14], idle: ['#8F7BFF', '#4C32B8', 0.86] };
  function make(dock, orb) {
    const glow = d.createElement('div'); glow.className = 'gv-edge'; d.body.append(glow);
    const cv = d.createElement('canvas'), S = 220, dpr = Math.min(2, root.devicePixelRatio || 1); cv.width = cv.height = S * dpr; orb.replaceChildren(cv);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const still = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let level = 0, shown = 0, size = 0.86, t = 0;
    function draw() {
      if (!dock.isConnected) { glow.remove(); return; }
      const mode = orb.dataset.mode || 'idle', tone = TONE[mode] || TONE.idle;
      t += still ? 0 : mode === 'think' ? 0.05 : 0.022;
      const fake = mode === 'speak' ? 0.45 + 0.35 * Math.sin(t * 9) * Math.sin(t * 3.7) : mode === 'listen' ? 0.08 + 0.05 * Math.sin(t * 2) : 0.05;
      shown += ((level || fake) - shown) * 0.2; level *= 0.9;
      size += (tone[2] + (mode === 'speak' ? shown * 0.16 : -shown * 0.14) - size) * 0.12;
      g.clearRect(0, 0, S, S); g.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 3; k++) {
        const R = 80 * size * (1 - k * 0.14), grad = g.createLinearGradient(20, 20 + k * 40, 200, 200);
        grad.addColorStop(0, tone[k % 2]); grad.addColorStop(1, tone[(k + 1) % 2]);
        g.beginPath();
        for (let i = 0; i <= 96; i++) {
          const a = i / 96 * Math.PI * 2, wob = Math.sin(a * (2 + k) + t * (1.6 + k * 0.5)) * 0.6 + Math.sin(a * (4 - k) - t * 2.3) * 0.4;
          const r = R * (1 + wob * (0.05 + shown * 0.22));
          g[i ? 'lineTo' : 'moveTo'](S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r);
        }
        g.closePath(); g.fillStyle = grad; g.globalAlpha = 0.42; g.shadowColor = tone[0]; g.shadowBlur = 24 + shown * 30; g.fill();
      }
      const core = g.createRadialGradient(S / 2 - 14, S / 2 - 18, 2, S / 2, S / 2, 46 * size);
      core.addColorStop(0, '#fff'); core.addColorStop(0.35, '#ffffff55'); core.addColorStop(1, '#ffffff00');
      g.globalAlpha = 0.9; g.shadowBlur = 0; g.fillStyle = core; g.beginPath(); g.arc(S / 2, S / 2, 46 * size, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      glow.style.boxShadow = 'inset 0 0 ' + Math.round(26 + shown * 60) + 'px ' + Math.round(2 + shown * 8) + 'px ' + tone[0] + '88';
      root.requestAnimationFrame(draw);
    }
    root.requestAnimationFrame(draw);
    return { level: (v) => { level = Math.max(level, Math.min(1, v * 6)); }, remove: () => glow.remove() };
  }
  root.GenesisOrb = { make };
})(window);
