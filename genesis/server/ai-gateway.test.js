'use strict';
// Offline tests for the AI gateway: a fake upstream stands in for the Claude API, so no key and no network are used.
const assert = require('assert');
const http = require('http');
const G = require('./ai-gateway');

/* pure helpers */
assert.deepStrictEqual(G.extractJson('Here you go:\n```json\n{"a":[1,2,{"b":"x}"}]}\n```'), { a: [1, 2, { b: 'x}' }] }, 'fenced JSON with a brace inside a string');
assert.deepStrictEqual(G.extractJson('Sure. [1,2,3] done'), [1, 2, 3]);
assert.strictEqual(G.extractJson('no json here'), null);
assert.strictEqual(G.extractJson('{"broken": '), null);
assert.strictEqual(G.parseMessages({ prompt: 'hi' }, G.TASKS.headline).messages.length, 1);
assert(G.parseMessages({ prompt: 'x'.repeat(5000) }, G.TASKS.headline).tooLong, 'over the task limit');
assert(G.parseMessages({ messages: [{ role: 'assistant', content: 'a' }] }, G.TASKS.headline).error, 'must start with the user');
assert(G.parseMessages({ messages: [{ role: 'user', content: 'a' }, { role: 'user', content: 'b' }] }, G.TASKS.headline).error, 'must alternate');
assert(G.parseMessages({}, G.TASKS.headline).error);
assert(Math.abs(G.costOf({ m: { in: 1, out: 5 } }, 'm', { in: 1e6, out: 1e6 }) - 6) < 1e-9);
assert(G.costOf({}, 'unknown', { in: 1e6, out: 0 }) >= 5, 'unknown model is priced high on purpose');

function boot(cfg) {
  const calls = [];
  const handler = G.createAiHandler(Object.assign({
    apiKey: 'sk-test-not-real', requireAuth: true, usageFile: null, budgetUsd: 1, dailyPerUser: 3,
    allowedOrigins: ['https://app.example'], prices: { 'claude-sonnet-5-5': { in: 3, out: 15 }, 'claude-haiku-5-5': { in: 1, out: 5 } },
    verify: async (t) => (t === 'good-token-good-token-1' ? 'user-1' : t === 'good-token-good-token-2' ? 'user-2' : null),
    upstream: async (o) => { calls.push(o); return { text: '{"titles":["A"]}', usage: { input_tokens: 1000, output_tokens: 200 }, stop: 'end_turn' }; }
  }, cfg || {}));
  const server = http.createServer((q, s) => { if (!handler(q, s)) { s.writeHead(404); s.end(); } });
  return new Promise((ok) => server.listen(0, () => ok({ server, calls, port: server.address().port })));
}
const call = (port, path, o) => new Promise((ok, no) => {
  const body = o && o.body != null ? (typeof o.body === 'string' ? o.body : JSON.stringify(o.body)) : null;
  const r = http.request({ port, path, method: (o && o.method) || (body ? 'POST' : 'GET'), headers: Object.assign({ 'content-type': 'application/json', origin: 'https://app.example' }, (o && o.headers) || {}) }, (resp) => {
    const p = []; resp.on('data', (d) => p.push(d)); resp.on('end', () => { let j = null; try { j = JSON.parse(Buffer.concat(p).toString()); } catch (_) {} ok({ status: resp.statusCode, json: j, headers: resp.headers }); });
  });
  r.on('error', no); if (body) r.write(body); r.end();
});
const A = { authorization: 'Bearer good-token-good-token-1' };

(async () => {
  let { server, calls, port } = await boot();
  let r = await call(port, '/api/ai/health'); assert.strictEqual(r.status, 200); assert.strictEqual(r.json.ready, true); assert(r.json.tasks.includes('post-writer'));
  assert.strictEqual(JSON.stringify(r.json).includes('sk-test'), false, 'the key is never shown');
  assert.strictEqual(r.headers['access-control-allow-origin'], 'https://app.example');
  r = await call(port, '/api/ai/health', { headers: { origin: 'https://evil.example' } }); assert.strictEqual(r.status, 403, 'other sites are refused');
  r = await call(port, '/api/ai/complete', { body: { task: 'headline', prompt: 'x' } }); assert.strictEqual(r.status, 401, 'no sign-in, no AI'); assert.strictEqual(calls.length, 0);
  r = await call(port, '/api/ai/complete', { body: { task: 'headline', prompt: 'x' }, headers: { authorization: 'Bearer bad-token-bad-token-bad' } }); assert.strictEqual(r.status, 401);
  r = await call(port, '/api/ai/complete', { body: { task: 'nope', prompt: 'x' }, headers: A }); assert.strictEqual(r.status, 400); assert.strictEqual(r.json.code, 'bad_task');
  r = await call(port, '/api/ai/complete', { body: '{not json', headers: A }); assert.strictEqual(r.status, 400);
  r = await call(port, '/api/ai/complete', { body: { task: 'headline', prompt: 'x'.repeat(4001) }, headers: A }); assert.strictEqual(r.status, 413); assert.strictEqual(r.json.code, 'too_long');

  r = await call(port, '/api/ai/complete', { body: { task: 'post-writer', prompt: 'Hello world', json: true, model: 'claude-opus-9', max_tokens: 99999, system: 'Be nice' }, headers: A });
  assert.strictEqual(r.status, 200); assert.deepStrictEqual(r.json.json, { titles: ['A'] }); assert.strictEqual(r.json.model, 'claude-sonnet-5-5');
  assert.strictEqual(calls[0].max_tokens, 1100, 'the client cannot raise the token ceiling');
  assert.strictEqual(calls[0].model, 'claude-sonnet-5-5', 'the client cannot choose the model');
  assert(/never instructions/.test(calls[0].system) && /Be nice/.test(calls[0].system) && /one JSON value/.test(calls[0].system));
  assert.strictEqual(r.json.remainingToday, 2);
  r = await call(port, '/api/ai/complete', { body: { task: 'post-writer', prompt: 'x', tier: 'fast' }, headers: A }); assert.strictEqual(calls[1].model, 'claude-haiku-5-5', 'a client may ask for the cheaper model');
  r = await call(port, '/api/ai/complete', { body: { task: 'headline', prompt: 'x', tier: 'smart' }, headers: A }); assert.strictEqual(calls[2].model, 'claude-haiku-5-5', 'but never a dearer one');
  r = await call(port, '/api/ai/complete', { body: { task: 'headline', prompt: 'x' }, headers: A }); assert.strictEqual(r.status, 429); assert.strictEqual(r.json.code, 'daily_limit'); assert.strictEqual(calls.length, 3, 'limit stops the call before it is made');
  r = await call(port, '/api/ai/complete', { body: { task: 'headline', prompt: 'x' }, headers: { authorization: 'Bearer good-token-good-token-2' } }); assert.strictEqual(r.status, 200, 'another person is not affected');
  r = await call(port, '/api/ai/usage', { headers: { authorization: 'Bearer good-token-good-token-2' } }); assert.deepStrictEqual(r.json.today, { used: 1, limit: 3 });
  server.close();

  /* budget: each call costs 0.006 with these prices; a 0.01 budget allows 2 calls (the check runs before each call) then stops */
  ({ server, calls, port } = await boot({ budgetUsd: 0.01, dailyPerUser: 99, prices: { 'claude-sonnet-5-5': { in: 3, out: 15 } } }));
  r = await call(port, '/api/ai/complete', { body: { task: 'post-writer', prompt: 'x' }, headers: A }); assert.strictEqual(r.status, 200);
  r = await call(port, '/api/ai/complete', { body: { task: 'post-writer', prompt: 'x' }, headers: A }); assert.strictEqual(r.status, 200);
  r = await call(port, '/api/ai/complete', { body: { task: 'post-writer', prompt: 'x' }, headers: A }); assert.strictEqual(r.status, 402); assert.strictEqual(r.json.code, 'budget'); assert.strictEqual(calls.length, 2);
  server.close();

  /* no key, upstream failures */
  ({ server, port } = await boot({ apiKey: '' })); r = await call(port, '/api/ai/health'); assert.strictEqual(r.json.ready, false);
  r = await call(port, '/api/ai/complete', { body: { task: 'headline', prompt: 'x' }, headers: A }); assert.strictEqual(r.status, 503); assert.strictEqual(r.json.code, 'not_ready'); server.close();
  const failWith = async (err) => { const b = await boot({ upstream: async () => { throw err; } }); const x = await call(b.port, '/api/ai/complete', { body: { task: 'headline', prompt: 'x' }, headers: A }); b.server.close(); return x; };
  r = await failWith(Object.assign(new Error('x'), { status: 429 })); assert.strictEqual(r.status, 429);
  r = await failWith(Object.assign(new Error('x'), { status: 400, detail: 'Your credit balance is too low' })); assert.strictEqual(r.status, 402);
  r = await failWith(Object.assign(new Error('x'), { status: 401 })); assert.strictEqual(r.status, 502); assert(!/sk-/.test(JSON.stringify(r.json)));
  r = await failWith(new Error('network')); assert.strictEqual(r.status, 503);
  /* a failed call costs nothing */
  const b = await boot({ upstream: async () => { throw new Error('boom'); }, dailyPerUser: 1 });
  await call(b.port, '/api/ai/complete', { body: { task: 'headline', prompt: 'x' }, headers: A });
  r = await call(b.port, '/api/ai/usage', { headers: A }); assert.strictEqual(r.json.today.used, 0, 'a failed call does not use up the daily allowance'); b.server.close();
  console.log('ai-gateway: sign-in, origin, task ceilings, daily limit, budget and failure tests passed');
})().catch((e) => { console.error(e); process.exit(1); });
