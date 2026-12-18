// Graphics on screen during a take -> spans the Editor turns into text clips.
const assert = require('assert'), { spans } = require('../../js/flow.js');
const at = (t, items) => ({ t, items });
const out = spans([at(0, { lt: 'Ada\nHost' }), at(1, { lt: 'Ada\nHost' }), at(6, {}), at(7, { banner: 'NEWS: hi' }), at(7.1, {}), at(8, { card: 'Bye' })], 10);
assert.deepStrictEqual(out, [{ type: 'lt', str: 'Ada\nHost', from: 0, to: 6 }, { type: 'card', str: 'Bye', from: 8, to: 10 }]);
assert.deepStrictEqual(spans([], 5), []);
assert.deepStrictEqual(spans([at(0, { lt: 'A' }), at(2, { lt: 'B' })], 4).map((x) => [x.str, x.from, x.to]), [['A', 0, 2], ['B', 2, 4]]);
console.log('PASS flow: on-screen graphics become timed spans');
