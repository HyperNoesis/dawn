import assert from 'node:assert/strict';
/* Tiny runner: tests (sync or async) register, then done() runs them in order and sets the exit code. */
const queue = []; let pass = 0, fail = 0;
export function test(name, fn) { queue.push([name, fn]); }
export async function done() {
  for (const [name, fn] of queue) { try { await fn(); pass++; console.log('  ok  ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + (e && e.message || e)); } }
  console.log(`${pass} passed, ${fail} failed`); if (fail) process.exit(1);
}
export { assert };
/** deep equality with a small numeric tolerance (seconds survive a tick round-trip to ~2e-6). */
export function close(a, b, path = '', eps = 1e-5) {
  if (typeof a === 'number' && typeof b === 'number') { if (Math.abs(a - b) > eps) throw new Error(`${path}: ${a} != ${b}`); return; }
  if (Array.isArray(a) && Array.isArray(b)) { if (a.length !== b.length) throw new Error(`${path}: length ${a.length} != ${b.length}`); a.forEach((x, i) => close(x, b[i], path + '[' + i + ']', eps)); return; }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).sort(), kb = Object.keys(b).sort();
    if (ka.join() !== kb.join()) throw new Error(`${path}: keys ${ka} != ${kb}`);
    ka.forEach((k) => close(a[k], b[k], path + '.' + k, eps)); return;
  }
  if (a !== b) throw new Error(`${path}: ${JSON.stringify(a)} != ${JSON.stringify(b)}`);
}
