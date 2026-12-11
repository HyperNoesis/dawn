// C-10: every look-alike rule in the Kit is computed from the rendered components and must hold.
globalThis.window = undefined; delete globalThis.window;
require('../../js/kit.js');
const rows = globalThis.GenesisKit.collisionRows(); let bad = 0;
for (const r of rows) if (!r.ok) { bad++; console.log('FAIL collision rule: ' + r.name); }
if (rows.length !== 4) { bad++; console.log('expected 4 rules'); }
if (bad) process.exit(1); console.log('kit collisions: ' + rows.length + ' rules hold');
