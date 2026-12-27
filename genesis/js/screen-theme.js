/* Screen appearance: the default mode (genesis.appearance.v1), one choice for every screen unless a screen has its own. Games are left alone. */
(function () {
  if (/game|arcade|play/i.test(location.pathname.split('/').pop())) return;
  var root = document.documentElement, mq = window.matchMedia('(prefers-color-scheme: dark)');
  function read(k) { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (e) { return {}; } }
  var page = location.pathname.split('/').pop().replace('.html', '') || 'home';
  /* a screen's own choice (Configure) wins over the main one */
  function mode() { var s = read('genesis.appearance.v1'), m = (s.screens || {})[page] || s.mode || 'dark'; return m === 'system' ? (mq.matches ? 'dark' : 'light') : m; }
  var turned = false, done = new WeakSet();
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
      if (!r.style || /video|canvas|preview|viewer|monitor|\.ga\b|\.ga-|\.orb|\.hub|\.face|\.gx-|\.mc\b/i.test(r.selectorText || '')) return;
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
  function readable() {
    document.querySelectorAll('button, a, [role="button"]').forEach(function (e) {
      var s = getComputedStyle(e), b = (s.backgroundImage + s.backgroundColor).match(/rgb\((2\d\d), (1[3-9]\d|2\d\d), (\d\d?|1[0-3]\d)\)/);
      var t = s.color.match(/\d+/g);
      if (b && t && Math.min(t[0], t[1], t[2]) > 170) [e].concat([].slice.call(e.querySelectorAll('*'))).forEach(function (x) { x.style.setProperty('color', '#17130b', 'important'); });
    });
  }
  var first = mode(), ready = false;
  function apply() {
    var m = mode();
    if (root.getAttribute('data-theme') !== m) root.setAttribute('data-theme', m);
    if (root.style.colorScheme !== m) root.style.colorScheme = m;
    if (ready) {
      var bg = [document.body, root].map(function (e) { return getComputedStyle(e).backgroundColor.match(/[\d.]+/g); }).filter(function (c) { return c && c[3] !== '0'; })[0];
      var isDark = bg ? (+bg[0] + +bg[1] + +bg[2]) / 3 < 128 : false;
      /* a screen with no design of its own for this mode gets its colours turned over */
      if (turned || isDark !== (m === 'dark')) { turned = true; recolour(); readable(); }
    }
  }
  /* light-mode fixes for places where text was unreadable */
  var fix = document.createElement('style');
  fix.textContent = 'html body .gx-tools button{color:#fff!important;background:rgba(10,12,18,.72)!important}' +
    'html[data-theme="light"] body :is(.btn.key,.btn.primary,.d-btn-p){color:#17130b!important}' +
    'html[data-theme="light"] body .u-orb span{color:#5a45c8!important}' +
    'html[data-theme="light"] body .hbrand b{background-image:linear-gradient(95deg,#8a5a00,#6b4600)!important}' +
    '@media(max-width:700px){html[data-theme="light"] body #envGrid .env-card .env-name{color:#171a22!important}}';
  document.head.appendChild(fix);
  apply();
  new MutationObserver(apply).observe(root, { attributes: true, attributeFilter: ['data-theme', 'style'] });
  document.addEventListener('DOMContentLoaded', apply);
  document.addEventListener('load', apply, true);
  window.addEventListener('load', function () { ready = true; apply(); setTimeout(apply, 600); });
  /* recoloured rules cannot be turned back in place, so a change of mode reloads those screens */
  function changed() { if (turned && mode() !== first) location.reload(); else apply(); }
  window.addEventListener('storage', changed);
  window.addEventListener('pageshow', changed);
  mq.addEventListener && mq.addEventListener('change', changed);
  window.addEventListener('genesis:appearance', changed);
})();
