/* Home: the Genesis games. The District runs on its own server; */
(function () {
  'use strict';
  const mount = document.querySelector('[data-home-games]'); if (!mount) return;
  const cfg = (window.VS && window.VS.config) || {};
  const url = String(cfg.districtUrl || 'https://ile-app-1.onrender.com').replace(/\/$/, '');
  mount.className = 'hg';
  mount.innerHTML = '<a class="hg-cover" href="' + url + '/?mode=plaza" aria-label="Play The District"><img src="assets/games/district.svg" alt=""><span class="hg-tag">Multiplayer</span>' +
    '<span class="hg-copy"><h2 id="hg-title">The District</h2><p>Run, drift and explore with other players.</p></span>' +
    '<span class="hg-play"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><rect x="2" y="6" width="20" height="12" rx="6"/></svg>Play</span></a>';
  // The game server sleeps when idle: wake it when the games come into view.
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver((e) => { if (!e.some((x) => x.isIntersecting)) return; seen.disconnect(); fetch(url + '/health/live', { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); });
    seen.observe(mount);
  }
})();
