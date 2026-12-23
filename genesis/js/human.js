/* The bot check on the sign-in page: Cloudflare Turnstile. It usually passes by itself; when it needs a tap it shows its own box,
 * and it retries and renews by itself. The server side is Supabase > Authentication > Attack Protection (it holds the secret key).
 * Also remembers whether this visit is the return leg of an email link or Google, before the sign-in client cleans the address. */
(function () {
  'use strict';
  window.__gsAuthReturn = /[#&?](access_token|code)=/.test(location.href);
  /* "Keep me signed in" unticked: the sign-in ends when the browser is closed (the cookie disappears with it). */
  try {
    if (localStorage.getItem('g_keep') === '0' && !/(^|; )g_live=1/.test(document.cookie)) {
      Object.keys(localStorage).forEach(function (k) { if (/^sb-.+-auth-token$/.test(k)) localStorage.removeItem(k); });
    }
  } catch (e) {}
  var token = '', widget = null, waiting = [];
  function give(t) { token = t; if (t && waiting.length) { var w = waiting.shift(); token = ''; w(t); renew(); } }
  function renew() { setTimeout(function () { try { window.turnstile.reset(widget); } catch (e) {} }, 0); }

  /* One token per request to the server. Waits for the check to finish; after 12 s sends without one and lets the server decide. */
  window.__gsCaptcha = function () {
    var cfg = window.VS && window.VS.config;
    if (!cfg || !cfg.turnstileSiteKey) return Promise.resolve(undefined);
    if (token) { var t = token; token = ''; renew(); return Promise.resolve(t); }
    return new Promise(function (resolve) {
      var done = function (v) { clearTimeout(timer); resolve(v); };
      var timer = setTimeout(function () { waiting.splice(waiting.indexOf(done), 1); resolve(undefined); }, 12000);
      waiting.push(done);
    });
  };

  document.addEventListener('DOMContentLoaded', function () {
    var cfg = window.VS && window.VS.config, after = document.querySelector('.d-legal');
    if (!cfg || !cfg.turnstileSiteKey || !after) return;
    var box = document.createElement('div');
    box.id = 'humanCheck'; box.style.cssText = 'margin:14px 0 0;display:flex;justify-content:center';
    after.parentNode.insertBefore(box, after);
    window.__gsTurnstileReady = function () {
      widget = window.turnstile.render(box, {
        sitekey: cfg.turnstileSiteKey, theme: 'dark', size: 'flexible', retry: 'auto', 'refresh-expired': 'auto', 'refresh-timeout': 'auto',
        callback: give, 'expired-callback': function () { token = ''; }, 'error-callback': function () { token = ''; return false; }
      });
    };
    var s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__gsTurnstileReady'; s.async = true;
    document.head.appendChild(s);
  });
})();
