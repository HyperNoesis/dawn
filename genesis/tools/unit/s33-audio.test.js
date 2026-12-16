'use strict';
const assert = require('assert'), path = require('path');
const M = require('../../js/ed/model.js'), A = require('../../js/ed/s33-audio.js');
assert(M.VOICES.length >= 31);
assert.strictEqual(A.settings({ voice: 'deep', pitch: -10 }).pitch, -12, 'pitch is limited');
assert.strictEqual(A.settings({ enhance: true }).deess, 0.5);
const c = { enhance: true, eq: { mid: 1 } }; assert.strictEqual(A.enhanced(c).eq.mid, 4); assert.strictEqual(c.eq.mid, 1, 'clip untouched');
assert.strictEqual(A.shape({ dur: 4, fadeIn: 2, fadeCurve: 'slow' }, 1), 0.25);
/* F385: every built-in audio list states a CC0 licence */
['music.json', 'sfx.json'].forEach((f) => assert(/CC0/.test(require(path.join(__dirname, '../../assets/library', f)).license), f + ' licence'));
console.log('s33 audio: ok');
