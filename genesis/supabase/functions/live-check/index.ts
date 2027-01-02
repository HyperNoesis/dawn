// Phase 0 check (temporary). Step 0.4: are the three LiveKit values in Vault, and does a test token connect?
// Step 0.2: are the invite return addresses on the Auth redirect allow-list?
// Answers only to the holder of a one-off key. Never returns or logs a secret or a token.
const KEY_SHA256 = 'ad544e7004ebefea529d0972cb8201f7e8188110a1e41488a7c148857696442d';
const NAMES = ['LIVEKIT_URL', 'LIVEKIT_API_KEY', 'LIVEKIT_API_SECRET'] as const;
const SITES = ['https://genesis-ultramatte-test.onrender.com', 'https://genesis-studio.onrender.com'];
const enc = new TextEncoder();
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const hex = async (s: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function testToken(apiKey: string, secret: string) {
  const now = Math.floor(Date.now() / 1000);
  const part = (o: unknown) => b64url(enc.encode(JSON.stringify(o)));
  const head = part({ alg: 'HS256', typ: 'JWT' }) + '.' + part({
    iss: apiKey, sub: 'phase0-check', nbf: now - 10, exp: now + 60,
    video: { roomJoin: true, room: 'phase0-check', canPublish: false, canSubscribe: false, canPublishData: false, canPublishSources: [] },
  });
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return head + '.' + b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(head))));
}

// A first message starting 0x0a is SignalResponse.join: LiveKit let the token into a room.
function join(base: string, token: string): Promise<boolean> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`${base}/rtc?access_token=${token}&protocol=15&sdk=js&version=2.26.3&auto_subscribe=0`);
    ws.binaryType = 'arraybuffer';
    const done = (ok: boolean) => { clearTimeout(timer); try { ws.close(); } catch { /* already closed */ } resolve(ok); };
    const timer = setTimeout(() => done(false), 10000);
    ws.onmessage = (e) => done(typeof e.data !== 'string' && new Uint8Array(e.data)[0] === 0x0a);
    ws.onerror = () => done(false);
    ws.onclose = () => done(false);
  });
}

// An expired-link request sends the browser back to redirect_to only if it is allow-listed.
async function returnAddresses() {
  const out: Record<string, boolean | null> = {};
  for (const site of SITES) {
    try {
      const res = await fetch(`${Deno.env.get('SUPABASE_URL')}/auth/v1/verify?token=invalid&type=signup&redirect_to=${encodeURIComponent(site + '/call.html')}`, { redirect: 'manual' });
      const to = res.headers.get('location');
      out[site] = to ? to.startsWith(site + '/') : null;
    } catch {
      out[site] = null;
    }
  }
  return out;
}

// The values live in Supabase Vault. livekit_config() answers only to the service role; anyone else must be refused.
const callConfig = (key: string) => fetch(`${Deno.env.get('SUPABASE_URL')}/rest/v1/rpc/livekit_config`, {
  method: 'POST',
  headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
  body: '{}',
});

async function livekit() {
  const res = await callConfig(Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  if (!res.ok) return { connected: false, problem: `Could not read Vault (${res.status})` };
  const stored: Record<string, string> = Object.fromEntries((await res.json()).map((r: { name: string; value: string }) => [r.name, r.value.trim()]));
  const value = Object.fromEntries(NAMES.map((n) => [n, stored[n] ?? '']));
  const set = Object.fromEntries(NAMES.map((n) => [n, value[n] !== '']));
  if (!Object.values(set).every(Boolean)) return { connected: false, set };
  const url = value.LIVEKIT_URL.replace(/\/+$/, '');
  if (!/^wss:\/\/[a-z0-9-]+\.livekit\.cloud$/.test(url)) return { connected: false, set, problem: 'LIVEKIT_URL is not a wss://...livekit.cloud address' };
  try {
    const token = await testToken(value.LIVEKIT_API_KEY, value.LIVEKIT_API_SECRET);
    const check = await fetch(`${url.replace('wss://', 'https://')}/rtc/validate?access_token=${token}`);
    const reason = (await check.text()).split(token).join('').slice(0, 120);
    return { connected: await join(url, token), set, host: new URL(url).host, validate: { status: check.status, reason } };
  } catch {
    return { connected: false, set, problem: 'Could not reach LiveKit' };
  }
}

Deno.serve(async (req: Request) => {
  if (await hex(new URL(req.url).searchParams.get('k') ?? '') !== KEY_SHA256) return new Response('Not found', { status: 404 });
  const visitor = await callConfig(Deno.env.get('SUPABASE_ANON_KEY') ?? '');
  await visitor.body?.cancel();
  return json({ livekit: await livekit(), visitorRefusedStatus: visitor.status, returnAddressAllowed: await returnAddresses() });
});
