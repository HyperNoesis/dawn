/* One face for each person, everywhere: photo if they have one, initials if not. */
(function () {
  'use strict';
  const V = window.VS = window.VS || {};
  const cfg = () => V.config || {};
  const initials = (n) => String(n || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase() || '?';
  const publicUrl = (id) => cfg().supabaseUrl ? cfg().supabaseUrl + '/storage/v1/object/public/avatars/' + encodeURIComponent(id) + '.jpg' : '';
  /* src wins (your own photo on this phone); otherwise the person's public photo. A missing photo leaves the initials. */
  function face(name, id, src) {
    const box = document.createElement('span'); box.className = 'face'; box.setAttribute('aria-hidden', 'true'); box.textContent = initials(name);
    const url = src || (id ? publicUrl(id) : '');
    if (url) { const i = new Image(); i.alt = ''; i.onerror = () => i.remove(); i.src = url; box.appendChild(i); }
    return box;
  }
  async function send(method, id, body) {
    const t = await V.auth.getAccessToken(); if (!t) throw new Error('Sign in again to change your photo.');
    const headers = { apikey: cfg().supabaseAnonKey, Authorization: 'Bearer ' + t };
    if (body) Object.assign(headers, { 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'cache-control': 'max-age=300' });
    return fetch(cfg().supabaseUrl + '/storage/v1/object/avatars/' + encodeURIComponent(id) + '.jpg', { method, headers, body });
  }
  V.face = face;
  V.avatar = {
    publicUrl,
    publish: async (id, dataUrl) => { const r = await send('POST', id, await (await fetch(dataUrl)).blob()); if (!r.ok) throw new Error('Your photo is saved on this phone, but it did not upload. Try again.'); },
    unpublish: async (id) => { const r = await send('DELETE', id); if (!r.ok && r.status !== 404 && r.status !== 400) throw new Error('Could not remove your public photo. Try again.'); },
  };
})();
