/* Step 1.10: speed up to 100x (F220), set duration (F221), keep or change pitch (F222), freeze/still length (F236). */
const assert = require('assert'), path = require('path');
globalThis.window = globalThis; const M = require(path.join(__dirname, '../../js/ed/model.js'));
const near = (a, b, e) => assert.ok(Math.abs(a - b) <= (e || 1e-6), a + ' != ' + b);
const mk = (dur) => { const p = M.newProject('t', '9:16'); p.assets.a = { id: 'a', kind: 'video', dur: 600 }; const c = M.baseClip({ type: 'video', assetId: 'a', start: 0, dur }); M.addClip(p, c); return { p, c }; };

let { p, c } = mk(200);
M.setSpeed(p, c, 100); near(c.speed, 100); near(c.dur, 2);
M.setSpeed(p, c, 500); near(c.speed, 100);
M.setSpeed(p, c, 1); near(c.dur, 200);
/* short clips keep their source range: speed is limited instead of the length being padded */
({ p, c } = mk(3)); M.setSpeed(p, c, 100); near(c.dur, 0.1); near(c.speed, 30);

({ p, c } = mk(10));
M.setLength(p, c, 4); near(c.dur, 4); near(c.speed, 2.5);
M.setLength(p, c, 1000); near(c.speed, 0.1); near(c.dur, 100);
M.setLength(p, c, NaN); near(c.dur, 100);

({ p, c } = mk(4));
const still = M.baseClip({ type: 'image', freeze: true, assetId: 'a', start: 4, dur: 2 }); M.addClip(p, still);
const next = M.baseClip({ type: 'video', assetId: 'a', start: 6, dur: 3 }); M.addClip(p, next);
M.setLength(p, still, 7); near(still.dur, 7); near(next.start, 11);
/* a longer still on an overlay track must not sit on top of its neighbour */
const o1 = M.baseClip({ type: 'image', assetId: 'a', start: 0, dur: 2 }), o2 = M.baseClip({ type: 'image', assetId: 'a', start: 2, dur: 2 });
M.addClip(p, o1, { overlay: true }); M.addClip(p, o2, { overlay: true }); M.setLength(p, o1, 5);
assert.notStrictEqual(M.findClip(p, o1.id).tr.id, M.findClip(p, o2.id).tr.id);

/* time stretch: the length changes, the pitch does not */
const SR = 48000, src = new Float32Array(SR * 4); for (let i = 0; i < src.length; i++) src[i] = Math.sin(2 * Math.PI * 440 * i / SR);
const hz = (d, a, b) => { let n = 0; for (let i = a + 1; i < b; i++) if (d[i - 1] < 0 && d[i] >= 0) n++; return n * SR / (b - a); };
for (const speed of [0.5, 2, 8]) { const m = Math.ceil(src.length / speed), out = M.stretch([src], 0, m, speed)[0]; assert.strictEqual(out.length, m); near(hz(out, 2000, m - 4000), 440, 12); }
const varied = M.stretch([src], SR, SR, (i) => (i < SR / 2 ? 1 : 3))[0]; near(hz(varied, 2000, SR - 4000), 440, 12);
console.log('s110 speed and time: all assertions passed');
