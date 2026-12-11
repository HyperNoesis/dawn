// D2: every component in section 6 renders a cell (or an explicit n/a) for all nine states.
const path = require('path'), assert = require('assert');
require(path.join(__dirname, '../../js/kit.js'));
const K = globalThis.GenesisKit, want = ['Primary button', 'Secondary button', 'Quiet button', 'Destructive', 'Record', 'Icon button', 'Tool item', 'Tab', 'Chip', 'Slider', 'Toggle', 'Text field', 'Select', 'Clip', 'Card', 'Sheet', 'Toast', 'Dialog', 'Progress', 'Badge', 'Meter'];
assert.deepStrictEqual(Object.keys(K.ROWS), want);
assert.strictEqual(K.STATES.length, 9);
for (const n of want) for (const s of K.STATES) { const c = K.ROWS[n](s); assert(c === null || (typeof c === 'string' && c.length), n + ' ' + s); }
console.log('PASS kit: ' + want.length + ' components x 9 states');
