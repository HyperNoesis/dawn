// Cuts, zooms and transitions from plain words.
const assert = require('assert'), path = require('path'), at = (f) => require(path.join(__dirname, '../../js/ed/', f));
const L = at('s55-agent-logic.js'); global.EdAgentLogic = L; global.EdDirectorLogic = at('ai-director.js'); at('agent-plus.js');
const one = (q) => L.parse(q).steps.filter((s) => ['cut', 'transition', 'motion'].includes(s.act));
assert.deepStrictEqual(one('Cut the first 3 seconds'), [{ act: 'cut', first: 3 }]);
assert.deepStrictEqual(one('trim off the last five seconds'), [{ act: 'cut', last: 5 }]);
assert.deepStrictEqual(one('remove from 0:05 to 0:12'), [{ act: 'cut', from: 5, to: 12 }]);
assert.deepStrictEqual(one('cut seconds 3 to 6'), [{ act: 'cut', from: 3, to: 6 }]);
assert.deepStrictEqual(one('keep only the first 30 seconds'), [{ act: 'cut', keep: 30 }]);
assert.deepStrictEqual(one('add smooth transitions'), [{ act: 'transition', id: 'fade' }]);
assert.deepStrictEqual(one('add zoom transitions'), [{ act: 'transition', id: 'zoom' }]);
assert.deepStrictEqual(one('zoom out slowly'), [{ act: 'motion', id: 'zoomOut' }]);
assert.deepStrictEqual(one('remove ums and dead air'), []);
assert.strictEqual(L.parse('remove ums and dead air').route, 'cut');
assert.strictEqual(L.voiceCommand('Cut the last 2 seconds.', false).kind, 'plan');
console.log('PASS cuts, zooms and transitions');
