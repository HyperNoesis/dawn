/* Genesis entry router (v1.11). Runs first in <head> of the landing page, before any heavy resource is requested.
 * If this device already has an account or a guest studio, it sends the visitor straight to Home and the splash plays there.
 * Everything else is decided by js/splash.js. Fails open: any error and the landing page simply loads as it always did. */
(function () {
  'use strict';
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
