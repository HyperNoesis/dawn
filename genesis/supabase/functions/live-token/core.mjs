// Room tokens for Genesis Live (plan 5.4, the group-room slice). Pure logic: index.ts supplies Deno and Supabase,
// tests supply a local LiveKit server. Never returns or logs a LiveKit secret.
export const MAX_PEOPLE = 100;          // Zoom's and Google Meet's free cap. LiveKit's free plan allows 100 at once across ALL rooms.
export const TOKEN_SECONDS = 120;       // only the first connection needs it; short, so a removed person's old pass dies fast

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
export function joinClaims(room, identity, name, waiting) {
  return {
    sub: identity, name,
    video: { room, roomJoin: true, canSubscribe: !waiting, canPublish: !waiting, canPublishData: !waiting, canPublishSources: ['camera', 'microphone'], canUpdateOwnMetadata: false },
    roomConfig: { maxParticipants: MAX_PEOPLE },
  };
}

async function roomApi(cfg, method, body, fetcher) {
  const token = await sign(cfg.key, cfg.secret, { sub: 'genesis-server', video: { roomCreate: true, roomList: true, roomAdmin: true, room: body.room || body.name || '' } }, 60);
  const res = await fetcher(cfg.url.replace(/\/+$/, '').replace(/^ws/, 'http') + '/twirp/livekit.RoomService/' + method, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('LiveKit ' + method + ' ' + res.status);
  return res.json();
}

/* The host is whoever started the room. This lives in LiveKit room metadata, which only this function can write. */
function readMeta(found) {
  let m = {}; try { m = JSON.parse(found.metadata || '{}') || {}; } catch { /* not ours */ }
  return { host: typeof m.host === 'string' ? m.host : '', waiting: m.waiting === true, removed: Array.isArray(m.removed) ? m.removed : [] };
}

/* Host only: admit someone who is waiting, mute their microphone, or remove them (and keep them out until the room closes). */
async function hostAction(cfg, room, meta, action, identity, fetcher) {
  if (action === 'admit') {
    await roomApi(cfg, 'UpdateParticipant', { room, identity, permission: { can_subscribe: true, can_publish: true, can_publish_data: true, can_publish_sources: ['CAMERA', 'MICROPHONE'] } }, fetcher);
  } else if (action === 'mute') {
    const p = await roomApi(cfg, 'GetParticipant', { room, identity }, fetcher);
    for (const t of p.tracks || []) if ((t.source === 'MICROPHONE' || t.source === 2) && !t.muted) await roomApi(cfg, 'MutePublishedTrack', { room, identity, track_sid: t.sid, muted: true }, fetcher);
  } else {
    const removed = [...new Set([...meta.removed, identity])].slice(-200);
    await roomApi(cfg, 'UpdateRoomMetadata', { room, metadata: JSON.stringify({ ...meta, removed }) }, fetcher);
    await roomApi(cfg, 'RemoveParticipant', { room, identity }, fetcher);
  }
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
    const action = body.action;
    if (action !== undefined && !['admit', 'mute', 'remove'].includes(action)) return reply(400, { error: 'action' });
    // The join limit does not count the host's buttons: admitting a full class is more than 20 taps.
    if (!action && !(await deps.allow(user.id))) return reply(429, { error: 'slow' });
    const cfg = await deps.config();
    if (!cfg || !cfg.url || !cfg.key || !cfg.secret) return reply(503, { error: 'setup' });
    const room = 'g-' + code, fetcher = deps.fetch || fetch;
    const found = (await roomApi(cfg, 'ListRooms', { names: [room] }, fetcher)).rooms || [];
    const meta = found.length ? readMeta(found[0]) : { host: user.id, waiting: body.waiting === true, removed: [] };
    if (action) {
      if (!found.length || meta.host !== user.id) return reply(403, { error: 'host' });
      const identity = String(body.identity || '');
      if (!identity || identity.length > 64 || identity === user.id) return reply(400, { error: 'identity' });
      await hostAction(cfg, room, meta, action, identity, fetcher);
      return reply(200, { ok: true });
    }
    if (meta.removed.includes(user.id)) return reply(403, { error: 'removed' });
    const count = found.length ? Number(found[0].num_participants ?? found[0].numParticipants ?? 0) : 0;
    if (count >= MAX_PEOPLE) return reply(409, { error: 'full', max: MAX_PEOPLE });
    if (!found.length) await roomApi(cfg, 'CreateRoom', { name: room, max_participants: MAX_PEOPLE, empty_timeout: 300, departure_timeout: 30, metadata: JSON.stringify(meta) }, fetcher);
    const host = meta.host === user.id, waiting = meta.waiting && !host;
    const token = await sign(cfg.key, cfg.secret, joinClaims(room, user.id, cleanName(user.name), waiting));
    return reply(200, { url: cfg.url.replace(/\/+$/, ''), token, max: MAX_PEOPLE, host, waiting });
  } catch (e) {
    console.error('live-token:', String((e && e.message) || e).slice(0, 200));
    return reply(502, { error: 'service' });
  }
}
