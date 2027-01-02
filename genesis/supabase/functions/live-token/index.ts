// Gives a signed-in person a short-lived token for one Genesis Live room. Logic and tests: core.mjs.
// LiveKit values are read from Vault with livekit_config() (service role only).
import { handle } from './core.mjs';
import { restDb } from './db.mjs';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const asService = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}`, 'Content-Type': 'application/json' };

async function getUser(req: Request) {
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return null;
  const res = await fetch(`${URL_}/auth/v1/user`, { headers: { apikey: ANON, Authorization: auth } });
  if (!res.ok) return null;
  const user = await res.json();
  if (!user?.id) return null;
  const p = await fetch(`${URL_}/rest/v1/profiles?id=eq.${user.id}&select=name`, { headers: asService });
  const row = p.ok ? (await p.json())[0] : null;
  return { id: user.id as string, name: row?.name || user.user_metadata?.name || '' };
}

async function allow(userId: string) {
  const res = await fetch(`${URL_}/rest/v1/rpc/live_token_allow`, { method: 'POST', headers: asService, body: JSON.stringify({ who: userId }) });
  if (!res.ok) throw new Error(`live_token_allow ${res.status}`);
  return (await res.json()) === true;
}

async function config() {
  const res = await fetch(`${URL_}/rest/v1/rpc/livekit_config`, { method: 'POST', headers: asService, body: '{}' });
  if (!res.ok) throw new Error(`livekit_config ${res.status}`);
  const v: Record<string, string> = Object.fromEntries((await res.json()).map((r: { name: string; value: string }) => [r.name, r.value.trim()]));
  return { url: v.LIVEKIT_URL, key: v.LIVEKIT_API_KEY, secret: v.LIVEKIT_API_SECRET };
}

const db = restDb(`${URL_}/rest/v1`, SERVICE);

Deno.serve((req: Request) => handle(req, { getUser, allow, config, db }));
