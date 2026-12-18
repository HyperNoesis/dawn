'use strict';
const assert = require('assert');
const M = require('../../js/ed/model.js');
const X = require('../../js/ed/tpl-lib.js');
require('../../js/ed/fonts-data.js');
const fonts = new Set(globalThis.EdFontList.map((f) => f[0]));
const all = X.all();
assert.strictEqual(all.length, 891, 'the title library must contain all 891 templates; got ' + all.length);
assert.strictEqual(new Set(all.map((t) => t.id)).size, all.length, 'ids are unique');
const sig = new Set();
for (const t of all) {
  for (const ratio of ['9:16', '16:9']) {
    const cs = X.clips(M, t, 2, ratio);
    assert(cs.length >= 2 && cs.some((c) => c.type === 'text'), t.id);
    assert.strictEqual(new Set(cs.map((c) => c.group)).size, 1);
    cs.forEach((c) => { assert(isFinite(c.tf.x) && isFinite(c.tf.y) && Math.abs(c.tf.y) < 0.6, t.id + ' y ' + c.tf.y); assert(c.dur > 0 && c.start >= 2); if (c.text) assert(c.text.size >= 5 && c.text.str.trim(), t.id); });
  }
  X.fontsOf(t).forEach((f) => assert(fonts.has(f), t.id + ' font ' + f));
  sig.add(JSON.stringify(X.layers(t)));
}
assert.strictEqual(sig.size, all.length, 'no two templates are identical');
console.log(all.length + ' templates, ' + X.cats().length + ' categories\ntpl-lib OK');
