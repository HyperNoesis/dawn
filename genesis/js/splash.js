/* Genesis splash (v1.11). The Q-mark is treated as a lens: the ring is drawn in, a champagne key light sweeps across it, a few honest
 * status lines resolve, then the ring opens like an iris onto the page. Returning visitors with an account or a guest studio are
 * sent straight to Home by js/splash-route.js (before the landing page loads) and the same splash plays there, so it is one move.
 * Fail-open everywhere: any error, a tap, a key press or the hard time limit removes the overlay. Never starts the camera. */
(function () {
  'use strict';
  var Core = window.VS && window.VS.SplashCore;
  if (!Core) return;
  var d = document, root = d.documentElement;
  var HARD_LIMIT_MS = 3500;            // absolute ceiling: the overlay is always gone by then, whatever the page behind is doing
  var MAX_STEP_MS = 100;              // a long frame (heavy page behind) never makes the animation skip a stage

  function mm(q) { try { return !!(window.matchMedia && window.matchMedia(q).matches); } catch (e) { return false; } }
  function safe(fn) { try { return fn(); } catch (e) { return undefined; } }

  var nav = navigator, conn = nav.connection || {};
  var env = window.__gsEnv || {
    localStorage: safe(function () { return window.localStorage; }), sessionStorage: safe(function () { return window.sessionStorage; }),
    pathname: location.pathname, search: location.search, href: location.href, referrer: d.referrer, now: Date.now(),
    standalone: mm('(display-mode: standalone)') || nav.standalone === true,
    automation: nav.webdriver === true,
    saveData: !!conn.saveData, deviceMemory: nav.deviceMemory, hardwareConcurrency: nav.hardwareConcurrency, coarsePointer: mm('(pointer:coarse)'),
    secureContext: window.isSecureContext !== false, hasMediaDevices: !!(nav.mediaDevices && nav.mediaDevices.getUserMedia)
  };
  var state = window.__gsState || Core.stateFrom(env);
  var plan = window.__gsPlan || Core.decide(state);
  if (plan.go) {
    /* Redirect case. Normally js/splash-route.js (head) is already navigating; if it did not run (blocked or missing), do the same here. */
    if (!window.__gsPlan) {
      var ok = safe(function () { sessionStorage.setItem(Core.KEYS.handoff, plan.mode); return true; });
      if (ok) { window.__gsRedirecting = true; root.className += ' gs-leaving'; location.replace(plan.go); }
    }
    return;
  }
  safe(function () { sessionStorage.removeItem(Core.KEYS.handoff); });   // one-shot: consumed here, whatever was decided
  if (!plan.show) return;

  var K = Core.KEYS;
  var reduced = mm('(prefers-reduced-motion: reduce)');
  var lite = Core.isLite(env);
  var T = Core.timings(plan.mode, { lite: lite, reduced: reduced });
  var lines = Core.statusLines(plan.mode, env, state);
  if (reduced && lines.length > 1) lines = [lines[lines.length - 1]];   // no cycling under reduced motion: one still line

  safe(function () { sessionStorage.setItem(K.seen, '1'); });

  /* ---- overlay ---- */
  var el = d.createElement('div');
  el.className = 'g-splash' + (lite ? ' gs-lite' : '');
  el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.setAttribute('aria-label', 'Genesis is starting');
  el.innerHTML = '<div class="gs-bg" aria-hidden="true"><div class="gs-light"></div><div class="gs-floor"></div><div class="gs-grain"></div></div>' +
    '<div class="gs-rim" aria-hidden="true"></div>' +
    '<div class="gs-center"><div class="gs-lens" aria-hidden="true"><span class="gs-halo"></span><div class="gs-mark"><div class="gs-reveal">' +
    '<img class="gs-logo" src="assets/genesis-logo-atelier.png" alt="" decoding="async"><span class="gs-shine"></span></div></div></div>' +
    '<div class="gs-word">Genesis</div><div class="gs-line"><span class="gs-txt"></span></div>' +
    '<div class="gs-pips" aria-hidden="true">' + lines.map(function () { return '<i></i>'; }).join('') + '</div></div>';
  var mark = el.querySelector('.gs-mark'), rim = el.querySelector('.gs-rim'), logo = el.querySelector('.gs-logo'), shine = el.querySelector('.gs-shine');
  var center = el.querySelector('.gs-center'), txt = el.querySelector('.gs-txt'), pips = [].slice.call(el.querySelectorAll('.gs-pips i'));
  root.appendChild(el);               // child of <html>, not <body>, so aria-hidden on the page never hides the splash
  logo.addEventListener('error', function () { mark.style.display = 'none'; });   // logo missing: the wordmark still carries it

  /* While the splash is up the page behind is not read out or reachable. Always undone in finish(). */
  var inertTarget = d.body;
  safe(function () { if (inertTarget) inertTarget.setAttribute('aria-hidden', 'true'); });

  /* A hint for the next screen, only when data saver is off (tiny files, helps the first visit). */
  if (!env.saveData) {
    ['auth.html', 'home.html'].forEach(function (href) {
      safe(function () { var l = d.createElement('link'); l.rel = 'prefetch'; l.href = href; d.head.appendChild(l); });
    });
  }

  var done = false, exiting = false, raf = 0, startExitAt = Infinity, hardTimer = 0, lineIdx = -1;
  var cx = 0.5, cy = 0.42;                               // ring centre inside the logo box (matches the artwork)

  function finish() {
    if (done) return; done = true;
    cancelAnimationFrame(raf); clearTimeout(hardTimer);
    safe(function () { if (el.parentNode) el.parentNode.removeChild(el); });
    safe(function () { if (inertTarget) inertTarget.removeAttribute('aria-hidden'); });
    safe(function () { var n = parseInt(localStorage.getItem(K.visits) || '0', 10) || 0; localStorage.setItem(K.visits, String(n + 1)); });
  }
  hardTimer = setTimeout(finish, HARD_LIMIT_MS);
  window.addEventListener('pageshow', function (e) { if (e.persisted) finish(); });

  function setLine(i) {
    if (i === lineIdx || i >= lines.length) return; lineIdx = i;
    txt.classList.remove('on');
    setTimeout(function () { if (done) return; txt.textContent = lines[i]; txt.classList.add('on'); }, 90);
    pips.forEach(function (p, k) { p.classList.toggle('on', k <= i); });
  }
  function ease(x) { return 1 - Math.pow(1 - x, 3); }
  function easeIO(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }   // the iris gathers, then opens fast
  /* Animation time that advances at most MAX_STEP_MS per frame: if the main thread stalls (a heavy page loading behind the splash),
     each stage is still seen instead of being skipped. */
  function clock() { var last = 0, acc = 0; return function (ts) { if (!last) last = ts; acc += Math.min(Math.max(ts - last, 0), MAX_STEP_MS); last = ts; return acc; }; }

  function beginExit(now) {
    if (exiting) return; exiting = true;
    if (T.exitKind === 'fade') {
      el.classList.add('gs-out');
      setTimeout(finish, T.exit + 40);
      return;
    }
    var maxR = 0;
    var rc = mark.getBoundingClientRect();                 // open the iris exactly at the ring's centre
    var ox = rc.left + rc.width * cx, oy = rc.top + rc.height * cy;
    var r0 = rc.width * 0.27;                              // start from the size of the ring's hole, so the lens itself opens
    maxR = Math.hypot(Math.max(ox, innerWidth - ox), Math.max(oy, innerHeight - oy)) + 24;
    el.style.setProperty('--gs-ox', ox.toFixed(1) + 'px');
    el.style.setProperty('--gs-oy', oy.toFixed(1) + 'px');
    el.classList.add('gs-iris');
    var xc = clock();
    (function step(ts) {
      if (done) return;
      var p = Math.min(1, xc(ts) / T.exit), e = easeIO(p), r = r0 + e * (maxR - r0);
      el.style.setProperty('--gs-r', r.toFixed(1) + 'px');
      var d2 = (r * 2).toFixed(1) + 'px';
      rim.style.width = d2; rim.style.height = d2;
      rim.style.transform = 'translate(' + (ox - r).toFixed(1) + 'px,' + (oy - r).toFixed(1) + 'px)';
      rim.style.opacity = String(Math.max(0, 1 - p * 1.25));
      /* the mark leaves first and quickly, a small push towards the viewer, so no ghost of it is left over the page */
      center.style.opacity = String(Math.max(0, 1 - p * 3.2));
      center.style.transform = 'scale(' + (1 + Math.min(1, p * 3.2) * 0.08).toFixed(3) + ')';
      if (p < 1) raf = requestAnimationFrame(step); else finish();
    })(now || performance.now());
  }

  var mainClock = clock();
  function frame(ts) {
    if (done) return;
    var t = mainClock(ts);
    if (T.sweep > 0) {
      var sp = Math.min(1, t / T.sweep), deg = ease(sp) * 372;
      mark.style.setProperty('--gs-sw', deg.toFixed(1) + 'deg');
      if (sp >= 0.62 && !shine.classList.contains('on')) shine.classList.add('on');
    }
    var idx = lines.length ? Math.min(lines.length - 1, Math.floor(Math.max(0, t - T.sweep * 0.55) / ((T.hold - T.sweep * 0.55) / lines.length))) : -1;
    if (t >= T.sweep * 0.55 && idx >= 0) setLine(idx);
    if (!exiting && t >= startExitAt) { beginExit(ts); return; }
    if (!exiting) raf = requestAnimationFrame(frame);
  }

  function go() {
    el.classList.add('gs-on');
    startExitAt = T.hold;
    if (reduced) mark.style.setProperty('--gs-sw', '372deg');
    raf = requestAnimationFrame(frame);
  }

  /* Tap, click or key = skip ahead. Never blocks: the page underneath is already loading. */
  function skip() {
    if (done || exiting) return;
    startExitAt = 0; T.exit = Math.min(T.exit, 300);
    if (!raf) beginExit(performance.now());
  }
  el.addEventListener('pointerdown', skip, { passive: true });
  d.addEventListener('keydown', skip, { once: true });

  /* Start the timeline once the logo is decoded (or after 250 ms), so the sweep never plays over an empty box. */
  var started = false;
  function startOnce() { if (started) return; started = true; go(); }
  if (logo.decode) logo.decode().then(startOnce, startOnce); else logo.addEventListener('load', startOnce);
  setTimeout(startOnce, 250);
})();
