/* Genesis Meet core (spec section 7, W9). Pure helpers, no DOM: ICE servers with a TURN relay, the 4-person cap,
   reconnect back-off, invite links and the recording-consent tally. Used by js/call.js; unit-testable in Node. */
(function (root) {
  'use strict';
  const MAX_PEOPLE = 4;
  /* The same limits as ROOM_RE in server/signaling-server.js. */
  const MIN_ROOM = 6, MAX_ROOM = 48;
  const STUN = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];

  /* cfg = VS.config.turn: { urls: string | string[], username, credential } (a short-lived credential from your TURN provider; never a master secret).
     Returns { servers, hasTurn }. Without TURN, calls work only on friendly networks and the screen says so. */
  function iceServers(cfg) {
    const servers = STUN.slice();
    let hasTurn = false;
    if (cfg && cfg.urls && (Array.isArray(cfg.urls) ? cfg.urls.length : String(cfg.urls).length)) {
      servers.push({ urls: cfg.urls, username: cfg.username || '', credential: cfg.credential || '' });
      hasTurn = true;
    }
    return { servers, hasTurn };
  }

  /* Wait before reconnect attempt n (0-based): 0.5 s, 1 s, 2 s, 4 s, then 8 s. After MAX_AUTO attempts the app shows a Rejoin button. */
  const MAX_AUTO = 6;
  function backoffMs(n) { return Math.min(8000, 500 * Math.pow(2, Math.max(0, n | 0))); }

  function cleanRoom(s) { return String(s || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_ROOM); }
  function inviteLink(origin, path, room) { return origin + path + '?room=' + encodeURIComponent(cleanRoom(room)); }
  /* '' if the code can be used, otherwise what to tell the person. */
  function roomProblem(s) {
    return cleanRoom(s).length < MIN_ROOM ? 'Use a room code of at least ' + MIN_ROOM + ' letters or numbers, or tap Make a new code.' : '';
  }
  function canAdmit(count) { return count < MAX_PEOPLE; }

  /* Recording consent: everyone in the room must say yes. One "no" or one missing answer means no recording. */
  function consent(peerIds) {
    const ids = peerIds.slice(), ans = {};
    return {
      answer(id, yes) { if (ids.indexOf(id) >= 0) ans[id] = !!yes; },
      drop(id) { const i = ids.indexOf(id); if (i >= 0) { ids.splice(i, 1); delete ans[id]; } },
      status() {
        if (ids.some((id) => ans[id] === false)) return 'declined';
        return ids.every((id) => ans[id] === true) ? 'granted' : 'waiting';
      },
      pending() { return ids.filter((id) => ans[id] === undefined); }
    };
  }

  /* Grid for n tiles on a w x h canvas -> [{x,y,w,h}] */
  function grid(n, w, h) {
    n = Math.max(1, n); const cols = n <= 1 ? 1 : 2, rows = Math.ceil(n / cols), tw = Math.floor(w / cols), th = Math.floor(h / rows), out = [];
    for (let i = 0; i < n; i++) out.push({ x: (i % cols) * tw, y: Math.floor(i / cols) * th, w: tw, h: th });
    return out;
  }

  const api = { MAX_PEOPLE, MIN_ROOM, MAX_ROOM, roomProblem, MAX_AUTO, iceServers, backoffMs, cleanRoom, inviteLink, canAdmit, consent, grid };
  root.GenesisMeet = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
