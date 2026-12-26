/* "Get the app": one friendly, optional invitation to put Genesis on the home screen.
 * Android / desktop Chrome: the browser's own install box. iPhone / iPad: the two taps to do it. Inside Instagram, TikTok etc.: open in a real browser first.
 * Home offers it once things have settled; sign-up and Settings only show a quiet link. Never shown inside the installed app. */
(function (w) {
  'use strict';
  var d = w.document, n = w.navigator, KEY = 'genesis.getapp.v2';
  var standalone = (w.matchMedia && w.matchMedia('(display-mode: standalone)').matches) || n.standalone === true;
  if (standalone || w.Capacitor || w.__getApp) return;
  w.__getApp = true;
  function read() { try { return JSON.parse(w.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function write(v) { try { w.localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }

  var ua = n.userAgent;
  var ios = /iPad|iPhone|iPod/.test(ua) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1);
  var inApp = /FBAN|FBAV|Instagram|TikTok|musical_ly|BytedanceWebview|Snapchat|Line\/|; wv\)/i.test(ua);
  var page = (w.location.pathname.split('/').pop() || '').replace('.html', '');
  var prompt = null, sheet = null, link = null;
  var android = /Android/i.test(ua);
  var can = function () { return !!prompt || ios || inApp || (android && !read().done); };

  if (ios && !d.querySelector('link[rel="apple-touch-icon"]')) {
    var i = d.createElement('link'); i.rel = 'apple-touch-icon'; i.href = 'assets/icons/genesis-g-180.png'; d.head.appendChild(i);
  }

  var css = d.createElement('style');
  css.textContent = '.ga-get{position:fixed;left:10px;right:10px;bottom:calc(88px + env(safe-area-inset-bottom,0px));max-width:420px;margin:0 auto;z-index:900;box-sizing:border-box;padding:18px;border-radius:22px;background:#14161c;color:#fff;box-shadow:0 18px 50px #000a;font:14px/1.45 system-ui,sans-serif;text-align:left}' +
    '.ga-get header{display:flex;gap:14px;align-items:center}.ga-get img{width:52px;height:52px;border-radius:13px}.ga-get b{display:block;font-size:17px}.ga-get p,.ga-get ol{margin:10px 0 0;color:#c9ccd6}.ga-get ol{padding-left:20px}' +
    '.ga-get footer{display:flex;gap:8px;margin-top:14px}.ga-get footer button{flex:1;min-height:46px;border:0;border-radius:13px;background:#262a35;color:#fff;font:600 15px system-ui,sans-serif}.ga-get footer button.go{background:#F5C66B;color:#1a1206}' +
    '.ga-get.door{top:0;bottom:0;left:0;right:0;max-width:none;border-radius:0;z-index:2000;display:flex;flex-direction:column;justify-content:center;text-align:center;padding:32px}.door header{flex-direction:column}.door img{width:104px;height:104px;border-radius:26px}.door footer{flex-direction:column-reverse}.door footer button{flex:none}.door ol{text-align:left}' +
    '.ga-get-link{display:block;margin:14px auto 0;min-height:44px;padding:0 14px;border:0;background:none;color:inherit;text-decoration:underline;font:600 14px system-ui,sans-serif;cursor:pointer}';
  d.head.appendChild(css);

  function close(later) {
    if (!sheet) return;
    sheet.remove(); sheet = null;
    if (later && page === 'home') { var s = read(), c = (s.n || 0) + 1; write({ n: c, until: Date.now() + (c < 3 ? 1 : 7) * 864e5 }); }
  }
  function show(title, body, yes, act, no) {
    close();
    sheet = d.createElement('div'); sheet.className = 'ga-get';
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', title);
    sheet.innerHTML = '<header><img src="assets/icons/genesis-g-192.png" alt=""><b>' + title + '</b></header>' + body + '<footer></footer>';
    var foot = sheet.querySelector('footer');
    function button(text, cls, fn) { var b = d.createElement('button'); b.type = 'button'; b.textContent = text; b.className = cls; b.onclick = fn; foot.appendChild(b); }
    button(no, '', function () { close(true); });
    if (yes) button(yes, 'go', act);
    if (/editor/.test(page)) sheet.className += ' door';
    d.body.appendChild(sheet);
  }
  function offer() {
    if (inApp) {
      show('Get the Genesis app', '<p>This screen can’t install apps. Copy the link and open it in ' + (ios ? 'Safari' : 'Chrome') + '.</p>', 'Copy link', function (e) {
        var b = e.target;
        n.clipboard.writeText(w.location.origin + w.location.pathname).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Copy it from the address bar'; });
      }, 'Not now');
    } else if (prompt) {
      show('Genesis is better as an app', '<p>One tap puts it on your ' + (w.matchMedia('(pointer:coarse)').matches ? 'home screen' : 'computer') + '. It opens full screen, so your work gets the whole display.</p>', 'Get the app', function () {
        var p = prompt; prompt = null; close(); p.prompt();
        p.userChoice.then(function (c) { if (c.outcome !== 'accepted') write({ n: 1, until: Date.now() + 864e5 }); });
      }, 'Stay in browser');
    } else if (android) {
      show('Put Genesis on your phone', '<ol><li>Open your browser’s menu (⋮).</li><li>Choose Install app, or Add to Home screen.</li><li>Open Genesis from its icon.</li></ol>', null, null, /editor/.test(page) ? 'Continue in browser' : 'Got it');
    } else if (ios) {
      show('Put Genesis on your iPhone or iPad', '<ol><li>Tap your browser’s <b style="display:inline;font-size:inherit">Share</b> button (the square with an arrow).</li><li>Choose <b style="display:inline;font-size:inherit">Add to Home Screen</b>, then Add.</li><li>Open Genesis from the Genesis icon.</li></ol><p>' +
        (page === 'auth' ? 'Create your account inside the app, so you only sign in once.' : 'You may need to sign in once more inside the app.') + '</p>', null, null, /editor/.test(page) ? 'Continue in browser' : 'Got it');
    }
  }

  function ready() {
    if (!can()) return;
    if (page === 'auth' || page === 'settings') {
      if (link) return;
      link = d.createElement('button'); link.type = 'button'; link.className = 'ga-get-link'; link.textContent = 'Get the Genesis app'; link.onclick = offer;
      (d.querySelector('.d-card') || d.querySelector('main') || d.body).appendChild(link);
    } else if (page === 'home') {
      if (Date.now() >= (read().until || 0)) later(1500);
    } else if (/editor/.test(page) && (ios || android || inApp)) {
      var seen; try { seen = w.sessionStorage.getItem(KEY); w.sessionStorage.setItem(KEY, '1'); } catch (e) {}
      if (!seen) later(0);   // the editor's front door: asked once per visit, before any work starts
    }
  }
  var waiting = false;
  function later(ms) { if (waiting) return; waiting = true; w.setTimeout(function () { waiting = false; if (!sheet && can()) offer(); }, ms); }
  function whenDom(fn) { if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', fn); else fn(); }

  w.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); prompt = e; write(Object.assign(read(), { done: false })); if (sheet) offer(); else whenDom(ready); });
  w.addEventListener('appinstalled', function () {
    if (link) link.remove();
    write({ done: true });
    show('Genesis is installed', '<p>Look for the Genesis icon with your other apps and open it from there.</p>', null, null, 'Done');
  });
  if (ios || inApp) whenDom(ready);
  else if (android) w.setTimeout(function () { whenDom(ready); }, 2500);   // Chrome stayed quiet: show the menu steps
})(window);
