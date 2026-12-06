/* Genesis entry router (v1.11). Runs first in <head> of the landing page, before any heavy resource is requested.
 * If this device already has an account or a guest studio, it sends the visitor straight to Home and the splash plays there.
 * Everything else is decided by js/splash.js. Fails open: any error and the landing page simply loads as it always did. */
(function () {
  'use strict';
  /* window.__gsAfter(fn): run fn now, or - while the splash is playing - once it is gone (or after 3.2 s at the latest). The landing page uses it to
     keep the 3D scene (a 670 KB module and a WebGL context) off the main thread until the splash has finished, which is what made it stutter. */
  window.__gsAfter = function (fn) {
    if (!window.__gsHold) { fn(); return; }
    var ran = false;
    function run() { if (ran) return; ran = true; try { fn(); } catch (e) { /* fail open */ } }
    window.addEventListener('gs:done', function () { if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 700 }); else setTimeout(run, 200); });   // let the page paint first, then start the 3D scene
    setTimeout(run, 3200);
  };
  try {
    var Core = window.VS && window.VS.SplashCore; if (!Core) return;
    var nav = navigator, conn = nav.connection || {};
    function mm(q) { try { return !!(window.matchMedia && window.matchMedia(q).matches); } catch (e) { return false; } }
    var env = {
      localStorage: (function () { try { return window.localStorage; } catch (e) { return null; } })(),
      sessionStorage: (function () { try { return window.sessionStorage; } catch (e) { return null; } })(),
      pathname: location.pathname, search: location.search, href: location.href, referrer: document.referrer, now: Date.now(),
      standalone: mm('(display-mode: standalone)') || nav.standalone === true, automation: nav.webdriver === true,
      saveData: !!conn.saveData, deviceMemory: nav.deviceMemory, hardwareConcurrency: nav.hardwareConcurrency, coarsePointer: mm('(pointer:coarse)'),
      secureContext: window.isSecureContext !== false, hasMediaDevices: !!(nav.mediaDevices && nav.mediaDevices.getUserMedia)
    };
    var state = Core.stateFrom(env), plan = Core.decide(state);
    window.__gsEnv = env; window.__gsState = state; window.__gsPlan = plan;
    if (plan.show && !plan.go) {
      /* The splash will play on this page: paint plain ink from the first frame (no flash of the page, or of white, before the overlay
         exists). js/splash.js removes the class as soon as the overlay is up; the timer is the fail-open if it never gets that far. */
      document.documentElement.className += ' gs-pending';
      window.__gsHold = true;
      window.__gsPendingTimer = setTimeout(function () { document.documentElement.className = document.documentElement.className.replace(/\bgs-pending\b/g, '').trim(); }, 2000);
    }
    if (plan.go) {
      try { sessionStorage.setItem(Core.KEYS.handoff, plan.mode); } catch (e) { return; }   // no storage: cannot hand off, so stay put
      /* Leaving: the landing page skips its heavy preloads and its 3D scene (both check this flag), and paints plain ink
         so a slow link never flashes the landing page before Home arrives. */
      window.__gsRedirecting = true;
      document.documentElement.className += ' gs-leaving';
      location.replace(plan.go);
    }
  } catch (e) { /* fail open */ }
})();
