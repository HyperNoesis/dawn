'use strict';
const assert = require('assert');
const P = require('../../js/providers/perf-profile.js').VS.PerfProfile;
const mk = (edge) => ({ edge, ema: 0, n: 0, fast: 0, upBlock: 0 });
// slow phone: 1200 ms at 512 drops straight to the rung whose projected cost fits (512 -> 256 costs 1/4 = 300 ms, still > 190, so floor)
let st = mk(512), got = 0;
for (let i = 0; i < 3; i++) got = P.modnetEdgeStep(st, 1200) || got;
assert.strictEqual(got, 256, 'very slow device goes to the floor in one move');
// mid phone: 380 ms at 512 -> 384 projects 214 (too slow) -> 320 projects 148 (fits)
st = mk(512); got = 0; for (let i = 0; i < 3; i++) got = P.modnetEdgeStep(st, 380) || got;
assert.strictEqual(got, 320, 'picks the largest rung that fits the budget');
// fast desktop at 512 never moves
st = mk(512); for (let i = 0; i < 500; i++) assert.strictEqual(P.modnetEdgeStep(st, 40), 0);
// recovery: at 256 with 20 ms masks, steps up only after UP_BLOCK and 24 fast masks, one rung at a time
st = mk(256); st.upBlock = 120; let ups = [], at = 0;
for (let i = 1; i <= 400; i++) { const r = P.modnetEdgeStep(st, 20); if (r) ups.push([i, r]); }
assert.deepStrictEqual(ups.map((u) => u[1]), [320, 384, 512], 'climbs back one rung at a time');
assert.ok(ups[0][0] >= 120, 'no step-up inside the ping-pong block');
// a step-up that is too slow comes back down and is blocked from retrying at once
st = mk(384); st.upBlock = 0; st.ema = 60; st.n = 10; let r;
for (let i = 0; i < 30; i++) r = P.modnetEdgeStep(st, 60) || r;
assert.strictEqual(st.edge, 512, 'went up');
for (let i = 0; i < 2; i++) P.modnetEdgeStep(st, 400);
assert.strictEqual(st.edge, 384, 'came back down when 512 was too slow');
for (let i = 0; i < 60; i++) assert.strictEqual(P.modnetEdgeStep(st, 60), 0, 'blocked from re-climbing immediately');
// junk input is ignored
assert.strictEqual(P.modnetEdgeStep(mk(512), NaN), 0);
assert.strictEqual(P.modnetEdgeStep(mk(500), 999), 0, 'unknown rung is left alone');
console.log('modnet-edge-step: all assertions passed');
