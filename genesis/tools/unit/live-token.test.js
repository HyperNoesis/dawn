/* Genesis Live: the room-token function. Who is refused, and exactly what a token grants. */
'use strict';
const assert = require('assert'), path = require('path'), crypto = require('crypto'), { pathToFileURL } = require('url');
const cfg = { url: 'wss://x.livekit.cloud', key: 'k', secret: 's' };
(async () => {
  const core = await import(pathToFileURL(path.join(__dirname, '../../supabase/functions/live-token/core.mjs')));
  let calls = [], count = 0, exists = false;
  const fetch = async (url, o) => {
    const method = url.split('/').pop(); calls.push([method, JSON.parse(o.body), url]);
    return new Response(JSON.stringify(method === 'ListRooms' ? { rooms: exists ? [{ num_participants: count }] : [] } : {}), { status: 200 });
  };
  const deps = (over) => ({ getUser: async () => ({ id: 'user-1', name: 'Ada@example.com' }), allow: async () => true, config: async () => cfg, fetch, ...over });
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
  assert.deepStrictEqual(c.video, { room: 'g-my-room', roomJoin: true, canSubscribe: true, canPublish: true, canPublishData: false, canPublishSources: ['camera', 'microphone'], canUpdateOwnMetadata: false });
  assert.strictEqual(c.roomConfig.maxParticipants, 100);
  assert.ok(c.exp - c.nbf <= 620);
  assert.ok(!JSON.stringify(body).includes('"s"'), 'the secret is never returned');

  exists = true; count = 99; calls = [];
  assert.strictEqual((await ask({ code: 'abcdef' }))[0], 200);
  assert.deepStrictEqual(calls.map((x) => x[0]), ['ListRooms'], 'an existing room is not created again');
  count = 100;
  assert.deepStrictEqual(await ask({ code: 'abcdef' }), [409, { error: 'full', max: 100 }]);
  assert.strictEqual((await core.handle(new Request('https://f', { method: 'OPTIONS' }), deps())).status, 204);
  console.log('PASS live token');
})().catch((e) => { console.error(e); process.exit(1); });
