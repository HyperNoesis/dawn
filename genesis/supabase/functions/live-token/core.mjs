// Room tokens for Genesis Live (plan 5.4, the group-room slice). Pure logic: index.ts supplies Deno and Supabase,
// tests supply a local LiveKit server. Never returns or logs a LiveKit secret.
export const MAX_PEOPLE = 100;          // Zoom's and Google Meet's free cap. LiveKit's free plan allows 100 at once across ALL rooms.
export const TOKEN_SECONDS = 600;       // only the first connection needs it

const enc = new TextEncoder();
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function sign(apiKey, secret, claims, seconds = TOKEN_SECONDS) {
  const now = Math.floor(Date.now() / 1000);
  const part = (o) => b64url(enc.encode(JSON.stringify(o)));
  const head = part({ alg: 'HS256', typ: 'JWT' }) + '.' + part({ iss: apiKey, nbf: now - 10, exp: now + seconds, ...claims });
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return head + '.' + b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(head))));
}

/* The same cleaning as cleanRoom() in js/meet-core.js. '' = not usable. */
export function cleanCode(s) {
  const c = String(s || '').trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
  return c.length >= 6 ? c : '';
}

/* A display name from the server's own records, never from the request. An email address is cut to its first part. */
export function cleanName(s) {
  return String(s || '').split('@')[0].replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 40) || 'Guest';
}

/* Every grant is stated: LiveKit allows what a token leaves out. roomConfig keeps the cap if the room is re-created by a join. */
export function joinClaims(room, identity, name) {
  return {
    sub: identity, name,
    video: { room, roomJoin: true, canSubscribe: true, canPublish: true, canPublishData: false, canPublishSources: ['camera', 'microphone'], canUpdateOwnMetadata: false },
    roomConfig: { maxParticipants: MAX_PEOPLE },
  };
}

async function roomApi(cfg, method, body, fetcher) {
  const token = await sign(cfg.key, cfg.secret, { sub: 'genesis-server', video: { roomCreate: true, roomList: true } }, 60);
  const res = await fetcher(cfg.url.replace(/\/+$/, '').replace(/^ws/, 'http') + '/twirp/livekit.RoomService/' + method, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('LiveKit ' + method + ' ' + res.status);
  return res.json();
}

const CORS = {
  'Access-Control-Allow-Origin': '*',          // the caller is proven by their bearer token, not by cookies
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/* deps: getUser(req) -> {id, name} | null; allow(userId) -> boolean (rate limit); config() -> {url, key, secret}; fetch */
export async function handle(req, deps) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'method' });
  try {
    const user = await deps.getUser(req);
    if (!user) return reply(401, { error: 'signin' });
    let body; try { body = await req.json(); } catch { body = null; }
    const code = cleanCode(body && body.code);
    if (!code) return reply(400, { error: 'code' });
    if (!(await deps.allow(user.id))) return reply(429, { error: 'slow' });
    const cfg = await deps.config();
    if (!cfg || !cfg.url || !cfg.key || !cfg.secret) return reply(503, { error: 'setup' });
    const room = 'g-' + code, fetcher = deps.fetch || fetch;
    const found = (await roomApi(cfg, 'ListRooms', { names: [room] }, fetcher)).rooms || [];
    const count = found.length ? Number(found[0].num_participants ?? found[0].numParticipants ?? 0) : 0;
    if (count >= MAX_PEOPLE) return reply(409, { error: 'full', max: MAX_PEOPLE });
    if (!found.length) await roomApi(cfg, 'CreateRoom', { name: room, max_participants: MAX_PEOPLE, empty_timeout: 300, departure_timeout: 30 }, fetcher);
    const token = await sign(cfg.key, cfg.secret, joinClaims(room, user.id, cleanName(user.name)));
    return reply(200, { url: cfg.url.replace(/\/+$/, ''), token, max: MAX_PEOPLE });
  } catch (e) {
    console.error('live-token:', String((e && e.message) || e).slice(0, 200));
    return reply(502, { error: 'service' });
  }
}
