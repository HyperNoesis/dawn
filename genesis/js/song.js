/* The Genesis song: a round button wherever a page has <span data-song></span>. Off until tapped; it then carries on from page to page. */
(function () {
  'use strict';
  var slot = document.querySelector('[data-song]'); if (!slot) return;
  var get = function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
  var set = function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} };
  var css = document.createElement('style');
  css.textContent = '.song{display:inline-grid;place-items:center;flex:none;width:40px;height:40px;padding:0;border-radius:50%;border:1.5px solid rgba(244,240,232,.22);background:none;color:inherit;cursor:pointer}' +
    '.song[aria-pressed=true]{border-color:#EDBB63;color:#EDBB63}.song span{display:flex;align-items:center;gap:3px;height:16px}.song i{width:3px;height:6px;border-radius:3px;background:currentColor}' +
    '.song[aria-pressed=true] i{animation:songbar .9s ease-in-out infinite}.song i:nth-child(2){height:13px;animation-delay:-.3s}.song i:nth-child(3){height:9px;animation-delay:-.6s}' +
    '@keyframes songbar{50%{height:16px}}@media(prefers-reduced-motion:reduce){.song i{animation:none!important}}';
  document.head.appendChild(css);
  var b = document.createElement('button'), audio = null;
  b.type = 'button'; b.className = 'song'; b.innerHTML = '<span aria-hidden="true"><i></i><i></i><i></i></span>';
  slot.appendChild(b);
  function paint(on) { b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', on ? 'Pause the music' : 'Play music'); b.title = on ? 'Pause the music' : 'Play music'; }
  function player() {
    if (audio) return audio;
    audio = new Audio('assets/landing/txmy-ethereal-slowed.mp3'); audio.loop = true; audio.volume = .45;
    audio.addEventListener('loadedmetadata', function () { var t = parseFloat(get('g_song_t')); if (t > 0 && t < audio.duration) audio.currentTime = t; });
    audio.addEventListener('play', function () { paint(true); });
    audio.addEventListener('pause', function () { paint(false); });
    return audio;
  }
  function play() { player().play().catch(function () { paint(false); }); }
  b.addEventListener('click', function () {
    if (audio && !audio.paused) { set('g_song', '0'); audio.pause(); } else { set('g_song', '1'); play(); }
  });
  addEventListener('pagehide', function () { if (audio && audio.currentTime) set('g_song_t', String(audio.currentTime)); });
  paint(false);
  if (get('g_song') === '1') {
    play();   // browsers may refuse sound before a tap on a new page: then start on the first one
    addEventListener('pointerdown', function once(e) { removeEventListener('pointerdown', once); if (!b.contains(e.target) && get('g_song') === '1') play(); });
  }
})();
