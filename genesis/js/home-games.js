/* Home: the Genesis games. The District runs on its own server; Light Hop lives on the Me page. */
(function () {
  'use strict';
  const mount = document.querySelector('[data-home-games]'); if (!mount) return;
  const cfg = (window.VS && window.VS.config) || {};
  const url = String(cfg.districtUrl || 'https://ile-app-1.onrender.com').replace(/\/$/, '');
  const go = (mode) => url + '/?mode=' + mode;
  const play = '<span class="hg-play"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4l14 8-14 8z"/></svg>';
  const MODES = [
    ['plaza', 'Plaza', 'rgb(217,101,57)', '<circle cx="8" cy="7" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20c0-4 3-6 6-6s6 2 6 6M15 15c3 0 6 1.500 6 5"/>'],
    ['rift', 'Rift Run', 'rgb(123,77,255)', '<circle cx="15" cy="4.500" r="2"/><path d="M13 8l-3 5 4 3-1 5M10 13l-3 3-4-1M13 8l4 3 4-1M13 8l-5-1-2 3"/>'],
    ['circuit', 'The Circuit', 'rgb(27,135,190)', '<path d="M3 15l2-6c1-2 2-3 4-3h6c2 0 3 1 4 3l2 6v3H3zM6 12h12"/><circle cx="7.500" cy="18" r="2"/><circle cx="16.500" cy="18" r="2"/>'],
    ['unknown', 'The Unknown', 'rgb(20,140,110)', '<path d="M9 3h6M12 3v3M7 9l2-3h6l2 3v9l-2 3H9l-2-3zM7 9h10M7 18h10"/><path d="M12 11c2 2 1 5 0 5s-2-2 0-5z"/>'],
    ['daily', 'Daily Rift', 'rgb(200,60,120)', '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4M13 12l-3 4h4l-3 4"/>'],
    ['studio', 'Course Studio', 'rgb(176,125,30)', '<path d="M4 20l4-1L20 7l-3-3L5 16zM14 7l3 3M3 4h6M6 1v6"/>']
  ];
  mount.className = 'hg';
  mount.innerHTML = '<div class="hg-head"><h2 id="hg-title">Tired of studio work?</h2><p>Want a little fun? Play our games.</p></div>' +
    '<a class="hg-card" href="' + go('plaza') + '"><img src="assets/games/district.svg" alt="" loading="lazy"><b>The District</b><small>Run, race and build with friends in a world of our own.</small>' + play + 'Enter the District</span></a>' +
    '<nav class="hg-modes" aria-label="District game modes">' + MODES.map((m) => '<a href="' + go(m[0]) + '"><i style="--c:' + m[2] + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + m[3] + '</svg></i>' + m[1] + '</a>').join('') + '</nav>' +
    '<a class="hg-card hg-hop" href="me.html#play"><img src="assets/games/light-hop.svg" alt="" loading="lazy"><b>Light Hop</b><small>One tap. Lamp to lamp. How far can you get?</small>' + play + 'Play now</span></a>';
  // The game server sleeps when idle: wake it when the games come into view.
  if ('IntersectionObserver' in window) {
    const seen = new IntersectionObserver((e) => { if (!e.some((x) => x.isIntersecting)) return; seen.disconnect(); fetch(url + '/health/live', { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); });
    seen.observe(mount);
  }
})();
