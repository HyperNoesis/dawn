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
export function joinClaims(room, identity, name, waiting, role = 'attendee') {
  return {
    sub: identity, name, metadata: JSON.stringify({ role }),
    video: { room, roomJoin: true, canSubscribe: !waiting, canPublish: !waiting, canPublishData: !waiting, canPublishSources: role === 'host' || role === 'cohost' ? ['camera', 'microphone', 'screen_share', 'screen_share_audio'] : ['camera', 'microphone'], canUpdateOwnMetadata: false },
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

export const NEW_MEETING_MS = 6 * 3600 * 1000;   // an empty room idle this long is a new meeting, not a dropped one
const ACTIONS = ['history', 'message', 'admit', 'admitAll', 'mute', 'stopShare', 'remove', 'cohost', 'lock', 'chat', 'end'];
const PERMIT = { can_subscribe: true, can_publish: true, can_publish_data: true, can_publish_sources: ['CAMERA', 'MICROPHONE'] };
const COHOST = { ...PERMIT, can_publish_sources: [...PERMIT.can_publish_sources, 'SCREEN_SHARE', 'SCREEN_SHARE_AUDIO'] };
const flags = (s) => JSON.stringify({ locked: !!s.locked, chatOff: !!s.chat_off });
const history = async (db, s, uid) => (await db.messages(s.id, uid)).map((m) => ({ from: m.sender, name: m.name, text: m.body, private: !!m.recipient }));

/* The person may already have left: that is not an error. */
const ifThere = (p) => p.then(() => true, (e) => { if (/ 404$/.test(e.message)) return false; throw e; });

/* Everything a person in the call can ask for. Roles come from the database, never from the request. */
async function act({ db, user, s, body, cfg, fetcher }) {
  const me = await db.participant(s.id, user.id);
  const host = s.host === user.id;
  const inside = host || me?.state === 'admitted';
  const mod = host || (inside && me?.role === 'cohost');
  const action = body.action, room = 'g-' + s.code;
  if (s.status === 'ended') return reply(410, { error: 'ended' });
  if (me?.state === 'removed') return reply(403, { error: 'removed' });

  if (action === 'history' || action === 'message') {
    if (!inside) return reply(403, { error: 'host' });
    if (action === 'history') return reply(200, { messages: await history(db, s, user.id) });
    const text = typeof body.body === 'string' ? body.body.trim() : '';
    if (!text || text.length > 2000) return reply(400, { error: 'message' });
    if (s.chat_off && !mod) return reply(403, { error: 'chat' });
    let to = null;
    if (body.to) {   // attendees may write privately to the host or a co-host only
      to = String(body.to).slice(0, 64);
      const them = await db.participant(s.id, to);
      if (them?.state !== 'admitted' || !(mod || to === s.host || them.role === 'cohost')) return reply(403, { error: 'identity' });
    }
    if ((await db.sentSince(s.id, user.id, new Date(Date.now() - 60000).toISOString())) >= 30) return reply(429, { error: 'slow' });
    await db.addMessage({ session_id: s.id, sender: user.id, name: cleanName(user.name), recipient: to, body: text });
    return reply(200, { ok: true });
  }

  if (!mod || ((action === 'end' || action === 'cohost') && !host)) return reply(403, { error: 'host' });
  const api = (method, data) => roomApi(cfg, method, { room, ...data }, fetcher);
  const admit = async (identity) => {
    if (await ifThere(api('UpdateParticipant', { identity, permission: PERMIT }))) await db.saveParticipant(s.id, identity, { state: 'admitted' });
  };

  if (action === 'end') {
    await db.updateSession(s.id, { status: 'ended' });
    await ifThere(api('DeleteRoom', {}));
  } else if (action === 'lock' || action === 'chat') {
    const patch = action === 'lock' ? { locked: body.on === true } : { chat_off: body.on !== true };
    await db.updateSession(s.id, patch);
    await ifThere(api('UpdateRoomMetadata', { metadata: flags({ ...s, ...patch }) }));
  } else if (action === 'admitAll') {
    for (const p of await db.waiting(s.id)) await admit(p.user_id);
  } else {
    const identity = String(body.identity || '');
    if (!identity || identity.length > 64 || identity === user.id || identity === s.host) return reply(400, { error: 'identity' });
    const them = await db.participant(s.id, identity);
    if (!them || them.state === 'removed') return reply(400, { error: 'identity' });
    if (action === 'admit') await admit(identity);
    else if (action === 'remove') {
      await db.saveParticipant(s.id, identity, { state: 'removed', role: 'attendee' });
      await ifThere(api('RemoveParticipant', { identity }));
    } else if (action === 'cohost') {
      if (them.state !== 'admitted') return reply(400, { error: 'identity' });
      const role = body.on === true ? 'cohost' : 'attendee';
      await db.saveParticipant(s.id, identity, { role });
      await ifThere(api('UpdateParticipant', { identity, metadata: JSON.stringify({ role }), permission: role === 'cohost' ? COHOST : PERMIT }));
    } else {
      const p = await api('GetParticipant', { identity });
      const wanted = action === 'stopShare' ? ['SCREEN_SHARE', 'SCREEN_SHARE_AUDIO', 3, 4] : ['MICROPHONE', 2];
      for (const t of p.tracks || []) if (wanted.includes(t.source) && !t.muted) await api('MutePublishedTrack', { identity, track_sid: t.sid, muted: true });
    }
  }
  return reply(200, { ok: true });
}

const CORS = {
  'Access-Control-Allow-Origin': '*',          // the caller is proven by their bearer token, not by cookies
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

/* deps: getUser(req) -> {id, name} | null; allow(userId) -> boolean (join limit); config() -> {url, key, secret}; db (db.mjs); fetch */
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
    if (action !== undefined && !ACTIONS.includes(action)) return reply(400, { error: 'action' });
    // The join limit does not count buttons or chat: admitting a full class is more than 20 taps.
    if (!action && !(await deps.allow(user.id))) return reply(429, { error: 'slow' });
    const cfg = await deps.config();
    if (!cfg || !cfg.url || !cfg.key || !cfg.secret) return reply(503, { error: 'setup' });
    const db = deps.db, fetcher = deps.fetch || fetch, room = 'g-' + code;
    let s = await db.session(code);
    if (s?.class_id && s.host !== user.id && !(await db.classMember(s.class_id, user.id))) return reply(403, { error: 'member' });
    if (action) return s ? await act({ db, user, s, body, cfg, fetcher }) : reply(403, { error: 'host' });

    if (!s) s = await db.createSession({ code, host: user.id, waiting_room: body.waiting === true });
    const host = s.host === user.id;
    if (s.status === 'ended' && !host) return reply(410, { error: 'ended' });
    const found = (await roomApi(cfg, 'ListRooms', { names: [room] }, fetcher)).rooms || [];
    if (!found.length) {
      const patch = {};
      if (s.status === 'ended' || Date.now() - Date.parse(s.active_at) > NEW_MEETING_MS) {
        await db.reset(s.id);
        Object.assign(patch, { status: 'live', locked: false, chat_off: false });
      }
      if (host) patch.waiting_room = body.waiting === true;
      if (Object.keys(patch).length) { await db.updateSession(s.id, patch); Object.assign(s, patch); }
    }
    const me = await db.participant(s.id, user.id);
    if (me?.state === 'removed') return reply(403, { error: 'removed' });
    const role = host ? 'host' : me?.role || 'attendee';
    const known = host || role === 'cohost' || me?.state === 'admitted';
    if (s.locked && !known) return reply(423, { error: 'locked' });
    const count = found.length ? Number(found[0].num_participants ?? found[0].numParticipants ?? 0) : 0;
    if (count >= MAX_PEOPLE) return reply(409, { error: 'full', max: MAX_PEOPLE });
    if (!found.length) await roomApi(cfg, 'CreateRoom', { name: room, max_participants: MAX_PEOPLE, empty_timeout: 300, departure_timeout: 30, metadata: flags(s) }, fetcher);
    const waiting = s.waiting_room && !known;
    await db.saveParticipant(s.id, user.id, { role, state: waiting ? 'waiting' : 'admitted' });
    await db.updateSession(s.id, { active_at: new Date().toISOString() });
    const token = await sign(cfg.key, cfg.secret, joinClaims(room, user.id, cleanName(user.name), waiting, role));
    const past = waiting ? undefined : await history(db, s, user.id);
    return reply(200, { v: 2, url: cfg.url.replace(/\/+$/, ''), token, max: MAX_PEOPLE, host, role, waiting, history: past });
  } catch (e) {
    console.error('live-token:', String((e && e.message) || e).slice(0, 200));
    return reply(502, { error: 'service' });
  }
}
