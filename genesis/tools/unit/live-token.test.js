/* Genesis Live: the room-token function. Who is refused, and exactly what a token grants. */
'use strict';
const assert = require('assert'), path = require('path'), crypto = require('crypto'), { pathToFileURL } = require('url');
const cfg = { url: 'wss://x.livekit.cloud', key: 'k', secret: 's' };
(async () => {
  const core = await import(pathToFileURL(path.join(__dirname, '../../supabase/functions/live-token/core.mjs')));
  const { memoryDb } = await import(pathToFileURL(path.join(__dirname, '../../tests/live_memory_db.mjs')));
  const db = memoryDb();
  let calls = [], count = 0, exists = false, gone = false;
  const fetch = async (url, o) => {
    const method = url.split('/').pop(); calls.push([method, JSON.parse(o.body), url]);
    if (gone && method !== 'ListRooms') return new Response('{}', { status: 404 });
    return new Response(JSON.stringify(method === 'ListRooms' ? { rooms: exists ? [{ num_participants: count }] : [] } : {}), { status: 200 });
  };
  const deps = (over) => ({ getUser: async () => ({ id: 'user-1', name: 'Ada@example.com' }), allow: async () => true, config: async () => cfg, fetch, db, ...over });
  const ask = async (body, over) => {
    const r = await core.handle(new Request('https://f/live-token', { method: 'POST', body: JSON.stringify(body) }), deps(over));
    return [r.status, await r.json()];
  };
  assert.deepStrictEqual((await ask({ code: 'abcdef' }, { getUser: async () => null }))[0], 401);
  assert.deepStrictEqual((await ask({ code: 'abc' }))[0], 400);
  assert.deepStrictEqual((await ask(null))[0], 400);
  assert.deepStrictEqual((await ask({ code: 'abcdef' }, { allow: async () => false }))[0], 429);
  assert.deepStrictEqual((await ask({ code: 'abcdef' }, { config: async () => ({}) }))[0], 503);
  assert.deepStrictEqual((await ask({ code: 'abcdef' }, { fetch: async () => new Response('no', { status: 500 }) }))[0], 502);
  assert.strictEqual(calls.length, 0, 'refused requests never reach LiveKit');
  db.sessions.clear(); db.people.clear();

  const [status, body] = await ask({ code: 'My Room!', name: 'Mallory', identity: 'someone-else', role: 'host' });
  assert.strictEqual(status, 200);
  assert.deepStrictEqual(calls.map((c) => c[0]), ['ListRooms', 'CreateRoom']);
  assert.strictEqual(calls[1][1].max_participants, 100);
  assert.ok(calls[0][2].startsWith('https://x.livekit.cloud/twirp/'));
  const [head, claims, sig] = body.token.split('.');
  assert.strictEqual(sig, crypto.createHmac('sha256', 's').update(head + '.' + claims).digest('base64url'));
  const c = JSON.parse(Buffer.from(claims, 'base64url'));
  assert.strictEqual(c.sub, 'user-1', 'identity comes from the sign-in, not the request');
  assert.strictEqual(c.name, 'Ada', 'name comes from the server, and an email is cut');
  assert.deepStrictEqual(c.video, { room: 'g-my-room', roomJoin: true, canSubscribe: true, canPublish: true, canPublishData: true, canPublishSources: ['camera', 'microphone', 'screen_share', 'screen_share_audio'], canUpdateOwnMetadata: false });
  assert.strictEqual(c.roomConfig.maxParticipants, 100);
  assert.ok(c.exp - c.nbf <= 620);
  assert.ok(!JSON.stringify(body).includes('"s"'), 'the secret is never returned');

  exists = true; count = 99; calls = [];
  assert.strictEqual((await ask({ code: 'abcdef' }))[0], 200);
  assert.deepStrictEqual(calls.map((x) => x[0]), ['ListRooms'], 'an existing room is not created again');
  count = 100;
  assert.deepStrictEqual(await ask({ code: 'abcdef' }), [409, { error: 'full', max: 100 }]);
  count = 2;
  const as = (id) => ({ getUser: async () => ({ id, name: id }) });
  const boss = { ...as('boss'), allow: async () => false };
  const claimsOf = (t) => JSON.parse(Buffer.from(t.split('.')[1], 'base64url'));
  const join = (id, code = 'room-two', waiting = true) => ask({ code, waiting }, as(id));
  const by = (id, action, extra) => ask({ code: 'room-two', action, ...extra }, as(id));
  const code = async (p) => (await p)[0];

  exists = false;
  let [st, j] = await join('boss');
  assert.deepStrictEqual([st, j.v, j.role, j.waiting, j.history], [200, 2, 'host', false, []]);
  exists = true;
  [st, j] = await join('ann', 'room-two', false);
  assert.deepStrictEqual([j.role, j.waiting, j.history], ['attendee', true, undefined], 'the host chose the waiting room, not the guest');
  const wv = claimsOf(j.token).video;
  assert.deepStrictEqual([wv.canSubscribe, wv.canPublish, wv.canPublishData], [false, false, false], 'a waiting person gets nothing');
  assert.strictEqual(await code(by('ann', 'history')), 403, 'no chat while waiting');
  for (const action of ['admit', 'admitAll', 'mute', 'remove', 'cohost', 'lock', 'chat', 'end']) assert.strictEqual(await code(by('ann', action, { identity: 'boss' })), 403, 'guest cannot ' + action);

  await join('bob');
  calls = [];
  assert.strictEqual(await code(ask({ code: 'room-two', action: 'admitAll' }, boss)), 200, 'host buttons skip the join limit');
  assert.deepStrictEqual(calls.map((c) => c[0]), ['UpdateParticipant', 'UpdateParticipant']);
  assert.strictEqual((await join('ann'))[1].waiting, false, 'admitted once, a reconnect goes straight in');

  assert.strictEqual(await code(by('ann', 'message', { body: 'hello all' })), 200);
  assert.strictEqual(await code(by('ann', 'message', { body: 'psst host', to: 'boss' })), 200);
  assert.strictEqual(await code(by('ann', 'message', { body: 'psst bob', to: 'bob' })), 403, 'attendees write privately to moderators only');
  assert.strictEqual(await code(by('ann', 'message', { body: 'x'.repeat(2001) })), 400);
  assert.deepStrictEqual((await by('bob', 'history'))[1].messages.map((m) => m.text), ['hello all'], 'other people’s private messages stay private');
  assert.deepStrictEqual((await by('boss', 'history'))[1].messages.map((m) => [m.text, m.private, m.name]), [['hello all', false, 'ann'], ['psst host', true, 'ann']]);

  calls = [];
  assert.strictEqual(await code(by('boss', 'chat', { on: false })), 200);
  assert.deepStrictEqual(JSON.parse(calls[0][1].metadata), { locked: false, chatOff: true });
  assert.deepStrictEqual(await by('ann', 'message', { body: 'no' }), [403, { error: 'chat' }]);

  assert.strictEqual(await code(by('boss', 'cohost', { identity: 'ann', on: true })), 200);
  assert.strictEqual(JSON.parse(claimsOf((await join('ann'))[1].token).metadata).role, 'cohost');
  assert.strictEqual(await code(by('ann', 'message', { body: 'mods may' })), 200);
  assert.strictEqual(await code(by('ann', 'lock', { on: true })), 200);
  assert.strictEqual(await code(by('ann', 'end')), 403, 'only the host ends it');
  assert.strictEqual(await code(by('ann', 'cohost', { identity: 'bob', on: true })), 403);
  assert.strictEqual(await code(by('ann', 'remove', { identity: 'boss' })), 400, 'the host cannot be removed');
  assert.deepStrictEqual(await join('cara'), [423, { error: 'locked' }]);
  assert.strictEqual((await join('bob'))[0], 200, 'someone already in can reconnect to a locked call');

  assert.strictEqual(await code(by('ann', 'remove', { identity: 'bob' })), 200);
  assert.deepStrictEqual(await join('bob'), [403, { error: 'removed' }]);
  assert.strictEqual(await code(by('bob', 'history')), 403);
  assert.strictEqual(await code(by('boss', 'admit', { identity: 'bob' })), 400, 'admit does not undo a remove');
  assert.strictEqual(await code(by('boss', 'delete', { identity: 'x' })), 400);

  calls = [];
  assert.strictEqual(await code(by('boss', 'end')), 200);
  assert.deepStrictEqual(calls.map((c) => c[0]), ['DeleteRoom']);
  assert.deepStrictEqual(await join('ann'), [410, { error: 'ended' }]);
  exists = false;
  [st, j] = await join('boss', 'room-two', false);
  assert.deepStrictEqual([st, j.history], [200, []], 'the host can reopen the link, with a clean chat');
  exists = true;
  assert.deepStrictEqual(await join('bob'), [403, { error: 'removed' }], 'removed stays out');
  assert.strictEqual((await join('cara'))[1].waiting, false);
  db.sessions.get('room-two').class_id = 'k1'; db.classes.add('k1|cara');
  assert.deepStrictEqual(await join('zed'), [403, { error: 'member' }], 'a class call is for class members');
  assert.strictEqual((await join('cara'))[0], 200);
  gone = true;
  assert.strictEqual(await code(by('boss', 'remove', { identity: 'cara' })), 200, 'someone who already left is not an error');
  assert.strictEqual((await core.handle(new Request('https://f', { method: 'OPTIONS' }), deps())).status, 204);
  console.log('PASS live token');
})().catch((e) => { console.error(e); process.exit(1); });
