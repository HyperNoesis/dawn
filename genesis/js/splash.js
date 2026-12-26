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
  var END = still ? 0.9 : full ? 5.8 : 4, speed = still || full ? 1 : 1.2;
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

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function seg(t, a, b) { return clamp((t - a) / (b - a)); }
  function out(v) { return 1 - Math.pow(1 - v, 3); }
  function both(v) { return v < .5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2; }
  var STARS = []; for (var i = 0; i < 150; i++) STARS.push({ a: i * 2.39996, r: .25 + ((i * 73) % 150) / 150, s: .6 + (i % 5) * .35 });
  var ARC = 320 / 360, A0 = -40 * Math.PI / 180;

  /* the G: centre, outer diameter, and how much of it has been drawn (0..1) */
  function G(cx, cy, D, p) {
    var R = D / 1.92, r = .85 * R, arc = 2 * Math.PI * r * ARC, bar = r - .12 * R, len = p * (arc + bar);
    x.beginPath(); x.arc(cx, cy, r, A0, A0 - 2 * Math.PI * ARC * Math.min(1, len / arc), true);
    if (len > arc) x.lineTo(cx + r - (len - arc), cy);
    x.lineWidth = .22 * R; x.lineCap = 'butt'; x.lineJoin = 'miter'; x.stroke();
    var a = A0 - 2 * Math.PI * ARC * Math.min(1, len / arc);
    return len > arc ? [cx + r - (len - arc), cy] : [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }
  function glow(px, py, rad, a) {
    var g = x.createRadialGradient(px, py, 0, px, py, rad);
    g.addColorStop(0, 'rgba(255,240,205,' + a + ')'); g.addColorStop(.25, 'rgba(232,196,138,' + a * .45 + ')'); g.addColorStop(1, 'rgba(232,196,138,0)');
    x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
  }
  var N = lite ? 26 : 70, RAYS = lite ? 7 : 13;
  /* heaven: a dawn sky, slow shafts of light behind the mark, and banks of cloud that part */
  function sky(t, cx, cy) {
    var a = seg(t, .9, 2.4); if (!a) return;
    var g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(34,28,72,' + .7 * a + ')'); g.addColorStop(.5, 'rgba(70,40,62,' + .35 * a + ')'); g.addColorStop(1, 'rgba(150,100,48,' + .38 * a + ')');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    var R = Math.max(W, H), ray = x.createRadialGradient(cx, cy, 0, cx, cy, R * .75);
    ray.addColorStop(0, 'rgba(255,232,180,' + .2 * a + ')'); ray.addColorStop(1, 'rgba(255,232,180,0)');
    x.fillStyle = ray;
    for (var i = 0; i < RAYS; i++) {
      var an = i / RAYS * 6.2832 + t * .09, w = .05 + .04 * Math.sin(i * 2.1 + t);
      x.beginPath(); x.moveTo(cx, cy); x.arc(cx, cy, R, an - w, an + w); x.closePath(); x.fill();
    }
  }
  function cloud(px, py, r, a) {
    var g = x.createRadialGradient(px, py, 0, px, py, r);
    g.addColorStop(0, 'rgba(255,226,196,' + a + ')'); g.addColorStop(1, 'rgba(255,226,196,0)');
    x.fillStyle = g; x.fillRect(px - r, py - r, r * 2, r * 2);
  }
  function clouds(t) {
    var a = seg(t, 1.2, 2.6), part = both(seg(t, 1.8, 5));
    if (!a) return;
    for (var i = 0; i < 12; i++) {
      var side = i % 2 ? 1 : -1, r = W * (.26 + (i % 3) * .08);
      cloud(W / 2 + side * (W * (.12 + (i % 4) * .08) + part * W * .2) + Math.sin(t * .5 + i) * 8, H * (.82 + (i % 5) * .045), r, .13 * a);
    }
  }
  function dust(t, cx) {
    var a = seg(t, 1.6, 2.8); if (!a) return;
    x.fillStyle = '#ffe9bd';
    for (var i = 0; i < N; i++) {
      var y = H - ((t * (18 + i % 7 * 9) + i * 97) % H), px = (i * 137.5) % W + Math.sin(t + i) * 9;
      x.globalAlpha = a * (.25 + .6 * Math.abs(Math.sin(t * 2 + i))) * (y / H);
      x.beginPath(); x.arc(px, y, .6 + i % 3 * .6, 0, 7); x.fill();
    }
    x.globalAlpha = 1;
  }
  function frame(now) {
    if (done) return;
    if (!t0) t0 = now;
    var t = still ? 3 : (now - t0) / 1000 * speed, q = Math.min(lite ? 1.25 : 2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(cv.clientWidth * q) || cv.height !== Math.round(cv.clientHeight * q)) { cv.width = Math.round(cv.clientWidth * q); cv.height = Math.round(cv.clientHeight * q); }
    W = cv.clientWidth; H = cv.clientHeight; x.setTransform(q, 0, 0, q, 0, 0);
    x.globalAlpha = 1; x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
    var cx = W / 2, cy = H / 2, F = Math.min(W * .17, 92), D = F * .74, big = Math.min(W, H) * .46;
    x.font = '700 ' + F + 'px ' + font; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    var word = x.measureText('enesis').width, gap = F * .06, left = cx - (D + gap + word) / 2;

    glow(cx, cy, Math.max(W, H) * .6, .1 * seg(t, .5, 1.8));
    sky(t, cx, cy); clouds(t); dust(t, cx);
    /* stars fall inward: everything gathering to make the mark */
    var pull = seg(t, 0, 1.3);
    if (pull < 1) STARS.forEach(function (s) {
      var k = Math.pow(1 - pull, 1.6) * s.r * Math.max(W, H) * .7, a = s.a + pull * 1.4;
      x.globalAlpha = Math.sin(Math.PI * pull) * .9; x.fillStyle = '#f3dcb0'; x.fillRect(cx + Math.cos(a) * k, cy + Math.sin(a) * k, s.s, s.s);
    });
    x.globalAlpha = 1;
    /* first light: a horizon splits the dark and closes to a point */
    var line = seg(t, .1, .55), shut = seg(t, .55, .95);
    if (t < .95) {
      var half = out(line) * (1 - both(shut)) * W * .5;
      x.fillStyle = 'rgba(255,240,205,.9)'; x.fillRect(cx - half, cy - 1, half * 2, 2);
      glow(cx, cy, 26 + 40 * shut, seg(t, .1, .5));
    }
    var draw = both(seg(t, .9, 1.95)), move = both(seg(t, 2.25, 2.85));
    if (t >= .9) {
      var size = big + (D - big) * move, gx = cx + (left + D / 2 - cx) * move, baseline = cy + D / 2;
      var gold = x.createLinearGradient(gx - size / 2, cy - size / 2, gx + size / 2, cy + size / 2);
      gold.addColorStop(0, '#fff1cf'); gold.addColorStop(.5, '#e8c48a'); gold.addColorStop(1, '#b98a45');
      /* depth: darker copies behind give the G a solid edge */
      var deep = out(seg(t, 1.7, 2.3));
      for (var k = 7; k > 0 && deep; k--) { x.strokeStyle = 'rgb(' + (150 - k * 12) + ',' + (108 - k * 9) + ',' + (56 - k * 5) + ')'; G(gx, cy + k * size * .006 * deep, size, draw); }
      x.strokeStyle = gold;
      var tip = G(gx, cy, size, draw);
      if (draw < 1) glow(tip[0], tip[1], 34, .95);
      /* a glint crosses the gold */
      var glint = seg(t, 2.05, 2.75);
      if (glint > 0 && glint < 1) {
        var s0 = gx - size + glint * size * 2, sh = x.createLinearGradient(s0 - size * .18, cy - size * .1, s0 + size * .18, cy + size * .1);
        sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(.5, 'rgba(255,255,255,.95)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
        x.strokeStyle = sh; G(gx, cy, size, 1);
      }
      /* the G closes: one ring of light leaves it */
      var ring = seg(t, 1.95, 2.55);
      if (ring > 0 && ring < 1) { x.beginPath(); x.arc(cx, cy, big / 2 + out(ring) * big, 0, 7); x.lineWidth = 2 * (1 - ring); x.strokeStyle = 'rgba(255,236,196,' + (1 - ring) * .7 + ')'; x.stroke(); }
      /* the rest of the name comes out from behind the G */
      var come = out(seg(t, 2.75, 3.35));
      if (come > 0) {
        x.save(); x.beginPath(); x.rect(left + D + gap * .3, baseline - F, W, F * 1.4); x.clip();
        x.globalAlpha = come; x.fillStyle = '#f7f3ea'; x.fillText('enesis', left + D + gap - (1 - come) * F * .9, baseline);
        x.restore();
      }
      var say = out(seg(t, 3.4, 4.1));
      if (say > 0) { x.globalAlpha = say * .75; x.fillStyle = '#f3dcb0'; x.textAlign = 'center'; x.font = '400 ' + F * .22 + 'px ' + font; x.fillText('Your world begins here', cx, cy + D * .5 + F * .7 + (1 - say) * 8); x.textAlign = 'left'; x.globalAlpha = 1; }
    }
    var leave = seg(t * 1, END * speed - .7, END * speed);
    if (leave > 0 && !still) { glow(cx, cy, Math.max(W, H) * (.2 + leave), .9 * leave); }   // into the light
    if (leave > 0) { el.style.opacity = String(1 - seg(leave, .35, 1)); if (!still) el.style.transform = 'scale(' + (1 + .35 * leave * leave) + ')'; reveal(); }
    if ((now - t0) / 1000 >= END) finish(); else requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
