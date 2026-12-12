// Component kit: DOM factories. Each returns an element; state is in ARIA/data attributes.
import { icon } from './icons.js';
const el = (tag, cls, attrs = {}, html = '') => {
  const n = document.createElement(tag); n.className = cls;
  for (const [k, v] of Object.entries(attrs)) if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v);
  n.innerHTML = html; return n;
};
const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

export const button = (label, { kind = '', disabled, pressed } = {}) =>
  el('button', `k-btn ${kind}`, { type: 'button', disabled, 'aria-pressed': pressed }, esc(label));
export const tool = (name, label, { active, disabled } = {}) =>
  el('button', 'k-tool', { type: 'button', disabled, 'aria-pressed': !!active }, icon(name, active) + `<span>${esc(label)}</span>`);
export const keyframeButton = (on = false) => {
  const b = el('button', 'k-icon k-kf', { type: 'button', 'aria-label': 'Keyframe', 'aria-pressed': on }, icon('keyframe', on));
  b.onclick = () => { const v = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', v); b.innerHTML = icon('keyframe', v); };
  return b;
};
export const slider = (label, { min = 0, max = 100, value = 0, def = value, disabled } = {}) => {
  const w = el('label', 'k-slider', {}, `<span>${esc(label)}</span><output></output>`);
  const i = el('input', '', { type: 'range', min, max, value, disabled }), o = w.querySelector('output');
  const show = () => { o.textContent = i.value; };
  i.oninput = show; i.ondblclick = () => { i.value = def; i.dispatchEvent(new Event('input')); };
  w.append(i); show(); return w;
};
export const numberField = (label, value, { step = 1 } = {}) => {
  const w = el('label', 'k-num', {}, `<span>${esc(label)}</span>`);
  const i = el('input', '', { type: 'number', value, step });
  i.onkeydown = e => {
    const dir = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (!dir) return;
    e.preventDefault(); const m = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
    i.value = +(Number(i.value) + dir * step * m).toFixed(3); i.dispatchEvent(new Event('input', { bubbles: true }));
  };
  w.append(i); return w;
};
export const assetTile = (label, { selected, loading, pro } = {}) =>
  el('button', 'k-tile', { type: 'button', 'aria-pressed': !!selected, 'aria-busy': !!loading },
    `<i>${pro ? '<b>Pro</b>' : ''}</i><span>${esc(label)}</span>`);
export const clip = (type, label, { selected } = {}) =>
  el('button', 'k-clip', { type: 'button', 'data-type': type, 'aria-pressed': !!selected }, `<span>${esc(label)}</span>`);
export const transitionChip = (set = false) =>
  el('button', 'k-trans', { type: 'button', 'aria-label': set ? 'Transition set' : 'Add transition', 'aria-pressed': set });
export const trackHeader = name => {
  const w = el('div', 'k-track', {}, `<span>${esc(name)}</span>`);
  for (const [n, l] of [['mute', 'Mute'], ['solo', 'Solo'], ['eye', 'Hide'], ['lock', 'Lock']]) {
    const b = el('button', 'k-icon', { type: 'button', 'aria-label': `${l} ${name}`, 'aria-pressed': false }, icon(n));
    b.onclick = () => b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
    w.append(b);
  }
  return w;
};
