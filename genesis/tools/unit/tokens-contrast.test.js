// Spec section 10: text 4.5:1, large text and controls 3:1, for both themes in css/tokens.css.
const fs = require('fs'), path = require('path'), assert = require('assert');
const css = fs.readFileSync(path.join(__dirname, '../../css/tokens.css'), 'utf8');
const block = (sel) => { const i = css.indexOf(sel); assert(i >= 0, sel); const b = css.slice(i, css.indexOf('}', i)); return Object.fromEntries([...b.matchAll(/--a-([\w-]+):(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]])); };
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
let bad = [];
for (const [name, t] of [['charcoal', block(':root{\n  color-scheme:dark')], ['light', block(':root[data-theme="light"]')]]) {
  const need = (fg, bg, min) => { const r = ratio(t[fg], t[bg]); if (r < min) bad.push(`${name}: ${fg} on ${bg} = ${r.toFixed(2)} (need ${min})`); };
  for (const bg of ['canvas', 'shell', 'panel', 'raised']) { need('text', bg, 4.5); need('text-2', bg, 4.5); }
  for (const bg of ['canvas', 'panel']) { need('accent-text', bg, 4.5); need('border-input', bg, 3); need('focus', bg, 3); for (const s of ['success', 'warning', 'error']) need(s, bg, 4.5); need('record', bg, 3); }
  need('on-accent', 'accent', 4.5); need('destructive-on', 'destructive-fill', 4.5);
}
if (bad.length) { console.log(bad.join('\n')); process.exit(1); }
console.log('PASS token contrast, charcoal and light');
