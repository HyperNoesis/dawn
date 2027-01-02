'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const M = require('../../js/meet-core.js');
const ROOM_RE = new RegExp(fs.readFileSync(path.join(__dirname, '../../server/signaling-server.js'), 'utf8').match(/const ROOM_RE = \/(.+)\/;/)[1]);

// live plan P3: anything the page accepts, the server accepts
for (const short of ['bio', 'abcde', '  a b ', '!!!!!!!!', '---abc---', '']) assert(M.roomProblem(short), 'refused with words: ' + JSON.stringify(short));
for (const ok of ['biology', 'abcd-efgh', 'Weekly Standup!', 'x'.repeat(200)]) {
  assert.strictEqual(M.roomProblem(ok), '', ok);
  assert(ROOM_RE.test(M.cleanRoom(ok)), 'server accepts ' + M.cleanRoom(ok));
}
assert(!ROOM_RE.test('x'.repeat(M.MIN_ROOM - 1)) && ROOM_RE.test('x'.repeat(M.MIN_ROOM)), 'same minimum as the server');

// live plan P4: the page tells the server its cap
assert.strictEqual(M.MAX_PEOPLE, 4);
assert(fs.readFileSync(path.join(__dirname, '../../js/call.js'), 'utf8').includes('max: M.MAX_PEOPLE'));
console.log('PASS meet-core room codes and cap');
