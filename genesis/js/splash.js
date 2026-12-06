/* Genesis splash (v2, "Depth"). The Q turns out of the dark as a solid object, the gold inlay slides home, a glint crosses the face, the wordmark
 * settles, and the camera moves through the mark into the page. Returning visitors with an account or a guest studio are sent straight to Home by
 * js/splash-route.js (before the landing page loads) and the same splash plays there, so it is one move.
 *
 * Built to stay smooth on cheap phones: the whole timeline is Web Animations on transform and opacity (the compositor runs them even when the main
 * thread is busy), nothing is drawn per frame, the heavy parts of the page behind (3D scene) wait until this is gone (window.__gsAfter), and the page
 * behind stays hidden until just before the exit so it is not painted while this plays.
 * Fail-open everywhere: any error, a tap, a key press or the hard time limit removes the overlay. Never starts the camera. */
(function () {
  'use strict';
  var Core = window.VS && window.VS.SplashCore;
  if (!Core) return;
  var d = document, root = d.documentElement;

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
  if (!plan.show) { window.__gsHold = false; return; }

  var K = Core.KEYS;
  var reduced = mm('(prefers-reduced-motion: reduce)');
  var lite = Core.isLite(env);
  var T = Core.timings(plan.mode, { lite: lite, reduced: reduced });
  var lines = Core.statusLines(plan.mode, env, state);
  if (reduced && lines.length > 1) lines = [lines[lines.length - 1]];
  var canAnimate = !!(d.createElement('div').animate);
  var k = (T.sweep || 0) / 1000;                       // 1 on a first visit, about half for a returning one: the same moves, quicker

  safe(function () { sessionStorage.setItem(K.seen, '1'); });

  /* ---- overlay ---- */
  var el = d.createElement('div');
  el.className = 'g-splash gs-pre' + (lite ? ' gs-lite' : '');
  el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.setAttribute('aria-label', 'Genesis is starting');
  var WORD = 'Genesis'.split('');
  var MOTES = [[12, 62, 5, 0, 3.1], [24, 48, 9, -1.1, 2.6], [33, 70, -6, -.4, 3.4], [44, 58, 7, -2, 2.9], [56, 66, -8, -.8, 3.2], [66, 50, 6, -1.6, 2.7], [76, 72, -5, -2.4, 3.3], [86, 56, 8, -.2, 2.8], [18, 34, -7, -1.9, 3.0], [70, 30, 5, -1.3, 3.5]];
  el.innerHTML =
    '<div class="gs-bg" aria-hidden="true"></div>' +
    '<div class="gs-fx" aria-hidden="true"><div class="gs-cone"></div><div class="gs-beam"></div>' +
    '<div class="gs-orb a"></div><div class="gs-orb b"></div><div class="gs-orb c"></div>' +
    '<div class="gs-motes">' + MOTES.map(function (m) { return '<i style="left:' + m[0] + '%;top:' + m[1] + '%;--gs-dx:' + m[2] + 'px;animation-delay:' + m[3] + 's;animation-duration:' + m[4] + 's"></i>'; }).join('') + '</div>' +
    '<span class="gs-streak"></span></div>' +
    '<div class="gs-center"><div class="gs-exit">' +
    '<div class="gs-markbox" aria-hidden="true"><div class="gs-floor"></div><div class="gs-tilt"><div class="gs-idle"><div class="gs-group">' +
    '<span class="gs-halo"></span>' +
    '<span class="gs-ext e8"></span><span class="gs-ext e7"></span><span class="gs-ext e6"></span><span class="gs-ext e5"></span><span class="gs-ext e4"></span><span class="gs-ext e3"></span><span class="gs-ext e2"></span><span class="gs-ext e1"></span>' +
    '<img class="gs-face" src="assets/genesis-q-ivory.svg" alt="" decoding="async">' +
    '<div class="gs-glint"><i></i></div>' +
    '<div class="gs-goldw"><img class="gs-goldimg" src="assets/genesis-q-gold.svg" alt="" decoding="async"></div>' +
    '</div></div></div>' +
    '<div class="gs-reflect"><img src="assets/genesis-q-ivory.svg" alt=""><img src="assets/genesis-q-gold.svg" alt=""></div></div>' +
    '<div class="gs-word" aria-hidden="true">' + WORD.map(function (c) { return '<i>' + c + '</i>'; }).join('') + '</div>' +
    '<div class="gs-line"><span class="gs-txt"></span></div>' +
    '</div></div>';
  function q(s) { return el.querySelector(s); }
  var face = q('.gs-face'), goldImg = q('.gs-goldimg'), tilt = q('.gs-tilt'), fx = q('.gs-fx'), exitEl = q('.gs-exit'), txt = q('.gs-txt');
  var letters = [].slice.call(el.querySelectorAll('.gs-word i'));
  root.appendChild(el);               // child of <html>, not <body>, so aria-hidden on the page never hides the splash
  window.__gsHold = true;
  window.__gsReveal = reveal;
  if (window.__gsPendingTimer) clearTimeout(window.__gsPendingTimer);   // this script now owns the "page behind stays hidden" class
  face.addEventListener('error', function () { var m = q('.gs-markbox'); if (m) m.style.display = 'none'; });   // logo missing: the wordmark still carries it

  /* While the splash is up the page behind is not read out or reachable. Always undone in finish(). */
  function setInert(on) { safe(function () { var b = d.body; if (b) { if (on) b.setAttribute('aria-hidden', 'true'); else b.removeAttribute('aria-hidden'); } }); }
  setInert(true);
  d.addEventListener('DOMContentLoaded', function () { if (!done) setInert(true); });

  var done = false, exiting = false, hardTimer = 0, exitTimer = 0, revealTimer = 0, lineTimer = 0, lineIdx = -1, anims = [];

  function reveal() { safe(function () { root.className = root.className.replace(/\bgs-pending\b/g, '').trim(); }); }
  function finish() {
    if (done) return; done = true;
    window.removeEventListener('pointermove', onPointer); window.removeEventListener('deviceorientation', onTilt);
    clearTimeout(hardTimer); clearTimeout(exitTimer); clearTimeout(revealTimer); clearTimeout(lineTimer);
    anims.forEach(function (a) { safe(function () { a.cancel(); }); });
    safe(function () { if (el.parentNode) el.parentNode.removeChild(el); });
    setInert(false); reveal();
    safe(function () { var n = parseInt(localStorage.getItem(K.visits) || '0', 10) || 0; localStorage.setItem(K.visits, String(n + 1)); });
    window.__gsHold = false;
    safe(function () { window.dispatchEvent(new Event('gs:done')); });
  }
  hardTimer = setTimeout(finish, T.hold + T.exit + 900);   // absolute ceiling: gone by then, whatever the page behind is doing
  window.addEventListener('pageshow', function (e) { if (e.persisted) finish(); });

  function setLine(i) {
    if (i === lineIdx || i >= lines.length) return; lineIdx = i;
    txt.classList.remove('on');
    setTimeout(function () { if (done) return; txt.textContent = lines[i]; txt.classList.add('on'); }, 90);
  }

  /* ---- the way in: Web Animations on transform / opacity only ---- */
  var EXPO = 'cubic-bezier(.16,1,.3,1)', SOFT = 'cubic-bezier(.22,.8,.24,1)';
  function A(node, frames, ms, delay, ease) {
    if (!canAnimate || !node) return null;
    var a = safe(function () { return node.animate(frames, { duration: Math.max(1, ms * k), delay: delay * k, easing: ease || EXPO, fill: 'backwards' }); });
    if (a) anims.push(a); return a;
  }
  function playIn() {
    if (reduced || !canAnimate) return;
    A(q('.gs-cone'), [{ opacity: 0 }, { opacity: 1 }], 800, 0, SOFT);
    A(q('.gs-floor'), [{ opacity: 0 }, { opacity: 1 }], 900, 300, SOFT);
    A(q('.gs-halo'), [{ opacity: 0, transform: 'translateZ(-44px) scale(.5)' }, { opacity: 1, transform: 'translateZ(-44px) scale(1.1)', offset: .7 }, { opacity: .85, transform: 'translateZ(-44px) scale(1)' }], 1150, 120, SOFT);
    if (!lite) {
      A(q('.gs-beam'), [{ opacity: 0 }, { opacity: 1 }], 1000, 60, SOFT);
      [].forEach.call(el.querySelectorAll('.gs-orb'), function (o, i) { A(o, [{ opacity: 0 }, { opacity: .9 }], 1200, 150 + i * 120, SOFT); });
      A(q('.gs-motes'), [{ opacity: 0 }, { opacity: 1 }], 900, 350, SOFT);
      A(q('.gs-reflect'), [{ opacity: 0 }, { opacity: .2 }], 800, 420, SOFT);
      A(q('.gs-glint i'), [{ transform: 'translateX(-130%)' }, { transform: 'translateX(270%)' }], 800, 720, 'cubic-bezier(.4,.1,.2,1)');
      A(q('.gs-streak'), [{ opacity: 0, transform: 'scaleX(.1)' }, { opacity: .85, transform: 'scaleX(.7)', offset: .45 }, { opacity: 0, transform: 'scaleX(1)' }], 760, 760, SOFT);
    }
    /* the Q turns out of the dark, a solid object, and settles square to us */
    /* (opacity is animated on the box that holds the 3D scene, never on the turning group itself: opacity below 1 on an element inside a 3D
       scene flattens it, and the thickness of the Q would vanish for the whole turn) */
    A(q('.gs-markbox'), [{ opacity: 0 }, { opacity: 1 }], 300, 0, 'ease-out');
    A(q('.gs-group'), lite
      ? [{ transform: 'translate3d(0,8px,0) scale(.92)' }, { transform: 'none' }]
      : [{ transform: 'translate3d(0,8px,-180px) rotateX(16deg) rotateY(-74deg) scale(.86)' }, { transform: 'none' }], 1200, 0, 'cubic-bezier(.2,.62,.14,1)');
    /* the gold inlay slides home along the slash, a touch after the body, with a hair of overshoot */
    A(q('.gs-goldw'), [{ opacity: 0, transform: 'translateZ(7px) translate3d(-34%,30%,70px) scale(.85)' }, { opacity: 1, offset: .3 }, { opacity: 1, transform: 'translateZ(7px)' }], 700, 340, 'cubic-bezier(.2,.9,.25,1.12)');
    letters.forEach(function (l, i) { A(l, [{ opacity: 0, transform: 'translate3d(0,13px,0)' }, { opacity: 1, transform: 'none' }], 580, 520 + i * 55); });
  }

  /* ---- depth: the mark and the light shift a few degrees / pixels against the pointer (desktop) or the phone's tilt (Android; never iOS, whose
     tilt sensor asks for a permission, and nothing here ever asks). Smoothed, only runs while something moves, off on lite phones and reduced motion. ---- */
  var tx = 0, ty = 0, cx = 0, cy = 0, raf = 0, parallax = !lite && !reduced;
  function tick() {
    raf = 0; cx += (tx - cx) * 0.12; cy += (ty - cy) * 0.12;
    tilt.style.transform = 'rotateX(' + (-cy * 6).toFixed(2) + 'deg) rotateY(' + (cx * 9).toFixed(2) + 'deg)';
    fx.style.transform = 'translate3d(' + (cx * -12).toFixed(2) + 'px,' + (cy * -9).toFixed(2) + 'px,0)';
    if (Math.abs(tx - cx) + Math.abs(ty - cy) > 0.002 && !done) raf = requestAnimationFrame(tick);
  }
  function kick() { if (!raf) raf = requestAnimationFrame(tick); }
  function onPointer(e) { tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2; kick(); }
  var b0 = null, g0 = 0;
  function onTilt(e) { if (e.gamma == null || e.beta == null) return; if (b0 === null) { b0 = e.beta; g0 = e.gamma; } tx = Math.max(-1, Math.min(1, (e.gamma - g0) / 25)); ty = Math.max(-1, Math.min(1, (e.beta - b0) / 25)); kick(); }
  if (parallax) {
    window.addEventListener('pointermove', onPointer, { passive: true });
    if (window.DeviceOrientationEvent && typeof window.DeviceOrientationEvent.requestPermission !== 'function') window.addEventListener('deviceorientation', onTilt, { passive: true });
  }

  /* ---- the way out ---- */
  function beginExit(fast) {
    if (exiting || done) return; exiting = true;
    clearTimeout(exitTimer); reveal();
    var ms = fast ? Math.min(T.exit, 260) : T.exit;
    pre.forEach(function (a) { safe(function () { a.onfinish = null; a.cancel(); }); }); pre = [];
    if (!canAnimate) { el.style.transition = 'opacity ' + ms + 'ms ease'; el.style.opacity = '0'; setTimeout(finish, ms + 40); return; }
    var a;
    if (T.exitKind === 'dolly' && !fast) {
      /* the camera moves through the mark: it grows past us and dissolves while the room fades onto the page */
      safe(function () { anims.push(exitEl.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(2.4)', opacity: 0 }], { duration: ms, easing: 'cubic-bezier(.55,.06,.8,.4)', fill: 'forwards' })); });
      a = safe(function () { return el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.82, delay: ms * 0.22, easing: 'ease-out', fill: 'forwards' }); });
    } else {
      a = safe(function () { return el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, easing: 'ease-out', fill: 'forwards' }); });
    }
    if (a) { anims.push(a); a.onfinish = finish; }
    setTimeout(finish, ms * 1.25 + 80);
  }

  /* The exit is created up front with a delay (T.hold), so the compositor starts it on time even if the main thread is stuck painting the page
     behind at that moment. finish() runs when it ends; a skip cancels it and plays a quick fade instead. */
  var pre = [];
  function scheduleExit() {
    if (!canAnimate) return;
    var ms = T.exit, a2;
    if (T.exitKind === 'dolly') {
      safe(function () { var a1 = exitEl.animate([{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(2.4)', opacity: 0 }], { duration: ms, delay: T.hold, easing: 'cubic-bezier(.55,.06,.8,.4)', fill: 'both' }); pre.push(a1); anims.push(a1); });
      a2 = safe(function () { return el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.82, delay: T.hold + ms * 0.22, easing: 'ease-out', fill: 'both' }); });
    } else {
      a2 = safe(function () { return el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms, delay: T.hold, easing: 'ease-out', fill: 'both' }); });
    }
    if (a2) { pre.push(a2); anims.push(a2); a2.onfinish = finish; }
  }

  function go() {
    el.classList.remove('gs-pre');
    scheduleExit();
    playIn();
    if (reduced) { if (lines.length) setLine(lines.length - 1); }
    else if (lines.length) {
      lineTimer = setTimeout(function () { setLine(0); }, T.sweep * 0.62);
      if (lines.length > 1) setTimeout(function () { setLine(lines.length - 1); }, T.sweep * 0.62 + 700);
    }
    revealTimer = setTimeout(reveal, Math.max(0, T.hold - 220));     // paint the page just before the exit, while only compositor animations run
    exitTimer = setTimeout(function () {
      if (pre.length) { exiting = true; reveal(); setTimeout(finish, T.exit * 1.25 + 400); }   // the exit is already running on the compositor
      else beginExit(false);
    }, T.hold);
    safe(function () { if (!env.saveData) ['auth.html', 'home.html'].forEach(function (href) { var l = d.createElement('link'); l.rel = 'prefetch'; l.href = href; d.head.appendChild(l); }); });
  }

  /* Tap, click or key = skip ahead. Never blocks: the page underneath is already loading. */
  function skip() { if (done || exiting) return; if (!started) { started = true; go(); } beginExit(true); }
  el.addEventListener('pointerdown', skip, { passive: true });
  d.addEventListener('keydown', skip, { once: true });

  /* Start once both mark layers are decoded (or after 220 ms), so nothing plays over an empty box. */
  var started = false;
  function startOnce() { if (started) return; started = true; go(); }
  if (face.decode && goldImg.decode) Promise.all([face.decode(), goldImg.decode()]).then(startOnce, startOnce); else face.addEventListener('load', startOnce);
  setTimeout(startOnce, 220);
})();
