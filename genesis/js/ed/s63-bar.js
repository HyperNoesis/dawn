/* Video progress bar. Saved on the project as p.bar = { color, pos: 'top'|'bottom', size } and drawn by the engine, so preview equals export. */
(function (root) {
  'use strict';
  const SIZES = { thin: 0.006, medium: 0.012, thick: 0.022 }, COLORS = ['#ffffff', '#ffd60a', '#ff3b30', '#34c759', '#0a84ff'];
  function draw(x, bar, k, w, h) {
    const H = Math.max(2, Math.round(h * (SIZES[bar.size] || SIZES.medium))), y = bar.pos === 'top' ? 0 : h - H;
    x.save(); x.setTransform(1, 0, 0, 1, 0, 0); x.filter = 'none'; x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 0.3; x.fillStyle = '#000'; x.fillRect(0, y, w, H);
    x.globalAlpha = 1; x.fillStyle = bar.color || COLORS[0]; x.fillRect(0, y, Math.round(w * Math.min(1, Math.max(0, k))), H); x.restore();
  }
  const api = { SIZES, draw };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.EdBar = api;
  const U = root.EdUI; if (!U || !U.PANELS) return;
  const { h, S } = U;
  U.PANELS.progress = {
    title: () => 'Progress bar',
    build(body) {
      const cur = S.p.bar, st = Object.assign({ color: COLORS[0], pos: 'bottom', size: 'medium' }, cur);
      const set = (patch) => { U.edit(() => { S.p.bar = patch ? Object.assign(st, patch) : null; }); U.renderSheet(); };
      const chips = (list, key) => h('div', { class: 'chips' }, ...list.map(([v, t]) => h('button', { class: 'chip' + (cur && st[key] === v ? ' on' : ''), 'aria-pressed': !!cur && st[key] === v, 'data-bar': v, onclick: () => set({ [key]: v }) }, t)));
      body.append(h('small', { class: 'mut' }, 'A bar that fills as the video plays. Apps may cover the very top or bottom with their own buttons.'),
        chips([['bottom', 'Bottom'], ['top', 'Top']], 'pos'), chips([['thin', 'Thin'], ['medium', 'Medium'], ['thick', 'Thick']], 'size'),
        chips([['#ffffff', 'White'], ['#ffd60a', 'Yellow'], ['#ff3b30', 'Red'], ['#34c759', 'Green'], ['#0a84ff', 'Blue']], 'color'),
        h('div', { class: 'chips' }, h('button', { class: 'chip', 'data-bar': 'off', onclick: () => set(null) }, 'Remove')));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
