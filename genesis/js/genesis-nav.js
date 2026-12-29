/* Genesis takes over every page change: our loader on black, from the tap until the next page is ready. */
(function () {
  'use strict';
  if (window.__gsNav) return; window.__gsNav = 1;
  var d = document, root = d.documentElement, KEY = 'gs:nav', el = null, wait = 0, cap = 0, shownAt = 0;
  var style = d.createElement('style');
  style.textContent = 'html,body{overscroll-behavior-y:contain}.g-nav{position:fixed;inset:0;z-index:2147482000;background:#000 url("data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9Ii02MCAtNDUgNTc0IDU3NCI+PHN0eWxlPnBhdGgsY2lyY2xle3RyYW5zZm9ybS1vcmlnaW46MjI3cHggMjQycHg7YW5pbWF0aW9uOjEuN3MgY3ViaWMtYmV6aWVyKC43LDAsLjI1LDEpIGluZmluaXRlfXBhdGh7YW5pbWF0aW9uLW5hbWU6bX1Aa2V5ZnJhbWVzIG17MCV7dHJhbnNmb3JtOnJvdGF0ZSgwKSBzY2FsZSgxKX00NCUsNTYle3RyYW5zZm9ybTpyb3RhdGUoMTgwZGVnKSBzY2FsZSguMDYpfTEwMCV7dHJhbnNmb3JtOnJvdGF0ZSgzNjBkZWcpIHNjYWxlKDEpfX0uY3thbmltYXRpb24tbmFtZTpjO2FuaW1hdGlvbi10aW1pbmctZnVuY3Rpb246ZWFzZS1pbi1vdXR9QGtleWZyYW1lcyBjezAlLDIyJSw3OCUsMTAwJXtvcGFjaXR5OjA7dHJhbnNmb3JtOnNjYWxlKC4yKX01MCV7b3BhY2l0eToxO3RyYW5zZm9ybTpzY2FsZSgxKX19PC9zdHlsZT48ZGVmcz48cmFkaWFsR3JhZGllbnQgaWQ9ImciPjxzdG9wIG9mZnNldD0iMCIgc3RvcC1jb2xvcj0iI2ZmZjBjZiIvPjxzdG9wIG9mZnNldD0iLjIyIiBzdG9wLWNvbG9yPSIjZThiZDc4IiBzdG9wLW9wYWNpdHk9Ii45Ii8+PHN0b3Agb2Zmc2V0PSIxIiBzdG9wLWNvbG9yPSIjZDJhNTY1IiBzdG9wLW9wYWNpdHk9IjAiLz48L3JhZGlhbEdyYWRpZW50PjwvZGVmcz48Y2lyY2xlIGNsYXNzPSJjIiBjeD0iMjI3IiBjeT0iMjQyIiByPSIxNTAiIGZpbGw9InVybCgjZykiLz48cGF0aCBmaWxsPSIjZDJhNTY1IiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIHN0eWxlPSJhbmltYXRpb24tZGVsYXk6LTEuNzBzIiBkPSJNMjIxLjkgNDgwLjJMMjAyLjAgNDc4LjlMMTg3LjQgNDc2LjZMMTY1LjEgNDcwLjdMMTQxLjcgNDYyLjJMMTIzLjIgNDUyLjhMMTAwLjUgNDM4LjdMODMuNyA0MjUuMUw3MC4yIDQxMi40TDU0LjMgMzk0LjdMNDEuNSAzNzYuOEwyOC4yIDM1My43TDE3LjQgMzI5LjNMMTEuMyAzMDkuN0w2LjcgMjg3LjdMNC4zIDI2OS4zTDQuNiAyNDguOEwxOS4zIDI2Mi4xTDIyNy45IDQ3NS41TDIzMC43IDQ3OS43WiIvPjxwYXRoIGZpbGw9IiNmM2VmZTciIGZpbGwtcnVsZT0iZXZlbm9kZCIgc3R5bGU9ImFuaW1hdGlvbi1kZWxheTotMS42MnMiIGQ9Ik00MzYuMyA0ODAuM0wzMjYuMCA0NzkuNkwxNTIuMyAyOTkuMUwyNjMuNiAyOTkuMUw0MTcuNSA0NTUuNUw0NDAuMSA0NzkuMkw0MzkuNyA0ODAuM1oiLz48cGF0aCBmaWxsPSIjZjNlZmU3IiBmaWxsLXJ1bGU9ImV2ZW5vZGQiIHN0eWxlPSJhbmltYXRpb24tZGVsYXk6LTEuNTRzIiBkPSJNMzQ0LjIgMzQxLjVMMzI4LjQgMzI1LjdMMzI3LjkgMzIzLjdMMzQwLjUgMzA4LjBMMzUwLjEgMjkyLjVMMzU2LjAgMjc5LjVMMzYwLjggMjY1LjFMMzY1LjcgMjM3LjhMMzY1LjYgMjE1LjRMMzY0LjQgMjAyLjlMMzYwLjkgMTg0LjlMMzUzLjUgMTY1LjNMMzQ4LjcgMTU1LjhMMzQxLjcgMTQ0LjBMMzMzLjYgMTMzLjVMMzE2LjcgMTE2LjdMMjk1LjUgMTAxLjVMMjcxLjcgOTAuM0wyNDguNiA4NC40TDI0MC45IDg0LjJMMjM4LjMgODMuMkwyMTguNyA4My4yTDIwNi4yIDg0LjNMMjAzLjggODUuNkwxOTQuMyA4Ni44TDE4Mi45IDkwLjJMMTcxLjEgOTUuMkwxNTAuMyAxMDcuMUwxMzIuMSAxMjIuMkwxMjAuMiAxMzUuMEwxMTEuMiAxNDcuMkwxMDEuNCAxNjUuNkw5My4xIDE4OS4yTDg5LjYgMjA4LjFMODguNiAyMjguM0w4OS42IDI0NS4xTDkwLjcgMjQ3LjZMOTEuOSAyNTkuM0w5NS41IDI3MC4xTDk1LjMgMjcyLjJMMTAwLjMgMjg1LjJMMTA2LjIgMjk3LjJMMTEzLjEgMzA3LjNMMTEyLjYgMzA4LjRMNi44IDIwMC40TDEwLjAgMTc3LjRMMTEuMCAxNzYuNUwxMS4yIDE3My4xTDEyLjQgMTcxLjVMMTcuMiAxNTMuMEwyNC4yIDEzNC45TDMxLjQgMTIwLjZMNDIuMyAxMDIuNUw2My43IDc1LjNMODcuNSA1Mi41TDEwNi4zIDM4LjRMMTI3LjYgMjYuNEwxNDQuNyAxOC4xTDE2NC44IDExLjFMMTg0LjYgNi4yTDIxMS4yIDIuOEwyNDIuMCAyLjhMMjQ2LjAgMy44TDI1NS44IDMuOUwyNzUuMyA3LjNMMjk2LjIgMTMuMkwzMjIuMyAyNC4wTDM0MC4zIDMzLjZMMzY0LjIgNTAuM0wzODAuNiA2NC4zTDM5Ny4yIDgyLjRMNDExLjQgMTAxLjFMNDE5LjggMTE0LjVMNDMxLjkgMTM4LjNMNDM4LjAgMTUzLjZMNDQ1LjAgMTc5LjFMNDQ2LjIgMTg5LjNMNDQ3LjMgMTkwLjJMNDQ5LjggMjA5LjRMNDUxLjAgMjM0LjVMMzcwLjQgMzE3LjNMMzQ2LjUgMzQxLjBaIi8+PC9zdmc+") center/108px no-repeat}';
  (d.head || root).appendChild(style);
  function flag(v) { try { if (v) sessionStorage.setItem(KEY, '1'); else { var had = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); return had; } } catch (e) { return null; } }
  function hide() { clearTimeout(wait); clearTimeout(cap); if (el) el.remove(); }
  function show() {
    if (window.__gsHold) return;   // the intro is playing: it owns the screen
    if (!el) {
      el = d.createElement('div'); el.className = 'g-nav'; el.setAttribute('role', 'status'); el.setAttribute('aria-label', 'Loading');
      el.addEventListener('click', function () { if (Date.now() - shownAt > 4000) hide(); });   // never a trap
    }
    shownAt = Date.now(); if (!el.isConnected) root.appendChild(el);
    clearTimeout(cap); cap = setTimeout(hide, 15000);
  }
  /* arriving: stay covered if we came from inside Genesis; otherwise only if this page is slow */
  var came = flag(); if (came) show();   // a cold start belongs to the intro, never the loader
  addEventListener('load', hide);
  d.addEventListener('DOMContentLoaded', function () { setTimeout(hide, 900); });
  addEventListener('pageshow', function (e) { if (e.persisted) { flag(); hide(); } });
  /* leaving */
  function leaving() { if (!came && d.readyState === 'loading') return; flag(true); show(); }
  function ours(u) { return /^https?:$/.test(u.protocol) && u.origin === location.origin; }
  if (window.navigation && navigation.addEventListener) {
    navigation.addEventListener('navigate', function (e) {
      if (e.hashChange || e.downloadRequest != null || e.destination.sameDocument || !ours(new URL(e.destination.url))) return;
      if (e.signal) e.signal.addEventListener('abort', function () { flag(); hide(); });
      setTimeout(function () { if (!e.defaultPrevented && !(e.signal && e.signal.aborted)) leaving(); }, 0);
    });
  } else {
    addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || a.target === '_blank' || a.hasAttribute('download')) return;
      var u = new URL(a.href, location.href);
      if (ours(u) && (u.pathname !== location.pathname || u.search !== location.search)) leaving();
    });
  }
})();
