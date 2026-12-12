import assert from 'node:assert/strict';
let pass = 0, fail = 0;
export function test(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.message || e)); } }
export function atest(name, fn) { return fn().then(() => { pass++; }, (e) => { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.message || e)); }); }
export function done(label) { console.log(`${fail ? 'FAIL' : 'PASS'} ${label || ''} ${pass} passed${fail ? ', ' + fail + ' failed' : ''}`); if (fail) process.exit(1); }
export { assert };
