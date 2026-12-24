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
  function out() {
    document.documentElement.style.display = 'none';
    var leaf = location.pathname.split('/').pop() || '', here = leaf + location.search;
    location.replace('auth.html' + (/^[A-Za-z0-9_-]+\.html(\?[A-Za-z0-9_=&.%-]{0,120})?$/.test(here) ? '?next=' + encodeURIComponent(here) : ''));
  }
  if (!signedIn()) { out(); return; }

  addEventListener('pageshow', function () { if (!signedIn()) out(); });            // Back button after signing out
  addEventListener('storage', function () { if (!signedIn()) out(); });             // signed out in another tab
  addEventListener('load', function () {
    var auth = window.VS && window.VS.auth;
    if (!auth || !auth.verify) return;
    auth.verify().then(function (ok) { if (ok === false) auth.signOut().then(out, out); }, function () {});
  });
})();

/* Screen appearance: the default mode (genesis.appearance.v1) plus a per-screen choice (genesis.screens.v1). Games are left alone. */
(function () {
  var MAP = { home: 'home', studio: 'studio', take: 'studio', 'editor-pro': 'editor', 'editor-classic': 'editor', mix: 'mix', library: 'library', projects: 'library', image: 'create', video: 'create', me: 'account', profile: 'account', settings: 'account' };
  var screen = MAP[(location.pathname.split('/').pop() || '').replace(/\.html$/, '')];
  if (!screen) return;
  var root = document.documentElement, mq = window.matchMedia('(prefers-color-scheme: dark)');
  function read(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } }
  function mode() { var m = read('genesis.screens.v1')[screen] || read('genesis.appearance.v1').mode || 'dark'; return m === 'system' ? (mq.matches ? 'dark' : 'light') : m; }
  var dark = /^(studio|editor|mix)$/.test(screen), done = new WeakSet();
  /* These screens were drawn dark only: for light, turn their greys over and keep accent colours and the picture itself. */
  function flip(all, hex, fn) {
    var c, a = 1;
    if (hex) { if (hex.length < 5) hex = hex.replace(/./g, '$&$&'); c = [0, 2, 4].map(function (i) { return parseInt(hex.substr(i, 2), 16); }); if (hex.length === 8) a = parseInt(hex.substr(6), 16) / 255; }
    else { var p = fn.split(/[ ,\/]+/).map(parseFloat); c = p.slice(0, 3); if (p.length > 3) a = p[3] > 1 ? p[3] / 100 : p[3]; }
    var hi = Math.max.apply(null, c), lo = Math.min.apply(null, c);
    if (hi - lo > 60) return all;
    var l = (hi + lo) / 510, shift = (0.97 - 0.87 * l - l) * 255;
    return 'rgba(' + c.map(function (v) { return Math.max(0, Math.min(255, Math.round(v + shift))); }).join(',') + ',' + a + ')';
  }
  function walk(rules) {
    Array.prototype.forEach.call(rules, function (r) {
      if (r.styleSheet) return walk(r.styleSheet.cssRules);
      if (r.cssRules && !r.selectorText) return walk(r.cssRules);
      if (!r.style || /video|canvas|preview|viewer|monitor/i.test(r.selectorText || '')) return;
      var css = r.style.cssText.replace(/#([0-9a-f]{3,8})\b|rgba?\(([\d.,%\/ ]+)\)/gi, flip);
      if (css === r.style.cssText) return;
      /* dark text in a dark design sits on a bright button: leave it dark */
      var keep = Array.prototype.filter.call(r.style, function (n) {
        if (/on-accent|on-gold/.test(n)) return true;
        var v = n === 'color' && r.style.color.match(/\d+/g);
        return v && Math.max(v[0], v[1], v[2]) < 70;
      }).map(function (n) { return [n, r.style.getPropertyValue(n), r.style.getPropertyPriority(n)]; });
      r.style.cssText = css;
      keep.forEach(function (k) { r.style.setProperty(k[0], k[1], k[2]); });
    });
  }
  function recolour() {
    Array.prototype.forEach.call(document.styleSheets, function (s) {
      if (done.has(s)) return;
      try { walk(s.cssRules); done.add(s); } catch (e) {}
    });
  }
  var first = mode();
  function apply() {
    var m = mode();
    if (root.getAttribute('data-theme') !== m) root.setAttribute('data-theme', m);
    if (root.style.colorScheme !== m) root.style.colorScheme = m;
    if (dark && m === 'light') recolour();
  }
  apply();
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ['data-theme', 'style'] });
  document.addEventListener('DOMContentLoaded', apply);
  document.addEventListener('load', apply, true);
  window.addEventListener('load', apply);
  /* recoloured rules cannot be turned back in place, so a change of mode reloads those screens */
  function changed() { if (dark && mode() !== first) location.reload(); else apply(); }
  window.addEventListener('storage', changed);
  window.addEventListener('pageshow', changed);
  mq.addEventListener && mq.addEventListener('change', changed);
  window.addEventListener('genesis:appearance', changed);
})();
