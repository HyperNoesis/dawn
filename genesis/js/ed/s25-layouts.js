/* Step 2.5: split-screen layouts (F182) and collage grids (F183).
   A layout is a list of cells (x, y, w, h as fractions of the canvas). Placing a clip in a cell sets only fields the editor already has:
   tf.x, tf.y, tf.s, crop and fit, so preview, export, undo, keyframes and templates all work with no new rendering code.
   The maths is pure and unit-tested (tools/unit/s25-layouts.test.js). The page part is a section in the Canvas panel. */
(function (root) {
  'use strict';
  const GAP = 0.01; /* gap between cells, as a fraction of the shorter canvas side */
  const grid = (cols, rows) => { const o = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) o.push([c / cols, r / rows, 1 / cols, 1 / rows]); return o; };
  const LAYOUTS = [
    { id: 'lr', name: 'Side by side', kind: 'split', cells: grid(2, 1) },
    { id: 'tb', name: 'Top and bottom', kind: 'split', cells: grid(1, 2) },
    { id: 'big-l', name: 'Big left, 2 right', kind: 'split', cells: [[0, 0, 2 / 3, 1], [2 / 3, 0, 1 / 3, 0.5], [2 / 3, 0.5, 1 / 3, 0.5]] },
    { id: 'big-t', name: 'Big top, 2 below', kind: 'split', cells: [[0, 0, 1, 2 / 3], [0, 2 / 3, 0.5, 1 / 3], [0.5, 2 / 3, 0.5, 1 / 3]] },
    { id: 'thirds-v', name: 'Three columns', kind: 'split', cells: grid(3, 1) },
    { id: 'thirds-h', name: 'Three rows', kind: 'split', cells: grid(1, 3) },
    { id: 'g2x2', name: 'Grid 2 x 2', kind: 'collage', cells: grid(2, 2) },
    { id: 'g3x2', name: 'Grid 3 x 2', kind: 'collage', cells: grid(3, 2) },
    { id: 'g2x3', name: 'Grid 2 x 3', kind: 'collage', cells: grid(2, 3) },
    { id: 'g3x3', name: 'Grid 3 x 3', kind: 'collage', cells: grid(3, 3) },
    { id: 'hero', name: 'Hero and 4 small', kind: 'collage', cells: [[0, 0, 1, 0.6], [0, 0.6, 0.25, 0.4], [0.25, 0.6, 0.25, 0.4], [0.5, 0.6, 0.25, 0.4], [0.75, 0.6, 0.25, 0.4]] },
    { id: 'mosaic', name: 'Mosaic of 5', kind: 'collage', cells: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.25], [0.5, 0.25, 0.25, 0.25], [0.75, 0.25, 0.25, 0.25], [0, 0.5, 1, 0.5]] }
  ];
  const byId = (id) => LAYOUTS.find((l) => l.id === id) || null;

  /* Cells shrunk by a gap so neighbours do not touch. W and H are the canvas size in pixels. Edges on the canvas border stay flush when `outer` is true. */
  function cellsFor(id, W, H, gap, outer) {
    const L = byId(id); if (!L) return []; const g = (gap == null ? GAP : gap) * Math.min(W, H), gx = g / W, gy = g / H, e = 1e-6;
    return L.cells.map((c) => {
      const l = c[0] < e ? (outer ? gx : 0) : gx / 2, t = c[1] < e ? (outer ? gy : 0) : gy / 2;
      const r = c[0] + c[2] > 1 - e ? (outer ? gx : 0) : gx / 2, b = c[1] + c[3] > 1 - e ? (outer ? gy : 0) : gy / 2;
      return { x: c[0] + l, y: c[1] + t, w: Math.max(0.02, c[2] - l - r), h: Math.max(0.02, c[3] - t - b) };
    });
  }

  /* How to place a source (sw x sh) in a cell on a W x H canvas. mode 'fill' crops the picture to the cell, 'fit' shows all of it.
     Returns { tf: {x, y, s}, crop, fit } to merge into the clip. Matches the engine: k = min(W/cw, H/ch), drawn size = cw * k * s. */
  function place(sw, sh, W, H, cell, mode) {
    const cw0 = cell.w * W, ch0 = cell.h * H; let crop = { l: 0, t: 0, r: 0, b: 0 };
    if (!sw || !sh) { sw = cw0; sh = ch0; }
    if (mode !== 'fit') { const tr = cw0 / ch0, sr = sw / sh; if (Math.abs(tr - sr) > 1e-3) { if (tr < sr) { const k = (1 - tr / sr) / 2; crop = { l: k, t: 0, r: k, b: 0 }; } else { const k = (1 - sr / tr) / 2; crop = { l: 0, t: k, r: 0, b: k }; } } }
    const cw = sw * (1 - crop.l - crop.r), ch = sh * (1 - crop.t - crop.b), k = Math.min(W / cw, H / ch);
    const s = mode === 'fit' ? Math.min(cw0 / (cw * k), ch0 / (ch * k)) : cw0 / (cw * k);
    return { tf: { x: cell.x + cell.w / 2 - 0.5, y: cell.y + cell.h / 2 - 0.5, s }, crop, fit: 'fit' };
  }

  /* Plan for n clips. Extra clips (more than cells) are left alone; fewer clips leave empty cells. */
  function plan(id, sizes, W, H, o) {
    o = o || {}; const cells = cellsFor(id, W, H, o.gap, o.outer);
    return sizes.slice(0, cells.length).map((z, i) => Object.assign({ cell: cells[i] }, place(z && z[0], z && z[1], W, H, cells[i], o.mode || 'fill')));
  }
  const API = { LAYOUTS, byId, cellsFor, place, plan };
  root.EdLayouts25 = API; if (typeof module !== 'undefined') module.exports = API;
  if (typeof document === 'undefined' || !root.EdUI || !root.EdUI.PANELS) return;

  const U = root.EdUI, S = U.S, M = U.M, h = U.h, PANELS = U.PANELS, edit = U.edit, toast = U.toast;
  const st = { mode: 'fill', gap: true };
  const sect = (t) => h('div', { class: 'sect' }, t);
  const isPic = (c) => c && (c.type === 'video' || c.type === 'image');
  function selected() {
    const ids = S.multi && S.multi.length ? S.multi : (S.sel ? [S.sel] : []);
    return ids.map((id) => M.findClip(S.p, id)).filter((f) => f && isPic(f.c));
  }
  function apply(id) {
    const fs = selected(); if (!fs.length) { toast('Select two or more video or photo clips first (long press, then tap more)'); return; }
    const E = S.eng, W = E.w, H = E.h, L = byId(id);
    const out = plan(id, fs.map((f) => { const a = S.p.assets[f.c.assetId]; return a && a.w ? [a.w, a.h] : null; }), W, H, { mode: st.mode, gap: st.gap ? GAP : 0, outer: st.gap });
    const t0 = fs[0].c.start;
    edit(() => {
      out.forEach((o, i) => {
        const c = fs[i].c; c.tf = Object.assign({}, c.tf, o.tf); c.kf = Object.assign({}, c.kf); ['x', 'y', 's'].forEach((k) => { delete c.kf[k]; }); c.crop = o.crop; c.fit = o.fit; c.mask = undefined;
        /* a layout shows every cell at once, so the other clips move to their own overlay lanes and start together with the first */
        if (i > 0 && (fs[i].tr.kind === 'main' || Math.abs(c.start - t0) > 0.005)) { M.removeClip(S.p, c.id); c.start = t0; M.addClip(S.p, c, { overlay: true }); }
      });
    });
    const extra = fs.length - L.cells.length;
    toast(L.name + ': ' + out.length + ' placed' + (extra > 0 ? ', ' + extra + ' left as they were (not enough cells)' : '') + (fs.length < L.cells.length ? ', ' + (L.cells.length - fs.length) + ' empty cell(s)' : ''));
  }
  function icon(l) {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 40 40'); s.setAttribute('width', '40'); s.setAttribute('height', '40'); s.setAttribute('aria-hidden', 'true');
    l.cells.forEach((c) => { const r = document.createElementNS(NS, 'rect'); r.setAttribute('x', 2 + c[0] * 36 + 1); r.setAttribute('y', 2 + c[1] * 36 + 1); r.setAttribute('width', Math.max(1, c[2] * 36 - 2)); r.setAttribute('height', Math.max(1, c[3] * 36 - 2)); r.setAttribute('rx', '2'); r.setAttribute('fill', 'currentColor'); r.setAttribute('opacity', '.8'); s.append(r); });
    return s;
  }
  const base = PANELS.canvas && PANELS.canvas.build;
  if (base) PANELS.canvas.build = function (body) {
    base.call(this, body);
    const n = selected().length, tiles = (kind) => h('div', { class: 'lay-grid' }, LAYOUTS.filter((l) => l.kind === kind).map((l) => h('button', { class: 'lay-tile', 'data-layout': l.id, 'aria-label': l.name + ', ' + l.cells.length + ' cells', onclick: () => apply(l.id) }, icon(l), h('span', null, l.name))));
    const seg = h('div', { class: 'seg' }, [['fill', 'Fill cell'], ['fit', 'Show all']].map((m) => h('button', { class: st.mode === m[0] ? 'on' : '', 'data-mode': m[0], onclick: (e) => { st.mode = m[0]; Array.from(e.currentTarget.parentNode.children).forEach((b) => b.classList.toggle('on', b.dataset.mode === st.mode)); } }, m[1])));
    const gap = h('button', { class: 'chip' + (st.gap ? ' on' : ''), 'data-act': 'layout-gap', 'aria-pressed': String(st.gap), onclick: (e) => { st.gap = !st.gap; e.currentTarget.classList.toggle('on', st.gap); e.currentTarget.setAttribute('aria-pressed', String(st.gap)); } }, 'Gaps between cells');
    body.append(sect('Split screen'), h('p', { class: 'mut small' }, n ? n + ' clip' + (n === 1 ? '' : 's') + ' selected. Each goes into a cell in the order you selected them.' : 'Select two or more clips on the timeline, then pick a layout.'),
      seg, gap, tiles('split'), sect('Collage grids'), tiles('collage'), h('p', { class: 'mut small' }, 'Clips stay on their own tracks and still move, scale and animate by themselves. Overlay tracks draw above the main track, so put every clip of a layout on its own overlay track to see all cells at once.'));
  };
  const css = document.createElement('style');
  css.textContent = '.lay-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:6px 0 12px}.lay-tile{display:flex;flex-direction:column;align-items:center;gap:4px;min-height:72px;padding:8px 4px;border:1px solid var(--wb-line-strong,rgba(255,255,255,.14));border-radius:10px;background:var(--wb-2,#1B1B1D);color:var(--tx,#F2F0EB);font-size:.7rem;text-align:center}.lay-tile:active{background:var(--wb-4,#2C2C30)}';
  document.head.append(css);
})(typeof window !== 'undefined' ? window : globalThis);
