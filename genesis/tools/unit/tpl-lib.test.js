'use strict';
const assert = require('assert');
const M = require('../../js/ed/model.js');
const X = require('../../js/ed/tpl-lib.js');
require('../../js/ed/fonts-data.js');
const fonts = new Set(globalThis.EdFontList.map((f) => f[0]));
const all = X.all();
assert(all.length >= 700, 'at least 700 templates, got ' + all.length);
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

/* F563: template text slots are exposed and can be replaced without changing layout or style. */
const twoText = all.find((t) => X.layers(t).filter((q) => q.kind === 'text').length >= 2);
assert(twoText, 'a template with multiple text slots exists');
const slots = X.slots(twoText);
assert.strictEqual(slots.length, X.layers(twoText).filter((q) => q.kind === 'text').length);
assert.strictEqual(new Set(slots.map((s) => s.id)).size, slots.length, 'slot ids are unique');
assert(slots.every((s) => s.id && s.value && s.index >= 0));
const before = X.layers(twoText).filter((q) => q.kind === 'text').map((q) => q.str);
const values = Object.fromEntries(slots.map((s, i) => [s.id, 'GENESIS SLOT ' + (i + 1)]));
const placed = X.clips(M, twoText, 7, '9:16', 4, values);
const placedText = placed.filter((c) => c.type === 'text').map((c) => c.text.str);
assert.deepStrictEqual(placedText, slots.map((s, i) => 'GENESIS SLOT ' + (i + 1)), 'all text slots are replaced in slot order');
assert(placed.every((c) => c.tpl === twoText.id && c.group === placed[0].group), 'inserted clips preserve template identity and grouping');
assert.deepStrictEqual(X.layers(twoText).filter((q) => q.kind === 'text').map((q) => q.str), before, 'source template is not mutated');
const defaults = X.clips(M, twoText, 7, '9:16', 4);
assert.deepStrictEqual(defaults.filter((c) => c.type === 'text').map((c) => c.text.str), before, 'no overrides preserves original copy');
const blank = X.clips(M, twoText, 7, '9:16', 4, { [slots[0].id]: '   ' });
assert.strictEqual(blank.filter((c) => c.type === 'text')[0].text.str, ' ', 'blank slot intentionally creates a visually empty text layer');
const bounded = X.clips(M, twoText, 7, '9:16', 4, { [slots[0].id]: 'x'.repeat(500) });
assert.strictEqual(bounded.filter((c) => c.type === 'text')[0].text.str.length, 160, 'slot values are bounded');

console.log(all.length + ' templates, ' + X.cats().length + ' categories\ntpl-lib OK');
