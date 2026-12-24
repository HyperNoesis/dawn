/* One room picture for Home, the landing hero and sign-in. */
(function () {
  'use strict';
  var ROOMS = [['video:golden-shore', 'Golden Shore'], ['video:abyss-throne', 'Abyss Throne'], ['video:living-wave', 'Living Wave'], ['video:world-atrium', 'World Atrium']];
  function scene(room, prefix) {
    var c = prefix || 'rs', slug = room[0].replace('video:', '');
    return '<span class="' + c + '-scene" data-room="' + room[0] + '"><span><img src="assets/environments/video-' + slug + '.jpg" alt="">' +
      '<video muted loop playsinline preload="none" data-moving="' + slug + '"></video></span></span>';
  }

  /* The still picture stays underneath until the video is really playing. Only videos that can be seen run.
     Reduced motion or data saver keeps the stills. */
  var still = (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) || !!(navigator.connection && navigator.connection.saveData);
  var seen = new Set();
  function wanted(v) {
    var s = v.closest('[data-room]');
    var shown = s.classList.contains('on') || !!v.closest('.hx-pick');
    return !still && !document.hidden && seen.has(v) && shown;
  }
  function update(v) {
    if (!wanted(v)) { v.pause(); return; }
    if (v.src) { v.play().catch(function () {}); return; }
    if (v.fetching) return;
    var slug = v.getAttribute('data-moving'), media = window.VS && window.VS.roomMedia;
    v.fetching = true;
    (media ? media(slug) : Promise.resolve('assets/videorooms/' + slug + '.mp4')).then(function (url) {
      v.muted = true; v.src = url; v.fetching = false; update(v);
    }).catch(function () { v.fetching = false; });
  }
  var io = window.IntersectionObserver && new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) seen.add(e.target); else seen.delete(e.target); update(e.target); });
  });
  function videos() { return document.querySelectorAll('video[data-moving]'); }
  /* Call after adding scenes or changing which one is shown. */
  function sync() {
    Array.prototype.forEach.call(videos(), function (v) {
      if (!v.watched) {
        v.watched = true;
        v.addEventListener('playing', function () { v.classList.add('live'); });
        if (io) io.observe(v); else seen.add(v);
      }
      update(v);
    });
  }
  document.addEventListener('visibilitychange', sync);
  window.GenesisRooms = { list: ROOMS, scene: scene, sync: sync };
  /* Fill any <div data-room-stage> with the scenes; the first one shows. */
  Array.prototype.forEach.call(document.querySelectorAll('[data-room-stage]'), function (el) {
    el.innerHTML = ROOMS.map(function (r) { return scene(r); }).join('');
    el.firstChild.classList.add('on');
  });
  sync();
})();
