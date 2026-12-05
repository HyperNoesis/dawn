/* Genesis splash (v1.14, "First Light"). One champagne point ignites on the gold wedge, contour rings of light ripple out of it (canvas),
 * the Q is drawn in by a comet, the gold wedge pours in, the wordmark settles letter by letter, a few honest status lines resolve,
 * then the ring opens like an iris onto the page. Returning visitors with an account or a guest studio are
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
  var WORD = 'Genesis'.split('');
  el.innerHTML = '<div class="gs-bg" aria-hidden="true"><div class="gs-light"></div><div class="gs-floor"></div><canvas class="gs-rings"></canvas><div class="gs-grain"></div></div>' +
    '<div class="gs-rim" aria-hidden="true"></div>' +
    '<div class="gs-center"><div class="gs-lens" aria-hidden="true"><span class="gs-halo"></span><div class="gs-mark"><span class="gs-streak"></span><span class="gs-ignite"></span>' +
    '<div class="gs-reveal"><img class="gs-q gs-ivory" src="assets/genesis-q-ivory.svg" alt="" decoding="async"></div>' +
    '<div class="gs-gold"><img class="gs-q gs-goldimg" src="assets/genesis-q-gold.svg" alt="" decoding="async"></div><span class="gs-shine"></span></div></div>' +
    '<div class="gs-word" aria-hidden="true">' + WORD.map(function (c) { return '<i>' + c + '</i>'; }).join('') + '</div>' +
    '<div class="gs-line"><span class="gs-txt"></span></div>' +
    '<div class="gs-pips" aria-hidden="true">' + lines.map(function () { return '<i></i>'; }).join('') + '</div></div>';
  var mark = el.querySelector('.gs-mark'), rim = el.querySelector('.gs-rim'), shine = el.querySelector('.gs-shine');
  var imgI = el.querySelector('.gs-ivory'), imgG = el.querySelector('.gs-goldimg'), gold = el.querySelector('.gs-gold'), ignite = el.querySelector('.gs-ignite'), streak = el.querySelector('.gs-streak'), lightEl = el.querySelector('.gs-light');
  var canvas = el.querySelector('.gs-rings'), letters = [].slice.call(el.querySelectorAll('.gs-word i')), word = el.querySelector('.gs-word');
  var center = el.querySelector('.gs-center'), txt = el.querySelector('.gs-txt'), pips = [].slice.call(el.querySelectorAll('.gs-pips i'));
  root.appendChild(el);               // child of <html>, not <body>, so aria-hidden on the page never hides the splash
  imgI.addEventListener('error', function () { mark.style.display = 'none'; });   // logo missing: the wordmark still carries it
  /* Handed over: the page behind may show again (js/splash-route.js hides it, ink, until this overlay is on screen). */
  root.className = root.className.replace(/\bgs-pending\b/g, '').trim();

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
  var RING_R = 0.38;                                     // mid radius of the Q ring, as a fraction of the logo width (where the comet rides)

  function finish() {
    if (done) return; done = true;
    window.removeEventListener('pointermove', onPointer); window.removeEventListener('deviceorientation', onTilt);
    cancelAnimationFrame(raf); clearTimeout(hardTimer);
    safe(function () { if (el.parentNode) el.parentNode.removeChild(el); });
    safe(function () { if (inertTarget) inertTarget.removeAttribute('aria-hidden'); });
    safe(function () { root.className = root.className.replace(/\bgs-pending\b/g, '').trim(); });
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
  function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function seg(t, a, b) { return b > a ? clamp01((t - a) / (b - a)) : (t >= b ? 1 : 0); }     // 0..1 progress of t inside [a, b]
  function ease(x) { return 1 - Math.pow(1 - x, 3); }
  function easeOut5(x) { return 1 - Math.pow(1 - x, 5); }
  function easeIO(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }   // the iris gathers, then opens fast
  /* Animation time that advances at most MAX_STEP_MS per frame: if the main thread stalls (a heavy page loading behind the splash),
     each stage is still seen instead of being skipped. One clock drives the whole splash, so the rings keep moving through the exit. */
  function clock() { var last = 0, acc = 0; return function (ts) { if (!last) last = ts; acc += Math.min(Math.max(ts - last, 0), MAX_STEP_MS); last = ts; return acc; }; }
  var mainClock = clock();

  /* ---------------- contour rings (one canvas) ----------------
   * Closed, gently wobbling rings grow out of the mark, drawn lighter the further they are. A linear gradient (bright at the top, where the
   * key light is) is the only colour. Deterministic (sines, no random), so every run looks the same. Lite phones: fewer rings, fewer
   * points, 1x pixels and every other frame. A comet (a small bright point) rides the Q ring while it is being drawn. */
  var g2 = safe(function () { return canvas.getContext('2d'); });
  var NR = lite ? 5 : 9, NP = lite ? 44 : 84;
  var dpr = Math.min(window.devicePixelRatio || 1, lite ? 1 : 2);
  var cw = 0, ch = 0, ox0 = 0, oy0 = 0, mw = 0, ringGrad = null, ringFrame = 0;
  function measure() {
    cw = innerWidth; ch = innerHeight;
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    var rc = mark.getBoundingClientRect();
    mw = rc.width; ox0 = rc.left + rc.width * cx; oy0 = rc.top + rc.height * cy;
    if (g2) {
      g2.setTransform(dpr, 0, 0, dpr, 0, 0);
      ringGrad = g2.createLinearGradient(0, oy0 - mw * 2.6, 0, oy0 + mw * 2.6);
      ringGrad.addColorStop(0, 'rgba(232,198,144,1)'); ringGrad.addColorStop(0.5, 'rgba(214,173,112,.55)'); ringGrad.addColorStop(1, 'rgba(176,138,92,.14)');
    }
  }
  function noise(a, k, t) {            // smooth, repeatable radial wobble in -1..1
    return 0.5 * Math.sin(2 * a + k * 0.42 + t * 0.00045) + 0.32 * Math.sin(3 * a - k * 0.55 - t * 0.0006) + 0.18 * Math.sin(5 * a + k * 0.3 + t * 0.0009);   // neighbouring rings move together, so contours never cross
  }
  /* t = splash time (ms), sp = comet progress 0..1 (or -1 for none), xp = exit progress 0..1 */
  function drawRings(t, sp, deg, xp) {
    if (!g2 || !ringGrad) return;
    g2.clearRect(0, 0, cw, ch);
    var S = T.sweep || 1, birth0 = S * 0.06, gap = S * 0.085, grow = S * 1.4;
    var spread = 1 + easeIO(xp) * 2.2;                                // on exit the rings are carried outward with the iris
    var fadeAll = 1 - clamp01(xp * 1.15);
    g2.lineJoin = 'round'; g2.strokeStyle = ringGrad;
    for (var k = 0; k < NR; k++) {
      var gk = easeOut5(seg(t, birth0 + k * gap, birth0 + k * gap + grow));
      if (gk <= 0.002) continue;
      var rk = mw * (0.62 + 0.21 * Math.pow(k, 1.12));
      var amp = rk * (0.03 + 0.04 * (k / NR)) * (0.5 + 0.5 * gk);
      var R = rk * (0.34 + 0.66 * gk) * spread;
      var a = (0.5 - 0.34 * (k / NR)) * gk * fadeAll * (0.78 + 0.22 * Math.sin(t * 0.0016 - k * 0.8));
      if (a <= 0.004) continue;
      g2.beginPath();
      for (var j = 0; j <= NP; j++) {
        var th = (j / NP) * Math.PI * 2, rr = R + amp * noise(th, k, t);
        var x = ox0 + rr * Math.sin(th), y = oy0 - rr * Math.cos(th);
        if (j) g2.lineTo(x, y); else g2.moveTo(x, y);
      }
      g2.closePath();
      if (!lite) { g2.globalAlpha = a * 0.28; g2.lineWidth = 5; g2.stroke(); }          // soft under-glow
      g2.globalAlpha = a; g2.lineWidth = k < 2 ? 1.5 : 1.1; g2.stroke();
    }
    g2.globalAlpha = 1;
    if (sp >= 0 && sp < 1 && !lite) {                                  // the comet: a small hot point on the Q ring, with a short tail
      var rad = mw * RING_R;
      for (var q = 0; q < 6; q++) {
        var da = (deg - q * 5.5) * Math.PI / 180, px = ox0 + rad * Math.sin(da), py = oy0 - rad * Math.cos(da);
        var rr2 = mw * (0.095 - q * 0.012), gr = g2.createRadialGradient(px, py, 0, px, py, rr2);
        gr.addColorStop(0, 'rgba(255,246,228,' + (0.95 - q * 0.15) + ')'); gr.addColorStop(0.35, 'rgba(232,198,144,' + (0.5 - q * 0.07) + ')'); gr.addColorStop(1, 'rgba(214,173,112,0)');
        g2.fillStyle = gr; g2.beginPath(); g2.arc(px, py, rr2, 0, 6.2832); g2.fill();
      }
    }
  }

  /* ---------------- one frame of the whole composition ---------------- */
  function applyAt(t, xp) {
    var S = T.sweep || 1;
    /* ignition on the gold wedge: lights first, then dims to a steady glow once the wedge is filled */
    var ig = ease(seg(t, 0, S * 0.32)), gp = ease(seg(t, S * 0.52, S * 1.02));
    ignite.style.opacity = (ig * (1 - 0.5 * gp)).toFixed(3);
    ignite.style.transform = 'translate(-50%,-50%) scale(' + (0.12 + 0.88 * ig + 0.28 * gp).toFixed(3) + ')';
    /* the Q ring, drawn by a conic sweep with a comet at its head */
    var sp = seg(t, S * 0.1, S), deg = ease(sp) * 372;
    mark.style.setProperty('--gs-sw', deg.toFixed(1) + 'deg');
    if (sp >= 0.66 && !shine.classList.contains('on')) shine.classList.add('on');
    /* the gold wedge pours in along the slash */
    gold.style.opacity = gp > 0 ? '1' : '0';
    mark.style.setProperty('--gs-g', gp.toFixed(3));
    /* the lens streak: one flash through the ring's centre as the Q completes */
    var sq = seg(t, S * 0.92, S * 1.5);
    streak.style.opacity = (Math.sin(Math.PI * sq) * 0.9).toFixed(3);
    streak.style.transform = 'scaleX(' + (0.12 + 0.88 * ease(sq)).toFixed(3) + ')';
    /* the wordmark settles: letters start spread out from the centre and soft, and close up */
    var n = letters.length, mid = (n - 1) / 2, fs = parseFloat(getComputedStyle(word).fontSize) || 16;
    for (var i = 0; i < n; i++) {
      var lp = easeOut5(seg(t, S * 0.5 + i * S * 0.045, S * 0.5 + i * S * 0.045 + S * 0.78));
      var st = letters[i].style;
      st.opacity = lp.toFixed(3);
      st.transform = 'translate3d(' + ((i - mid) * fs * 0.55 * (1 - lp)).toFixed(2) + 'px,' + (6 * (1 - lp)).toFixed(2) + 'px,0)';
      if (!lite) st.filter = lp < 0.98 ? 'blur(' + (5 * (1 - lp)).toFixed(2) + 'px)' : 'none';
    }
    if (!(lite && (++ringFrame & 1))) drawRings(t, sp < 1 && sp > 0 ? sp : -1, deg, xp || 0);
    return sp;
  }
  /* Depth: the key light and the rings drift a few pixels against the pointer (desktop) or the phone's tilt (Android; never iOS, whose
     tilt sensor asks for a permission, and nothing here ever asks). Smoothed, compositor-only, off on lite phones and reduced motion. */
  var tx = 0, ty = 0, cxp = 0, cyp = 0, parallax = !lite && !reduced;
  function onPointer(e) { tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2; }
  function onTilt(e) { if (e.gamma == null) return; tx = Math.max(-1, Math.min(1, e.gamma / 30)); ty = Math.max(-1, Math.min(1, (e.beta - 50) / 30)); }
  if (parallax) {
    window.addEventListener('pointermove', onPointer, { passive: true });
    if (window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission !== 'function') window.addEventListener('deviceorientation', onTilt, { passive: true });
  }
  function drift() {
    if (!parallax) return;
    cxp += (tx - cxp) * 0.08; cyp += (ty - cyp) * 0.08;
    lightEl.style.transform = 'translate3d(' + (cxp * 14).toFixed(2) + 'px,' + (cyp * 10).toFixed(2) + 'px,0)';
    canvas.style.transform = 'translate3d(' + (cxp * -7).toFixed(2) + 'px,' + (cyp * -5).toFixed(2) + 'px,0)';
  }
  function showFinal() {                                           // reduced motion: the finished composition, no movement
    mark.style.setProperty('--gs-sw', '372deg'); mark.style.setProperty('--gs-g', '1'); gold.style.opacity = '1';
    ignite.style.opacity = '0.4'; ignite.style.transform = 'translate(-50%,-50%) scale(1)';
    letters.forEach(function (l) { l.style.opacity = '1'; l.style.transform = 'none'; });
    drawRings(4000, -1, 372, 0);
  }

  function beginExit(now) {
    if (exiting) return; exiting = true;
    if (T.exitKind === 'fade') {
      el.classList.add('gs-out');
      setTimeout(finish, T.exit + 40);
      return;
    }
    var rc = mark.getBoundingClientRect();                 // open the iris exactly at the ring's centre
    var ox = rc.left + rc.width * cx, oy = rc.top + rc.height * cy;
    var r0 = rc.width * 0.27;                              // start from the size of the ring's hole, so the lens itself opens
    var maxR = Math.hypot(Math.max(ox, innerWidth - ox), Math.max(oy, innerHeight - oy)) + 24;
    el.style.setProperty('--gs-ox', ox.toFixed(1) + 'px');
    el.style.setProperty('--gs-oy', oy.toFixed(1) + 'px');
    el.classList.add('gs-iris');
    var xStart = -1;
    (function step(ts) {
      if (done) return;
      var t = mainClock(ts); if (xStart < 0) xStart = t;
      var p = Math.min(1, (t - xStart) / T.exit), e = easeIO(p), r = r0 + e * (maxR - r0);
      el.style.setProperty('--gs-r', r.toFixed(1) + 'px');
      var d2 = (r * 2).toFixed(1) + 'px';
      rim.style.width = d2; rim.style.height = d2;
      rim.style.transform = 'translate(' + (ox - r).toFixed(1) + 'px,' + (oy - r).toFixed(1) + 'px)';
      rim.style.opacity = String(Math.max(0, 1 - p * 1.25));
      /* the mark leaves first and quickly, a small push towards the viewer, so no ghost of it is left over the page */
      center.style.opacity = String(Math.max(0, 1 - p * 3.2));
      center.style.transform = 'translateY(-50%) scale(' + (1 + Math.min(1, p * 3.2) * 0.08).toFixed(3) + ')';
      drawRings(t, -1, 372, p); drift();
      if (p < 1) raf = requestAnimationFrame(step); else finish();
    })(now || performance.now());
  }

  function frame(ts) {
    if (done) return;
    var t = mainClock(ts);
    applyAt(t, 0); drift();
    var idx = lines.length ? Math.min(lines.length - 1, Math.floor(Math.max(0, t - T.sweep * 0.55) / ((T.hold - T.sweep * 0.55) / lines.length))) : -1;
    if (t >= T.sweep * 0.55 && idx >= 0) setLine(idx);
    if (!exiting && t >= startExitAt) { beginExit(ts); return; }
    if (!exiting) raf = requestAnimationFrame(frame);
  }

  function go() {
    el.classList.add('gs-on');
    startExitAt = T.hold;
    measure();
    if (reduced) { showFinal(); if (lines.length) setLine(lines.length - 1); }
    raf = requestAnimationFrame(frame);
    setTimeout(function () { if (!done && !exiting) measure(); }, 380);     // fonts may have settled the layout by now
  }
  window.addEventListener('resize', function () { if (!done && !exiting) measure(); }, { passive: true });

  /* Tap, click or key = skip ahead. Never blocks: the page underneath is already loading. */
  function skip() {
    if (done || exiting) return;
    startExitAt = 0; T.exit = Math.min(T.exit, 300);
    if (!raf) beginExit(performance.now());
  }
  el.addEventListener('pointerdown', skip, { passive: true });
  d.addEventListener('keydown', skip, { once: true });

  /* Start the timeline once both mark layers are decoded (or after 250 ms), so nothing plays over an empty box. */
  var started = false;
  function startOnce() { if (started) return; started = true; go(); }
  if (imgI.decode && imgG.decode) Promise.all([imgI.decode(), imgG.decode()]).then(startOnce, startOnce); else imgI.addEventListener('load', startOnce);
  setTimeout(startOnce, 250);
})();
