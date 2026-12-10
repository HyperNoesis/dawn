const assert = require('assert'); const D = require('../../js/audio/duck.js'); const M = require('../../js/ed/model.js');
// level(): the Editor's defaults reproduce the original 0.25 s triangular ramps exactly
const legacy = (act, t) => { const R = 0.25; let s = 0; for (let k = -4; k <= 4; k++) { const d = k * R / 4; if (act(t + d)) s = Math.max(s, 1 - Math.abs(d) / (R + 1e-9)); } return s; };
for (const act of [(x) => x >= 1 && x < 2, (x) => (x % 1) < 0.3, () => false, () => true]) for (let t = -0.5; t < 4; t += 0.037) assert.ok(Math.abs(D.level(act, t) - legacy(act, t)) < 1e-12, 'level matches legacy at ' + t);
// causal live use: no look-ahead, hold then release
const act = (x) => x >= 1 && x < 2, live = { attack: 0, hold: 0.5, release: 0.5 };
assert.strictEqual(D.level(act, 0.9, live), 0); assert.strictEqual(D.level(act, 1.5, live), 1); assert.strictEqual(D.level(act, 2.3, live), 1);
assert.ok(D.level(act, 2.75, live) > 0 && D.level(act, 2.75, live) < 1); assert.strictEqual(D.level(act, 3.2, live), 0);
// step / gate / gainFor
const st = { lastVoiceAt: null }; assert.ok(!D.step(st, -70, 0).active); assert.ok(D.step(st, -20, 10).active && Math.abs(D.step(st, -20, 10).gain - 0.251) < 0.01);
const g = { active: false }; assert.ok(!D.gate(g, 0.02)); assert.ok(D.gate(g, 0.03)); assert.ok(D.gate(g, 0.02)); assert.ok(!D.gate(g, 0.01));
assert.strictEqual(D.gainFor(99), D.gainFor(40)); assert.strictEqual(D.gainFor(-3), 1);
assert.ok(Math.abs(D.clipGain(2, 1) - 0.1) < 1e-9); assert.strictEqual(D.clipGain(0.5, 0), 1);
// the Editor's duckGain is the shared one: a ducked music clip dips under speech and is untouched without it
const p = M.newProject('d', '16:9'); const v = M.baseClip({ type: 'audio', assetId: 'v', start: 1, dur: 1 }); const m = M.baseClip({ type: 'audio', assetId: 'm', start: 0, dur: 4, duck: 0.6 });
p.tracks[0].clips.push(v); p.tracks[0].clips.push(m);
assert.ok(Math.abs(M.duckGain(p, m, 1.5) - 0.4) < 1e-9); assert.strictEqual(M.duckGain(p, m, 3.5), 1);
console.log('duck: all assertions passed');
