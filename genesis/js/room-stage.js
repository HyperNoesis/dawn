/* One room scene for Home, the landing hero and sign-in: room photo, presenter, then the desk drawn again on top.
   Each row: id, name, person = [file, left %, top %, height %, cut off %], desk = clip-path polygon over the 16:9 room. */
(function () {
  'use strict';
  var ROOMS = [
    ['podcast', 'Podcast', ['team-man', 36.8, 20, 66, 0], '0 64.7%,100% 64.7%,100% 100%,0 100%'],
    ['talkshow', 'Talk show', ['cutout-amara', 38, 23.3, 87.5, 35], '1% 81%,3% 77%,12% 73%,28% 70%,50% 69.2%,72% 70%,88% 73%,97% 77%,99% 81%,97% 86%,80% 92%,50% 93%,20% 92%,3% 86%'],
    ['terrace', 'Rooftop', ['cutout-laugh', 37.6, 21.7, 65.5, 0], '0 73.6%,35% 65.8%,73.9% 80%,67% 100%,0 100%'],
    ['minimal', 'Minimal', ['cutout-amara', 37.5, 24.4, 90, 38], '13.6% 77.2%,86.4% 77.2%,91.3% 89%,91.3% 96%,8.7% 96%,8.7% 89%']
  ];
  function scene(room, prefix) {
    var p = room[2], src = 'assets/environments/scene-premium-' + room[0] + '.jpg', c = prefix || 'rs';
    return '<span class="' + c + '-scene" data-room="' + room[0] + '"><span><img src="' + src + '" alt="">' +
      '<img class="who" src="assets/landing/' + p[0] + '.webp" alt="" style="left:' + p[1] + '%;top:' + p[2] + '%;height:' + p[3] + '%;clip-path:inset(0 0 ' + p[4] + '% 0)">' +
      '<img src="' + src + '" alt="" style="clip-path:polygon(' + room[3] + ')"></span></span>';
  }
  window.GenesisRooms = { list: ROOMS, scene: scene };
  /* Fill any <div data-room-stage> with the scenes; the first one shows. */
  Array.prototype.forEach.call(document.querySelectorAll('[data-room-stage]'), function (el) {
    el.innerHTML = ROOMS.map(function (r) { return scene(r); }).join('');
    el.firstChild.classList.add('on');
  });
})();
