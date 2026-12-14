/* Step 2.4 logic: ratios and custom size, gradient background maths, grid lines, zoom and pan limits. */
const assert = require('assert'); global.window = global;
const M = (require('../../js/ed/model.js'), global.EdModel) || require('../../js/ed/model.js');
const C = require('../../js/ed/s24-canvas.js');
const m = global.EdModel || M;
assert(m.RATIOS.some((r) => r.id === '2:1') && m.RATIOS.some((r) => r.id === '19.5:9'), 'new ratios');
assert.strictEqual(m.ratioOf('2:1').w / m.ratioOf('2:1').h, 2);
assert(Math.abs(m.ratioOf('19.5:9').w / m.ratioOf('19.5:9').h - 2.1667) < 0.001, '5.8-inch wide is 19.5:9'); assert(Math.abs(m.ratioOf('9:19.5').h / m.ratioOf('9:19.5').w - 2.1667) < 0.001, '5.8-inch phone is 9:19.5');
const c = m.ratioOf('c:1080x1350'); assert(c.custom && c.w === 1080 && c.h === 1350, 'custom parsed');
assert.strictEqual(m.customId(1080, 1350), 'c:1080x1350'); assert.strictEqual(m.customId(8, 1000), null); assert.strictEqual(m.customId(9000, 1000), null);
assert.strictEqual(m.ratioOf('c:5x5').id, '9:16', 'bad custom id falls back');
assert.strictEqual(C.gridLines('thirds').length, 4); assert.strictEqual(C.gridLines('grid').length, 14); assert.strictEqual(C.gridLines('off').length, 0);
assert.strictEqual(C.clampZoom(0.2), 1); assert.strictEqual(C.clampZoom(99), 6);
const [px, py] = C.clampPan(2, 9999, -9999, 400, 800); assert(px === 400 && py === -800, 'pan limited');
assert.deepStrictEqual(C.clampPan(1, 0, 0, 400, 800).map((v) => v + 0), [0, 0]);
console.log('s24-canvas OK');
