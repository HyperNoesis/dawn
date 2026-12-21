const assert = require('assert'), L = require('../../js/ed/s130-gpu-cutout-logic.js');
(async () => {
  /* settings: only an http(s) URL switches the option on */
  assert.strictEqual(L.settings({}), null); assert.strictEqual(L.settings({ renderRelayUrl: 'ftp://x' }), null);
  assert.deepStrictEqual(L.settings({ renderRelayUrl: ' https://a.modal.run/// ', renderRelayToken: ' t ' }), { url: 'https://a.modal.run', token: 't' });
  /* precheck: size and length limits, with the service's own defaults */
  assert.strictEqual(L.precheck({ bytes: 5e6, duration: 20 }, null).ok, true);
  assert(/30 seconds/.test(L.precheck({ bytes: 5e6, duration: 45 }, null).reason));
  assert(/60 MB/.test(L.precheck({ bytes: 70 * 1048576, duration: 10 }, null).reason));
  assert(/12 seconds/.test(L.precheck({ bytes: 1e6, duration: 20 }, { maxSeconds: 12 }).reason), 'limits from /health win');
  assert.strictEqual(L.precheck({ bytes: 0 }, null).ok, false);
  /* plain-words errors */
  assert(/token/.test(L.explain(401))); assert(/today/.test(L.explain(429))); assert(/starting or busy/.test(L.explain(503))); assert(/expired/.test(L.explain(410)));
  assert.strictEqual(L.explain(413, { error: 'clip too large (max 60 MB)' }), 'clip too large (max 60 MB)');
  /* a fake service */
  const calls = []; let polls = 0, mode = 'ok';
  const R = (status, body, blob) => ({ ok: status < 400, status, json: async () => body, blob: async () => blob });
  const fake = async (url, init) => {
    const u = new URL(url), m = (init && init.method) || 'GET'; calls.push(m + ' ' + u.pathname + (u.search || '') + ' ' + JSON.stringify(init && init.headers || {}));
    if (init && init.signal && init.signal.aborted) { const e = new Error('x'); e.name = 'AbortError'; throw e; }
    if (u.pathname === '/health') return R(200, { max_mb: 60, max_seconds: 30, daily_cap: 30 });
    if (m === 'POST') return mode === 'full' ? R(429, { error: 'daily render limit reached' }) : R(202, { jobId: 'abcd' });
    if (m === 'DELETE') return R(200, {});
    if (u.pathname.endsWith('/result')) return R(200, null, 'ALPHA');
    polls++; return R(200, mode === 'fail' ? { status: 'error', error: 'export failed: out of memory' } : { status: polls < 3 ? (polls < 2 ? 'queued' : 'running') : 'done' });
  };
  const cl = L.client(fake, { url: 'https://svc', token: 'tok' });
  assert.deepStrictEqual(await cl.health(), { maxMb: 60, maxSeconds: 30, dailyCap: 30 });
  const seen = []; const out = await cl.run('CLIP', { pollMs: 1, onStatus: (s) => seen.push(s) });
  assert.strictEqual(out, 'ALPHA'); assert.deepStrictEqual(seen, ['uploading', 'queued', 'running', 'downloading']);
  const post = calls.find((c) => c.startsWith('POST'));
  assert(/engine=clean/.test(post) && /out_mode=alpha/.test(post) && /look=plain/.test(post) && /max_size=1080/.test(post), 'asks for the clean engine, alpha only: ' + post);
  assert(/Bearer tok/.test(post), 'token is sent as a bearer header');
  /* service says no */
  mode = 'full'; await assert.rejects(cl.run('CLIP', { pollMs: 1 }), /today/);
  /* job fails on the GPU */
  mode = 'fail'; polls = 0; await assert.rejects(cl.run('CLIP', { pollMs: 1 }), /out of memory/);
  /* cancel: asks the service to stop and throws cancelled */
  mode = 'ok'; polls = 0; calls.length = 0; const ac = new AbortController(); setTimeout(() => ac.abort(), 15);
  await assert.rejects(cl.run('CLIP', { pollMs: 40, signal: ac.signal }), (e) => e.cancelled === true);
  await new Promise((r) => setTimeout(r, 20)); assert(calls.some((c) => c.startsWith('DELETE /render/jobs/abcd')), 'cancel is passed to the service');
  /* network down */
  const down = L.client(async () => { throw new TypeError('fetch failed'); }, { url: 'https://svc', token: '' });
  await assert.rejects(down.run('CLIP', { pollMs: 1 }), /Could not reach the GPU service/);
  /* gives up eventually */
  mode = 'ok'; polls = -1e9; await assert.rejects(cl.run('CLIP', { pollMs: 1, maxWaitMs: 20 }), /too long/);
  console.log('s130 gpu cutout logic: all assertions passed');
})().catch((e) => { console.error(e); process.exit(1); });
