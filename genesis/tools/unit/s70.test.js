const assert = require('assert'), L = require('../../js/ed/s70-logic.js');
for (const m of Object.keys(L.MOODS)) { const s = L.compose(m, 8, 3); assert.strictEqual(s.length, 8 * L.SR); const pk = s.reduce((a, v) => Math.max(a, Math.abs(v)), 0); assert(pk > 0.5 && pk <= 0.86, m + ' peak ' + pk); }
assert.deepStrictEqual(L.plan('a deep boom with echo'), { name: 'impact', rate: 0.65, echo: true });
assert.strictEqual(L.plan('purple'), null);
assert.strictEqual(L.shape(new Float32Array(100), { rate: 2, echo: false }).length, 50);
assert.strictEqual(L.checkPack({ effects: [{ id: 'inv', code: 'vec4 fx(vec2 uv){return 1.-S(uv);}' }] })[0][0], 'packinv');
assert.throws(() => L.checkPack({ effects: [{ id: 'bad', code: 'vec4 fx(vec2 uv){for(;;){}return S(uv);}' }] }), /loops/);
const p = { tracks: [{ clips: [{ start: 0, dur: 2 }] }] };
L.record(p, 1000, 'A'); L.record(p, 2000, 'A'); L.record(p, 3000, 'A', 'Marked Approved');
assert.strictEqual(p.log.length, 2); assert(/BEGIN:VEVENT/.test(L.ics('x', 'a,b', 1e12)));
console.log('PASS studio+ logic');
