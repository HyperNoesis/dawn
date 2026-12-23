/**
 * Genesis has one cut-out engine: Longpipe (MIT, WebGPU / WebGL2). No picker between models and no fallback:
 * if Longpipe cannot start, the error is shown.
 */
(function (root) {
  'use strict';
  const V = root.VS = root.VS || {};
  const LABEL = 'Longpipe neural matting';
  let active = null, lastError = null;

  const pref = () => 'longpipe';
  function createProvider(engine) {
    if (engine && engine !== 'longpipe') throw new Error('Unsupported matting engine: ' + engine);
    if (!V.LongpipeSegmentationProvider) throw new Error('The Longpipe matting engine is not loaded.');
    return new V.LongpipeSegmentationProvider();
  }
  function reportActive(provider, reason) {
    active = provider ? String(provider.current || provider.label || LABEL) : null;
    lastError = reason || null;
  }
  function getStatus(provider) {
    return { selected: 'longpipe', selectedLabel: LABEL, automatic: false, active: provider ? String(provider.current || provider.label || LABEL) : active,
      fallback: false, fallbackReason: null, lastError, ready: !lastError };
  }

  /* The one choice left: how big a Longpipe model to use. */
  function addPicker() {
    const sel = document.getElementById('modelSelect'), field = sel && sel.closest('.field');
    if (!field || document.getElementById('longpipeTierSelect')) return;
    field.style.display = 'none';
    const wrap = document.createElement('div'); wrap.className = 'field';
    const label = document.createElement('label'); label.htmlFor = 'longpipeTierSelect'; label.textContent = 'Model size';
    const tier = document.createElement('select'); tier.id = 'longpipeTierSelect';
    [['auto', 'Auto (best for this phone)'], ['xs', 'XS · lightest'], ['small', 'Small'], ['medium', 'Medium'], ['large', 'Large'], ['xl', 'XL · highest capacity']]
      .forEach(([value, text]) => { const o = document.createElement('option'); o.value = value; o.textContent = text; tier.appendChild(o); });
    try { tier.value = localStorage.getItem('vs_longpipe_tier') || 'auto'; } catch (_) { tier.value = 'auto'; }
    const note = document.createElement('div'); note.className = 'honesty-note'; note.setAttribute('role', 'status');
    tier.addEventListener('change', () => {
      try { localStorage.setItem('vs_longpipe_tier', tier.value); } catch (_) {}
      note.textContent = 'Model size saved. It applies the next time the camera starts.';
    });
    wrap.append(label, tier, note);
    field.parentNode.insertBefore(wrap, field.nextSibling);
  }

  V.MatteEngines = { pref, createProvider, reportActive, getStatus, isAutomaticDefault: () => false, validateProvider: () => true, ready: Promise.resolve() };
  if (typeof module !== 'undefined' && module.exports) module.exports = V.MatteEngines;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addPicker, { once: true });
    else addPicker();
  }
})(typeof window !== 'undefined' ? window : globalThis);
