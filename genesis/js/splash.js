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

  var still = mm('(prefers-reduced-motion: reduce)');
  /* Every opening gets the whole intro at its real speed (a tap skips it). In a browser the mark first unfolds;
     the installed app already shows it on the phone's launch screen. */
  var LEAD = standalone ? 0 : .45, END = still ? .9 : LEAD + 4.6;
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
  var guardTimer = setTimeout(finish, 30000);   // only if nothing ever paints
  /* the clock only moves while frames are drawn, so a busy phone pauses the intro and never skips it */
  var clock = 0, last = 0, waited = 0, domAt = d.readyState === 'loading' ? 0 : performance.now();
  d.addEventListener('DOMContentLoaded', function () { domAt = performance.now(); });

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }
  function out(v) { return 1 - Math.pow(1 - v, 3); }
  function both(v) { return v < .5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; }
  function spring(v) { return 1 + 2.5 * Math.pow(v - 1, 3) + 1.5 * Math.pow(v - 1, 2); }
  var IVORY = '#f3efe7';

  /* the Genesis logo, built in so it is there on the very first frame: gold curve, bar, ring */
  var PARTS = ['M221.9 480.2L202.0 478.9L187.4 476.6L165.1 470.7L141.7 462.2L123.2 452.8L100.5 438.7L83.7 425.1L70.2 412.4L54.3 394.7L41.5 376.8L28.2 353.7L17.4 329.3L11.3 309.7L6.7 287.7L4.3 269.3L4.6 248.8L19.3 262.1L227.9 475.5L230.7 479.7Z',
    'M436.3 480.3L326.0 479.6L152.3 299.1L263.6 299.1L417.5 455.5L440.1 479.2L439.7 480.3Z',
    'M344.2 341.5L328.4 325.7L327.9 323.7L340.5 308.0L350.1 292.5L356.0 279.5L360.8 265.1L365.7 237.8L365.6 215.4L364.4 202.9L360.9 184.9L353.5 165.3L348.7 155.8L341.7 144.0L333.6 133.5L316.7 116.7L295.5 101.5L271.7 90.3L248.6 84.4L240.9 84.2L238.3 83.2L218.7 83.2L206.2 84.3L203.8 85.6L194.3 86.8L182.9 90.2L171.1 95.2L150.3 107.1L132.1 122.2L120.2 135.0L111.2 147.2L101.4 165.6L93.1 189.2L89.6 208.1L88.6 228.3L89.6 245.1L90.7 247.6L91.9 259.3L95.5 270.1L95.3 272.2L100.3 285.2L106.2 297.2L113.1 307.3L112.6 308.4L6.8 200.4L10.0 177.4L11.0 176.5L11.2 173.1L12.4 171.5L17.2 153.0L24.2 134.9L31.4 120.6L42.3 102.5L63.7 75.3L87.5 52.5L106.3 38.4L127.6 26.4L144.7 18.1L164.8 11.1L184.6 6.2L211.2 2.8L242.0 2.8L246.0 3.8L255.8 3.9L275.3 7.3L296.2 13.2L322.3 24.0L340.3 33.6L364.2 50.3L380.6 64.3L397.2 82.4L411.4 101.1L419.8 114.5L431.9 138.3L438.0 153.6L445.0 179.1L446.2 189.3L447.3 190.2L449.8 209.4L451.0 234.5L370.4 317.3L346.5 341.0Z'];
  /* for the shape-shift: the same three pieces, turned, and where each one goes in a true letter G */
  var N = 160, paths = null, FROM = null, TO = null;
  function resample(p) {
    var len = [0], i, k = 0, o = [];
    for (i = 1; i <= p.length; i++) len[i] = len[i - 1] + Math.hypot(p[i % p.length][0] - p[i - 1][0], p[i % p.length][1] - p[i - 1][1]);
    for (i = 0; i < N; i++) {
      var at = i / N * len[p.length]; while (len[k + 1] < at) k++;
      var f = (at - len[k]) / (len[k + 1] - len[k] || 1), a = p[k], b = p[(k + 1) % p.length];
      o.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
    return o;
  }
  function area(p) { return p.reduce(function (s, a, i) { var b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0); }
  function polar(deg, r) { return [227 + r * Math.cos(deg * Math.PI / 180), 242 + r * Math.sin(deg * Math.PI / 180)]; }
  function arc(a, b, r) { var o = []; for (var i = 0; i <= 40; i++) o.push(polar(a + (b - a) * i / 40, r)); return o; }
  safe(function () { paths = PARTS.map(function (p) { return new Path2D(p); }); });
  safe(function () {
    var R = 200, r = 128;
    var shapes = [
      arc(40, 140, R).concat(arc(140, 40, r)),
      [[235, 238], [427, 238]].concat(arc(0, 40, R), [polar(40, r), [235, 324]]),
      arc(140, 320, R).concat(arc(320, 140, r))
    ];
    var from = PARTS.map(function (part) {
      var path = d.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', part);
      var total = path.getTotalLength(), pts = [];
      for (var i = 0; i < N; i++) {
        var q = path.getPointAtLength(i / N * total), dx = q.x - 227, dy = q.y - 242, k = Math.SQRT1_2;
        pts.push([227 + (dx + dy) * k, 242 + (dy - dx) * k]);
      }
      return pts;
    });
    TO = shapes.map(function (shape, n) {
      var p = resample(shape), a = from[n];
      if ((area(p) > 0) !== (area(a) > 0)) p.reverse();
      var best = 0, low = Infinity;
      for (var o = 0; o < N; o++) {
        var sum = 0;
        for (var i = 0; i < N; i++) { var b = p[(i + o) % N]; sum += Math.pow(a[i][0] - b[0], 2) + Math.pow(a[i][1] - b[1], 2); }
        if (sum < low) { low = sum; best = o; }
      }
      return p.slice(best).concat(p.slice(0, best));
    });
    FROM = from;
  });
  function gold() { var g = x.createLinearGradient(80, 220, 320, 460); g.addColorStop(0, '#e8c48c'); g.addColorStop(1, '#c29254'); return g; }

  /* the logo. open(i): how far each piece is unfolded (0 = a line); glint: a light passing over it, 0..1 */
  function logo(px, py, s, turn, open, glint) {
    if (!paths) return;
    paths.forEach(function (path, i) {
      var o = open(i), shade = .55 * (1 - clamp(o));
      if (o < .07) return;   // fully shut: only the line of light is left
      x.save(); x.translate(px, py); x.rotate(turn + Math.PI / 4); x.scale(1, Math.max(.02, o)); x.rotate(-Math.PI / 4);
      x.scale(s, s); x.translate(-227, -242);
      x.fillStyle = i ? IVORY : gold(); x.fill(path, 'evenodd');
      if (glint > 0 && glint < 1) {
        var at = -180 + glint * 820, sh = x.createLinearGradient(at - 80, 0, at + 80, 80);
        sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(.5, 'rgba(255,255,255,.95)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = sh; x.fill(path, 'evenodd');
      }
      if (shade > 0) { x.fillStyle = 'rgba(0,0,0,' + shade + ')'; x.fill(path, 'evenodd'); }   // paper turning away from the light
      x.restore();
    });
  }
  /* the pieces flowing into the letter, one a beat after another */
  function morph(px, py, s, u) {
    x.save(); x.translate(px, py); x.scale(s, s); x.translate(-227, -242);
    FROM.forEach(function (a, n) {
      var k = both(seg(u, 1.85 + n * .06, 2.3 + n * .06));
      x.beginPath();
      a.forEach(function (p, i) { var b = TO[n][i]; x[i ? 'lineTo' : 'moveTo'](p[0] + (b[0] - p[0]) * k, p[1] + (b[1] - p[1]) * k); });
      x.closePath(); x.fillStyle = n ? IVORY : gold(); x.fill();
    });
    x.restore();
  }

  function frame(now) {
    if (done) return;
    if (!t0) { t0 = now; clearTimeout(guardTimer); guardTimer = setTimeout(finish, 20000); }
    var dt = last ? Math.min(.066, (now - last) / 1000) : 0; last = now;
    var ready = d.readyState === 'complete' || (domAt && performance.now() - domAt > 2500);
    /* the whole sequence plays, then the finished name holds until the page behind it is ready */
    if (!still && clock + dt >= END - .35 && !ready && now - t0 < 12000) { waited += dt; clock = END - .351; } else clock += dt;
    var real = clock, t = still ? LEAD + 4 : clock, u = t - LEAD, q = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(cv.clientWidth * q) || cv.height !== Math.round(cv.clientHeight * q)) { cv.width = Math.round(cv.clientWidth * q); cv.height = Math.round(cv.clientHeight * q); }
    var W = cv.clientWidth, H = cv.clientHeight; x.setTransform(q, 0, 0, q, 0, 0);
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    var cx = W / 2, cy = H / 2, F = Math.min(W * .17, 92), big = Math.min(W, H) * .43, s0 = big / 484;
    x.font = '700 ' + F + 'px ' + font; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    var G = x.measureText('G'), whole = x.measureText('Genesis').width, rest = x.measureText('enesis').width;
    var asc = G.actualBoundingBoxAscent || F * .7, desc = G.actualBoundingBoxDescent || 0, left = cx - whole / 2, base = cy + F * .34;
    var mx = left + ((G.actualBoundingBoxRight || G.width) - (G.actualBoundingBoxLeft || 0)) / 2, my = base + (desc - asc) / 2;

    /* 1 the logo stands, a light passes  2 it folds to a line of gold and turns  3 opens as a G
       4 reshapes into the true letter  5 steps aside and the name rises */
    var shut = 1 - clamp(Math.abs(u - 1.18) / .24);
    if (shut > 0) {
      var burst = x.createRadialGradient(cx, cy, 0, cx, cy, big);
      burst.addColorStop(0, 'rgba(232,190,120,' + .34 * shut + ')'); burst.addColorStop(1, 'rgba(232,190,120,0)');
      x.fillStyle = burst; x.fillRect(0, 0, W, H);
    }
    if (u < 1.85 || !FROM) {
      logo(cx, cy, s0, -Math.PI / 4 * both(seg(u, 1, 1.4)), function (i) {
        var lag = i * .05;
        if (u < 0) return standalone ? 1 : out(seg(u, lag - .45, lag - .05));
        return u < 1.2 + lag ? 1 - both(seg(u, .8 + lag, 1.15 + lag)) : spring(seg(u, 1.2 + lag, 1.65 + lag));
      }, seg(u, .15, .85));
    } else {
      var move = both(seg(u, 2.45, 2.9));
      morph(cx + (mx - cx) * move, cy + (my - cy) * move, s0 + ((asc + desc) / 400 - s0) * move, u);
    }
    if (shut > 0) {   // the light runs along the fold, turning with it
      var w = big * .62, g = x.createLinearGradient(-w, 0, w, 0);
      g.addColorStop(0, 'rgba(210,165,101,0)'); g.addColorStop(.5, '#ffe8bd'); g.addColorStop(1, 'rgba(210,165,101,0)');
      x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4 * (1 - both(seg(u, 1, 1.4)))); x.globalAlpha = shut;
      x.fillStyle = g; x.fillRect(-w, -1.4, w * 2, 2.8); x.restore();
    }
    var start = left + whole - rest;
    'enesis'.split('').forEach(function (ch, i) {
      var k = out(seg(u, 2.65 + i * .055, 3 + i * .055)); if (!k) return;
      x.globalAlpha = k; x.fillStyle = IVORY; x.fillText(ch, start + x.measureText('enesis'.slice(0, i)).width, base + (1 - k) * F * .3); x.globalAlpha = 1;
    });

    var pop = seg(u, 3.35, 3.85);
    if (pop > 0) {   // the line pops up under the name
      var size = spring(pop);
      x.save(); x.translate(cx, base + F * .78); x.scale(size, size); x.globalAlpha = clamp(pop * 2);
      x.fillStyle = '#d9b47c'; x.textAlign = 'center'; x.font = '500 ' + F * .25 + 'px ' + font; x.fillText('Your world begins here', 0, 0); x.restore();
    }
    if (waited > .4) { var p = (waited * .9) % 1; x.fillStyle = '#d2a565'; x.fillRect(cx - F + p * F * 1.5, base + F * 1.3, F * .5, 2); }

    var leave = still ? 0 : seg(t, END - .35, END);
    if (leave > 0) { el.style.opacity = String(1 - leave); el.style.transform = 'scale(' + (1 + .06 * leave * leave) + ')'; reveal(); }
    if (still ? real >= END : t >= END) finish(); else requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
