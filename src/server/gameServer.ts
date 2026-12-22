import crypto from 'crypto';
import { isNameAllowed } from '../shared/nameFilter';
import type http from 'http';
import type express from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';
import { COSMETIC_CATALOG, levelProgress } from '../shared/cosmetics';
import { CourseManifestSchema, validateCourseManifest } from '../shared/courseManifest';
import { FIRST_LIGHT_V1, PLAZA_HUB_V1, RULES_VERSION } from '../shared/courses/firstLight';
import { SOLARIS_LOOP_V1 } from '../shared/courses/circuitTracks';
import { JADE_SANCTUARY_V1 } from '../shared/courses/theUnknown';
import { ClientMessageSchema, type ServerMessage } from '../shared/protocol';
import type { GameMode, PartySummary } from '../shared/types';
import { GenesisIdentityAdapter } from './auth/genesisAuthAdapter';
import { DistrictStore } from './persistence/districtStore';
import { GameRoom } from './rooms/gameRoom';
import { createRoomCoordinatorFromEnv, type IRoomCoordinator } from './scaling/redisCoordinator';
import { logEvent } from './telemetry/logger';

const MAX_WS_PAYLOAD_BYTES = 4096;
const MAX_MESSAGES_PER_SEC = 55;
const PLAZA_CAPACITY = 12;
const RIFT_RUN_CAPACITY = 8;
const CIRCUIT_CAPACITY = 8;
const UNKNOWN_COOP_CAPACITY = 4;
const MIN_RIFT_PLAYERS = 2;

interface ClientSession {
  socket: WebSocket;
  userId: string | null;
  displayName: string | null;
  currentRoomId: string | null;
  msgWindowStart: number;
  msgCount: number;
  queuedAt: number | null;
  partyId: string | null;
}

interface PartyState {
  partyId: string;
  leaderId: string;
  memberIds: string[];
  roomCode: string | null;
  updatedAt: string;
}

export class DistrictGameServer {
  readonly store: DistrictStore;
  readonly auth: GenesisIdentityAdapter;
  readonly coordinator: IRoomCoordinator;
  readonly region: string;

  private wss: WebSocketServer | null = null;
  private rooms = new Map<string, GameRoom>();
  private roomCodeToId = new Map<string, string>();
  private sessions = new Map<WebSocket, ClientSession>();
  private userToSocket = new Map<string, WebSocket>();
  private queue: Array<{
    userId: string;
    mode: 'rift_run_public' | 'circuit_race' | 'unknown_coop';
    mapId?: string;
    joinedAt: number;
    partyId: string | null;
  }> = [];
  private parties = new Map<string, PartyState>();
  private matchmakerTimer: NodeJS.Timeout | null = null;

  constructor(options: { dataDir?: string } = {}) {
    this.store = new DistrictStore(options.dataDir);
    this.auth = new GenesisIdentityAdapter();
    this.coordinator = createRoomCoordinatorFromEnv();
    this.region = process.env.GAME_REGION?.trim() || 'eu-west';
  }

  private send(socket: WebSocket | null, msg: ServerMessage): void {
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    try {
      socket.send(JSON.stringify(msg));
    } catch {
      // socket closed mid-send
    }
  }

  private generateRoomCode(): string {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += alphabet[crypto.randomInt(alphabet.length)];
    }
    if (this.roomCodeToId.has(code)) return this.generateRoomCode();
    return code;
  }

  private getOrCreatePlazaRoom(): GameRoom {
    for (const room of this.rooms.values()) {
      if (room.mode === 'plaza' && room.canJoin()) {
        return room;
      }
    }
    return this.createRoom({
      mode: 'plaza',
      manifest: PLAZA_HUB_V1,
      capacity: PLAZA_CAPACITY,
    });
  }

  private createRoom(options: {
    mode: GameMode;
    manifest: typeof FIRST_LIGHT_V1;
    capacity: number;
    roomCode?: string;
  }): GameRoom {
    const roomId = `rm_${crypto.randomBytes(6).toString('hex')}`;
    const room = new GameRoom({
      roomId,
      roomCode: options.roomCode,
      mode: options.mode,
      manifest: options.manifest,
      capacity: options.capacity,
      store: this.store,
      callbacks: {
        onDisposed: (id) => {
          const r = this.rooms.get(id);
          if (r?.roomCode) this.roomCodeToId.delete(r.roomCode);
          this.rooms.delete(id);
          this.coordinator.removeRoom(id);
        },
        onSend: (sock, msg) => this.send(sock, msg),
      },
    });
    this.rooms.set(roomId, room);
    if (options.roomCode) {
      this.roomCodeToId.set(options.roomCode.toUpperCase(), roomId);
    }
    this.coordinator.registerRoom({
      roomId,
      roomCode: options.roomCode,
      mode: options.mode,
      mapId: options.manifest.mapId,
      region: this.region,
      players: 0,
      capacity: options.capacity,
      phase: room.phase,
    });
    return room;
  }

  async initializeInfrastructure(): Promise<void> {
    await this.store.hydrate();
    if (this.coordinator.start) await this.coordinator.start();
  }

  attach(httpServer: http.Server): void {
    this.wss = new WebSocketServer({
      server: httpServer,
      path: '/ws',
      maxPayload: MAX_WS_PAYLOAD_BYTES,
    });

    this.wss.on('connection', (socket, req) => {
      // Optional strict origin check when GAME_ALLOWED_ORIGINS is explicitly configured in prod
      const origin = req.headers.origin;
      const allowedRaw = process.env.GAME_ALLOWED_ORIGINS?.trim();
      if (process.env.NODE_ENV === 'production') {
        const allowList = (allowedRaw ?? '').split(',').map((s) => s.trim()).filter(Boolean);
        if (!origin || allowList.length === 0 || !allowList.includes(origin)) {
          socket.close(1008, 'Origin not allowed');
          return;
        }
      }

      const session: ClientSession = {
        socket,
        userId: null,
        displayName: null,
        currentRoomId: null,
        msgWindowStart: Date.now(),
        msgCount: 0,
        queuedAt: null,
        partyId: null,
      };
      this.sessions.set(socket, session);

      socket.on('message', (data) => {
        this.handleRawMessage(session, data);
      });

      socket.on('close', () => {
        this.handleDisconnect(session);
      });

      socket.on('error', () => {
        this.handleDisconnect(session);
      });
    });

    // Periodic matchmaker tick (pairs waiting real players without fabricating bots)
    this.matchmakerTimer = setInterval(() => {
      this.runMatchmakerTick();
    }, 1000);

    logEvent('server_started', { region: this.region, authMode: this.auth.getAuthModeLabel() });
  }

  private async handleRawMessage(session: ClientSession, data: WebSocket.RawData): Promise<void> {
    // Rate limiting
    const now = Date.now();
    if (now - session.msgWindowStart >= 1000) {
      session.msgWindowStart = now;
      session.msgCount = 0;
    }
    session.msgCount += 1;
    if (session.msgCount > MAX_MESSAGES_PER_SEC) {
      logEvent('rate_limited', { userId: session.userId });
      this.send(session.socket, {
        type: 'system.error',
        code: 'RATE_LIMITED',
        message: 'Too many messages sent. Slow down.',
      });
      return;
    }

    const text = typeof data === 'string' ? data : data.toString('utf8');
    if (text.length > MAX_WS_PAYLOAD_BYTES) {
      this.send(session.socket, {
        type: 'system.error',
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Message exceeds maximum allowed size.',
      });
      return;
    }

    let rawJson: unknown;
    try {
      rawJson = JSON.parse(text);
    } catch {
      this.send(session.socket, {
        type: 'system.error',
        code: 'INVALID_JSON',
        message: 'Malformed JSON message.',
      });
      return;
    }

    const parsed = ClientMessageSchema.safeParse(rawJson);
    if (!parsed.success) {
      logEvent('invalid_input', { userId: session.userId });
      this.send(session.socket, {
        type: 'system.error',
        code: 'INVALID_MESSAGE',
        message: 'Invalid message payload schema.',
      });
      return;
    }

    const msg = parsed.data;

    if (msg.type === 'ping') {
      this.send(session.socket, {
        type: 'pong',
        clientTime: msg.clientTime,
        serverTime: Date.now(),
      });
      return;
    }

    if (msg.type === 'auth.hello') {
      const identity = await this.auth.verifyToken(msg.token);
      if (!identity) {
        this.send(session.socket, {
          type: 'system.error',
          code: 'AUTH_FAILED',
          message: 'Session token could not be verified.',
        });
        return;
      }

      const profile = this.store.ensureProfileForExternalUser(
        identity.userId,
        identity.username,
        identity.authMode
      );

      // Disconnect stale socket for same user if present
      const prevSocket = this.userToSocket.get(profile.userId);
      if (prevSocket && prevSocket !== session.socket) {
        prevSocket.close(4001, 'Replaced by new session');
      }

      session.userId = profile.userId;
      session.displayName = profile.displayName;
      this.userToSocket.set(profile.userId, session.socket);
      this.coordinator.setPresence(profile.userId, true, null);

      const sessionToken = this.auth.issueDevToken(profile.userId, profile.username);
      const pendingInvites = this.store.getPendingInvites(profile.userId);
      const party = this.findPartySummaryForUser(profile.userId);

      logEvent('player_connected', { userId: profile.userId, authMode: identity.authMode });
      this.send(session.socket, {
        type: 'auth.ok',
        userId: profile.userId,
        displayName: profile.displayName,
        region: this.region,
        sessionToken: identity.authMode === 'supabase_jwt' ? msg.token : sessionToken,
        pendingInvites,
        party,
      });
      return;
    }

    // All remaining events require authenticated session
    if (!session.userId) {
      this.send(session.socket, {
        type: 'system.error',
        code: 'AUTH_REQUIRED',
        message: 'Authenticate before sending game events.',
      });
      return;
    }

    const userId = session.userId;
    const profile = this.store.getProfile(userId);
    if (!profile) {
      this.send(session.socket, {
        type: 'system.error',
        code: 'PROFILE_MISSING',
        message: 'Player profile not found.',
      });
      return;
    }

    switch (msg.type) {
      case 'room.join': {
        this.removeFromQueue(userId);
        this.leaveCurrentRoom(session, true);

        let room: GameRoom;
        if (msg.mode === 'plaza') {
          room = this.getOrCreatePlazaRoom();
        } else if (msg.mode === 'rift_run_private') {
          if (msg.roomCode) {
            const targetId = this.roomCodeToId.get(msg.roomCode.toUpperCase());
            const existing = targetId ? this.rooms.get(targetId) : undefined;
            if (!existing || !existing.canJoin()) {
              this.send(session.socket, {
                type: 'system.error',
                code: 'ROOM_NOT_AVAILABLE',
                message: 'Private room code not found or already in progress.',
              });
              return;
            }
            room = existing;
          } else {
            const code = this.generateRoomCode();
            const manifest =
              (msg.mapId ? this.store.getCourseManifest(msg.mapId, msg.mapVersion) : null) ??
              FIRST_LIGHT_V1;
            room = this.createRoom({
              mode: 'rift_run_private',
              manifest,
              capacity: RIFT_RUN_CAPACITY,
              roomCode: code,
            });
          }
        } else if (msg.mode === 'daily_rift') {
          const { manifest } = this.store.ensureTodayDailyChallenge();
          room = this.createRoom({ mode: 'daily_rift', manifest, capacity: 1 });
        } else if (msg.mode === 'practice') {
          const manifest =
            (msg.mapId ? this.store.getCourseManifest(msg.mapId, msg.mapVersion) : null) ?? FIRST_LIGHT_V1;
          room = this.createRoom({ mode: 'practice', manifest, capacity: 1 });
        } else if (msg.mode === 'ghost_challenge') {
          const manifest =
            (msg.mapId ? this.store.getCourseManifest(msg.mapId, msg.mapVersion) : null) ?? FIRST_LIGHT_V1;
          room = this.createRoom({ mode: 'ghost_challenge', manifest, capacity: 1 });
        } else if (msg.mode === 'creator_test') {
          const draft = msg.mapId
            ? this.store.listUserDrafts(userId).find((d) => d.mapId === msg.mapId)
            : null;
          const manifest =
            draft ??
            (msg.mapId ? this.store.getCourseManifest(msg.mapId, msg.mapVersion) : null) ??
            FIRST_LIGHT_V1;
          room = this.createRoom({ mode: 'creator_test', manifest, capacity: 1 });
        } else if (msg.mode === 'circuit_trial') {
          const manifest =
            (msg.mapId ? this.store.getCourseManifest(msg.mapId, msg.mapVersion) : null) ?? SOLARIS_LOOP_V1;
          room = this.createRoom({ mode: 'circuit_trial', manifest, capacity: 1 });
        } else if (msg.mode === 'circuit_race') {
          const existingCircuit = Array.from(this.rooms.values()).find(
            (r) => r.mode === 'circuit_race' && r.canJoin() && (!msg.mapId || r.manifest.mapId === msg.mapId)
          );
          if (existingCircuit) {
            room = existingCircuit;
          } else {
            const manifest =
              (msg.mapId ? this.store.getCourseManifest(msg.mapId, msg.mapVersion) : null) ?? SOLARIS_LOOP_V1;
            room = this.createRoom({ mode: 'circuit_race', manifest, capacity: CIRCUIT_CAPACITY });
          }
        } else if (msg.mode === 'unknown_coop') {
          const existingCoop = Array.from(this.rooms.values()).find(
            (r) => r.mode === 'unknown_coop' && r.canJoin() && (!msg.mapId || r.manifest.mapId === msg.mapId)
          );
          if (existingCoop) {
            room = existingCoop;
          } else {
            const manifest =
              (msg.mapId ? this.store.getCourseManifest(msg.mapId, msg.mapVersion) : null) ?? JADE_SANCTUARY_V1;
            room = this.createRoom({ mode: 'unknown_coop', manifest, capacity: UNKNOWN_COOP_CAPACITY });
          }
        } else {
          // Public Rift Run join via matchmaker queue
          this.enqueueUser(session, 'rift_run_public', msg.mapId);
          return;
        }

        this.placeSessionInRoom(session, room, profile.displayName, profile.cosmetics);
        break;
      }

      case 'room.leave': {
        this.leaveCurrentRoom(session, true);
        break;
      }

      case 'player.input': {
        if (!session.currentRoomId) return;
        const room = this.rooms.get(session.currentRoomId);
        if (room) room.queueInput(userId, msg.frame);
        break;
      }

      case 'player.ready': {
        if (!session.currentRoomId) return;
        const room = this.rooms.get(session.currentRoomId);
        if (room) room.setReady(userId, msg.ready);
        break;
      }

      case 'player.emote': {
        if (!session.currentRoomId) return;
        const room = this.rooms.get(session.currentRoomId);
        if (room) room.setEmote(userId, msg.emote);
        break;
      }

      case 'player.quick_message': {
        if (!session.currentRoomId) return;
        const room = this.rooms.get(session.currentRoomId);
        if (room) room.setQuickMessage(userId, msg.messageId);
        break;
      }

      case 'player.reconnect': {
        const claims = this.auth.verifyRoomSessionToken(msg.sessionToken);
        if (!claims || claims.userId !== userId || claims.roomId !== msg.roomId) {
          logEvent('reconnect_rejected', { userId, roomId: msg.roomId, reason: 'invalid_token' });
          this.send(session.socket, {
            type: 'player.reconnect',
            accepted: false,
            reason: 'Session token expired or invalid.',
          });
          return;
        }
        const room = this.rooms.get(msg.roomId);
        if (!room || !room.hasMember(userId)) {
          logEvent('reconnect_rejected', { userId, roomId: msg.roomId, reason: 'room_expired' });
          this.send(session.socket, {
            type: 'player.reconnect',
            accepted: false,
            reason: 'Room is no longer active.',
          });
          return;
        }
        this.placeSessionInRoom(session, room, profile.displayName, profile.cosmetics);
        this.send(session.socket, {
          type: 'player.reconnect',
          accepted: true,
          roomId: room.roomId,
        });
        break;
      }

      case 'match.queue': {
        this.enqueueUser(session, msg.mode, msg.mapId);
        break;
      }

      case 'match.cancel': {
        this.removeFromQueue(userId);
        this.send(session.socket, {
          type: 'queue.status',
          queued: false,
          mode: 'rift_run_public',
          waitingCount: this.queue.length,
          minPlayers: MIN_RIFT_PLAYERS,
          elapsedMs: 0,
          region: this.region,
        });
        break;
      }

      case 'room.start_private': {
        if (!session.currentRoomId) return;
        const room = this.rooms.get(session.currentRoomId);
        if (!room) return;
        const res = room.startPrivateMatch(userId);
        if (!res.ok) {
          this.send(session.socket, {
            type: 'system.error',
            code: 'START_DENIED',
            message: res.error ?? 'Could not start match.',
          });
        }
        break;
      }

      case 'room.rematch': {
        if (!session.currentRoomId) return;
        const room = this.rooms.get(session.currentRoomId);
        if (!room) return;
        const res = room.requestRematch(userId);
        if (!res.ok) {
          this.send(session.socket, {
            type: 'system.error',
            code: 'REMATCH_DENIED',
            message: res.error ?? 'Could not start rematch.',
          });
        }
        break;
      }

      case 'party.create': {
        const party = this.getOrCreateParty(userId);
        this.broadcastParty(party);
        break;
      }

      case 'party.leave': {
        this.leaveParty(userId);
        break;
      }

      case 'party.invite': {
        try {
          let roomCode = msg.roomCode;
          if (!roomCode) {
            const currentRoom = session.currentRoomId ? this.rooms.get(session.currentRoomId) : null;
            if (currentRoom?.roomCode) {
              roomCode = currentRoom.roomCode;
            } else {
              // Automatically create a private room code for the invite
              const code = this.generateRoomCode();
              const priv = this.createRoom({
                mode: 'rift_run_private',
                manifest: FIRST_LIGHT_V1,
                capacity: RIFT_RUN_CAPACITY,
                roomCode: code,
              });
              this.placeSessionInRoom(session, priv, profile.displayName, profile.cosmetics);
              roomCode = code;
            }
          }
          const invite = this.store.createInvite(userId, msg.recipientId, roomCode, 'rift_run_private');
          const recipientSock = this.userToSocket.get(msg.recipientId);
          this.send(recipientSock ?? null, { type: 'invite.received', invite });
          this.send(session.socket, { type: 'invite.updated', invite });
        } catch (err) {
          this.send(session.socket, {
            type: 'system.error',
            code: 'INVITE_FAILED',
            message: err instanceof Error ? err.message : 'Unable to send invite.',
          });
        }
        break;
      }

      case 'party.accept': {
        try {
          const invite = this.store.updateInviteStatus(msg.inviteId, userId, 'accepted');
          this.send(session.socket, { type: 'invite.updated', invite });
          const targetId = this.roomCodeToId.get(invite.roomCode.toUpperCase());
          const room = targetId ? this.rooms.get(targetId) : undefined;
          if (room && room.canJoin()) {
            this.leaveCurrentRoom(session, true);
            this.placeSessionInRoom(session, room, profile.displayName, profile.cosmetics);
          } else {
            this.send(session.socket, {
              type: 'system.error',
              code: 'ROOM_EXPIRED',
              message: 'Invited room is no longer available.',
            });
          }
        } catch (err) {
          this.send(session.socket, {
            type: 'system.error',
            code: 'INVITE_ACCEPT_FAILED',
            message: err instanceof Error ? err.message : 'Could not accept invite.',
          });
        }
        break;
      }

      case 'party.decline': {
        try {
          const invite = this.store.updateInviteStatus(msg.inviteId, userId, 'declined');
          this.send(session.socket, { type: 'invite.updated', invite });
        } catch (err) {
          this.send(session.socket, {
            type: 'system.error',
            code: 'INVITE_DECLINE_FAILED',
            message: err instanceof Error ? err.message : 'Could not decline invite.',
          });
        }
        break;
      }
    }
  }

  private placeSessionInRoom(
    session: ClientSession,
    room: GameRoom,
    displayName: string,
    cosmetics: ReturnType<DistrictStore['getProfile']> extends infer P
      ? P extends { cosmetics: infer C }
        ? C
        : never
      : never
  ): void {
    const userId = session.userId!;
    session.currentRoomId = room.roomId;
    room.addOrReconnectMember(userId, displayName, cosmetics, session.socket);
    this.coordinator.setPresence(userId, true, room.roomId);
    this.coordinator.registerRoom({ roomId: room.roomId, roomCode: room.roomCode, mode: room.mode, mapId: room.manifest.mapId, region: this.region, players: room.getPlayerCount(), capacity: room.capacity, phase: room.phase });
    const roomSessionToken = this.auth.issueRoomSessionToken(userId, room.roomId);
    this.send(session.socket, {
      type: 'room.joined',
      roomId: room.roomId,
      roomCode: room.roomCode,
      mode: room.mode,
      manifest: room.manifest,
      sessionToken: roomSessionToken,
      isHost: room.hostId === userId,
      readyStates: {},
      serverTick: room.serverTick,
    });
    room.broadcastSnapshot();
  }

  private leaveCurrentRoom(session: ClientSession, explicit: boolean): void {
    if (!session.currentRoomId || !session.userId) return;
    const room = this.rooms.get(session.currentRoomId);
    if (room) {
      if (explicit) {
        room.leaveMemberExplicitly(session.userId);
      } else {
        room.disconnectMember(session.userId);
      }
      this.coordinator.registerRoom({ roomId: room.roomId, roomCode: room.roomCode, mode: room.mode, mapId: room.manifest.mapId, region: this.region, players: room.getPlayerCount(), capacity: room.capacity, phase: room.phase });
    }
    if (explicit) this.coordinator.setPresence(session.userId, true, null);
    session.currentRoomId = null;
  }

  private handleDisconnect(session: ClientSession): void {
    if (session.userId) {
      this.removeFromQueue(session.userId);
      if (this.userToSocket.get(session.userId) === session.socket) {
        this.userToSocket.delete(session.userId);
        this.coordinator.setPresence(session.userId, false);
      }
    }
    this.leaveCurrentRoom(session, false);
    this.sessions.delete(session.socket);
  }

  // ---- Matchmaker ----

  private enqueueUser(
    session: ClientSession,
    mode: 'rift_run_public' | 'circuit_race' | 'unknown_coop' = 'rift_run_public',
    mapId?: string
  ): void {
    const userId = session.userId!;
    if (this.queue.some((q) => q.userId === userId)) return;
    this.queue.push({ userId, mode, mapId, joinedAt: Date.now(), partyId: session.partyId });
    session.queuedAt = Date.now();
    logEvent('queue_joined', { userId, mode, mapId, queueSize: this.queue.length });
    this.sendQueueUpdates();
    this.runMatchmakerTick();
  }

  private removeFromQueue(userId: string): void {
    const idx = this.queue.findIndex((q) => q.userId === userId);
    if (idx !== -1) {
      this.queue.splice(idx, 1);
      logEvent('queue_cancelled', { userId, queueSize: this.queue.length });
    }
  }

  private runMatchmakerTick(): void {
    this.sendQueueUpdates();
    const modes: Array<'rift_run_public' | 'circuit_race' | 'unknown_coop'> = [
      'rift_run_public',
      'circuit_race',
      'unknown_coop',
    ];
    for (const mode of modes) {
      const matching = this.queue.filter((q) => q.mode === mode);
      const minNeeded = mode === 'unknown_coop' ? 1 : MIN_RIFT_PLAYERS;
      if (matching.length < minNeeded) continue;

      const cap = mode === 'unknown_coop' ? UNKNOWN_COOP_CAPACITY : mode === 'circuit_race' ? CIRCUIT_CAPACITY : RIFT_RUN_CAPACITY;
      const batch = matching.slice(0, cap);
      const batchIds = new Set(batch.map((b) => b.userId));
      this.queue = this.queue.filter((q) => !batchIds.has(q.userId));

      const preferredMapId = batch.find((b) => b.mapId)?.mapId;
      const fallback =
        mode === 'circuit_race'
          ? SOLARIS_LOOP_V1
          : mode === 'unknown_coop'
          ? JADE_SANCTUARY_V1
          : FIRST_LIGHT_V1;
      const manifest =
        (preferredMapId ? this.store.getCourseManifest(preferredMapId) : null) ?? fallback;

      const room = this.createRoom({ mode, manifest, capacity: cap });
      for (const entry of batch) {
        const sock = this.userToSocket.get(entry.userId);
        const session = sock ? this.sessions.get(sock) : undefined;
        const profile = this.store.getProfile(entry.userId);
        if (!session || !profile) continue;
        this.leaveCurrentRoom(session, true);
        session.queuedAt = null;
        this.placeSessionInRoom(session, room, profile.displayName, profile.cosmetics);
      }
    }
  }

  private sendQueueUpdates(): void {
    const now = Date.now();
    for (const entry of this.queue) {
      const sock = this.userToSocket.get(entry.userId);
      if (sock) {
        const waitingSameMode = this.queue.filter((q) => q.mode === entry.mode).length;
        this.send(sock, {
          type: 'queue.status',
          queued: true,
          mode: entry.mode,
          waitingCount: waitingSameMode,
          minPlayers: entry.mode === 'unknown_coop' ? 1 : MIN_RIFT_PLAYERS,
          elapsedMs: Math.max(0, now - entry.joinedAt),
          region: this.region,
        });
      }
    }
  }

  // ---- Parties ----

  private getOrCreateParty(leaderId: string): PartyState {
    for (const p of this.parties.values()) {
      if (p.memberIds.includes(leaderId)) return p;
    }
    const party: PartyState = {
      partyId: `pty_${crypto.randomBytes(4).toString('hex')}`,
      leaderId,
      memberIds: [leaderId],
      roomCode: null,
      updatedAt: new Date().toISOString(),
    };
    this.parties.set(party.partyId, party);
    return party;
  }

  private leaveParty(userId: string): void {
    for (const [id, p] of this.parties.entries()) {
      if (!p.memberIds.includes(userId)) continue;
      p.memberIds = p.memberIds.filter((m) => m !== userId);
      p.updatedAt = new Date().toISOString();
      const sock = this.userToSocket.get(userId);
      this.send(sock ?? null, { type: 'party.updated', party: null });
      if (p.memberIds.length === 0) {
        this.parties.delete(id);
      } else {
        if (p.leaderId === userId) p.leaderId = p.memberIds[0];
        this.broadcastParty(p);
      }
    }
  }

  private findPartySummaryForUser(userId: string): PartySummary | null {
    for (const p of this.parties.values()) {
      if (p.memberIds.includes(userId)) {
        return this.toPartySummary(p);
      }
    }
    return null;
  }

  private toPartySummary(p: PartyState): PartySummary {
    return {
      partyId: p.partyId,
      leaderId: p.leaderId,
      roomCode: p.roomCode,
      updatedAt: p.updatedAt,
      members: p.memberIds.map((uid) => {
        const prof = this.store.getProfile(uid);
        return {
          userId: uid,
          displayName: prof?.displayName ?? 'Runner',
          accentColor: prof?.cosmetics.accentColor ?? '#F59E0B',
          ready: true,
        };
      }),
    };
  }

  private broadcastParty(p: PartyState): void {
    const summary = this.toPartySummary(p);
    for (const uid of p.memberIds) {
      const sock = this.userToSocket.get(uid);
      this.send(sock ?? null, { type: 'party.updated', party: summary });
    }
  }

  // ---- HTTP REST API Registration ----

  registerRoutes(app: express.Express): void {
    // Health probes (Render / k8s compatible)
    app.get('/health/live', (_req, res) => {
      res.json({ status: 'ok', uptimeSec: Math.round(process.uptime()) });
    });
    app.get('/health/ready', (_req, res) => {
      const coordinator = this.coordinator.getStatus();
      const cloud = this.store.cloud;
      const persistence = { cloud: Boolean(cloud), fenced: cloud?.fenced ?? false, lastError: cloud?.lastError ?? null };
      const ready = coordinator.connected && !persistence.fenced && !persistence.lastError;
      res.status(ready ? 200 : 503).json({
        persistence,
        status: ready ? 'ready' : 'degraded',
        region: this.region,
        activeRooms: this.rooms.size,
        connectedPlayers: this.userToSocket.size,
        queueSize: this.queue.length,
        coordinator,
      });
    });

    // Public non-secret runtime config
    app.get('/api/config', (_req, res) => {
      res.json({
        authMode: this.auth.getAuthModeLabel(),
        region: this.region,
        rulesVersion: RULES_VERSION,
        plazaCapacity: PLAZA_CAPACITY,
        riftRunCapacity: RIFT_RUN_CAPACITY,
        circuitCapacity: CIRCUIT_CAPACITY,
        unknownCoopCapacity: UNKNOWN_COOP_CAPACITY,
        cosmeticCatalog: COSMETIC_CATALOG,
      });
    });

    // Honest infrastructure adapter status (no fake claims of undeployed cloud services)
    app.get('/api/infra/status', (_req, res) => {
      res.json({
        ...this.store.getInfraStatus(),
        coordinator: this.coordinator.getStatus(),
        authMode: this.auth.getAuthModeLabel(),
        region: this.region,
      });
    });

    // Helper: authenticate bearer token
    const requireAuth = async (
      req: express.Request,
      res: express.Response
    ): Promise<string | null> => {
      const header = req.headers.authorization;
      const token = header?.startsWith('Bearer ') ? header.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Authentication required.' });
        return null;
      }
      const identity = await this.auth.verifyToken(token);
      if (!identity) {
        res.status(401).json({ error: 'Invalid or expired session token.' });
        return null;
      }
      this.store.ensureProfileForExternalUser(identity.userId, identity.username, identity.authMode);
      return identity.userId;
    };

    // Standalone Dev Identity login (no password DB; clearly labeled standalone_dev)
    app.post('/api/auth/dev-session', (req, res) => {
      if (process.env.NODE_ENV === 'production') { res.status(404).json({ error: 'Not found.' }); return; }
      const schema = z.object({
        username: z.string().min(2).max(20),
        displayName: z.string().min(2).max(24).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Username must be 2–20 characters.' });
        return;
      }
      try {
        const profile = this.store.getOrCreateDevProfile(parsed.data.username, parsed.data.displayName);
        const token = this.auth.issueDevToken(profile.userId, profile.username);
        const stats = this.store.getStats(profile.userId);
        res.json({
          token,
          authMode: 'standalone_dev',
          profile,
          stats,
          levelInfo: levelProgress(profile.xp),
        });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Unable to create session.' });
      }
    });

    // Current player profile, stats, achievements, daily
    app.get('/api/me', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const profile = this.store.getProfile(userId)!;
      const stats = this.store.getStats(userId);
      const achievements = this.store.getAchievements(userId);
      const { challenge } = this.store.ensureTodayDailyChallenge();
      res.json({
        profile,
        stats,
        levelInfo: levelProgress(profile.xp),
        achievements,
        dailyChallenge: challenge,
      });
    });

    app.patch('/api/me/profile', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const schema = z.object({ displayName: z.string().min(2).max(24) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Display name must be 2–24 characters.' });
        return;
      }
      try {
        if (!isNameAllowed(parsed.data.displayName)) {
          res.status(400).json({ error: 'Choose a different display name.' });
          return;
        }
        const profile = this.store.updateDisplayName(userId, parsed.data.displayName);
        res.json({ profile });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Update failed.' });
      }
    });

    app.patch('/api/me/cosmetics', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const schema = z.object({
        accentColor: z.string().optional(),
        visorStyle: z.string().optional(),
        packStyle: z.string().optional(),
        trailStyle: z.string().optional(),
        nameplateStyle: z.string().optional(),
        vehiclePaint: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid cosmetics payload.' });
        return;
      }
      try {
        const profile = this.store.updateCosmetics(userId, parsed.data);
        res.json({ profile });
      } catch (err) {
        res.status(403).json({ error: err instanceof Error ? err.message : 'Cosmetic locked.' });
      }
    });

    app.post('/api/me/favorites', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const schema = z.object({ mapId: z.string().min(2).max(64) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid mapId required.' });
        return;
      }
      const profile = this.store.toggleFavoriteCourse(userId, parsed.data.mapId);
      res.json({ profile, favoriteMapIds: profile.favoriteMapIds ?? [] });
    });

    // Leaderboards (honest real persisted data only)
    app.get('/api/leaderboards', (req, res) => {
      const board = String(req.query.board ?? 'first_light');
      if (board === 'rating') {
        res.json({ board, entries: this.store.getRatingLeaderboard(30) });
        return;
      }
      if (board === 'daily_rift') {
        const { challenge } = this.store.ensureTodayDailyChallenge();
        res.json({
          board,
          mapId: challenge.mapId,
          mapVersion: challenge.mapVersion,
          entries: this.store.getCourseLeaderboard(challenge.mapId, challenge.mapVersion, 30),
        });
        return;
      }
      const mapId = String(req.query.mapId ?? FIRST_LIGHT_V1.mapId);
      const mapVersion = Math.max(1, Number(req.query.mapVersion ?? 1) || 1);
      res.json({
        board: 'course',
        mapId,
        mapVersion,
        entries: this.store.getCourseLeaderboard(mapId, mapVersion, 30),
      });
    });

    // Daily Challenge
    app.get('/api/daily', (_req, res) => {
      const { challenge, manifest } = this.store.ensureTodayDailyChallenge();
      const leaderboard = this.store.getCourseLeaderboard(challenge.mapId, challenge.mapVersion, 15);
      const ghosts = this.store.listGhosts(challenge.mapId, 10);
      res.json({ challenge, manifest, leaderboard, ghosts });
    });

    // Match history
    app.get('/api/matches/history', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      res.json({ matches: this.store.getMatchHistory(userId, 30) });
    });

    // Ghosts
    app.get('/api/ghosts', (req, res) => {
      const mapId = typeof req.query.mapId === 'string' ? req.query.mapId : undefined;
      res.json({ ghosts: this.store.listGhosts(mapId, 30) });
    });

    app.get('/api/ghosts/:runId', (req, res) => {
      const ghost = this.store.getGhostReplay(req.params.runId);
      if (!ghost) {
        res.status(404).json({ error: 'Ghost replay not found.' });
        return;
      }
      res.json({ ghost });
    });

    // Active rooms (honest live state)
    app.get('/api/rooms/active', (_req, res) => {
      const list = this.coordinator.listRooms().map((r) => ({
        roomId: r.roomId, roomCode: r.roomCode ?? null, mode: r.mode, mapId: r.mapId,
        phase: r.phase, players: r.players, capacity: r.capacity, region: r.region, nodeId: r.nodeId,
      }));
      res.json({
        connectedPlayers: this.userToSocket.size,
        queueSize: this.queue.length,
        rooms: list,
      });
    });

    // Friends & Safety
    app.get('/api/players/search', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const q = String(req.query.q ?? '');
      res.json({ players: this.store.searchPlayers(q, userId) });
    });

    app.get('/api/friends', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const friends = this.store.getFriends(userId).map((f) => ({
        ...f,
        online: this.coordinator.isUserOnline(f.friendId),
      }));
      res.json({ friends });
    });

    app.post('/api/friends/request', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const schema = z.object({ target: z.string().min(2).max(64) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid username or ID required.' });
        return;
      }
      try {
        const friend = this.store.sendFriendRequest(userId, parsed.data.target);
        res.json({ friend });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Request failed.' });
      }
    });

    app.post('/api/friends/respond', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const schema = z.object({ friendId: z.string().min(2).max(64), accept: z.boolean() });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid request payload.' });
        return;
      }
      try {
        this.store.respondFriendRequest(userId, parsed.data.friendId, parsed.data.accept);
        res.json({ ok: true, friends: this.store.getFriends(userId) });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to update friendship.' });
      }
    });

    app.post('/api/friends/block', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const schema = z.object({ targetUserId: z.string().min(2).max(64) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid user ID.' });
        return;
      }
      this.store.blockPlayer(userId, parsed.data.targetUserId);
      res.json({ ok: true, friends: this.store.getFriends(userId) });
    });

    app.get('/api/invites', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      res.json({ invites: this.store.getPendingInvites(userId) });
    });

    app.post('/api/reports', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const schema = z.object({
        targetUserId: z.string().max(64).nullable().optional(),
        mapId: z.string().max(64).nullable().optional(),
        matchId: z.string().max(64).nullable().optional(),
        reason: z.enum(['griefing', 'exploiting', 'inappropriate_name', 'harassment', 'course_exploit']),
        detailCode: z.string().max(64).optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid report payload.' });
        return;
      }
      const report = this.store.createReport(userId, {
        targetUserId: parsed.data.targetUserId ?? null,
        mapId: parsed.data.mapId ?? null,
        matchId: parsed.data.matchId ?? null,
        reason: parsed.data.reason,
        detailCode: parsed.data.detailCode ?? 'unspecified',
      });
      res.status(201).json({ report });
    });

    // Courses & Creator Discovery
    app.get('/api/courses', (_req, res) => {
      res.json({
        plaza: PLAZA_HUB_V1,
        published: this.store.listPublishedCourses(),
      });
    });

    app.get('/api/courses/discover', (req, res) => {
      const query = typeof req.query.q === 'string' ? req.query.q : undefined;
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const sortRaw = typeof req.query.sort === 'string' ? req.query.sort : 'featured';
      const sort: 'featured' | 'popular' | 'new' =
        sortRaw === 'popular' || sortRaw === 'new' ? sortRaw : 'featured';
      res.json({
        courses: this.store.discoverCourses({ query, category, sort }),
      });
    });

    app.get('/api/courses/drafts', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      res.json({ drafts: this.store.listUserDrafts(userId) });
    });

    app.get('/api/courses/:mapId/:version', (req, res) => {
      const version = Number(req.params.version);
      const manifest = this.store.getCourseManifest(req.params.mapId, Number.isFinite(version) ? version : undefined);
      if (!manifest) {
        res.status(404).json({ error: 'Course version not found.' });
        return;
      }
      res.json({ manifest });
    });

    app.post('/api/courses/validate', (req, res) => {
      const result = validateCourseManifest(req.body, { requireFinish: true, skipChecksum: true });
      res.json(result);
    });

    app.post('/api/courses/save-draft', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const parsed = CourseManifestSchema.safeParse({ ...req.body, checksum: '00000000' });
      if (!parsed.success) {
        res.status(400).json({
          error: 'Course manifest schema invalid.',
          details: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        });
        return;
      }
      const { checksum: _ignore, ...rest } = parsed.data;
      const out = this.store.saveCourseDraft(userId, rest);
      res.json(out);
    });

    app.post('/api/courses/publish', async (req, res) => {
      const userId = await requireAuth(req, res);
      if (!userId) return;
      const schema = z.object({ mapId: z.string().min(2).max(48) });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Valid mapId required.' });
        return;
      }
      try {
        const published = this.store.publishCourseDraft(userId, parsed.data.mapId);
        logEvent('course_published', { userId, mapId: published.mapId, version: published.version });
        res.status(201).json({ manifest: published });
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Publish failed.' });
      }
    });
  }

  async shutdown(): Promise<void> {
    if (this.matchmakerTimer) {
      clearInterval(this.matchmakerTimer);
      this.matchmakerTimer = null;
    }
    for (const room of this.rooms.values()) {
      room.dispose();
    }
    this.rooms.clear();
    await this.store.flush();
    await this.coordinator.shutdown();
    if (this.wss) {
      await new Promise<void>((resolve) => this.wss!.close(() => resolve()));
      this.wss = null;
    }
  }
}
