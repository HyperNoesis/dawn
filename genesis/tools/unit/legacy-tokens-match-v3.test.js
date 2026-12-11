// C-02: the legacy --g-* palette must equal the section 5.5 hub values in tokens.css, so a hub that still loads atelier-tokens.css paints the same canvas, panel and text.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '../..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const tok = read('css/tokens.css'), leg = read('css/atelier-tokens.css');
const pick = (src, name, from) => { const i = from ? src.indexOf(from) : 0; const m = src.slice(i).match(new RegExp('--' + name + ':\\s*(#[0-9A-Fa-f]{6})')); return m && m[1].toUpperCase(); };
const pairs = [['g-canvas', 'a-canvas'], ['g-shell', 'a-shell'], ['g-panel', 'a-panel'], ['g-raised', 'a-raised'], ['g-hover', 'a-hover'], ['g-border', 'a-border'], ['g-text', 'a-text'], ['g-muted', 'a-text-2'], ['g-quiet', 'a-text-3']];
let bad = 0;
for (const [g, a] of pairs) { const gv = pick(leg, g, 'data-theme="dark"][data-style="atelier"]'), av = pick(tok, a); if (gv !== av) { bad++; console.log(`FAIL dark ${g} ${gv} != ${a} ${av}`); } }
for (const [g, a] of pairs) { const gv = pick(leg, g, 'data-theme="light"][data-style="atelier"]'), av = pick(tok, a, ':root[data-theme="light"]'); if (gv !== av) { bad++; console.log(`FAIL light ${g} ${gv} != ${a} ${av}`); } }
if (/#0F1114|#191C20/i.test(leg.replace(/\/\*[\s\S]*?\*\//g, ''))) { bad++; console.log('FAIL old charcoal still in atelier-tokens.css'); }
if (bad) process.exit(1); console.log('legacy tokens match v3 hub values');
