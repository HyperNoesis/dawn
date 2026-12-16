const assert = require('assert'), G = require('../../js/ed/s118-graphics.js');
const log = [], x = new Proxy({}, { get: (_, k) => (...a) => log.push([k, ...a]), set: () => true });
G.drawShape(x, 'progress', 100, 10, { progress: 0.25 });
assert(log.some((c) => c[0] === 'fillRect' && c[3] === 25));
G.drawShape(x, 'timer', 100, 40, { left: 65 });
assert(log.some((c) => c[1] === '1:05'));
G.drawShape(x, 'card', 100, 20, { text: '@dawn' });
assert(log.some((c) => c[1] === '@dawn'));
console.log('s37 graphics ok');
