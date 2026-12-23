/* Sign-in page: "Keep me signed in", one-tap Continue, and saving the login in the phone's or browser's password manager.
 * Genesis itself never stores the password. */
(function () {
  'use strict';
  var auth = window.VS && window.VS.auth; if (!auth) return;
  var keep = true, boxes = [];
  try { keep = localStorage.getItem('g_keep') !== '0'; } catch (e) {}
  function save() {
    try { localStorage.setItem('g_keep', keep ? '1' : '0'); } catch (e) {}
    document.cookie = 'g_live=1; path=/; SameSite=Lax';
  }
  if (window.__gsAuthReturn) save();

  var css = document.createElement('style');
  css.textContent = '.keep{display:flex;align-items:center;gap:10px;margin:2px 0 12px;font-size:14px;cursor:pointer}.keep input{width:19px;height:19px;margin:0;accent-color:#EDBB63}' +
    '.goon{display:flex;flex-direction:column;align-items:center;width:100%;margin:0 0 16px;padding:12px 16px;border-radius:12px;border:1.5px solid #EDBB63;background:rgba(237,187,99,.12);color:inherit;font:600 16px/1.35 inherit;font-family:inherit;cursor:pointer}' +
    '.goon small{font-weight:400;font-size:12.5px;opacity:.75}';
  document.head.appendChild(css);

  ['signInForm', 'signUpForm'].forEach(function (id) {
    var form = document.getElementById(id), send = form && form.querySelector('button[type=submit]'); if (!send) return;
    var l = document.createElement('label'); l.className = 'keep';
    l.innerHTML = '<input type="checkbox"><span>Keep me signed in</span>';
    var box = l.firstChild; box.checked = keep; boxes.push(box);
    box.addEventListener('change', function () { keep = box.checked; boxes.forEach(function (b) { b.checked = keep; }); });
    send.parentNode.insertBefore(l, send);
    form.addEventListener('submit', save, true);
  });

  /* Offer the password manager the login, so next time the phone fills it in. */
  window.__gsRemember = function (email, password) {
    try {
      if (keep && window.PasswordCredential) navigator.credentials.store(new window.PasswordCredential({ id: email, password: password })).catch(function () {});
    } catch (e) {}
  };

  /* Already signed in on this device: one tap, no typing. */
  auth.getCurrentUser().then(function (user) {
    if (!user || window.__gsAuthReturn) return;
    return auth.verify().then(function (ok) {
      if (ok === false) return auth.signOut();
      var form = document.getElementById('signInForm'), tab = document.querySelector('[role=tablist]') || form;
      var b = document.createElement('button'); b.type = 'button'; b.className = 'goon';
      var t = document.createElement('span'); t.textContent = 'Continue as ' + (user.name || user.email);
      var s = document.createElement('small'); s.textContent = user.email;
      b.append(t, s);
      b.addEventListener('click', function () {
        var n = new URLSearchParams(location.search).get('next') || '';
        location.href = /^(studio|home|me|library|image|mix|environments|editor-pro|call|profile|subscription|settings)\.html(\?[A-Za-z0-9_=&.%-]{0,120})?$/.test(n) ? n : 'home.html';
      });
      tab.parentNode.insertBefore(b, tab);
    });
  }).catch(function () {});
})();
