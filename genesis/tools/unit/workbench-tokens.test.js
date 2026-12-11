// Design Vision v3: workbench contrast pairs (5.2 to 5.4) and the D1 wiring.
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '../..'), read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('css/tokens.css'), i = css.indexOf('\n:root[data-surface="workbench"]{');
assert(i >= 0, 'workbench block');
const t = Object.fromEntries([...css.slice(i, css.indexOf('}', i)).matchAll(/--([\w-]+):(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
const lum = (h) => { const c = [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const need = (fg, bg, min) => { const [x, y] = [lum(t[fg] || fg), lum(t[bg] || bg)].sort((a, b) => b - a), r = (x + 0.05) / (y + 0.05); assert(r >= min, `${fg} on ${bg} = ${r.toFixed(2)} (need ${min})`); };
for (const bg of ['wb-1', 'wb-2']) for (const fg of ['tx', 'tx-2', 'tx-3', 'key', 'rec', 'ok', 'warn', 'err', 'pro-tx', 'ai', 'info']) need(fg, bg, 4.5);
need('wb-input', 'wb-1', 3); need('wb-input', 'wb-2', 3);
need('on-key', 'key', 4.5); need('on-destroy', 'destroy', 4.5);
for (const f of ['pro', 'pro-hover', 'pro-press', 'c-video', 'c-image', 'c-audio', 'c-text', 'c-effect', 'c-sticker', 'c-adjust']) need('#FFFFFF', f, 4.5);
for (const p of ['studio', 'editor-pro', 'mix', 'call', 'cam', 'remote', 'direct', 'record', 'take']) {
  const h = read(p + '.html');
  assert(/<html[^>]*data-surface="workbench"/.test(h), p + ': not marked as workbench');
  assert(h.includes('css/tokens.css') || h.includes('css/atelier-workspace.css'), p + ': tokens not loaded');
}
console.log('PASS workbench tokens, contrast and page wiring');
