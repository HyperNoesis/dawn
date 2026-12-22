const assert = require('assert'), S = require('../../js/ed/s63-scenes.js');
const px = (v) => new Uint8ClampedArray([v, v, v, 255]);
(async () => {
  const cuts = await S.find(async (t) => px(t < 1.1 ? 10 : t < 2.3 ? 200 : 90), 3.5, 30);
  assert.strictEqual(cuts.length, 2); assert(Math.abs(cuts[0] - 1.1) < 0.05 && Math.abs(cuts[1] - 2.3) < 0.05);
  assert.deepStrictEqual(await S.find(async (t) => px(t * 80), 3, 18), []); /* steady change is not a cut */
  console.log('s63-scenes ok');
})().catch((e) => { console.error(e); process.exit(1); });
