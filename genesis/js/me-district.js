/* Genesis: The District on the Me page. The game needs its own live server; set its address in DISTRICT_URL (or VS.config.districtUrl). */
(function () {
  'use strict';
  var DISTRICT_URL = 'https://ile-app-1.onrender.com';
  var box = document.getElementById('districtHub');
  if (!box) return;
  var MODES = [
    ['plaza', 'Plaza', 'Meet up', 'Walk a sunlit square with up to 12 people and step through a portal to play.'],
    ['rift', 'Rift Run', '2 to 8 runners', 'Sprint, slide, wall-run and dash across First Light, Terracotta Canopy and Azure Spire.'],
    ['circuit', 'The Circuit', 'Up to 8 drivers', 'Drift hover-coupes for three laps of Solaris Loop or Harbor Switchback.'],
    ['unknown', 'The Unknown', '1 to 4 explorers', 'Raise bridges together and find every lantern relic in Jade Sanctuary.'],
    ['daily', 'Daily Rift', 'Solo', 'One new course each day. Race your own ghost.'],
    ['studio', 'Course Studio', 'Create', 'Build a course, test it in 3D and publish it for others.']
  ];
  var cfg = (window.VS && window.VS.config) || {};
  var url = cfg.districtUrl || DISTRICT_URL;
  if (!/^https:\/\//.test(url)) url = '';
  var list = box.querySelector('.gd-modes'), title = box.querySelector('.gd-mode-name'), who = box.querySelector('.gd-mode-who'), text = box.querySelector('.gd-mode-text');
  function pick(i) {
    title.textContent = MODES[i][1]; who.textContent = MODES[i][2]; text.textContent = MODES[i][3];
    box.dataset.mode = MODES[i][0];
    if (url) box.querySelector('.gd-enter').href = url.replace(/\/$/, '') + '/?mode=' + MODES[i][0];
    Array.prototype.forEach.call(list.children, function (b, n) { b.setAttribute('aria-pressed', n === i); });
  }
  MODES.forEach(function (m, i) {
    var b = document.createElement('button'); b.type = 'button'; b.textContent = m[1];
    b.addEventListener('click', function () { pick(i); });
    list.appendChild(b);
  });
  var go = box.querySelector('.gd-enter'), status = box.querySelector('.gd-status');
  if (url) { status.textContent = 'Opens the game. You sign in there. The first visit can take a minute.'; }
  else { go.removeAttribute('href'); go.setAttribute('aria-disabled', 'true'); go.textContent = 'District opening soon'; status.textContent = 'The game server is not online yet. Light Hop below works now.'; }
  pick(0);
  // The free server sleeps when idle: start waking it as soon as the District card is on screen.
  if (url && 'IntersectionObserver' in window) {
    var seen = new IntersectionObserver(function (entries) {
      if (!entries.some(function (e) { return e.isIntersecting; })) return;
      seen.disconnect();
      fetch(url.replace(/\/$/, '') + '/health/live', { mode: 'no-cors', cache: 'no-store' }).catch(function () {});
    });
    seen.observe(box);
  }
})();
