/* Where to go after signing in (live plan step 0.2), so an invite survives sign-up, an email link or Google.
 * The wanted page travels two ways: ?next= on auth.html (works when the email link opens in another browser) and a short-lived
 * note in localStorage (works when the way back drops the query, as Google does). Only pages on the list below, never an outside address.
 * js/guard.js writes the same note; it runs before this file loads, so it writes the key itself. Used by auth.html and js/keep.js. */
(function (root) {
  'use strict';
  var KEY = 'g_next', TTL = 24 * 60 * 60 * 1000;
  var PAGE = /^(studio|home|me|library|projects|image|mix|environments|editor|editor-pro|audio|call|live|class|profile|subscription|settings|downloads)\.html(\?[A-Za-z0-9_=&.%-]{0,120})?$/;

  function valid(page) { return typeof page === 'string' && PAGE.test(page) ? page : ''; }
  function fromSearch(search) {
    try { return valid(new URLSearchParams(search || '').get('next')); } catch (e) { return ''; }
  }
  function store() { try { return root.localStorage; } catch (e) { return null; } }

  function remember(page, s, now) {
    s = s || store(); page = valid(page);
    if (!s || !page) return;
    try { s.setItem(KEY, JSON.stringify({ p: page, t: now == null ? Date.now() : now })); } catch (e) { /* private mode */ }
  }
  function saved(s, now) {
    s = s || store(); if (!s) return '';
    try {
      var v = JSON.parse(s.getItem(KEY) || 'null'), age = (now == null ? Date.now() : now) - (v && v.t);
      return v && age >= 0 && age < TTL ? valid(v.p) : '';
    } catch (e) { return ''; }
  }
  /* The page this visit should end on, or ''. The address wins over the note. */
  function peek(search, s, now) { return fromSearch(search) || saved(s, now); }
  /* Same, and forget the note: call it at the moment of leaving for that page. */
  function take(search, s, now) {
    var page = peek(search, s, now);
    s = s || store();
    try { if (s) s.removeItem(KEY); } catch (e) {}
    return page;
  }
  /* The address to put in a confirmation or sign-in email: auth.html on this site, carrying the wanted page.
   * '' inside the Android app (https://localhost), where an email link cannot come back: Supabase then uses its Site URL. */
  function emailRedirect(loc, s, now) {
    if (!loc || !/^https?:$/.test(loc.protocol) || (loc.protocol === 'https:' && loc.hostname === 'localhost')) return '';
    var page = peek(loc.search, s, now);
    return loc.origin + loc.pathname.replace(/[^/]*$/, '') + 'auth.html' + (page ? '?next=' + encodeURIComponent(page) : '');
  }

  var api = { KEY: KEY, TTL: TTL, valid: valid, remember: remember, saved: saved, peek: peek, take: take, emailRedirect: emailRedirect };
  root.VS = root.VS || {};
  root.VS.returnTo = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
