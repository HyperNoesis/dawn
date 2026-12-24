import assert from 'node:assert/strict';
import express from 'express';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { after, before, describe, it } from 'node:test';
import WebSocket from 'ws';
import { DistrictGameServer } from '../src/server/gameServer';
import type { ServerMessage } from '../src/shared/protocol';

process.env.GAME_QUIET_LOGS = '1';

function openWs(port: number): Promise<{
  ws: WebSocket;
  messages: ServerMessage[];
  waitFor: (pred: (m: ServerMessage) => boolean, timeoutMs?: number) => Promise<ServerMessage>;
  send: (obj: unknown) => void;
}> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const messages: ServerMessage[] = [];
    const waiters: Array<{ pred: (m: ServerMessage) => boolean; fn: (m: ServerMessage) => void }> = [];

    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString('utf8')) as ServerMessage;
      messages.push(msg);
      for (let i = waiters.length - 1; i >= 0; i--) {
        if (waiters[i].pred(msg)) {
          const w = waiters.splice(i, 1)[0];
          w.fn(msg);
        }
      }
    });

    ws.on('open', () => {
      resolve({
        ws,
        messages,
        send: (obj) => ws.send(JSON.stringify(obj)),
        waitFor: (pred, timeoutMs = 4000) => {
          const existing = messages.find(pred);
          if (existing) return Promise.resolve(existing);
          return new Promise((res, rej) => {
            const timer = setTimeout(() => rej(new Error('Timed out waiting for WS message')), timeoutMs);
            waiters.push({
              pred,
              fn: (m) => {
                clearTimeout(timer);
                res(m);
              },
            });
          });
        },
      });
    });

    ws.on('error', reject);
  });
}

describe('Authoritative Multiplayer Server Integration', () => {
  let tmpDir: string;
  let server: DistrictGameServer;
  let httpServer: http.Server;
  let port: number;
  let baseUrl: string;

  before(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'genesis-district-test-'));
    const app = express();
    app.use(express.json());
    httpServer = http.createServer(app);
    server = new DistrictGameServer({ dataDir: tmpDir });
    server.registerRoutes(app);
    server.attach(httpServer);

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = httpServer.address() as { port: number };
    port = addr.port;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await server.shutdown();
    await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function createSession(username: string): Promise<{ token: string; userId: string }> {
    const res = await fetch(`${baseUrl}/api/auth/dev-session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
    });
    assert.equal(res.status, 200);
    const body = (await res.json()) as { token: string; profile: { userId: string } };
    return { token: body.token, userId: body.profile.userId };
  }

  it('rejects unauthenticated game actions and invalid tokens', async () => {
    const client = await openWs(port);
    client.send({ type: 'room.join', mode: 'plaza' });
    const err = await client.waitFor((m) => m.type === 'system.error');
    assert.equal(err.type, 'system.error');
    assert.equal(err.code, 'AUTH_REQUIRED');

    client.send({ type: 'auth.hello', token: 'forged.invalid.token12345' });
    const authErr = await client.waitFor((m) => m.type === 'system.error' && m.code === 'AUTH_FAILED');
    assert.equal(authErr.type, 'system.error');
    client.ws.close();
  });

  it('supports two concurrent players seeing each other in The Plaza and enforces friend-only invites', async () => {
    const a = await createSession('alice');
    const b = await createSession('bob');

    const cA = await openWs(port);
    const cB = await openWs(port);

    cA.send({ type: 'auth.hello', token: a.token });
    cB.send({ type: 'auth.hello', token: b.token });
    await cA.waitFor((m) => m.type === 'auth.ok');
    await cB.waitFor((m) => m.type === 'auth.ok');

    cA.send({ type: 'room.join', mode: 'plaza' });
    cB.send({ type: 'room.join', mode: 'plaza' });

    const snap = await cA.waitFor(
      (m) => m.type === 'room.snapshot' && m.snapshot.players.length === 2
    );
    assert.equal(snap.type, 'room.snapshot');
    assert.equal(snap.snapshot.players.length, 2);

    // Non-friends cannot invite each other
    cA.send({ type: 'party.invite', recipientId: b.userId });
    const invErr = await cA.waitFor((m) => m.type === 'system.error' && m.code === 'INVITE_FAILED');
    assert.equal(invErr.type, 'system.error');

    // Add + accept friendship via REST
    await fetch(`${baseUrl}/api/friends/request`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${a.token}` },
      body: JSON.stringify({ target: 'bob' }),
    });
    const respRes = await fetch(`${baseUrl}/api/friends/respond`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${b.token}` },
      body: JSON.stringify({ friendId: a.userId, accept: true }),
    });
    assert.equal(respRes.status, 200);

    // Now invite succeeds and delivers to Bob
    cA.send({ type: 'party.invite', recipientId: b.userId });
    const invMsg = await cB.waitFor((m) => m.type === 'invite.received');
    assert.equal(invMsg.type, 'invite.received');
    assert.equal(invMsg.invite.senderId, a.userId);

    cA.ws.close();
    cB.ws.close();
  });

  it('matchmakes two real players into the same authoritative RiftRunRoom and handles reconnect', async () => {
    const p1 = await createSession('runner_one');
    const p2 = await createSession('runner_two');

    const c1 = await openWs(port);
    const c2 = await openWs(port);

    c1.send({ type: 'auth.hello', token: p1.token });
    c2.send({ type: 'auth.hello', token: p2.token });
    await c1.waitFor((m) => m.type === 'auth.ok');
    await c2.waitFor((m) => m.type === 'auth.ok');

    c1.send({ type: 'match.queue', mode: 'rift_run_public' });
    c2.send({ type: 'match.queue', mode: 'rift_run_public' });

    const j1 = (await c1.waitFor((m) => m.type === 'room.joined')) as Extract<ServerMessage, { type: 'room.joined' }>;
    const j2 = (await c2.waitFor((m) => m.type === 'room.joined')) as Extract<ServerMessage, { type: 'room.joined' }>;
    assert.equal(j1.roomId, j2.roomId);
    assert.equal(j1.mode, 'rift_run_public');

    // Disconnect p1 and reconnect inside grace window with room session token
    c1.ws.close();
    await new Promise((r) => setTimeout(r, 150));

    const c1Re = await openWs(port);
    c1Re.send({ type: 'auth.hello', token: p1.token });
    await c1Re.waitFor((m) => m.type === 'auth.ok');
    c1Re.send({
      type: 'player.reconnect',
      roomId: j1.roomId,
      sessionToken: j1.sessionToken,
    });
    const rec = await c1Re.waitFor((m) => m.type === 'player.reconnect');
    assert.equal(rec.type, 'player.reconnect');
    assert.equal(rec.accepted, true);

    c1Re.ws.close();
    c2.ws.close();
  });

  it('enforces idempotent match result writes and server-locked cosmetics', async () => {
    const p = await createSession('validator_u');

    const record = {
      matchId: 'mtc_idem_test',
      userId: p.userId,
      displayName: 'validator_u',
      mode: 'practice' as const,
      mapId: 'first_light',
      mapVersion: 1,
      placement: 1,
      finishMs: 25400,
      status: 'finished' as const,
      lastCheckpointOrder: 2,
      checkpointSplitsMs: [10000, 18000],
      ratingBefore: 1000,
      ratingDelta: 0,
      xpEarned: 35,
      verified: true,
      createdAt: new Date().toISOString(),
    };
    const first = server.store.persistMatchResult(record, false);
    const second = server.store.persistMatchResult(record, false);
    assert.equal(first.inserted, true);
    assert.equal(second.inserted, false);
    assert.equal(server.store.getProfile(p.userId)!.xp, 35); // NOT double-awarded!

    // Locked veteran cosmetic (900 XP required) must be rejected by server
    const cosRes = await fetch(`${baseUrl}/api/me/cosmetics`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.token}` },
      body: JSON.stringify({ accentColor: '#60A5FA' }),
    });
    assert.equal(cosRes.status, 403);
  });

  it('validates, saves draft, and publishes immutable custom course version', async () => {
    const p = await createSession('builder_u');
    const draft = {
      mapId: 'unit_test_track',
      version: 1,
      title: 'Unit Test Track',
      subtitle: 'Created by integration test',
      theme: 'heights_first_light',
      rulesVersion: '1.0.0',
      timeLimitMs: 90000,
      bounds: { min: { x: -20, y: -10, z: -10 }, max: { x: 20, y: 20, z: 60 } },
      killY: -5,
      spawnPoints: [{ x: 0, y: 1.5, z: 0 }],
      spawnYaw: 0,
      collision: [
        { id: 't1', kind: 'box', position: { x: 0, y: 0, z: 0 }, size: { x: 10, y: 2, z: 10 }, role: 'deck' },
        { id: 't2', kind: 'box', position: { x: 0, y: 0, z: 12 }, size: { x: 10, y: 2, z: 10 }, role: 'apron' },
      ],
      checkpoints: [],
      routeGraph: [
        { id: 'start', nextIds: ['finish'], required: true },
        { id: 'finish', nextIds: [], required: true },
      ],
      hazards: [],
      finishTrigger: { id: 'fin', position: { x: 0, y: 3, z: 12 }, size: { x: 8, y: 4, z: 4 } },
    };

    const saveRes = await fetch(`${baseUrl}/api/courses/save-draft`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.token}` },
      body: JSON.stringify(draft),
    });
    assert.equal(saveRes.status, 200);

    const pubRes = await fetch(`${baseUrl}/api/courses/publish`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${p.token}` },
      body: JSON.stringify({ mapId: 'unit_test_track' }),
    });
    assert.equal(pubRes.status, 201);
    const pubBody = (await pubRes.json()) as { manifest: { version: number; checksum: string } };
    assert.equal(pubBody.manifest.version, 1);
    assert.ok(pubBody.manifest.checksum.length >= 8);
  });

  it('exposes upgraded capacity, discover hub courses, and honest infra status', async () => {
    const cfgRes = await fetch(`${baseUrl}/api/config`);
    assert.equal(cfgRes.status, 200);
    const cfg = (await cfgRes.json()) as {
      plazaCapacity: number;
      circuitCapacity: number;
      unknownCoopCapacity: number;
    };
    assert.equal(cfg.plazaCapacity, 12);
    assert.equal(cfg.circuitCapacity, 8);
    assert.equal(cfg.unknownCoopCapacity, 4);

    const discRes = await fetch(`${baseUrl}/api/courses/discover`);
    assert.equal(discRes.status, 200);
    const disc = (await discRes.json()) as { courses: Array<{ mapId: string; isOfficial: boolean }> };
    const official = disc.courses.filter((c) => c.isOfficial);
    assert.ok(official.length >= 6, `expected >= 6 official courses, found ${official.length}`);

    const infraRes = await fetch(`${baseUrl}/api/infra/status`);
    assert.equal(infraRes.status, 200);
    const infra = (await infraRes.json()) as {
      persistence: string;
      ghostStorage: string;
      coordinator: { mode: string };
    };
    assert.ok(infra.persistence.length > 0);
    assert.ok(infra.ghostStorage.length > 0);
    assert.ok(infra.coordinator.mode.length > 0);
  });

  it('joins live authoritative circuit_trial and unknown_coop rooms with mode-specific snapshots', async () => {
    const pilot = await createSession('circuit_tester');
    const c = await openWs(port);
    try {
      c.send({ type: 'auth.hello', token: pilot.token });
      await c.waitFor((m) => m.type === 'auth.ok');

      // Join Solaris Loop circuit_trial
      c.send({ type: 'room.join', mode: 'circuit_trial', mapId: 'solaris_loop' });
      const joinedCircuit = (await c.waitFor(
        (m) => m.type === 'room.joined' && m.mode === 'circuit_trial'
      )) as Extract<ServerMessage, { type: 'room.joined' }>;
      assert.equal(joinedCircuit.manifest.mapId, 'solaris_loop');

      const circuitSnap = (await c.waitFor(
        (m) => m.type === 'room.snapshot' && m.snapshot.mapId === 'solaris_loop'
      )) as Extract<ServerMessage, { type: 'room.snapshot' }>;
      assert.equal(circuitSnap.snapshot.lapsTotal, 3);

      c.send({ type: 'room.leave' });

      // Join Jade Sanctuary unknown_coop
      c.send({ type: 'room.join', mode: 'unknown_coop', mapId: 'jade_sanctuary' });
      const joinedUnknown = (await c.waitFor(
        (m) => m.type === 'room.joined' && m.mode === 'unknown_coop'
      )) as Extract<ServerMessage, { type: 'room.joined' }>;
      assert.equal(joinedUnknown.manifest.mapId, 'jade_sanctuary');

      const unknownSnap = (await c.waitFor(
        (m) => m.type === 'room.snapshot' && m.snapshot.mapId === 'jade_sanctuary'
      )) as Extract<ServerMessage, { type: 'room.snapshot' }>;
      assert.ok(unknownSnap.snapshot.coopState, 'expected coopState in unknown_coop snapshot');
      assert.equal(unknownSnap.snapshot.coopState.totalRelics, 5);
      assert.equal(unknownSnap.snapshot.coopState.sanctuaryUnlocked, false);
    } finally {
      c.ws.close();
    }
  });
});

