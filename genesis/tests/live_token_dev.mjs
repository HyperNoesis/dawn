// Runs the real live-token logic against a local `livekit-server --dev`, for tests/live_group_e2e.py. Sign-in is faked: "Bearer test:<id>".
import http from 'node:http';
import { handle } from '../supabase/functions/live-token/core.mjs';
import { memoryDb } from './live_memory_db.mjs';

const deps = {
  db: memoryDb(),
  getUser: async (req) => { const m = /^Bearer test:([a-z0-9]+)$/.exec(req.headers.get('authorization') || ''); return m ? { id: m[1], name: m[1] } : null; },
  allow: async () => true,
  config: async () => ({ url: 'ws://127.0.0.1:7880', key: 'devkey', secret: 'secret' }),
};
const server = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const out = await handle(new Request('http://local' + req.url, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks) }), deps);
  res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer()));
});
server.listen(0, '127.0.0.1', () => console.log(server.address().port));
