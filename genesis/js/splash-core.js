/* Genesis splash + smart entry routing (v1.10). Pure logic, no DOM, so it can be unit tested in node (tools/unit/splash-core.test.js).
 * decide(state) answers three questions for the page that is loading: show the splash here, which version of it ('full' about 2 s for a
 * first-ever visit, 'short' about 1 s after that), and should the visitor be sent straight to their studio instead of the landing page.
 * A redirect happens BEFORE the landing page loads (js/splash-route.js runs first in <head>), and the splash then plays on Home, so a
 * returning visitor never downloads the landing page or its 3D scene just to leave it.
 * Honesty rules: the splash only ever says things that are true (device check, camera support, who you are signed in as).
 * It never starts the camera, never asks for a permission and never downloads a model. */
(function (root) {
  'use strict';
  var VS = root.VS = root.VS || {};

  /* Product switch. false (for now, while Genesis is used in the browser): EVERYONE sees splash -> landing page.
   * true: returning accounts and guest studios skip the landing page and go straight to Home (logic below is kept and tested).
   * ?route=1 turns it on for one visit, for testing. */
  var ROUTE_RETURNING = false;

  var KEYS = { seen: 'g_splash_seen', visits: 'g_visits', handoff: 'g_splash_handoff', guest: 'vs_guest', session: 'vs_session' };

  function parseParams(search) {
    var out = {}, s = String(search || '').replace(/^\?/, '');
    (s ? s.split('&') : []).forEach(function (kv) {
      if (!kv) return;
      var i = kv.indexOf('='), k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i)), v = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1));
      out[k] = v === '' ? '1' : v;
    });
    return {
      stay: out.stay === '1', nosplash: out.nosplash === '1', force: out.splash === 'force', guest: out.guest === '1', route: out.route === '1'
    };
  }

  /** Same rule the landing page already uses to switch on its lite look. */
  function isLite(env) {
    env = env || {};
    if (env.saveData) return true;
    if (env.deviceMemory && env.deviceMemory <= 4) return true;
    if (env.coarsePointer && env.hardwareConcurrency && env.hardwareConcurrency <= 4) return true;
    return false;
  }

  function pageKind(pathname) {
    var p = String(pathname || '/').split('?')[0].split('#')[0];
    var leaf = p.slice(p.lastIndexOf('/') + 1).toLowerCase();
    if (leaf === '' || leaf === 'index.html' || leaf === 'landing.html') return 'landing';
    if (leaf === 'home.html') return 'home';
    return 'other';
  }

  /** Is there a signed-in account on this device? Only a HINT read from storage (no network, no await), so the landing page can route
   *  instantly. If the hint is stale, home.html's own check sends the visitor to the sign-in page, which is a safe fallback. */
  function hasAccountHint(store, nowMs) {
    if (!store) return false;
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    try {
      var local = store.getItem(KEYS.session);
      if (local) { var o = JSON.parse(local); if (o && o.email) return true; }
    } catch (e) {}
    try {
      var n = store.length || 0;
      for (var i = 0; i < n; i++) {
        var k = store.key(i);
        if (!k || !/^sb-.+-auth-token$/.test(k)) continue;
        var s = JSON.parse(store.getItem(k) || 'null');
        if (!s || typeof s !== 'object') continue;
        var sess = s.currentSession || s;
        if (!sess || typeof sess.access_token !== 'string' || !sess.access_token) continue;
        var exp = typeof sess.expires_at === 'number' ? sess.expires_at * 1000 : 0;
        if (!exp || exp > now || sess.refresh_token) return true;
      }
    } catch (e) {}
    return false;
  }

  /** state: { page, params, hasAccount, isGuest, visits, standalone, referrerSameOrigin, seenThisSession, handoff, automation }
   *  handoff = 'full' | 'short' | null (set by the landing page when it sent the visitor on to Home).
   *  returns { show, mode: 'full'|'short'|'none', go: url|null, reason }. go set means "navigate now, the splash plays on arrival". */
  function decide(s) {
    s = s || {};
    var p = s.params || {};
    var none = function (reason) { return { show: false, mode: 'none', go: null, reason: reason }; };
    if (p.nosplash) return none('nosplash');
    /* A handoff only exists if the landing page really decided to run the splash, so Home always honours it. */
    if (s.page === 'home' && s.handoff) return { show: true, mode: s.handoff === 'full' ? 'full' : 'short', go: null, reason: 'handoff from landing' };
    if (s.automation && !p.force) return none('automation');
    if (s.page === 'home') {
      if (s.standalone && !s.seenThisSession) return { show: true, mode: 'short', go: null, reason: 'installed app cold start' };
      return none('home in a tab');
    }
    if (s.page !== 'landing') return none('not an entry page');

    var firstEver = !(s.visits > 0);
    var mode = firstEver ? 'full' : 'short';
    var stay = !!(p.stay || s.referrerSameOrigin);          // came from inside the app (logo click) or asked to stay: show the landing page
    var go = null, why = 'landing';
    if (!stay && (s.route || p.route)) {
      if (s.hasAccount) { go = 'home.html'; why = 'signed-in account'; }
      else if (p.guest) { go = 'home.html?guest=1'; why = 'guest link'; }
      else if (s.isGuest) { go = 'home.html'; why = 'returning guest'; }
    }
    if (go) return { show: false, mode: mode, go: go, reason: why };
    if (s.seenThisSession) return none('already shown this session');
    return { show: true, mode: mode, go: null, reason: why };
  }

  /** Timeline in ms. exitKind 'iris' = circular reveal, 'fade' = cheap opacity (phones in lite mode, reduced motion). */
  function timings(mode, o) {
    o = o || {};
    var t;
    if (o.reduced) t = { sweep: 0, hold: 350, exit: 250 };
    else if (mode === 'full') t = { sweep: 1000, hold: 1300, exit: 360 };    // v2: about 1.7 s (was 2.8 s). Android's own guidance is to keep a splash animation near one second.
    else t = { sweep: 520, hold: 650, exit: 300 };                           // returning visitor: under a second
    t.exitKind = (o.reduced || o.lite) ? 'fade' : 'dolly';                   // 'dolly': the camera moves through the mark; 'fade' for lite phones and reduced motion
    if (t.exitKind === 'fade' && !o.reduced) t.exit = Math.min(t.exit, 340);
    return t;
  }

  /** The status lines. Every line is a real check, nothing is pretend loading. One calm line on a first visit (v1.14: three lines went by
   *  too fast to read); a real problem with the camera is the only thing that earns a second line, because the visitor needs to know. */
  function statusLines(mode, env, st) {
    env = env || {}; st = st || {};
    var you = st.hasAccount ? 'Welcome back' : st.isGuest ? 'Your guest studio is ready' : 'Setting your stage';
    if (mode === 'short') return [you];
    var problem = !env.secureContext ? 'Camera needs a secure (https) connection'
      : !env.hasMediaDevices ? 'Camera is not supported in this browser' : '';
    return problem ? [problem, you] : [you];
  }

  /** Builds the decide() state from real browser objects (kept here so tests can feed fakes). */
  function stateFrom(env) {
    env = env || {};
    var store = env.localStorage, sess = env.sessionStorage;
    var visits = 0, seen = false, handoff = null, guest = false;
    try { visits = parseInt(store.getItem(KEYS.visits) || '0', 10) || 0; } catch (e) {}
    try { seen = sess.getItem(KEYS.seen) === '1'; } catch (e) {}
    try { var h = sess.getItem(KEYS.handoff); handoff = (h === 'full' || h === 'short') ? h : (h ? 'short' : null); } catch (e) {}
    try { guest = store.getItem(KEYS.guest) === '1'; } catch (e) {}
    var sameOrigin = false;
    try { sameOrigin = !!env.referrer && new URL(env.referrer, env.href || 'http://x/').origin === new URL(env.href || 'http://x/').origin; } catch (e) {}
    return {
      page: pageKind(env.pathname), params: parseParams(env.search),
      hasAccount: hasAccountHint(store, env.now), isGuest: guest, visits: visits,
      route: ROUTE_RETURNING, standalone: !!env.standalone, referrerSameOrigin: sameOrigin, seenThisSession: seen, handoff: handoff, automation: !!env.automation
    };
  }

  VS.SplashCore = { ROUTE_RETURNING: ROUTE_RETURNING, KEYS: KEYS, parseParams: parseParams, isLite: isLite, pageKind: pageKind, hasAccountHint: hasAccountHint,
    decide: decide, timings: timings, statusLines: statusLines, stateFrom: stateFrom };
  if (typeof module !== 'undefined' && module.exports) module.exports = { VS: VS };
})(typeof self !== 'undefined' ? self : this);
