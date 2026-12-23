/* Home: the Genesis games. The District runs on its own server; Light Hop lives on the Me page. */
(function () {
  'use strict';
  const mount = document.querySelector('[data-home-games]'); if (!mount) return;
  const cfg = (window.VS && window.VS.config) || {};
  const url = String(cfg.districtUrl || 'https://ile-app-1.onrender.com').replace(/\/$/, '');
  mount.className = 'hg';
  mount.innerHTML = '<img src="assets/games/district.svg" alt="" loading="lazy">' +
    '<div class="hg-copy"><h2 id="hg-title">Take a break</h2><p>A little fun between takes.</p></div>' +
    '<nav aria-label="Games"><a href="' + url + '/?mode=plaza">The District</a><a href="me.html#play">Light Hop</a></nav>';
  // The game server sleeps when idle: wake it when the games come into view.
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver((e) => { if (!e.some((x) => x.isIntersecting)) return; seen.disconnect(); fetch(url + '/health/live', { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); });
    seen.observe(mount);
  }
})();
