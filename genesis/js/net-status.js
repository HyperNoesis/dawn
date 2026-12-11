/** App-wide connection status (constitution 12.15). Calm, persistent, honest: Genesis works on this device; only cloud-backed
 *  features (live calls, going live, AI scenes, cloud accounts) need a connection. Appears only while offline; never blocks the page. */
(function () {
  'use strict';
  let bar;
  function ensure() {
    if (bar) return bar;
    bar = document.createElement('div');
    bar.className = 'g-offline'; bar.setAttribute('role', 'status'); bar.hidden = true;
    bar.textContent = 'Offline. Editing keeps working; sharing needs a connection.';
    document.body.insertBefore(bar, document.body.firstChild); return bar;
  }
  function sync() { ensure().hidden = navigator.onLine !== false; }
  window.addEventListener('online', sync); window.addEventListener('offline', sync);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync); else sync();
  window.VS = window.VS || {}; window.VS.netStatus = { isOnline: () => navigator.onLine !== false };
})();
