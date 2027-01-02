/* Genesis Live core (plan 1.1): every role and message type. */
'use strict';
const assert = require('assert');
const P = require('../../js/live/protocol.js'), A = require('../../js/live/permissions.js'), S = require('../../js/live/store.js');
const fake = require('../../js/live/fake-transport.js');
const table = { host: 'admit remove lock mute stopShare lowerHand chatToggle share chat react hand end record cohost', cohost: 'admit remove lock mute stopShare lowerHand chatToggle share chat react hand',
  presenter: 'share chat react hand', attendee: 'chat react hand' };
for (const role of A.ROLES) for (const act of A.ACTIONS) assert.strictEqual(A.can(role, act), table[role].split(' ').includes(act), role + ' ' + act);
assert.ok(A.can('attendee', 'share', { shareAllowed: true }));
assert.ok(!A.can('attendee', 'chat', { chatOff: true }) && A.can('host', 'chat', { chatOff: true }));
for (const [t, f] of [['chat', { text: 'hi' }], ['react', { emoji: P.REACTIONS[0] }], ['ui', { op: 'hand', up: true }], ['ui', { op: 'lowerHand' }]]) assert.strictEqual(P.decode(P.encode(t, f)).type, t);
for (const [t, f] of [['chat', { text: '' }], ['chat', { text: 'x'.repeat(2001) }], ['react', { emoji: 'x' }], ['ui', { op: 'kick' }], ['nope', {}]]) assert.throws(() => P.encode(t, f));
const raw = (o) => new TextEncoder().encode(typeof o === 'string' ? o : JSON.stringify(o));
for (const bad of ['nope', '{}', 'null', { v: 2, type: 'chat', id: 'a', text: 'x' }, { v: 1, type: '__proto__', id: 'a' }, 'x'.repeat(9001)]) assert.strictEqual(P.decode(raw(bad)), null);
const room = fake(), host = room.join('h', 'Hana', 'host'), ann = room.join('a', 'Ann', 'attendee'), bob = room.join('b', 'Bob', 'attendee');
const store = S.create(), got = [];
bob.on((bytes, from) => got.push(store.apply(P.decode(bytes), from, { chatOff: false })));
ann.send(P.encode('chat', { text: 'hello' })); ann.send(P.encode('chat', { text: 'host only' }), ['h']);
ann.send(P.encode('ui', { op: 'hand', up: true })); ann.send(P.encode('ui', { op: 'lowerHand' })); host.send(P.encode('ui', { op: 'lowerHand' }));
assert.deepStrictEqual(got, ['chat', 'hand', null, 'lowerHand']);
assert.deepStrictEqual(store.messages.map((m) => m.text), ['hello']); assert.ok(store.hands.has('a'));
assert.strictEqual(store.apply(P.decode(P.encode('chat', { text: 'x' })), { id: 'a', role: 'attendee' }, { chatOff: true }), null);
store.load([{ from: 'b', name: 'Bob', text: 'earlier' }], 'b'); assert.deepStrictEqual([store.messages[0].name, store.messages[0].text], ['You', 'earlier']);
store.gone('a'); assert.strictEqual(store.hands.size, 0);
console.log('PASS live core');
