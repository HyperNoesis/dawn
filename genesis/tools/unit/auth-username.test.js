'use strict';
/* Username support in the auth providers: the account must be created (name + email saved) even if the username column / RPC is not installed yet. */
const assert = require('assert');
const store = {}; global.localStorage = { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } };
global.window = { supabase: undefined, VS: {} };
require('../../js/providers/auth-provider.js');
const { LocalAuthProvider, SupabaseAuthProvider } = global.window.VS;

(async () => {
  // local: stores a lowercase username, rejects a duplicate, reports availability
  const L = new LocalAuthProvider();
  assert.strictEqual(await L.isUsernameAvailable('amara'), true);
  const r = await L.signUp('Amara Okafor', 'a@x.com', 'secret1', '@Amara');
  assert.strictEqual(r.username, 'amara');
  assert.strictEqual(await L.isUsernameAvailable('amara'), false, 'taken after sign-up');
  await assert.rejects(() => L.signUp('Other', 'b@x.com', 'secret1', 'amara'), /username is already taken/);
  assert.strictEqual((await L.getCurrentUser()).username, 'amara');
  const r2 = await L.signUp('No Handle', 'c@x.com', 'secret1');   // old 3-argument callers still work
  assert.strictEqual(r2.username, '');

  // supabase: username goes in the metadata; the profile row is saved first; the username update is separate and never breaks sign-up
  function client(opts) {
    const calls = [];
    const table = () => ({
      upsert: async row => { calls.push(['upsert', row]); return { error: opts.upsertError || null }; },
      update: row => ({ eq: async () => { calls.push(['update', row]); if (opts.updateThrows) throw new Error('column "username" does not exist'); return { error: opts.updateError || null }; } })
    });
    return { calls, auth: { signUp: async a => { calls.push(['signUp', a]); return { data: { user: { id: 'u1' }, session: opts.noSession ? null : { access_token: 't' } }, error: null }; } },
      from: () => table(), rpc: async (fn, args) => { calls.push(['rpc', fn, args]); if (opts.rpcMissing) return { data: null, error: { message: 'function not found' } }; return { data: opts.available !== false, error: null }; } };
  }
  function make(c) { const p = Object.create(SupabaseAuthProvider.prototype); p.client = c; return p; }

  let c = client({}); let p = make(c);
  let out = await p.signUp('Amara Okafor', 'a@x.com', 'secret1', '@Amara.O');
  assert.deepStrictEqual(c.calls[0][1].options.data, { name: 'Amara Okafor', username: 'amara.o' });
  assert.deepStrictEqual(c.calls[1], ['upsert', { id: 'u1', name: 'Amara Okafor', email: 'a@x.com' }], 'profile row saved without the new column');
  assert.deepStrictEqual(c.calls[2], ['update', { username: 'amara.o' }]);
  assert.strictEqual(out.username, 'amara.o'); assert.strictEqual(out.needsConfirmation, false);

  c = client({ updateThrows: true }); p = make(c);
  out = await p.signUp('A', 'a@x.com', 'secret1', 'amara');                 // column missing: sign-up still succeeds
  assert.strictEqual(out.needsConfirmation, false);

  c = client({ noSession: true }); p = make(c);
  out = await p.signUp('A', 'a@x.com', 'secret1', 'amara');                 // email confirmation on: nothing written client-side, the trigger does it
  assert.strictEqual(out.needsConfirmation, true); assert.ok(!c.calls.some(x => x[0] === 'upsert'));

  assert.strictEqual(await make(client({ available: true })).isUsernameAvailable('Amara'), true);
  assert.strictEqual(await make(client({ available: false })).isUsernameAvailable('amara'), false);
  assert.strictEqual(await make(client({ rpcMissing: true })).isUsernameAvailable('amara'), null, 'unknown (not installed yet) is null, never false');
  console.log('auth-username: local + supabase username handling assertions passed');
})().catch(e => { console.error(e); process.exit(1); });
