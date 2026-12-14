/* Step 2.4 (Preview and canvas): grid and thirds overlay (F144), preview zoom and pan (F145). Both live on the page only and are never drawn into the picture or the export. */
(function (root) {
  'use strict';
  const GRIDS = [['off', 'Off'], ['thirds', 'Thirds'], ['grid', 'Grid'], ['centre', 'Centre'], ['diag', 'Diagonals']];
  /* lines as [x1,y1,x2,y2] on a 0..100 box */
  function gridLines(mode) {
    const v = (x) => [x, 0, x, 100], hz = (y) => [0, y, 100, y];
    if (mode === 'thirds') return [v(100 / 3), v(200 / 3), hz(100 / 3), hz(200 / 3)];
    if (mode === 'grid') { const o = []; for (let i = 1; i < 8; i++) { o.push(v(i * 12.5)); o.push(hz(i * 12.5)); } return o; }
    if (mode === 'centre') return [v(50), hz(50)];
    if (mode === 'diag') return [[0, 0, 100, 100], [100, 0, 0, 100], v(50), hz(50)];
    return [];
  }
  const ZMIN = 1, ZMAX = 6;
  const clampZoom = (z) => Math.min(ZMAX, Math.max(ZMIN, z));
  /* keep the picture reachable: you can pan until its edge reaches the middle of the stage */
  function clampPan(z, px, py, w, h) { const mx = Math.max(0, (z * w) / 2), my = Math.max(0, (z * h) / 2); return [Math.min(mx, Math.max(-mx, px)), Math.min(my, Math.max(-my, py))]; }
  const API = { GRIDS, gridLines, clampZoom, clampPan, ZMIN, ZMAX };
  root.EdCanvas24 = API; if (typeof module !== 'undefined') module.exports = API;
  if (typeof document === 'undefined' || !root.EdUI) return;

  const U = root.EdUI, h = U.h, $ = U.$, KEY = 'genesis.grid';
  const st = { z: 1, px: 0, py: 0, hand: false, grid: (() => { try { return localStorage.getItem(KEY) || 'off'; } catch (e) { return 'off'; } })() };
  const stage = $('#stage'), wrap = $('#cvWrap'); if (!stage || !wrap) return;
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'grid-guides'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true'); wrap.append(svg);
  const pill = h('button', { class: 'zoom-pill', 'data-act': 'zoom-reset', hidden: true, 'aria-label': 'Reset preview zoom', onclick: () => { st.z = 1; st.px = st.py = 0; apply(); } }, '100%');
  const view = h('button', { class: 'view-btn', 'data-act': 'view', 'aria-label': 'Preview view options', onclick: openView }, 'View');
  const hand = h('div', { class: 'hand-layer', hidden: true, 'data-act': 'hand-layer' });
  stage.append(view, pill, hand);

  function drawGrid() {
    svg.textContent = '';
    gridLines(st.grid).forEach((l) => { const e = document.createElementNS(NS, 'line'); ['x1', 'y1', 'x2', 'y2'].forEach((k, i) => e.setAttribute(k, l[i])); e.setAttribute('stroke', 'rgba(255,255,255,.55)'); e.setAttribute('stroke-width', '1'); e.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(e); });
  }
  function apply() {
    const r = stage.getBoundingClientRect(), p = clampPan(st.z, st.px, st.py, r.width, r.height); st.px = p[0]; st.py = p[1];
    wrap.style.transform = st.z === 1 && !st.px && !st.py ? '' : 'translate(' + st.px + 'px,' + st.py + 'px) scale(' + st.z + ')';
    pill.hidden = st.z === 1; pill.textContent = Math.round(st.z * 100) + '%'; hand.hidden = !(st.hand && st.z > 1); hand.style.cursor = 'grab';
    wrap.dataset.zoomed = st.z > 1 ? '1' : '';
  }
  function setZoom(z, cx, cy) { /* zoom about a point so what is under the finger stays there */
    const old = st.z; z = clampZoom(z); if (z === old) return; const r = stage.getBoundingClientRect(), ox = (cx === undefined ? r.left + r.width / 2 : cx) - (r.left + r.width / 2), oy = (cy === undefined ? r.top + r.height / 2 : cy) - (r.top + r.height / 2), k = z / old;
    st.px = ox - (ox - st.px) * k; st.py = oy - (oy - st.py) * k; st.z = z; if (z === 1) st.px = st.py = 0; apply();
  }
  /* hand tool: one finger pans when zoomed in (clip gestures are paused while it is on) */
  let drag = null;
  hand.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, px: st.px, py: st.py }; hand.setPointerCapture(e.pointerId); hand.style.cursor = 'grabbing'; });
  hand.addEventListener('pointermove', (e) => { if (!drag) return; st.px = drag.px + e.clientX - drag.x; st.py = drag.py + e.clientY - drag.y; apply(); });
  const end = () => { drag = null; hand.style.cursor = 'grab'; }; hand.addEventListener('pointerup', end); hand.addEventListener('pointercancel', end);
  stage.addEventListener('wheel', (e) => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); setZoom(st.z * (e.deltaY < 0 ? 1.12 : 1 / 1.12), e.clientX, e.clientY); }, { passive: false });
  root.addEventListener('keydown', (e) => { if (!(e.ctrlKey || e.metaKey) || !$('#studio') || $('#studio').hidden || $('.modal')) return; if (e.key === '=' || e.key === '+') { e.preventDefault(); setZoom(st.z * 1.25); } else if (e.key === '-') { e.preventDefault(); setZoom(st.z / 1.25); } else if (e.key === '0') { e.preventDefault(); st.z = 1; st.px = st.py = 0; apply(); } });

  function openView() {
    if ($('.modal')) return; let m = null; const gridChips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Grid overlay' }), zl = h('b', null, Math.round(st.z * 100) + '%');
    const slider = h('input', { type: 'range', min: 100, max: ZMAX * 100, step: 10, value: Math.round(st.z * 100), 'aria-label': 'Preview zoom', style: 'width:100%' });
    slider.addEventListener('input', () => { setZoom(slider.value / 100); zl.textContent = Math.round(st.z * 100) + '%'; });
    const handBtn = h('button', { class: 'chip' + (st.hand ? ' on' : ''), 'aria-pressed': String(st.hand), 'data-act': 'hand', onclick: () => { st.hand = !st.hand; handBtn.classList.toggle('on', st.hand); handBtn.setAttribute('aria-pressed', String(st.hand)); apply(); } }, 'Hand tool: drag to move the view');
    const draw = () => { gridChips.textContent = ''; GRIDS.forEach((g) => gridChips.append(h('button', { class: 'chip' + (st.grid === g[0] ? ' on' : ''), 'aria-pressed': String(st.grid === g[0]), 'data-grid': g[0], onclick: () => { st.grid = g[0]; try { localStorage.setItem(KEY, g[0]); } catch (e) { /* private mode */ } drawGrid(); draw(); } }, g[1]))); }; draw();
    m = U.modal([h('h3', null, 'Preview view'), h('p', { class: 'mut small' }, 'Only changes what you see here. The video and the export are not affected.'), h('p', null, 'Guide lines'), gridChips, h('p', null, 'Zoom ', zl), slider, handBtn,
      h('div', { class: 'mbtns' }, h('button', { class: 'btn', onclick: () => { st.z = 1; st.px = st.py = 0; apply(); m.close(); } }, 'Reset view'), h('button', { class: 'btn key', onclick: () => m.close() }, 'Done'))]);
  }
  const css = document.createElement('style');
  css.textContent = '.grid-guides{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}.view-btn,.zoom-pill{position:absolute;z-index:4;min-height:44px;min-width:44px;padding:0 12px;border:0;border-radius:22px;background:rgba(0,0,0,.6);color:#fff;font-size:.75rem}.view-btn{right:8px;top:8px}.zoom-pill{right:8px;bottom:8px}.hand-layer{position:absolute;inset:0;z-index:5;touch-action:none}#cvWrap[data-zoomed="1"]{transform-origin:center center}';
  document.head.append(css); drawGrid(); apply();
})(typeof window !== 'undefined' ? window : globalThis);
