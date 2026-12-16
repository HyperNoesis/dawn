const assert = require('assert'), C = require('../../js/ed/s34-colour.js'), G = require('../../js/ed/gpu.js');
const near = (a, b, e, m) => assert(Math.abs(a - b) <= e, m + ': ' + a + ' vs ' + b);
assert(C.isIdentity(null) && C.isIdentity({}) && C.isIdentity({ hsl: { red: { h: 0 } } }));
/* identity grade leaves every LUT node alone */
const id = C.lutOf({}); for (let i = 0; i < 17; i++) { const o = (i * 17 * 17 + i * 17 + i) * 4; near(id.d[o], Math.round(i / 16 * 255), 1, 'identity'); }
/* spline is monotone and passes through its points */
const f = C.spline([[0, 0], [0.25, 0.1], [0.75, 0.9], [1, 1]]); near(f(0.25), 0.1, 1e-9, 'knot'); let prev = -1; for (let x = 0; x <= 1; x += 0.01) { const y = f(x); assert(y >= prev - 1e-9, 'monotone'); prev = y; }
/* curves: lifted master curve brightens midtones, red-only curve touches only red */
const m = C.build({ curves: { m: [[0, 0], [0.5, 0.7], [1, 1]] } })(0.5, 0.5, 0.5); near(m[0], 0.7, 0.01, 'master'); near(m[1], 0.7, 0.01, 'master g');
const rc = C.build({ curves: { r: [[0, 0.2], [1, 1]] } })(0, 0.5, 0.5); near(rc[0], 0.2, 1e-6, 'red lift'); near(rc[1], 0.5, 1e-6, 'g untouched');
/* wheels: gain up brightens, lift tints shadows, offset shifts everything */
assert(C.build({ wheels: { gain: { y: 0.4 } } })(0.5, 0.5, 0.5)[0] > 0.55);
const lf = C.build({ wheels: { lift: { b: 0.8 } } })(0.05, 0.05, 0.05); assert(lf[2] > lf[0] + 0.05, 'blue lift');
near(C.build({ wheels: { offset: { r: 1 } } })(0.2, 0.2, 0.2)[0], 0.35, 1e-6, 'offset');
/* HSL: red saturation -100 greys red, leaves blue alone; hue shift moves red toward orange */
const rs = C.build({ hsl: { red: { s: -100 } } }); const gr = rs(0.8, 0.2, 0.2); assert(Math.max(...gr) - Math.min(...gr) < 0.45, 'red desaturated'); const bl = rs(0.2, 0.2, 0.8); near(bl[2], 0.8, 0.01, 'blue untouched');
const hs = C.build({ hsl: { red: { h: 100 } } })(0.9, 0.1, 0.1); assert(hs[1] > 0.3, 'red toward orange');
/* applying through the real CPU LUT path (what export uses without a GPU) */
const px = new Uint8ClampedArray([128, 128, 128, 255]); G.applyCPU(px, C.lutOf({ curves: { m: [[0, 0], [0.5, 0.75], [1, 1]] } }), 1); assert(px[0] > 160 && px[0] < 215, 'cpu apply ' + px[0]);
/* bad input is clamped, never throws */
assert(C.normalise({ hsl: { red: { h: 999 } }, curves: { m: 'x' }, wheels: { lift: { r: NaN } } }).hsl.red.h === 100);
console.log('s34 colour: ok');
