/* Step 4.15 F573: several brands. Pure logic against a fake storage. */
const assert = require('assert'), { brands, MAIN } = require('../../js/ed/s60-brands-logic.js');
const mem = () => { const m = {}; return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, m }; };

let st = mem(), b = brands(st);
assert.deepStrictEqual(b.list(), [{ id: MAIN, name: 'My brand' }]);
assert.strictEqual(b.active(), MAIN);
/* a kit saved before this step is the first brand: same key, same slot names */
assert.strictEqual(b.kitKey(MAIN), 'genesis.brandkit'); assert.strictEqual(b.slotKey(MAIN, 'logo'), 'logo');

const r = b.add('  Acme   Co ', 'x1'); assert.deepStrictEqual(r, { id: 'x1' });
assert.strictEqual(b.activeName(), 'Acme Co'); assert.strictEqual(b.kitKey('x1'), 'genesis.brandkit.x1'); assert.strictEqual(b.slotKey('x1', 'intro'), 'x1:intro');
/* survives a reload */
b = brands(st); assert.strictEqual(b.active(), 'x1'); assert.strictEqual(b.list().length, 2);

assert.ok(b.add('acme co').error, 'same name, any case, is refused');
assert.ok(b.add('   ').error); assert.ok(b.add('').error);
assert.ok(b.rename('x1', 'My brand').error, 'cannot take another brand\'s name');
assert.deepStrictEqual(b.rename('x1', 'Acme Studio'), { id: 'x1' }); assert.strictEqual(b.activeName(), 'Acme Studio');
assert.ok(b.rename('nope', 'Z').error);
assert.strictEqual(b.setActive('nope'), false); assert.strictEqual(b.active(), 'x1');
assert.strictEqual(b.setActive(MAIN), true); assert.strictEqual(b.active(), MAIN);

/* long names are cut, ids are safe */
const long = b.add('N'.repeat(80), '../../evil'); assert.ok(long.id && /^[a-z0-9]+$/i.test(long.id)); assert.strictEqual(b.list().find((x) => x.id === long.id).name.length, 30);

/* removing: first brand stays; removing the active one falls back to the first; caller gets the keys to erase */
assert.ok(b.remove(MAIN).error);
const gone = b.remove('x1'); assert.deepStrictEqual(gone, { kit: 'genesis.brandkit.x1', slots: ['x1:logo', 'x1:intro', 'x1:outro'] });
assert.ok(!b.list().some((x) => x.id === 'x1'));
b.setActive(long.id); b.remove(long.id); assert.strictEqual(b.active(), MAIN);
assert.ok(b.remove('x1').error);

/* limit */
st = mem(); b = brands(st); for (let i = 1; i < 10; i++) assert.ok(b.add('B' + i, 'i' + i).id);
assert.strictEqual(b.list().length, 10); assert.ok(b.add('Eleven').error);

/* damaged storage does not break the editor */
st = mem(); st.setItem('genesis.brands', '{not json'); assert.strictEqual(brands(st).active(), MAIN);
st.setItem('genesis.brands', JSON.stringify({ active: 'gone', list: [{ id: 'k', name: 'Kept' }] })); b = brands(st);
assert.strictEqual(b.active(), MAIN); assert.deepStrictEqual(b.list().map((x) => x.id), [MAIN, 'k']);
console.log('s60-brands: all checks passed');
