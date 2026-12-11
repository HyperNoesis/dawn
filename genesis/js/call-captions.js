/* K-06: captions of your own voice on your own screen. Not sent to the other person. */
(function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition; if (!SR) return;
  const b = document.createElement('button'), out = document.createElement('p'); let rec = null;
  b.type = 'button'; b.textContent = 'Captions (only you see them)'; b.setAttribute('aria-pressed', 'false'); out.setAttribute('aria-live', 'polite');
  b.style.cssText = 'min-height:44px;margin:8px 16px';
  const stop = () => { if (rec) { const r = rec; rec = null; r.stop(); } b.setAttribute('aria-pressed', 'false'); out.textContent = ''; };
  b.onclick = () => {
    if (rec) return stop();
    rec = new SR(); rec.continuous = true; rec.interimResults = true;
    rec.onresult = (e) => { out.textContent = e.results[e.results.length - 1][0].transcript; };
    rec.onerror = (e) => { stop(); out.textContent = 'Captions stopped: ' + e.error; };
    rec.onend = () => { if (rec) try { rec.start(); } catch (_) { stop(); } };
    rec.start(); b.setAttribute('aria-pressed', 'true');
  };
  (document.getElementById('mainContent') || document.querySelector('main') || document.body).append(b, out);
})();
