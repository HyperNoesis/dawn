// C-08: hooks stay hidden unless the flag is on; with it on they show text or a labelled dot.
const mk = () => { const a = {}; return { hidden: false, textContent: '', className: '', getAttribute: (k) => a[k] || null, setAttribute: (k, v) => { a[k] = v; } }; };
globalThis.VS = { Flags: { f: {}, get(k) { return this.f[k]; } } };
require('../../js/hooks.js');
let bad = 0; const t = (c, m) => { if (!c) { bad++; console.log('FAIL ' + m); } };
const m = mk(); m.setAttribute('data-hook', 'metered'); m.setAttribute('data-uses', '2 uses'); VS.hooks.paint(m); t(m.hidden && m.textContent === '', 'metered hidden when flag off');
VS.Flags.f.meteredChips = 1; VS.hooks.paint(m); t(!m.hidden && m.textContent === '2 uses', 'metered shows text when on');
const n = mk(); n.setAttribute('data-hook', 'new'); n.setAttribute('data-what', 'Captions'); VS.hooks.paint(n); t(n.hidden, 'new hidden when flag off');
VS.Flags.f.newDots = 1; VS.hooks.paint(n); t(!n.hidden && /New: Captions/.test(n.getAttribute('aria-label')), 'new dot labelled when on');
if (bad) process.exit(1); console.log('hooks: ok');
