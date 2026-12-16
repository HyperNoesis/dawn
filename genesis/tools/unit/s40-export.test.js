const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), X = require('../../js/ed/s40-export.js');
assert.strictEqual(X.cleanMbps('12'), 12); assert.strictEqual(X.cleanMbps('999'), 80); assert.strictEqual(X.cleanMbps(''), null); assert.strictEqual(X.cleanMbps('-3'), null);
assert.strictEqual(X.fileBase(' My video! '), 'My_video');
const p = { ratio: '9:16', tracks: [{ clips: [{ id: 'a' }] }] }, q = X.ratioCopy(p, '1:1'); q.tracks[0].clips[0].id = 'b';
assert.strictEqual(p.ratio, '9:16'); assert.strictEqual(p.tracks[0].clips[0].id, 'a'); assert.strictEqual(q.ratio, '1:1');
assert.deepStrictEqual(X.gifSize(1080, 1920, 480), { w: 480, h: 852 });
assert.strictEqual(Array.from({ length: 15 }, (_, i) => X.gifDelay(i, 15)).reduce((a, b) => a + b), 100);
/* decode our own LZW stream back */
function unlzw(bytes) {
  let size = 9, cur = 0, bits = 0, at = 0, dict, prev = null; const out = [];
  const reset = () => { dict = []; for (let i = 0; i < 256; i++) dict[i] = [i]; dict[256] = dict[257] = null; size = 9; prev = null; };
  reset();
  for (;;) {
    while (bits < size) { cur |= bytes[at++] << bits; bits += 8; }
    const code = cur & ((1 << size) - 1); cur >>>= size; bits -= size;
    if (code === 256) { reset(); continue; } if (code === 257) return out;
    const entry = code < dict.length ? dict[code] : prev.concat(prev[0]); out.push(...entry);
    if (prev && dict.length < 4096) dict.push(prev.concat(entry[0]));
    if (dict.length === (1 << size) && size < 12) size++;
    prev = entry;
  }
}
let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) >> 16;
const idx = Uint8Array.from({ length: 60000 }, () => rnd() % 256);
assert.deepStrictEqual(Uint8Array.from(unlzw(X.lzw(idx))), idx, 'LZW round trip, past a table reset');
const px = new Uint8Array(4 * 16); for (let i = 0; i < 16; i++) px.set(i < 8 ? [255, 0, 0, 255] : [0, 0, 255, 255], i * 4);
const z = X.quantize(px); assert.deepStrictEqual(Array.from(z.palette.slice(z.index[0] * 3, z.index[0] * 3 + 3)), [255, 0, 0]); assert.deepStrictEqual(Array.from(z.palette.slice(z.index[15] * 3, z.index[15] * 3 + 3)), [0, 0, 255]);
assert.deepStrictEqual(Array.from(X.floatTo16(Float32Array.from([1, -1, 2]))), [32767, -32768, 32767]);
console.log('s40 export ok');
