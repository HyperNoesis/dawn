// Curve editor, colour wheel, colour picker, context menu, command palette.
const el = (tag, cls, attrs = {}) => { const n = document.createElement(tag); n.className = cls; for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const filterCommands = (cmds, q) => {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return cmds.filter(c => words.every(w => c.label.toLowerCase().includes(w)));
};
export const wheelValue = (dx, dy, r) => ({ hue: Math.round((Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360), amount: +clamp(Math.hypot(dx, dy) / r).toFixed(2) });
const drag = (node, fn) => {
  node.onpointerdown = e => { node.setPointerCapture(e.pointerId); fn(e); };
  node.onpointermove = e => { if (node.hasPointerCapture(e.pointerId)) fn(e); };
};
export function curveEditor(p = [0.25, 0.25, 0.75, 0.75]) {
  const w = el('div', 'k-curve'), box = el('div', 'k-curve-box'), out = el('output', '');
  box.innerHTML = '<svg viewBox="0 0 1 1" preserveAspectRatio="none"><path vector-effect="non-scaling-stroke"/></svg>';
  const handles = [0, 2].map((i, n) => {
    const h = el('button', 'k-handle', { type: 'button', 'aria-label': `Curve handle ${n + 1}` }); box.append(h);
    drag(h, e => { const r = box.getBoundingClientRect(); p[i] = clamp((e.clientX - r.left) / r.width); p[i + 1] = clamp(1 - (e.clientY - r.top) / r.height); draw(); });
    h.onkeydown = e => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); p[i] = clamp(p[i] + d[0] * .05); p[i + 1] = clamp(p[i + 1] + d[1] * .05); draw(); };
    return h;
  });
  const draw = () => {
    box.querySelector('path').setAttribute('d', `M0 1C${p[0]} ${1 - p[1]} ${p[2]} ${1 - p[3]} 1 0`);
    handles.forEach((h, n) => { h.style.left = p[n * 2] * 100 + '%'; h.style.top = (1 - p[n * 2 + 1]) * 100 + '%'; });
    out.textContent = p.map(v => v.toFixed(2)).join(', ');
  };
  w.append(box, out); draw(); return w;
}
export function colourWheel(label) {
  const w = el('div', 'k-wheel-wrap'), d = el('button', 'k-wheel', { type: 'button', 'aria-label': label + ' wheel. Arrows adjust, Home resets' }), out = el('output', '');
  let x = 0, y = 0;
  const set = (nx, ny) => { const m = Math.max(1, Math.hypot(nx, ny) / 60); x = nx / m; y = ny / m; const v = wheelValue(x, y, 60); out.textContent = `${label} ${v.hue}° ${Math.round(v.amount * 100)}%`; d.style.setProperty('--x', x + 'px'); d.style.setProperty('--y', y + 'px'); };
  drag(d, e => { const r = d.getBoundingClientRect(); set(e.clientX - r.left - 60, e.clientY - r.top - 60); });
  d.ondblclick = () => set(0, 0);
  d.onkeydown = e => { const k = { ArrowLeft: [-3, 0], ArrowRight: [3, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }[e.key]; if (k) { e.preventDefault(); set(x + k[0], y + k[1]); } if (e.key === 'Home') set(0, 0); };
  set(0, 0); w.append(d, out); return w;
}
export function colourPicker(swatches) {
  const w = el('div', 'row'), hex = el('input', 'k-hex', { 'aria-label': 'Hex colour', maxlength: 7 });
  const set = c => { hex.value = c.toUpperCase(); hex.setAttribute('aria-invalid', 'false'); w.dispatchEvent(new CustomEvent('colour', { detail: hex.value })); };
  for (const c of swatches) { const b = el('button', 'k-swatch', { type: 'button', 'aria-label': c }); b.style.background = c; b.onclick = () => set(c); w.append(b); }
  hex.onchange = () => /^#[0-9a-f]{6}$/i.test(hex.value) ? set(hex.value) : hex.setAttribute('aria-invalid', 'true');
  w.append(hex);
  if (window.EyeDropper) { const b = el('button', 'k-btn', { type: 'button' }); b.textContent = 'Pick'; b.onclick = () => new EyeDropper().open().then(r => set(r.sRGBHex), () => {}); w.append(b); }
  set(swatches[0]); return w;
}
const item = (c, close) => {
  const b = el('button', 'k-item', { type: 'button' }); b.disabled = !!c.disabled;
  b.append(Object.assign(el('span', ''), { textContent: c.label }), Object.assign(el('kbd', ''), { textContent: c.keys || '' }));
  b.onclick = () => { close(); c.run?.(); }; return b;
};
export function contextMenu(target, cmds) {
  const m = el('dialog', 'k-menu'); m.append(...cmds.map(c => item(c, () => m.close())));
  m.onclick = e => { if (e.target === m) m.close(); };
  target.oncontextmenu = e => { e.preventDefault(); m.showModal(); }; // long press fires this on touch
  return m;
}
export function commandPalette(cmds) {
  const d = el('dialog', 'k-menu'), q = el('input', 'k-hex', { placeholder: 'Search commands', 'aria-label': 'Search commands' }), list = el('div', '');
  const draw = () => { const found = filterCommands(cmds, q.value); list.replaceChildren(...found.map(c => item(c, () => d.close()))); if (!found.length) list.textContent = 'No commands match. Try another word.'; };
  q.oninput = draw; q.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); list.querySelector('button:enabled')?.click(); } };
  d.append(q, list); d.onclick = e => { if (e.target === d) d.close(); };
  d.open_ = () => { q.value = ''; draw(); d.showModal(); }; return d;
}
