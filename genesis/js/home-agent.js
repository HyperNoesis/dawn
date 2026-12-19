/* Home page entry to the Genesis AI chat. Typing here does not call any API: it saves your words and opens the Editor, which shows a plan on your video. */
(function () {
  'use strict';
  var form = document.getElementById('hxAskForm'), input = document.getElementById('hxAskInput'); if (!form || !input) return;
  function go(t) {
    t = String(t || '').trim(); if (!t) { input.focus(); return; }
    try { localStorage.setItem('genesis.agent.pending.v1', JSON.stringify({ t: t.slice(0, 400), at: Date.now() })); } catch (e) { /* private mode: the editor opens without the request */ }
    location.href = 'editor-pro.html';
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); go(input.value); });
  Array.prototype.forEach.call(document.querySelectorAll('[data-ask]'), function (b) { b.addEventListener('click', function () { go(b.getAttribute('data-ask')); }); });
})();
