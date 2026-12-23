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
  css.textContent = '[data-pro]::after{content:"";display:inline-block;margin-left:4px;width:13px;height:13px;vertical-align:middle;background:url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%2024%2024%27%3E%3Cdefs%3E%3ClinearGradient%20id%3D%27g%27%20x1%3D%270%27%20y1%3D%270%27%20x2%3D%271%27%20y2%3D%271%27%3E%3Cstop%20offset%3D%270%27%20stop-color%3D%27%235CF2C2%27/%3E%3Cstop%20offset%3D%27.45%27%20stop-color%3D%27%233E8BFF%27/%3E%3Cstop%20offset%3D%27.7%27%20stop-color%3D%27%239B4DFF%27/%3E%3Cstop%20offset%3D%271%27%20stop-color%3D%27%23FF3D7F%27/%3E%3C/linearGradient%3E%3C/defs%3E%3Cpath%20fill%3D%27url%28%23g%29%27%20d%3D%27M7%202h10l5%207-10%2013L2%209z%27/%3E%3Cpath%20fill%3D%27%23fff%27%20fill-opacity%3D%27.55%27%20d%3D%27M7%202l2%207H2zM9%209h6l-3%2013z%27/%3E%3Cpath%20fill%3D%27%23fff%27%20fill-opacity%3D%27.85%27%20d%3D%27M9%209l3-7%203%207z%27/%3E%3Cpath%20fill%3D%27%23120a3a%27%20fill-opacity%3D%27.25%27%20d%3D%27M15%209h7L12%2022z%27/%3E%3Cpath%20fill%3D%27%23fff%27%20d%3D%27M18.5%201l.8%202.7%202.7.8-2.7.8-.8%202.7-.8-2.7-2.7-.8%202.7-.8z%27/%3E%3C/svg%3E") center/contain no-repeat}#tools [data-pro]{position:relative}#tools [data-pro]::after{position:absolute;top:2px;right:2px;margin:0}';
  document.head.append(css);
  function mark(el) { const on = isPro(el.textContent); if (on !== el.hasAttribute('data-pro')) el.toggleAttribute('data-pro', on); }
  let queued = false;
  const scan = () => { queued = false; document.querySelectorAll('button').forEach(mark); };
  const watch = () => { new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(scan); } }).observe(document.body, { childList: true, subtree: true, characterData: true }); scan(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})(typeof window !== 'undefined' ? window : globalThis);
