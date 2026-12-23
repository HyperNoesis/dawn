/* Marks the features that do heavy processing (AI, analysis, cloud) with a PRO tag. Display only: nothing is locked or charged.
   The tag is a CSS ::after on a data attribute, so button names, command search and tests are unchanged. Edit LIST to change what is Pro. */
(function (root) {
  'use strict';
  const LIST = ['Auto captions', 'Create captions', 'Cutout', 'Cutout & key', 'Remove background', 'Redo cutout', 'Cut silences', 'Denoise', 'Reduce noise', 'Stabilise', 'Remove flicker', 'Make it smooth',
    'Follow', 'Follow a subject', 'Follow the speaker', 'Track object', 'Track an object', 'Reframe selected clip', 'Split at scene changes', 'Scenes', 'Find the best moments', 'Find the best frames', 'Listen to this video'];
  const set = new Set(LIST.map((s) => s.toLowerCase()));
  const isPro = (text) => set.has(String(text || '').replace(/\s+/g, ' ').trim().toLowerCase());
  const api = { LIST, isPro };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.EdProTags = api;
  if (typeof document === 'undefined') return;
  const css = document.createElement('style');
  css.textContent = '[data-pro]::after{content:"PRO";display:inline-block;margin-left:4px;padding:0 4px;border-radius:4px;background:#ffd60a;color:#111;font:700 9px/14px system-ui,sans-serif;vertical-align:middle}#tools [data-pro]{position:relative}#tools [data-pro]::after{position:absolute;top:2px;right:2px;margin:0}';
  document.head.append(css);
  function mark(el) { const on = isPro(el.textContent); if (on !== el.hasAttribute('data-pro')) el.toggleAttribute('data-pro', on); }
  let queued = false;
  const scan = () => { queued = false; document.querySelectorAll('button').forEach(mark); };
  const watch = () => { new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true, characterData: true }); scan(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})(typeof window !== 'undefined' ? window : globalThis);
