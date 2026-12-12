/* Step 1.11: volume keyframes (F244), move (F251) and step between (F252) keyframes, in/out/combo (F253-F255), photo auto motion (F263). */
const assert = require('assert'), path = require('path');
globalThis.window = globalThis; const M = require(path.join(__dirname, '../../js/ed/model.js'));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' != ' + b);
const p = M.newProject('t', '9:16'); p.assets.a = { id: 'a', kind: 'video', dur: 60 };
const c = M.baseClip({ type: 'video', assetId: 'a', start: 0, dur: 10, vol: 0.8 }); M.addClip(p, c);

near(M.propAt(c, 'v', 3), 0.8);
M.toggleVolKf(c, 0); M.toggleVolKf(c, 4); M.setProp(c, 'v', 0.2, 4);
near(M.propAt(c, 'v', 0), 0.8); near(M.propAt(c, 'v', 4), 0.2); assert.ok(M.propAt(c, 'v', 2) < 0.8 && M.propAt(c, 'v', 2) > 0.2);
assert.deepStrictEqual(M.kfTimes(c), [0, 4]);

M.applyKfPreset(c, 'zoomIn'); assert.strictEqual(c.kf.v.length, 2, 'motion presets keep volume keyframes');
M.clearMotion(c); assert.strictEqual(c.kf.v.length, 2); assert.ok(!c.kf.s);

assert.strictEqual(M.kfNear(c, 1, 1), 4); assert.strictEqual(M.kfNear(c, 1, -1), 0); assert.strictEqual(M.kfNear(c, 4, 1), null);
near(M.moveKf(c, 4, 6), 6); assert.deepStrictEqual(M.kfTimes(c), [0, 6]); near(M.propAt(c, 'v', 6), 0.2);
near(M.moveKf(c, 6, 99), 10); M.moveKf(c, 10, 0); assert.deepStrictEqual(M.kfTimes(c), [0]); near(M.propAt(c, 'v', 5), 0.2);
M.toggleVolKf(c, 0); near(c.vol, 0.2); near(M.propAt(c, 'v', 5), 0.2);

/* split keeps the entrance on the left half and the exit on the right half */
c.aIn = 'fade'; c.aOut = 'zoom'; const rid = M.splitAt(p, c.id, 5), b = M.findClip(p, rid).c;
assert.deepStrictEqual([c.aIn, c.aOut, b.aIn, b.aOut], ['fade', 'none', 'none', 'zoom']);

const q = M.newProject('q', '9:16'); const imgs = [0, 1, 2].map((i) => { const x = M.baseClip({ type: 'image', assetId: 'a', start: i * 3, dur: 3 }); M.addClip(q, x); return x; });
assert.strictEqual(M.autoMotionAll(q), 3); assert.strictEqual(new Set(imgs.map((x) => x.motion)).size, 3);
M.setLength(q, imgs[0], 8); near(imgs[0].kf.s[1].t, 8);
const t = M.trimR(q, imgs[1], 5); near(t.kf.s[t.kf.s.length - 1].t, 5);
M.setProp(imgs[2], 's', 2, 1); assert.ok(!imgs[2].motion, 'hand edits stop the automatic move following the length');
console.log('s111 animation: all assertions passed');
