/* Studio to call (live plan 3.4): the call page docks beside the Studio preview, so what is on screen is what is sent. */
(function () {
  'use strict';
  var button = document.getElementById('quickCallBtn');
  if (!button) return;
  var dock = null, frame = null, sizeButton = null;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function live() { try { return frame.contentWindow.GenesisLive; } catch (e) { return null; } }
  function startStudio() {
    var state = window.VS && window.VS.programState && window.VS.programState(), start = document.getElementById('startBtn');
    if (state && !state.running && start) start.click();
  }
  function setMin(min) { dock.classList.toggle('min', min); sizeButton.textContent = min ? 'Show' : 'Hide'; }
  function close(x) {
    var call = live();
    if (call && call.inCall() && x.textContent !== 'Leave call?') { x.textContent = 'Leave call?'; setTimeout(function () { x.textContent = 'Close'; }, 4000); return; }
    if (call) call.leave();
    dock.remove(); dock = frame = null; document.body.classList.remove('with-call');
  }
  function open(code) {
    if (dock) return setMin(false);
    startStudio();
    dock = el('aside', 'sc-dock'); dock.setAttribute('aria-label', 'Call');
    var head = el('div', 'sc-head'), x = el('button', '', 'Close');
    sizeButton = el('button', '', 'Hide'); x.type = sizeButton.type = 'button';
    sizeButton.addEventListener('click', function () { setMin(!dock.classList.contains('min')); });
    x.addEventListener('click', function () { close(x); });
    head.append(el('strong', '', 'Call'), sizeButton, x);
    frame = el('iframe'); frame.title = 'Call';
    frame.allow = 'camera; microphone; display-capture; autoplay; clipboard-write; web-share; screen-wake-lock';
    frame.src = 'live.html?embed=studio' + (code ? '&room=' + encodeURIComponent(code) : '');
    dock.append(head, frame); document.body.append(dock); document.body.classList.add('with-call');
  }
  button.addEventListener('click', function () { open(''); });
  var asked = new URLSearchParams(location.search).get('call');
  if (asked) addEventListener('load', function () { open(asked); });   // Studio's own scripts load after this one
})();
