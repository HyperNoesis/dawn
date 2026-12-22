import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { CloudState } from '../src/server/persistence/cloudState';

test('cloud state persists across restarts and fences a stale writer', async () => {
  let row: { data: unknown; version: number } | null = null;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const want = new URL(req.url!, 'http://x').searchParams.get('version');
      if (req.method === 'POST') row = JSON.parse(body);
      const match = req.method !== 'PATCH' || want === `eq.${row?.version}`;
      if (req.method === 'PATCH' && match) row = JSON.parse(body);
      res.end(JSON.stringify(match && row ? [row] : []));
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const a = new CloudState(url, 'k', 5);
  assert.equal(await a.load(), null);
  a.push('{"n":1}'); await a.flush();
  const b = new CloudState(url, 'k', 5);
  assert.deepEqual(await b.load(), { n: 1 });
  b.push('{"n":2}'); await b.flush();
  a.push('{"n":0}'); await a.flush();
  assert.equal(a.fenced, true);
  assert.deepEqual(row!.data, { n: 2 });
  server.close();
});

test('cloud state saves through the secret-protected functions', async () => {
  let row: { data: unknown; version: number } | null = null;
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const p = JSON.parse(body);
      if (p.p_secret !== 's') { res.statusCode = 400; return res.end('not allowed'); }
      if (req.url!.endsWith('district_state_load')) return res.end(JSON.stringify(row ? [row] : []));
      const ok = p.p_version === (row?.version ?? 0);
      if (ok) row = { data: p.p_data, version: p.p_version + 1 };
      res.end(JSON.stringify(ok));
    });
  });
  await new Promise<void>((r) => server.listen(0, r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const a = new CloudState(url, 'k', 5, 's');
  assert.equal(await a.load(), null);
  a.push('{"n":1}'); await a.flush();
  const b = new CloudState(url, 'k', 5, 's');
  assert.deepEqual(await b.load(), { n: 1 });
  b.push('{"n":2}'); await b.flush();
  a.push('{"n":0}'); await a.flush();
  assert.equal(a.fenced, true);
  assert.deepEqual(row!.data, { n: 2 });
  await assert.rejects(new CloudState(url, 'k', 5, 'wrong').load());
  server.close();
});
