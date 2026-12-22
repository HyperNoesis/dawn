const assert = require('assert'), P = require('../../js/ed/s63-punch.js');
const clip = (start, o) => Object.assign({ type: 'video', start, tf: { x: 0, y: 0, s: 1 }, kf: {} }, o);
const p = { tracks: [{ kind: 'main', clips: [clip(0), clip(1), clip(2), clip(3, { tf: { x: 0, y: 0, s: 1.5 } })] }] };
const c = p.tracks[0].clips;
assert.strictEqual(P.apply(p, 'normal'), 1); assert.strictEqual(c[1].tf.s, 1.15); assert.strictEqual(c[3].tf.s, 1.5);
assert.strictEqual(P.apply(p, 'strong'), 1); assert.strictEqual(c[1].tf.s, 1.25);
assert.strictEqual(P.clear(p), 1); assert.strictEqual(c[1].tf.s, 1); assert.strictEqual(c[3].tf.s, 1.5);
console.log('s63-punch ok');
