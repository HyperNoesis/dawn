// The same interface as supabase/functions/live-token/db.mjs, in memory, for tests.
export function memoryDb() {
  const sessions = new Map(), people = new Map(), messages = [];
  const key = (s, u) => s + '|' + u;
  const byId = (id) => [...sessions.values()].find((s) => s.id === id);
  let n = 0;
  const classes = new Set();   // 'classId|userId'
  return {
    classes,
    classMember: async (c, u) => classes.has(c + '|' + u),
    sessions, people, messages,
    session: async (code) => (sessions.has(code) ? { ...sessions.get(code) } : null),
    async createSession(row) {
      if (!sessions.has(row.code)) sessions.set(row.code, { id: 's' + ++n, status: 'live', locked: false, chat_off: false, active_at: new Date().toISOString(), ...row });
      return { ...sessions.get(row.code) };
    },
    updateSession: async (id, patch) => { Object.assign(byId(id), patch); },
    participant: async (s, u) => (people.has(key(s, u)) ? { ...people.get(key(s, u)) } : null),
    waiting: async (s) => [...people.values()].filter((p) => p.session_id === s && p.state === 'waiting'),
    saveParticipant: async (s, u, patch) => { people.set(key(s, u), { session_id: s, user_id: u, role: 'attendee', state: 'waiting', ...people.get(key(s, u)), ...patch }); },
    async reset(s) {
      for (let i = messages.length - 1; i >= 0; i--) if (messages[i].session_id === s) messages.splice(i, 1);
      for (const [k, p] of people) if (p.session_id === s && p.state !== 'removed') people.delete(k);
    },
    addMessage: async (row) => { messages.push({ ...row, created_at: new Date().toISOString() }); },
    messages: async (s, u) => messages.filter((m) => m.session_id === s && (!m.recipient || m.sender === u || m.recipient === u)).slice(-100),
    sentSince: async (s, u, iso) => messages.filter((m) => m.session_id === s && m.sender === u && m.created_at > iso).length,
  };
}
