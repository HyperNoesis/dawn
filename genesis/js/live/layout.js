/* Genesis Live: who is on screen. Pure, no DOM; unit-testable in Node. */
(function (root) {
  'use strict';
  var PHONE_PAGE = 9, WIDE_PAGE = 25, MUTE_FROM = 6;

  /* ids in display order (yourself first) -> the ids on this page. page is clamped. */
  function paginate(ids, page, size) {
    var pages = Math.max(1, Math.ceil(ids.length / size));
    var p = Math.min(Math.max(0, page | 0), pages - 1);
    return { page: p, pages: pages, visible: ids.slice(p * size, p * size + size) };
  }
  function columns(n, wide) {
    if (n <= 1) return 1;
    if (n === 2) return wide ? 2 : 1;
    if (n <= 4) return 2;
    if (!wide || n <= 9) return 3;
    return n <= 16 ? 4 : 5;
  }
  /* Join muted when this many others are already in, as large meetings do. */
  function startMuted(others) { return others >= MUTE_FROM; }

  var api = { PHONE_PAGE: PHONE_PAGE, WIDE_PAGE: WIDE_PAGE, MUTE_FROM: MUTE_FROM, paginate: paginate, columns: columns, startMuted: startMuted };
  root.GenesisLiveLayout = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
