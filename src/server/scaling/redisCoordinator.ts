import { createClient, type RedisClientType } from 'redis';
import { logEvent } from '../telemetry/logger';

export interface RoomDirectoryEntry {
  roomId: string; roomCode?: string; mode: string; mapId: string; region: string;
  nodeId: string; players: number; capacity: number; phase: string; updatedAt: number;
}
export interface IRoomCoordinator {
  readonly mode: 'local_single_instance' | 'redis_configured'; readonly nodeId: string;
  start?(): Promise<void>;
  registerRoom(entry: Omit<RoomDirectoryEntry, 'nodeId' | 'updatedAt'>): void;
  removeRoom(roomId: string): void;
  setPresence(userId: string, online: boolean, roomId?: string | null): void;
  isUserOnline(userId: string): boolean;
  publishEvent(channel: string, payload: Record<string, unknown>): void;
  listRooms(): RoomDirectoryEntry[];
  getStatus(): { mode: 'local_single_instance' | 'redis_configured'; configuredUrlPresent: boolean; connected: boolean; notes: string };
  shutdown(): Promise<void>;
}

export class LocalRoomCoordinator implements IRoomCoordinator {
  readonly mode: IRoomCoordinator['mode'] = 'local_single_instance';
  readonly nodeId: string;
  protected rooms = new Map<string, RoomDirectoryEntry>();
  protected presence = new Map<string, { roomId: string | null; updatedAt: number }>();
  constructor(nodeId = `node_${process.pid}`) { this.nodeId = nodeId; }
  registerRoom(entry: Omit<RoomDirectoryEntry, 'nodeId' | 'updatedAt'>): void { this.rooms.set(entry.roomId, { ...entry, nodeId: this.nodeId, updatedAt: Date.now() }); }
  removeRoom(roomId: string): void { this.rooms.delete(roomId); }
  setPresence(userId: string, online: boolean, roomId: string | null = null): void { if (online) this.presence.set(userId, { roomId, updatedAt: Date.now() }); else this.presence.delete(userId); }
  isUserOnline(userId: string): boolean { return this.presence.has(userId); }
  publishEvent(channel: string, payload: Record<string, unknown>): void { logEvent('coordinator_event', { channel, nodeId: this.nodeId, ...payload }); }
  listRooms(): RoomDirectoryEntry[] { return [...this.rooms.values()]; }
  getStatus(): ReturnType<IRoomCoordinator['getStatus']> { return { mode: this.mode, configuredUrlPresent: false, connected: true, notes: 'Single-process coordinator. It is not suitable for multi-instance production.' }; }
  async shutdown(): Promise<void> { this.rooms.clear(); this.presence.clear(); }
}

/** Redis-backed shared directory and presence cache. Room simulation remains owned by one process;
 * this adapter does not pretend to migrate live WebSocket sessions between nodes. */
export class RedisRoomCoordinator extends LocalRoomCoordinator {
  override readonly mode = 'redis_configured' as const;
  private client: RedisClientType;
  private subscriber: RedisClientType;
  private connected = false;
  private readonly prefix: string;
  private heartbeat: NodeJS.Timeout | null = null;
  private ownedPresence = new Set<string>();
  private readonly roomTtl = 45;
  private readonly presenceTtl = 50;
  constructor(redisUrl: string, nodeId?: string, prefix = 'genesis:district:v2') {
    super(nodeId); this.prefix = prefix;
    this.client = createClient({ url: redisUrl });
    this.subscriber = this.client.duplicate();
    this.client.on('error', (e) => logEvent('redis_client_error', { nodeId: this.nodeId, message: e.message }));
    this.subscriber.on('error', (e) => logEvent('redis_subscriber_error', { nodeId: this.nodeId, message: e.message }));
  }
  async start(): Promise<void> {
    await Promise.all([this.client.connect(), this.subscriber.connect()]);
    this.connected = true;
    await this.subscriber.subscribe(`${this.prefix}:presence:events`, (raw) => {
      try { const event = JSON.parse(raw) as { userId: string; online: boolean; roomId?: string | null; nodeId: string };
        if (event.nodeId !== this.nodeId) { if (event.online) this.presence.set(event.userId, { roomId: event.roomId ?? null, updatedAt: Date.now() }); else this.presence.delete(event.userId); }
      } catch { /* ignore malformed cross-node event */ }
    });
    await this.subscriber.subscribe(`${this.prefix}:room:events`, (raw) => {
      try { const event = JSON.parse(raw) as { action: 'upsert' | 'remove'; entry?: RoomDirectoryEntry; roomId?: string };
        if (event.action === 'upsert' && event.entry) this.rooms.set(event.entry.roomId, event.entry);
        if (event.action === 'remove' && event.roomId) this.rooms.delete(event.roomId);
      } catch { /* ignore malformed event */ }
    });
    this.heartbeat = setInterval(() => { void this.refreshOwnedRooms(); }, 15_000);
    await this.refreshOwnedRooms();
    logEvent('redis_connected', { nodeId: this.nodeId, prefix: this.prefix });
  }
  private async refreshOwnedRooms(): Promise<void> {
    if (!this.connected) return;
    const owned = [...this.rooms.values()].filter((r) => r.nodeId === this.nodeId);
    for (const room of owned) {
      const entry = { ...room, updatedAt: Date.now() };
      this.rooms.set(entry.roomId, entry);
      await this.client.set(`${this.prefix}:room:${entry.roomId}`, JSON.stringify(entry), { EX: this.roomTtl });
      await this.client.sAdd(`${this.prefix}:rooms`, entry.roomId);
      await this.client.publish(`${this.prefix}:room:events`, JSON.stringify({ action: 'upsert', entry }));
    }
    for (const userId of this.ownedPresence) {
      const presence = this.presence.get(userId);
      if (presence) await this.client.set(`${this.prefix}:presence:${userId}`, JSON.stringify({ userId, roomId: presence.roomId, nodeId: this.nodeId, updatedAt: Date.now() }), { EX: this.presenceTtl });
    }
    const stale = await this.client.sMembers(`${this.prefix}:rooms`);
    for (const roomId of stale) {
      const raw = await this.client.get(`${this.prefix}:room:${roomId}`);
      if (!raw) await this.client.sRem(`${this.prefix}:rooms`, roomId);
    }
  }
  override registerRoom(entry: Omit<RoomDirectoryEntry, 'nodeId' | 'updatedAt'>): void {
    super.registerRoom(entry); const room = this.rooms.get(entry.roomId)!;
    if (this.connected) void this.client.set(`${this.prefix}:room:${room.roomId}`, JSON.stringify(room), { EX: this.roomTtl })
      .then(() => this.client.sAdd(`${this.prefix}:rooms`, room.roomId))
      .then(() => this.client.publish(`${this.prefix}:room:events`, JSON.stringify({ action: 'upsert', entry: room })))
      .catch((e) => logEvent('redis_room_write_failed', { roomId: room.roomId, message: String(e) }));
  }
  override removeRoom(roomId: string): void {
    super.removeRoom(roomId);
    if (this.connected) void Promise.all([this.client.del(`${this.prefix}:room:${roomId}`), this.client.sRem(`${this.prefix}:rooms`, roomId), this.client.publish(`${this.prefix}:room:events`, JSON.stringify({ action: 'remove', roomId }))]).catch((e) => logEvent('redis_room_remove_failed', { roomId, message: String(e) }));
  }
  override setPresence(userId: string, online: boolean, roomId: string | null = null): void {
    super.setPresence(userId, online, roomId);
    if (online) this.ownedPresence.add(userId); else this.ownedPresence.delete(userId);
    if (!this.connected) return;
    const key = `${this.prefix}:presence:${userId}`;
    const work = online ? this.client.set(key, JSON.stringify({ userId, roomId, nodeId: this.nodeId, updatedAt: Date.now() }), { EX: this.presenceTtl }) : this.client.del(key);
    void work.then(() => this.client.publish(`${this.prefix}:presence:events`, JSON.stringify({ userId, online, roomId, nodeId: this.nodeId }))).catch((e) => logEvent('redis_presence_write_failed', { userId, message: String(e) }));
  }
  override isUserOnline(userId: string): boolean {
    if (this.presence.has(userId)) return true;
    if (this.connected) void this.client.exists(`${this.prefix}:presence:${userId}`).then((n) => { if (n) this.presence.set(userId, { roomId: null, updatedAt: Date.now() }); }).catch(() => undefined);
    return false;
  }
  override publishEvent(channel: string, payload: Record<string, unknown>): void {
    super.publishEvent(channel, payload);
    if (this.connected) void this.client.publish(`${this.prefix}:events:${channel}`, JSON.stringify({ nodeId: this.nodeId, at: Date.now(), ...payload })).catch(() => undefined);
  }
  override listRooms(): RoomDirectoryEntry[] {
    if (this.connected) void this.client.sMembers(`${this.prefix}:rooms`).then(async (ids) => {
      const values = await Promise.all(ids.map((id) => this.client.get(`${this.prefix}:room:${id}`)));
      for (const raw of values) if (raw) { try { const entry = JSON.parse(raw) as RoomDirectoryEntry; this.rooms.set(entry.roomId, entry); } catch { /* ignore */ } }
    }).catch(() => undefined);
    return [...this.rooms.values()].filter((r) => Date.now() - r.updatedAt < this.roomTtl * 1000);
  }
  override getStatus() { return { mode: this.mode, configuredUrlPresent: true, connected: this.connected, notes: this.connected ? 'Redis directory, expiring room leases and cross-node presence cache connected. Room simulation and WebSocket sessions remain node-local; use the documented room-owner routing layer before multi-node public launch.' : 'Redis configured but not connected. Readiness must remain false until Redis is available.' }; }
  override async shutdown(): Promise<void> {
    if (this.heartbeat) clearInterval(this.heartbeat);
    this.connected = false;
    await Promise.allSettled([this.subscriber.isOpen ? this.subscriber.quit() : Promise.resolve(), this.client.isOpen ? this.client.quit() : Promise.resolve()]);
    this.ownedPresence.clear();
    await super.shutdown();
  }
}
export function createRoomCoordinatorFromEnv(): IRoomCoordinator {
  const redisUrl = process.env.REDIS_URL?.trim(); const nodeId = process.env.GAME_NODE_ID?.trim() || `node_${process.pid}`;
  return redisUrl ? new RedisRoomCoordinator(redisUrl, nodeId) : new LocalRoomCoordinator(nodeId);
}
