// The live tables through PostgREST, with the service key. Used only by the function.
export function restDb(base, key, fetcher = fetch) {
  const headers = { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  const q = encodeURIComponent;
  async function call(method, path, body, prefer) {
    const res = await fetcher(base + path, { method, headers: prefer ? { ...headers, Prefer: prefer } : headers, body: body ? JSON.stringify(body) : undefined });
    if (!res.ok) throw new Error('db ' + method + ' ' + path.split('?')[0] + ' ' + res.status);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }
  const session = async (code) => (await call('GET', `/live_sessions?code=eq.${q(code)}`))[0] || null;
  return {
    session,
    classMember: async (cid, uid) => (await call('GET', `/class_members?class_id=eq.${q(cid)}&user_id=eq.${q(uid)}&select=role`)).length > 0,
    async createSession(row) {   // two first joins at once: one wins, both read the winner
      await call('POST', '/live_sessions?on_conflict=code', row, 'resolution=ignore-duplicates');
      return session(row.code);
    },
    updateSession: (id, patch) => call('PATCH', `/live_sessions?id=eq.${q(id)}`, patch),
    participant: async (sid, uid) => (await call('GET', `/live_participants?session_id=eq.${q(sid)}&user_id=eq.${q(uid)}`))[0] || null,
    waiting: (sid) => call('GET', `/live_participants?session_id=eq.${q(sid)}&state=eq.waiting&limit=100`),
    saveParticipant: (sid, uid, patch) => call('POST', '/live_participants?on_conflict=session_id,user_id', { session_id: sid, user_id: uid, ...patch }, 'resolution=merge-duplicates'),
    // A new meeting on an old code: old chat and passes go, removed people stay out.
    async reset(sid) {
      await call('DELETE', `/live_messages?session_id=eq.${q(sid)}`);
      await call('DELETE', `/live_participants?session_id=eq.${q(sid)}&state=neq.removed`);
    },
    addMessage: (row) => call('POST', '/live_messages', row),
    messages: async (sid, uid) => (await call('GET', `/live_messages?session_id=eq.${q(sid)}&or=(recipient.is.null,sender.eq.${q(uid)},recipient.eq.${q(uid)})&order=id.desc&limit=100`)).reverse(),
    sentSince: async (sid, uid, iso) => (await call('GET', `/live_messages?session_id=eq.${q(sid)}&sender=eq.${q(uid)}&created_at=gt.${q(iso)}&select=id&limit=30`)).length,
  };
}
