/* Screen 13: focus and exposure lock on the live track (no camera restart). Screen 9: Saved setups shortcut. */
(function () {
  const track = () => [...document.querySelectorAll('video')].map((v) => v.srcObject && v.srcObject.getVideoTracks && v.srcObject.getVideoTracks()[0]).find((t) => t && t.readyState === 'live');
  const cam = document.getElementById('cameraSelect'); if (!cam) return;
  const box = document.createElement('div'), note = document.createElement('p'); note.setAttribute('role', 'status');
  [['focusMode', 'focus'], ['exposureMode', 'exposure']].forEach(([key, name]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ghost sm'; b.textContent = 'Lock ' + name; b.setAttribute('aria-pressed', 'false');
    b.onclick = async () => {
      const t = track(); if (!t) { note.textContent = 'Start the camera first.'; return; }
      const modes = (t.getCapabilities && t.getCapabilities()[key]) || [], on = b.getAttribute('aria-pressed') !== 'true', want = on ? 'manual' : 'continuous';
      if (!modes.includes(want)) { note.textContent = 'This camera does not allow ' + name + ' lock in this browser.'; return; }
      try { await t.applyConstraints({ advanced: [{ [key]: want }] }); b.setAttribute('aria-pressed', String(on)); note.textContent = name[0].toUpperCase() + name.slice(1) + (on ? ' locked.' : ' automatic.'); }
      catch (_) { note.textContent = 'Could not change ' + name + '.'; }
    };
    box.appendChild(b);
  });
  box.appendChild(note); cam.parentElement.appendChild(box);
  const tab = document.querySelector('[data-target="panel-templates"]'), after = document.getElementById('studioAccount');
  if (tab && after) { const s = document.createElement('button'); s.type = 'button'; s.className = 'btn ghost sm'; s.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg>'; s.style.cssText = 'min-width:44px;padding:0'; s.setAttribute('aria-label', 'Saved setups'); s.onclick = () => tab.click(); after.before(s); }
})();
