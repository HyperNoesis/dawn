/* Dynamic images: the moving rooms, shown on Home and Environments. Plays only what is on screen. */
(function () {
  'use strict';
  const mount = document.querySelector('[data-dynamic-rooms]'); if (!mount) return;
  const rooms = [['abyss-throne', 'Abyss Throne'], ['world-atrium', 'World Atrium'], ['living-wave', 'Living Wave'], ['golden-shore', 'Golden Shore']];
  const css = document.createElement('style');
  css.textContent = '.dy{margin:20px 0}.dy h2{margin:0 0 2px}.dy p{margin:0 0 10px;opacity:.7}.dy-row{display:grid;grid-auto-flow:column;grid-auto-columns:min(78%,340px);gap:12px;overflow-x:auto;scroll-snap-type:x mandatory;padding-bottom:6px}.dy-card{position:relative;aspect-ratio:4/3;border-radius:18px;overflow:hidden;scroll-snap-align:start;border:1px solid rgba(214,173,112,.45);background:#111}.dy-card video{width:100%;height:100%;object-fit:cover}.dy-card span{position:absolute;inset:auto 0 0;padding:28px 14px 12px;color:#fff;font-weight:700;background:linear-gradient(transparent,rgba(0,0,0,.8))}';
  document.head.append(css);
  mount.className = 'dy';
  mount.innerHTML = '<h2>Dynamic images</h2><p>Rooms that move behind you</p><div class="dy-row">' + rooms.map(([id, name]) =>
    `<a class="dy-card" style="background:#111 url(assets/environments/video-${id}.jpg) center/cover" href="studio.html?env=video:${id}" aria-label="Use ${name} in Studio"><video muted loop playsinline preload="none" poster="assets/environments/video-${id}.jpg" src="assets/videorooms/${id}.mp4"></video><span>${name}</span></a>`).join('') + '</div>';
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
  if (still || !window.IntersectionObserver) return;
  const io = new IntersectionObserver((list) => list.forEach((e) => { if (e.isIntersecting) e.target.play().catch(() => {}); else e.target.pause(); }), { threshold: 0.6 });
  mount.querySelectorAll('video').forEach((v) => io.observe(v));
})();
