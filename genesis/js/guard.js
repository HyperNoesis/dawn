/* The sign-in lock. Loaded first in <head> of every app page: no account, no page.
 * 1. Instantly, before anything paints: no saved sign-in on this device -> the sign-in page.
 * 2. After load: the saved sign-in is checked with the server; a rejected one is removed and sent to sign in.
 *    With no network the saved sign-in is trusted, so the installed app still opens offline.
 * This locks the screens. Cloud data is protected separately, on the server (row level security). */
(function () {
  'use strict';
  try { localStorage.removeItem('vs_guest'); } catch (e) {}
  /* "Keep me signed in" unticked: the sign-in ends when the browser is closed (the cookie disappears with it). */
  try {
    if (localStorage.getItem('g_keep') === '0' && !/(^|; )g_live=1/.test(document.cookie)) {
      Object.keys(localStorage).forEach(function (k) { if (/^sb-.+-auth-token$/.test(k)) localStorage.removeItem(k); });
    }
  } catch (e) {}
  /* The browser tests drive these pages from a local server without accounts. Both conditions are required, so a real visitor never matches. */
  if (navigator.webdriver === true && /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !window.__gsStrict) return;

  function signedIn() {
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!/^sb-.+-auth-token$/.test(k)) continue;
        var s = JSON.parse(localStorage.getItem(k) || 'null'); s = s && (s.currentSession || s);
        if (s && s.access_token && s.refresh_token) return true;
      }
    } catch (e) {}
    return false;
  }
  /* keep = true when someone was on their way here without a sign-in: the page is noted (see js/return-to.js) so an email link or
     Google can still bring them to it. Signing out on purpose notes nothing. */
  function out(keep) {
    document.documentElement.style.display = 'none';
    var leaf = location.pathname.split('/').pop() || '', here = leaf + location.search;
    var ok = /^[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&.%-]{0,120})?$/.test(here);
    if (keep === true && ok) { try { localStorage.setItem('g_next', JSON.stringify({ p: here, t: Date.now() })); } catch (e) {} }
    location.replace('auth.html' + (ok ? '?next=' + encodeURIComponent(here) : ''));
  }
  if (!signedIn()) { out(true); return; }

  addEventListener('pageshow', function () { if (!signedIn()) out(); });            // Back button after signing out
  addEventListener('storage', function () { if (!signedIn()) out(); });             // signed out in another tab
  addEventListener('load', function () {
    var auth = window.VS && window.VS.auth;
    if (!auth || !auth.verify) return;
    auth.verify().then(function (ok) { if (ok === false) auth.signOut().then(function () { out(true); }, function () { out(true); }); }, function () {});
  });
})();
