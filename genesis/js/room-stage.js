/* One room picture for Home, the landing hero and sign-in. */
(function () {
  'use strict';
  var ROOMS = [['podcast-studio', 'Walnut Studio'], ['corporate-office', 'City Penthouse'], ['outdoor', 'Island Beach'], ['moody-blue-backdrop', 'Ocean Lounge']];
  function scene(room, prefix) {
    var c = prefix || 'rs';
    return '<span class="' + c + '-scene" data-room="' + room[0] + '"><span><img src="assets/environments/' + room[0] + '.jpg" alt=""></span></span>';
  }
  window.GenesisRooms = { list: ROOMS, scene: scene };
  /* Fill any <div data-room-stage> with the scenes; the first one shows. */
  Array.prototype.forEach.call(document.querySelectorAll('[data-room-stage]'), function (el) {
    el.innerHTML = ROOMS.map(function (r) { return scene(r); }).join('');
    el.firstChild.classList.add('on');
  });
})();
