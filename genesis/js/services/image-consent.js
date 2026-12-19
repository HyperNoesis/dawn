(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  const KEY = 'genesis.ai.image.consent.v1';
  function hasConsent() {
    try { return root.GenesisAI && root.GenesisAI.hasImageConsent ? root.GenesisAI.hasImageConsent() : localStorage.getItem(KEY) === '1'; }
    catch (_) { return false; }
  }
  function confirmImageConsent(message) {
    if (hasConsent()) return Promise.resolve(true);
    const A = root.GenesisAI;
    if (!A || !A.image) return Promise.resolve(false);
    return new Promise((resolve) => {
      const d = document.createElement('dialog');
      d.className = 'gai-consent';
      d.setAttribute('aria-labelledby', 'gai-consent-title');
      const box = document.createElement('div'); box.className = 'gai-consent__box';
      const title = document.createElement('h2'); title.id = 'gai-consent-title'; title.textContent = 'Before Genesis creates your image';
      const copy = document.createElement('p');
      copy.textContent = message || 'Your prompt and selected pictures will be sent to Genesis AI to create a result. Your camera stream and video project are not uploaded.';
      const note = document.createElement('p'); note.className = 'gai-consent__note';
      note.textContent = 'This permission is remembered on this device. You can clear it in browser site settings.';
      const actions = document.createElement('div'); actions.className = 'gai-consent__actions';
      const cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Not now';
      const allow = document.createElement('button'); allow.type = 'button'; allow.className = 'gai-consent__allow'; allow.textContent = 'Allow and continue';
      actions.append(cancel, allow); box.append(title, copy, note, actions); d.append(box); document.body.append(d);
      let settled = false;
      const finish = (ok) => { if (settled) return; settled = true; try { d.close(); } catch (_) {} d.remove(); resolve(ok); };
      cancel.addEventListener('click', () => finish(false));
      allow.addEventListener('click', () => { try { A.setImageConsent(true); } catch (_) {} finish(true); });
      d.addEventListener('cancel', (event) => { event.preventDefault(); finish(false); });
      d.addEventListener('close', () => finish(false), { once: true });
      if (typeof d.showModal === 'function') d.showModal();
      else {
        d.remove();
        const ok = root.confirm('Allow Genesis to send your prompt and selected reference pictures to its image service? Your camera stream and video project are not uploaded.');
        if (ok) { try { A.setImageConsent(true); } catch (_) {} }
        resolve(!!ok);
      }
    });
  }
  V.confirmImageConsent = confirmImageConsent;
})(window);
