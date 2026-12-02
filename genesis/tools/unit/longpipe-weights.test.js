// Pack-header inspection (browser wrapper and CI script must agree) and loader guard rails.
const assert = require('assert');
const { inspectPack } = require('../../js/providers/longpipe-weights.js');
const ci = require('../../scripts/fetch-longpipe-weights.js');

function pack(header) {
  const json = Buffer.from(JSON.stringify(header), 'utf8');
  const len = Buffer.alloc(4); len.writeUInt32LE(json.length, 0);
  return Buffer.concat([len, json, Buffer.alloc(16)]);
}

const withFlow = pack({ __dtype__: 'f16', base: {}, wrapper: {}, flow: {} });
const noFlow = pack({ base: {}, wrapper: {} });
for (const fn of [inspectPack, ci.inspectPack]) {
  const a = fn(withFlow);
  assert.strictEqual(a.dtype, 'f16'); assert.strictEqual(a.hasFlow, true); assert.strictEqual(a.hasFace, false);
  assert.deepStrictEqual(a.topLevel, ['base', 'wrapper', 'flow']);
  const b = fn(noFlow);
  assert.strictEqual(b.dtype, 'f32'); assert.strictEqual(b.hasFlow, false);
  assert.throws(() => fn(Buffer.from([1, 0])), /too small/);
  const trunc = withFlow.subarray(0, 8);
  assert.throws(() => fn(trunc), /truncated/);
}

(async () => {
  const { load } = require('../../js/providers/longpipe-weights.js');
  await assert.rejects(() => load('huge'), /Unknown Longpipe tier/);
  await assert.rejects(() => load('xs'), /ModelStore/);       // no VS.ModelStore in node
  console.log('longpipe-weights: ok');
})().catch((e) => { console.error(e); process.exit(1); });
