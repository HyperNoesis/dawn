'use strict';
// Step 3.22 (F552): AI Image pure logic. No DOM, no network.
const assert = require('assert');
const L = require('../js/ed/s58-aiimage-logic.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok  ' + name); };

t('one call, three jobs: the mode follows the number of reference pictures', () => {
  assert.deepStrictEqual([0, 1, 2, 4].map(L.mode), ['create', 'edit', 'combine', 'combine']);
  assert(/Edit/.test(L.modeName(1)) && /Combine/.test(L.modeName(3)));
  assert(L.canAddRef(3) && !L.canAddRef(4), 'at most four');
});
t('sizes are multiples of 16, inside the model range, and standard stays at 4 tiles', () => {
  L.RATIOS.forEach((r) => ['std', 'big'].forEach((k) => { const [w, h] = r[k]; assert(w % 16 === 0 && h % 16 === 0 && w >= 256 && h >= 256 && w <= 1920 && h <= 1920, r.id + k); }));
  L.RATIOS.forEach((r) => { const s = L.sizeFor(r.id, false); assert.strictEqual(L.tiles(s.w, s.h), 4, r.id + ' standard is 4 tiles'); });
  assert.strictEqual(L.neuronsFor(1024, 576, 0), 105);
  assert(Math.floor(9000 / L.neuronsFor(1024, 576, 0)) >= 85, 'about 85 standard pictures fit a day');
  assert.deepStrictEqual(L.sizeFor('nope', false), L.sizeFor('16:9', false));
});
t('an edit keeps the shape of its picture', () => {
  const s = L.sizeLike(500, 281, false); assert(Math.abs(s.w / s.h - 500 / 281) < 0.03 && s.w === 1024);
  const v = L.sizeLike(281, 500, true); assert(v.h === 1536 && v.w < v.h);
  assert.deepStrictEqual(L.sizeLike(0, 0, false), L.sizeFor('16:9', false));
});
t('reference pictures are shrunk to fit and never enlarged', () => {
  assert.deepStrictEqual(L.fitRef(1920, 1080), { w: 500, h: 281 });
  assert.deepStrictEqual(L.fitRef(300, 200), { w: 300, h: 200 });
  const f = L.fitRef(4000, 100); assert(f.w === 500 && f.h >= 16);
  assert(L.fitRef(0, 0).w > 0);
});
t('the persons words come first and style words only follow', () => {
  assert.strictEqual(L.buildPrompt('  a calm   studio ', 'none', 0), 'a calm studio');
  assert(L.buildPrompt('a calm studio', 'cine', 0).startsWith('a calm studio. cinematic'));
  assert(/^make it blue\. style: /.test(L.buildPrompt('make it blue', 'minimal', 1)), 'style is a hint when editing');
  assert.strictEqual(L.buildPrompt('', 'photo', 0), ''); assert(L.buildPrompt('x'.repeat(2000), 'photo', 0).length <= 1000);
  assert(!L.promptOk('hi') && L.promptOk('a lion'));
});
t('plain words for every state, and a clean file name', () => {
  ['off', 'budget', 'down', 'offline', 'none', 'missing'].forEach((r) => assert(L.reasonText(r).length > 10));
  assert(/allowance/.test(L.reasonText('budget')));
  assert.strictEqual(L.fileName('A Calm Gold Studio!', 7), 'Rejuvini AI a-calm-gold-studio 7.png');
  assert.strictEqual(L.fileName('', null), 'Rejuvini AI picture.png');
  assert.strictEqual(L.when(1), '1 picture left today'); assert.strictEqual(L.when(null), '');
  assert(L.IDEAS_CREATE.length >= 4 && L.IDEAS_EDIT.length >= 4);
});
console.log('\n' + n + ' checks passed');
