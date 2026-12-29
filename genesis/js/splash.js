/* Genesis splash, "First light". A line of light splits the dark, gathers into a point, and the point draws the sharp G
 * (the same G as the ending card). The G then steps aside and becomes the first letter of the name, and we pass through it into the app.
 * One canvas. When to show it is still decided by js/splash-core.js. Any tap skips it; any error removes it. */
(function () {
  'use strict';
  var Core = window.VS && window.VS.SplashCore;
  if (!Core) return;
  var d = document, root = d.documentElement, nav = navigator;
  function safe(fn) { try { return fn(); } catch (e) { return undefined; } }
  function mm(q) { try { return window.matchMedia(q).matches; } catch (e) { return false; } }
  var standalone = mm('(display-mode: standalone)') || nav.standalone === true;
  var env = window.__gsEnv || {
    localStorage: safe(function () { return localStorage; }), sessionStorage: safe(function () { return sessionStorage; }),
    pathname: location.pathname, search: location.search, href: location.href, referrer: d.referrer, now: Date.now(),
    standalone: standalone, automation: nav.webdriver === true
  };
  var state = window.__gsState || Core.stateFrom(env), plan = window.__gsPlan || Core.decide(state), K = Core.KEYS;
  if (plan.go) {
    if (!window.__gsPlan && safe(function () { sessionStorage.setItem(K.handoff, plan.mode); return true; })) { window.__gsRedirecting = true; location.replace(plan.go); }
    return;
  }
  safe(function () { sessionStorage.removeItem(K.handoff); });
  var door = standalone && /auth\.html$/.test(location.pathname) && !state.seenThisSession && !state.params.nosplash;   // signed out, opening the installed app
  if (!plan.show && !door) { window.__gsHold = false; return; }
  safe(function () { sessionStorage.setItem(K.seen, '1'); });

  var full = plan.mode === 'full', still = mm('(prefers-reduced-motion: reduce)');
  var lite = !!safe(function () { return Core.isLite({ saveData: !!(nav.connection || {}).saveData, deviceMemory: nav.deviceMemory, hardwareConcurrency: nav.hardwareConcurrency, coarsePointer: mm('(pointer:coarse)') }); });
  if (standalone) full = true;   // the installed app always gets the whole entrance
  var END = still ? 0.9 : 3.7, speed = still || full ? 1 : 1.35;
  var el = d.createElement('div');
  el.className = 'g-splash';
  el.setAttribute('role', 'status'); el.setAttribute('aria-label', 'Genesis is starting');
  el.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:#000;touch-action:none';
  var cv = d.createElement('canvas'); cv.style.cssText = 'width:100%;height:100%;display:block';
  el.appendChild(cv); root.appendChild(el);
  window.__gsHold = true;
  if (window.__gsPendingTimer) clearTimeout(window.__gsPendingTimer);
  function reveal() { safe(function () { root.className = root.className.replace(/\bgs-pending\b/g, '').trim(); }); }
  window.__gsReveal = reveal;

  var done = false, t0 = 0, x = cv.getContext('2d'), W = 0, H = 0;
  var font = 'Bricolage, "Bricolage Grotesque", system-ui, sans-serif';
  safe(function () { var f = new FontFace('GenesisMark', 'url(assets/fonts/BricolageGrotesque-Variable.woff2)', { weight: '200 800' }); d.fonts.add(f); f.load(); font = 'GenesisMark, ' + font; });
  function finish() {
    if (done) return; done = true;
    safe(function () { el.remove(); }); reveal(); window.__gsHold = false;
    safe(function () { localStorage.setItem(K.visits, String((parseInt(localStorage.getItem(K.visits) || '0', 10) || 0) + 1)); });
    safe(function () { window.dispatchEvent(new Event('gs:done')); });
  }
  el.addEventListener('pointerdown', finish); d.addEventListener('keydown', finish, { once: true });
  setTimeout(finish, END * 1000 + 1200);

  function seg(t, a, b) { return clamp((t - a) / (b - a)); }
  function out(v) { return 1 - Math.pow(1 - v, 3); }
  function both(v) { return v < .5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; }
  /* the Genesis logo itself, read from its own file as three pieces: gold curve, bar, ring */
  var parts = null;
  safe(function () {
    fetch('assets/genesis-q.svg').then(function (r) { return r.text(); }).then(function (svg) {
      var p = [], re = /<path[^>]*? d="([^"]+)"/g, m;
      while ((m = re.exec(svg))) m[1].split(/(?=M)/).forEach(function (d) { p.push(new Path2D(d)); });
      if (p.length === 3) parts = p;
    }).catch(function () {});
  });
  function back(v) { var k = 1.2; return 1 + (k + 1) * Math.pow(v - 1, 3) + k * Math.pow(v - 1, 2); }
  function logo(gx, cy, h, a, alpha) {
    if (!parts) return;
    x.save(); x.translate(gx, cy); x.rotate(a); x.scale(h / 484, h / 484); x.translate(-227, -242); x.globalAlpha = alpha;
    parts.forEach(function (path, i) { x.fillStyle = i ? '#f3efe7' : '#d2a565'; x.fill(path, 'evenodd'); });
    x.restore();
  }
  function frame(now) {
    if (done) return;
    if (!parts) { if (!t0 && now < 1500) { requestAnimationFrame(frame); return; } }   // wait briefly for the logo file
    if (!t0) t0 = now;
    var t = still ? 3.1 : (now - t0) / 1000 * speed, q = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(cv.clientWidth * q) || cv.height !== Math.round(cv.clientHeight * q)) { cv.width = Math.round(cv.clientWidth * q); cv.height = Math.round(cv.clientHeight * q); }
    var W = cv.clientWidth, H = cv.clientHeight; x.setTransform(q, 0, 0, q, 0, 0);
    x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    var cx = W / 2, cy = H / 2, F = Math.min(W * .15, 80), D = F * .8, big = Math.min(W, H) * .34;
    x.font = '700 ' + F + 'px ' + font; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    var word = x.measureText('enesis').width, gap = F * .15, left = cx - (D + gap + word) / 2;
    /* the installed app continues from the phone's launch screen, so the logo is already there */
    var appear = standalone ? 1 : out(seg(t, 0, .5));
    var twist = back(both(seg(t, 1.4, 2.1))), move = both(seg(t, 2, 2.55));
    var size = big + (D - big) * move;
    logo(cx + (left + D / 2 - cx) * move, cy, size * (.94 + .06 * appear), -Math.PI / 4 * twist, appear);
    var come = out(seg(t, 2.35, 2.85));
    if (come > 0) { x.globalAlpha = come; x.fillStyle = '#f3efe7'; x.fillText('enesis', left + D + gap + (1 - come) * F * .3, cy + D / 2); x.globalAlpha = 1; }
    var leave = seg(t, END * speed - .35, END * speed);
    if (leave > 0) { el.style.opacity = String(1 - leave); reveal(); }
    if ((now - t0) / 1000 >= END) finish(); else requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
