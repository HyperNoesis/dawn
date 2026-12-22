'use strict';
const assert = require('assert'), G = require('../../js/me-game.js');
const aim = (s) => { s.angle = Math.atan2(s.to.y - s.from.y, s.to.x - s.from.x); };
let s = G.create(() => 0.5); aim(s); assert(G.tap(s)); assert(!G.tap(s), 'no double tap in flight');
let ev = null; while (!ev) ev = G.step(s, 0.016);
assert.strictEqual(ev, 'perfect'); assert.strictEqual(s.hops, 1); assert.strictEqual(s.score, 2);
s.angle = Math.PI / 2; G.tap(s); ev = null; while (!ev) ev = G.step(s, 0.016);
assert.strictEqual(ev, 'miss'); assert(s.over); assert(!G.tap(s));
s = G.create(() => 0.3);
for (let i = 0; i < 7; i++) { aim(s); G.tap(s); ev = null; while (!ev) { ev = G.step(s, 0.016); s.cam = 340 - s.from.y; } assert.notStrictEqual(ev, 'miss', 'aimed hop ' + i + ' lands'); }
assert(G.radius(40) === 22 && G.spin(100) === 5);
console.log('PASS light hop rules');
