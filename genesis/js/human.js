/* "I'm not a robot" on the sign-in page. One tap, always finishes, under a second.
 * It stops simple form-filling bots only: it runs in the browser. Server-side protection is Supabase's Bot protection setting.
 * Also remembers whether this visit is the return leg of an email link or Google, before the sign-in client cleans the address. */
(function () {
  'use strict';
  window.__gsAuthReturn = /[#&?](access_token|code)=/.test(location.href);
  var passed = false, boxes = [];
  var css = document.createElement('style');
  css.textContent = '.human{display:flex;align-items:center;gap:12px;width:100%;min-height:52px;margin:4px 0 12px;padding:0 16px;border-radius:10px;border:1px solid rgba(244,240,232,.18);background:rgba(244,240,232,.04);color:inherit;font:500 14px/1.3 inherit;font-family:inherit;text-align:left;cursor:pointer}' +
    '.human i{display:grid;place-items:center;flex:none;width:24px;height:24px;border-radius:6px;border:2px solid rgba(244,240,232,.5);font-style:normal}' +
    '.human.busy i{border-radius:50%;border-color:rgba(244,240,232,.2);border-top-color:#EDBB63;animation:humanspin .6s linear infinite}' +
    '.human.done{cursor:default}.human.done i{background:#3BB273;border-color:#3BB273}.human.done i:after{content:"";width:6px;height:11px;border:solid #fff;border-width:0 2.5px 2.5px 0;transform:translateY(-1px) rotate(45deg)}' +
    '.human.need{border-color:#E5737A}@keyframes humanspin{to{transform:rotate(360deg)}}';
  document.head.appendChild(css);

  function paint(state, text) {
    boxes.forEach(function (b) {
      b.className = 'human' + (state ? ' ' + state : ''); b.lastChild.textContent = text;
      b.setAttribute('aria-checked', state === 'done' ? 'true' : 'false');
    });
  }
  /* A small piece of work (about four thousand hashes) so a script cannot submit thousands of forms for free. */
  async function work() {
    if (!(window.crypto && crypto.subtle)) return;
    var seed = String(Date.now()) + Math.random(), enc = new TextEncoder();
    for (var n = 0; n < 40000; n += 64) {
      var batch = [];
      for (var j = 0; j < 64; j++) batch.push(crypto.subtle.digest('SHA-256', enc.encode(seed + (n + j))));
      var out = await Promise.all(batch);
      if (out.some(function (d) { var u = new Uint8Array(d); return u[0] === 0 && u[1] < 16; })) return;
    }
  }
  function check(e) {
    var box = e.currentTarget;
    if (passed || !e.isTrusted || box.classList.contains('busy')) return;
    paint('busy', 'Checking…');
    var finish = function () { passed = true; paint('done', 'Verified'); };
    Promise.race([work(), new Promise(function (r) { setTimeout(r, 1500); })]).then(finish, finish);   // never left hanging
  }
  function need(e) {
    if (passed) return;
    e.preventDefault(); e.stopImmediatePropagation();
    paint('need', 'Tick this box to continue');
    var seen = boxes.filter(function (b) { return b.offsetParent; })[0]; if (seen) seen.focus();
  }
  document.addEventListener('DOMContentLoaded', function () {
    ['signInForm', 'signUpForm', 'forgotForm'].forEach(function (id) {
      var form = document.getElementById(id), send = form && form.querySelector('button[type=submit]'); if (!send) return;
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'human'; b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', 'false');
      b.innerHTML = '<i aria-hidden="true"></i><span>I’m not a robot</span>';
      b.addEventListener('click', check); send.parentNode.insertBefore(b, send); boxes.push(b);
    });
  });
  document.addEventListener('submit', need, true);
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#magicLink')) need(e); }, true);
})();
