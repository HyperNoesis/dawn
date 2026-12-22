import crypto from 'crypto';
import type WebSocket from 'ws';
import type { CourseManifest } from '../../shared/courseManifest';
import {
  SIMULATION_CONFIG,
  computeSoftSeparation,
  createInitialMovementState,
  getFlowTier,
  stepMovement,
  SANCTUARY_OPEN,
  type MovementState,
  type NormalizedInput,
} from '../../shared/movementCore';
import {
  createInitialVehicleExtra,
  stepCircuitVehicle,
  type VehicleExtraState,
} from '../../shared/circuitPhysics';
import { dequantizeAxis, dequantizeYaw, type ServerMessage, type WireInputFrame } from '../../shared/protocol';
import { computePairwiseRatings, type RatingParticipant } from '../../shared/rating';
import type {
  EmoteId,
  GameMode,
  GhostReplay,
  GhostSample,
  MatchResultRecord,
  PlayerCosmetics,
  PlayerSnapshotState,
  PresetQuickMessageId,
  RaceSnapshot,
  RoomPhase,
  UnknownPuzzleState,
} from '../../shared/types';
import type { DistrictStore } from '../persistence/districtStore';
import { logEvent } from '../telemetry/logger';

export const RECONNECT_GRACE_MS = 20_000;
const COUNTDOWN_TICKS = 90; // 3.0 seconds at 30 Hz
const SNAPSHOT_INTERVAL_TICKS = 2; // 15 Hz snapshots
const GHOST_SAMPLE_INTERVAL_TICKS = 4; // 7.5 Hz ghost capture
const MAX_INPUT_BACKLOG = 3; // ~100 ms; older frames are merged so lag can't pile up
const INPUT_STALE_TICKS = 30; // stop moving a player whose client went silent (hidden tab)

function neutralInput(cameraYaw: number): NormalizedInput {
  return { seq: 0, moveX: 0, moveY: 0, cameraYaw, jumpPressed: false, dashPressed: false, slidePressed: false };
}

export interface RoomMember {
  userId: string;
  displayName: string;
  cosmetics: PlayerCosmetics;
  socket: WebSocket | null;
  connected: boolean;
  disconnectedAt: number | null;
  ready: boolean;
  state: MovementState;
  vehicle: VehicleExtraState;
  pendingInputs: NormalizedInput[];
  lastHeldInput: NormalizedInput;
  lastAcceptedSeq: number;
  lastInputTick: number;
  status: PlayerSnapshotState['status'];
  finishMs: number | null;
  placement: number | null;
  ghostSamples: GhostSample[];
  emote: EmoteId | null;
  emoteExpiresAtTick: number;
  quickMessage: PresetQuickMessageId | null;
  quickMessageExpiresAtTick: number;
  spawnIndex: number;
  peakFlowTier: number;
}

export interface RoomCallbacks {
  onDisposed: (roomId: string) => void;
  onSend: (socket: WebSocket | null, msg: ServerMessage) => void;
}

export class GameRoom {
  readonly roomId: string;
  matchId: string;
  readonly roomCode?: string;
  readonly mode: GameMode;
  readonly manifest: CourseManifest;
  readonly capacity: number;
  readonly isRanked: boolean;
  readonly isSoloMode: boolean;
  readonly isCircuitMode: boolean;
  readonly isCoopMode: boolean;

  private readonly store: DistrictStore;
  private readonly callbacks: RoomCallbacks;

  phase: RoomPhase = 'WAITING';
  hostId: string | null = null;
  serverTick = 0;
  startTick: number | null = null;
  results: MatchResultRecord[] = [];
  private resultsPersisted = false;
  private loopTimer: NodeJS.Timeout | null = null;
  private emptySinceMs: number | null = null;
  private members = new Map<string, RoomMember>();
  private disposed = false;
  private coopSwitchExpiresTick = new Map<string, number>();
  private collectedRelicIds = new Set<string>();
  private sanctuaryUnlocked = false;

  constructor(options: {
    roomId: string;
    roomCode?: string;
    mode: GameMode;
    manifest: CourseManifest;
    capacity: number;
    store: DistrictStore;
    callbacks: RoomCallbacks;
  }) {
    this.roomId = options.roomId;
    this.matchId = `mtc_${crypto.randomBytes(6).toString('hex')}`;
    this.roomCode = options.roomCode;
    this.mode = options.mode;
    this.manifest = options.manifest;
    this.capacity = options.capacity;
    this.store = options.store;
    this.callbacks = options.callbacks;
    this.isRanked = options.mode === 'rift_run_public';
    this.isCircuitMode = options.mode === 'circuit_race' || options.mode === 'circuit_trial';
    this.isCoopMode = options.mode === 'unknown_coop';
    this.isSoloMode =
      options.mode === 'practice' ||
      options.mode === 'daily_rift' ||
      options.mode === 'ghost_challenge' ||
      options.mode === 'creator_test' ||
      options.mode === 'circuit_trial';

    if (this.mode === 'plaza') {
      this.phase = 'ACTIVE';
      this.startTick = 0;
    }

    logEvent('room_created', {
      roomId: this.roomId,
      mode: this.mode,
      mapId: this.manifest.mapId,
      mapVersion: this.manifest.version,
      capacity: this.capacity,
    });
    this.startLoop();
  }

  private startLoop(): void {
    const intervalMs = Math.round(1000 / SIMULATION_CONFIG.tickRateHz);
    this.loopTimer = setInterval(() => {
      const start = Date.now();
      this.tick();
      const elapsed = Date.now() - start;
      if (elapsed > 18) {
        logEvent('tick_overrun', { roomId: this.roomId, elapsedMs: elapsed, players: this.members.size });
      }
    }, intervalMs);
  }

  getPlayerCount(): number {
    return this.members.size;
  }

  getConnectedCount(): number {
    let count = 0;
    for (const m of this.members.values()) {
      if (m.connected) count += 1;
    }
    return count;
  }

  hasMember(userId: string): boolean {
    return this.members.has(userId);
  }

  getMemberIds(): string[] {
    return Array.from(this.members.keys());
  }

  canJoin(): boolean {
    if (this.disposed) return false;
    if (this.mode === 'plaza') return this.members.size < this.capacity;
    return this.phase === 'WAITING' && this.members.size < this.capacity;
  }

  addOrReconnectMember(
    userId: string,
    displayName: string,
    cosmetics: PlayerCosmetics,
    socket: WebSocket
  ): { member: RoomMember; reconnected: boolean } {
    this.emptySinceMs = null;
    const existing = this.members.get(userId);
    if (existing) {
      existing.socket = socket;
      existing.connected = true;
      existing.disconnectedAt = null;
      existing.displayName = displayName;
      existing.cosmetics = cosmetics;
      // A refreshed client restarts its input sequence at 1
      existing.lastAcceptedSeq = 0;
      existing.pendingInputs = [];
      existing.lastHeldInput = neutralInput(existing.state.facing);
      if (!this.hostId) this.hostId = userId;
      if (existing.status === 'disconnected') {
        existing.status = existing.state.finished ? 'finished' : 'active';
      }
      logEvent('reconnect_succeeded', { roomId: this.roomId, userId });
      return { member: existing, reconnected: true };
    }

    const spawnIdx = this.members.size % Math.max(1, this.manifest.spawnPoints.length);
    const spawnPoint = this.manifest.spawnPoints[spawnIdx] ?? { x: 0, y: 1.5, z: 0 };
    const member: RoomMember = {
      userId,
      displayName,
      cosmetics,
      socket,
      connected: true,
      disconnectedAt: null,
      ready: this.isSoloMode || this.mode === 'plaza' || this.isCoopMode,
      state: createInitialMovementState(spawnPoint, this.manifest.spawnYaw),
      vehicle: createInitialVehicleExtra(this.manifest.spawnYaw),
      pendingInputs: [],
      lastHeldInput: {
        seq: 0,
        moveX: 0,
        moveY: 0,
        cameraYaw: this.manifest.spawnYaw,
        jumpPressed: false,
        dashPressed: false,
        slidePressed: false,
      },
      lastAcceptedSeq: 0,
      lastInputTick: this.serverTick,
      status: 'active',
      finishMs: null,
      placement: null,
      ghostSamples: [],
      emote: null,
      emoteExpiresAtTick: 0,
      quickMessage: null,
      quickMessageExpiresAtTick: 0,
      spawnIndex: spawnIdx,
      peakFlowTier: 0,
    };

    this.members.set(userId, member);
    if (!this.hostId) {
      this.hostId = userId;
    }

    // Solo & co-op modes start cleanly on join; public races wait for >=2 players
    if ((this.isSoloMode || this.isCoopMode) && this.phase === 'WAITING') {
      this.beginCountdown(45);
    } else if ((this.mode === 'rift_run_public' || this.mode === 'circuit_race') && this.phase === 'WAITING' && this.members.size >= 2) {
      this.beginCountdown(COUNTDOWN_TICKS);
    }

    return { member, reconnected: false };
  }

  disconnectMember(userId: string): void {
    const member = this.members.get(userId);
    if (!member) return;
    member.socket = null;
    member.connected = false;
    member.disconnectedAt = Date.now();

    if (this.mode === 'plaza' || this.phase === 'WAITING') {
      this.removeMemberImmediately(userId);
      return;
    }

    if (this.phase === 'ACTIVE' || this.phase === 'COUNTDOWN') {
      if (member.status === 'active') {
        member.status = 'disconnected';
      }
      logEvent('player_disconnected', { roomId: this.roomId, userId, graceMs: RECONNECT_GRACE_MS });
    } else {
      this.removeMemberImmediately(userId);
    }
  }

  leaveMemberExplicitly(userId: string): void {
    const member = this.members.get(userId);
    if (!member) return;
    if ((this.phase === 'ACTIVE' || this.phase === 'COUNTDOWN') && !this.isSoloMode && this.mode !== 'plaza') {
      if (!member.state.finished) {
        member.status = 'abandoned';
      }
      member.socket = null;
      member.connected = false;
      if (this.hostId === userId) {
        this.hostId = Array.from(this.members.values()).find((m) => m.connected)?.userId ?? null;
      }
      this.checkRaceCompletion();
    } else {
      this.removeMemberImmediately(userId);
    }
  }

  private removeMemberImmediately(userId: string): void {
    this.members.delete(userId);
    if (this.hostId === userId) {
      const firstConnected = Array.from(this.members.values()).find((m) => m.connected);
      this.hostId = firstConnected?.userId ?? null;
    }
    if (this.getConnectedCount() === 0 && !this.emptySinceMs) {
      this.emptySinceMs = Date.now();
    }
  }

  queueInput(userId: string, frame: WireInputFrame): boolean {
    const member = this.members.get(userId);
    if (!member || !member.connected) return false;
    // Enforce strict sequence monotonicity (anti-replay / anti-cheat)
    if (frame.seq <= member.lastAcceptedSeq) {
      return false;
    }
    member.lastAcceptedSeq = frame.seq;
    const normalized: NormalizedInput = {
      seq: frame.seq,
      moveX: dequantizeAxis(frame.moveX),
      moveY: dequantizeAxis(frame.moveY),
      cameraYaw: dequantizeYaw(frame.cameraYaw),
      jumpPressed: frame.jumpPressed,
      dashPressed: frame.dashPressed,
      slidePressed: Boolean(frame.slidePressed),
    };
    member.lastHeldInput = normalized;
    member.lastInputTick = this.serverTick;
    member.pendingInputs.push(normalized);
    while (member.pendingInputs.length > MAX_INPUT_BACKLOG) {
      const dropped = member.pendingInputs.shift()!;
      const next = member.pendingInputs[0];
      // Keep button presses from dropped frames so a jump or dash is never lost
      next.jumpPressed ||= dropped.jumpPressed;
      next.dashPressed ||= dropped.dashPressed;
      next.slidePressed ||= dropped.slidePressed;
    }
    return true;
  }

  setReady(userId: string, ready: boolean): void {
    const member = this.members.get(userId);
    if (!member || this.phase !== 'WAITING') return;
    member.ready = ready;
    this.broadcastSnapshot();
  }

  setEmote(userId: string, emote: EmoteId): void {
    const member = this.members.get(userId);
    if (!member) return;
    member.emote = emote;
    member.emoteExpiresAtTick = this.serverTick + 75;
    this.broadcast({ type: 'player.emote_event', playerId: userId, emote });
  }

  setQuickMessage(userId: string, messageId: PresetQuickMessageId): void {
    const member = this.members.get(userId);
    if (!member) return;
    member.quickMessage = messageId;
    member.quickMessageExpiresAtTick = this.serverTick + 105;
    this.broadcast({ type: 'player.quick_message_event', playerId: userId, messageId });
  }

  startPrivateMatch(requesterId: string): { ok: boolean; error?: string } {
    if (this.mode !== 'rift_run_private') {
      return { ok: false, error: 'Only private rooms can be manually started.' };
    }
    if (requesterId !== this.hostId) {
      return { ok: false, error: 'Only the room host can start the match.' };
    }
    if (this.phase !== 'WAITING') {
      return { ok: false, error: 'Match already started.' };
    }
    if (this.members.size < 1) {
      return { ok: false, error: 'Need at least 1 player.' };
    }
    this.beginCountdown(COUNTDOWN_TICKS);
    return { ok: true };
  }

  requestRematch(requesterId: string): { ok: boolean; error?: string } {
    if (this.mode === 'plaza') return { ok: false, error: 'Not a race room.' };
    if (this.phase !== 'FINISHED') return { ok: false, error: 'Match is not finished yet.' };
    if (!this.isSoloMode && requesterId !== this.hostId && this.members.size > 1) {
      return { ok: false, error: 'Only the host can restart the room.' };
    }

    // Reset race/coop state cleanly. A new match id is required, otherwise the
    // idempotent result store treats the rematch as a duplicate and drops it.
    this.matchId = `mtc_${crypto.randomBytes(6).toString('hex')}`;
    for (const m of Array.from(this.members.values())) {
      if (!m.connected) this.removeMemberImmediately(m.userId);
    }
    this.results = [];
    this.resultsPersisted = false;
    this.coopSwitchExpiresTick.clear();
    this.collectedRelicIds.clear();
    this.sanctuaryUnlocked = false;
    let idx = 0;
    for (const m of this.members.values()) {
      const sp = this.manifest.spawnPoints[idx % this.manifest.spawnPoints.length] ?? { x: 0, y: 1.5, z: 0 };
      m.spawnIndex = idx;
      m.state = createInitialMovementState(sp, this.manifest.spawnYaw);
      m.vehicle = createInitialVehicleExtra(this.manifest.spawnYaw);
      m.pendingInputs = [];
      m.lastHeldInput = neutralInput(this.manifest.spawnYaw);
      m.lastInputTick = this.serverTick;
      m.emote = null;
      m.quickMessage = null;
      m.status = m.connected ? 'active' : 'dnf';
      m.finishMs = null;
      m.placement = null;
      m.ghostSamples = [];
      m.peakFlowTier = 0;
      idx += 1;
    }
    this.beginCountdown(this.isSoloMode || this.isCoopMode ? 45 : COUNTDOWN_TICKS);
    return { ok: true };
  }

  beginCountdown(ticks = COUNTDOWN_TICKS): void {
    this.phase = 'COUNTDOWN';
    this.startTick = this.serverTick + ticks;
    this.broadcast({
      type: 'race.countdown',
      startTick: this.startTick,
      serverTick: this.serverTick,
      mapId: this.manifest.mapId,
      mapVersion: this.manifest.version,
    });
    this.broadcastSnapshot();
  }

  private getReadyStates(): Record<string, boolean> {
    const out: Record<string, boolean> = {};
    for (const m of this.members.values()) {
      out[m.userId] = m.ready;
    }
    return out;
  }

  private getZoneLabel(pos: { x: number; z: number }): string {
    if (this.mode !== 'plaza') return this.manifest.title;
    if (pos.z > 13) return 'Rift Run Gate';
    if (pos.z < -12 && pos.x < 0) return 'The Circuit Gate';
    if (pos.z < -12 && pos.x >= 0) return 'The Unknown Gate';
    if (pos.x < -12) return 'Practice Gate';
    if (pos.x > 12) return 'Daily Rift Gate';
    return 'Central Plaza';
  }

  private getActiveSwitchIds(): Set<string> {
    const active = new Set<string>();
    for (const [id, exp] of this.coopSwitchExpiresTick.entries()) {
      if (exp > this.serverTick) active.add(id);
    }
    // Once anyone reaches checkpoint N, bridge N stays up so nobody is stranded
    // behind it while going back for a missed relic.
    const furthest = Math.max(0, ...Array.from(this.members.values(), (m) => m.state.lastCheckpointOrder));
    (this.manifest.coopSwitches ?? []).slice(0, furthest).forEach((sw) => active.add(sw.id));
    if (this.sanctuaryUnlocked) active.add(SANCTUARY_OPEN);
    return active;
  }

  private buildCoopState(): UnknownPuzzleState | undefined {
    if (!this.isCoopMode) return undefined;
    const activeSwitchIds = Array.from(this.getActiveSwitchIds());
    const unlockedBridgeIds: string[] = [];
    for (const sw of this.manifest.coopSwitches ?? []) {
      if (activeSwitchIds.includes(sw.id)) unlockedBridgeIds.push(sw.unlocksBridgeId);
    }
    return {
      activeSwitchIds,
      unlockedBridgeIds,
      collectedRelicIds: Array.from(this.collectedRelicIds),
      totalRelics: (this.manifest.coopRelics ?? []).length,
      sanctuaryUnlocked: this.sanctuaryUnlocked,
    };
  }

  buildSnapshot(): RaceSnapshot {
    const nowTicksElapsed =
      this.startTick !== null && this.phase === 'ACTIVE'
        ? Math.max(0, this.serverTick - this.startTick)
        : 0;
    const elapsedMs = Math.round((nowTicksElapsed / SIMULATION_CONFIG.tickRateHz) * 1000);
    const timeRemainingMs =
      this.phase === 'ACTIVE' ? Math.max(0, this.manifest.timeLimitMs - elapsedMs) : this.manifest.timeLimitMs;
    const countdownSecondsLeft =
      this.phase === 'COUNTDOWN' && this.startTick !== null
        ? Math.max(0, Math.ceil((this.startTick - this.serverTick) / SIMULATION_CONFIG.tickRateHz))
        : 0;

    const players: PlayerSnapshotState[] = [];
    for (const m of this.members.values()) {
      players.push({
        playerId: m.userId,
        displayName: m.displayName,
        cosmetics: m.cosmetics,
        position: {
          x: Number(m.state.position.x.toFixed(3)),
          y: Number(m.state.position.y.toFixed(3)),
          z: Number(m.state.position.z.toFixed(3)),
        },
        velocity: {
          x: Number(m.state.velocity.x.toFixed(2)),
          y: Number(m.state.velocity.y.toFixed(2)),
          z: Number(m.state.velocity.z.toFixed(2)),
        },
        facing: Number(m.state.facing.toFixed(3)),
        grounded: m.state.grounded,
        dashing: m.state.dashActiveTicks > 0,
        dashCooldownTicks: m.state.dashCooldownTicks,
        lastCheckpointOrder: m.state.lastCheckpointOrder,
        checkpointSplitsMs: m.state.checkpointSplitsMs,
        status: m.status,
        finishTick: m.state.finishTick ?? undefined,
        finishMs: m.finishMs ?? undefined,
        placement: m.placement ?? undefined,
        lastAckSeq: m.lastAcceptedSeq,
        emote: m.emoteExpiresAtTick > this.serverTick ? m.emote : null,
        quickMessage: m.quickMessageExpiresAtTick > this.serverTick ? m.quickMessage : null,
        zone: this.getZoneLabel(m.state.position),
        sliding: m.state.slideActiveTicks > 0,
        wallRunning: m.state.wallRunSide,
        vaulting: m.state.vaultTicks > 0,
        flowScore: Math.round(m.state.flowScore),
        flowTier: getFlowTier(m.state.flowScore),
        lap: this.isCircuitMode ? m.vehicle.lap : undefined,
        driftCharge: this.isCircuitMode ? Math.round(m.vehicle.driftCharge) : undefined,
        speedBoostTicks: this.isCircuitMode ? m.vehicle.boostTicks : m.state.speedBoostTicks,
      });
    }

    return {
      roomId: this.roomId,
      roomCode: this.roomCode,
      mode: this.mode,
      serverTick: this.serverTick,
      startTick: this.startTick,
      phase: this.phase,
      players,
      hazardPhase: this.serverTick,
      mapId: this.manifest.mapId,
      mapVersion: this.manifest.version,
      timeRemainingMs,
      countdownSecondsLeft,
      results: this.phase === 'FINISHED' ? this.results : undefined,
      lapsTotal: this.isCircuitMode ? this.manifest.lapsTotal ?? 3 : undefined,
      coopState: this.buildCoopState(),
    };
  }

  private tick(): void {
    if (this.disposed) return;
    this.serverTick += 1;
    const nowMs = Date.now();

    // Dispose idle empty rooms
    if (this.getConnectedCount() === 0) {
      if (this.phase === 'ACTIVE' && !this.isSoloMode && this.mode !== 'plaza') {
        // Wait for reconnect grace window before disposing active race
        let anyInGrace = false;
        for (const m of this.members.values()) {
          if (m.disconnectedAt && nowMs - m.disconnectedAt < RECONNECT_GRACE_MS) {
            anyInGrace = true;
          }
        }
        if (!anyInGrace) {
          this.dispose();
          return;
        }
      } else {
        if (!this.emptySinceMs) this.emptySinceMs = nowMs;
        if (nowMs - this.emptySinceMs > (this.mode === 'plaza' ? 15_000 : 10_000)) {
          this.dispose();
          return;
        }
      }
    } else {
      this.emptySinceMs = null;
    }

    // Expire reconnect grace windows for disconnected racers
    for (const m of this.members.values()) {
      if (!m.connected && m.status === 'disconnected' && m.disconnectedAt) {
        if (nowMs - m.disconnectedAt >= RECONNECT_GRACE_MS) {
          m.status = 'dnf';
        }
      }
    }

    // Advance phase COUNTDOWN -> ACTIVE strictly on authoritative startTick
    if (this.phase === 'COUNTDOWN' && this.startTick !== null && this.serverTick >= this.startTick) {
      this.phase = 'ACTIVE';
      logEvent('match_started', {
        roomId: this.roomId,
        matchId: this.matchId,
        mode: this.mode,
        players: this.members.size,
      });
    }

    // Run deterministic physics step per player
    const frozen = this.phase === 'WAITING' || this.phase === 'COUNTDOWN';
    const positionsForPlaza: Array<{ id: string; pos: { x: number; y: number; z: number } }> = [];
    const activeSwitches = this.isCoopMode ? this.getActiveSwitchIds() : undefined;

    for (const m of this.members.values()) {
      if (m.status === 'abandoned' || m.status === 'dnf' || m.status === 'disconnected') continue;

      if (this.serverTick - m.lastInputTick > INPUT_STALE_TICKS) {
        m.lastHeldInput = neutralInput(m.lastHeldInput.cameraYaw);
      }
      const input = m.pendingInputs.shift() ?? m.lastHeldInput;
      let events;
      if (this.isCircuitMode) {
        const res = stepCircuitVehicle(
          m.state,
          m.vehicle,
          input,
          this.manifest,
          this.serverTick,
          this.startTick,
          frozen,
          SIMULATION_CONFIG.fixedDt
        );
        m.state = res.nextState;
        m.vehicle = res.nextExtra;
        events = res.events;
      } else {
        const res = stepMovement(
          m.state,
          input,
          this.manifest,
          this.serverTick,
          this.startTick,
          frozen,
          SIMULATION_CONFIG.fixedDt,
          activeSwitches
        );
        m.state = res.nextState;
        events = res.events;
      }

      const ft = getFlowTier(m.state.flowScore);
      if (ft > m.peakFlowTier) m.peakFlowTier = ft;

      // Co-op switches & collectible relics in The Unknown
      if (this.isCoopMode && this.phase === 'ACTIVE') {
        for (const sw of this.manifest.coopSwitches ?? []) {
          const dx = m.state.position.x - sw.position.x;
          const dz = m.state.position.z - sw.position.z;
          const dy = Math.abs(m.state.position.y - sw.position.y);
          if (dx * dx + dz * dz <= sw.radius * sw.radius && dy <= 2.2) {
            const wasActive = activeSwitches!.has(sw.id) || (this.coopSwitchExpiresTick.get(sw.id) ?? 0) > this.serverTick;
            this.coopSwitchExpiresTick.set(sw.id, this.serverTick + sw.holdTicks);
            if (!wasActive) {
              this.broadcast({
                type: 'coop.event',
                kind: 'switch_activated',
                label: sw.label,
                playerId: m.userId,
              });
            }
          }
        }
        for (const rel of this.manifest.coopRelics ?? []) {
          if (this.collectedRelicIds.has(rel.id)) continue;
          const dx = m.state.position.x - rel.position.x;
          const dz = m.state.position.z - rel.position.z;
          const dy = Math.abs(m.state.position.y + 0.9 - rel.position.y);
          if (dx * dx + dz * dz <= 4.0 && dy <= 2.5) {
            this.collectedRelicIds.add(rel.id);
            this.broadcast({
              type: 'coop.event',
              kind: 'relic_collected',
              label: rel.label,
              playerId: m.userId,
            });
            if (this.collectedRelicIds.size === (this.manifest.coopRelics ?? []).length && !this.sanctuaryUnlocked) {
              this.sanctuaryUnlocked = true;
              this.broadcast({
                type: 'coop.event',
                kind: 'sanctuary_unlocked',
                label: 'All 5 Relics Recovered!',
              });
            }
          }
        }
      }

      // Record ghost path samples at ~7.5 Hz during active races
      if (
        this.phase === 'ACTIVE' &&
        this.mode !== 'plaza' &&
        this.startTick !== null &&
        !m.state.finished &&
        (this.serverTick - this.startTick) % GHOST_SAMPLE_INTERVAL_TICKS === 0 &&
        m.ghostSamples.length < 1000
      ) {
        m.ghostSamples.push({
          t: this.serverTick - this.startTick,
          x: Number(m.state.position.x.toFixed(2)),
          y: Number(m.state.position.y.toFixed(2)),
          z: Number(m.state.position.z.toFixed(2)),
          yaw: Number(m.state.facing.toFixed(2)),
          dashing: m.state.dashActiveTicks > 0 || m.vehicle.boostTicks > 0,
        });
      }

      for (const ev of events) {
        if (ev.type === 'checkpoint') {
          this.broadcast({
            type: 'race.checkpoint',
            playerId: m.userId,
            order: ev.order,
            label: ev.label,
            splitMs: ev.splitMs,
          });
        } else if (ev.type === 'finish' && m.status !== 'finished') {
          m.status = 'finished';
          m.finishMs = ev.finishMs;
          if (this.startTick !== null) {
            m.ghostSamples.push({
              t: this.serverTick - this.startTick,
              x: Number(m.state.position.x.toFixed(2)),
              y: Number(m.state.position.y.toFixed(2)),
              z: Number(m.state.position.z.toFixed(2)),
              yaw: Number(m.state.facing.toFixed(2)),
              dashing: false,
            });
          }
        }
      }

      if (this.mode === 'plaza') {
        positionsForPlaza.push({ id: m.userId, pos: m.state.position });
      }
    }

    // Soft non-griefing separation in The Plaza
    if (this.mode === 'plaza' && positionsForPlaza.length > 1) {
      for (const m of this.members.values()) {
        const others = positionsForPlaza.filter((p) => p.id !== m.userId).map((p) => p.pos);
        const sep = computeSoftSeparation(m.state.position, others, 1.05);
        m.state.position.x += sep.dx;
        m.state.position.z += sep.dz;
      }
    }

    // Check active race completion / timeout
    if (this.phase === 'ACTIVE' && this.mode !== 'plaza') {
      this.checkRaceCompletion();
    }

    // Broadcast snapshots at 15 Hz
    if (this.serverTick % SNAPSHOT_INTERVAL_TICKS === 0) {
      this.broadcastSnapshot();
    }
  }

  private checkRaceCompletion(): void {
    if (this.phase !== 'ACTIVE' || this.resultsPersisted) return;

    const elapsedTicks = this.startTick !== null ? this.serverTick - this.startTick : 0;
    const elapsedMs = Math.round((elapsedTicks / SIMULATION_CONFIG.tickRateHz) * 1000);
    const timedOut = elapsedMs >= this.manifest.timeLimitMs;

    let remainingActive = 0;
    for (const m of this.members.values()) {
      if (m.status === 'active' || m.status === 'disconnected') {
        remainingActive += 1;
      }
    }

    if (remainingActive === 0 || timedOut) {
      for (const m of this.members.values()) {
        if (m.status === 'active' || m.status === 'disconnected') {
          m.status = 'dnf';
        }
      }
      this.finalizeMatch();
    }
  }

  private finalizeMatch(): void {
    if (this.resultsPersisted) return;
    this.resultsPersisted = true;
    this.phase = 'FINISHED';

    const members = Array.from(this.members.values());
    const ratingParticipants: RatingParticipant[] = members.map((m) => {
      const stats = this.store.getStats(m.userId);
      const lastSplit = m.state.checkpointSplitsMs[m.state.checkpointSplitsMs.length - 1] ?? 0;
      return {
        userId: m.userId,
        rating: stats.rating,
        rankedMatchesPlayed: stats.rankedMatchesPlayed,
        status: m.status === 'finished' ? 'finished' : m.status === 'abandoned' ? 'abandoned' : 'dnf',
        finishTick: m.state.finishTick,
        lastCheckpointOrder: this.isCircuitMode
          ? (m.vehicle.lap - 1) * this.manifest.checkpoints.length + m.state.lastCheckpointOrder
          : m.state.lastCheckpointOrder,
        lastCheckpointSplitMs: lastSplit,
      };
    });

    const isEligibleRanked = this.isRanked && members.length >= 2;
    const ratingUpdates = computePairwiseRatings(ratingParticipants);
    const updateMap = new Map(ratingUpdates.map((u) => [u.userId, u]));
    const nowIso = new Date().toISOString();
    const results: MatchResultRecord[] = [];
    let latestGhostId: string | null = null;

    for (const m of members) {
      const ru = updateMap.get(m.userId)!;
      m.placement = ru.placement;

      // Bounded XP rewards (no exploit farming)
      let xpEarned = 0;
      if (m.status === 'finished') {
        xpEarned = this.isSoloMode ? 35 : 55;
        if (this.isCoopMode) {
          xpEarned += this.collectedRelicIds.size * 12;
        }
        if (!this.isSoloMode && ru.placement === 1) xpEarned += 35;
        else if (!this.isSoloMode && ru.placement === 2) xpEarned += 20;
        else if (!this.isSoloMode && ru.placement === 3) xpEarned += 10;
      } else if (m.status === 'dnf') {
        xpEarned = m.state.lastCheckpointOrder * 8;
      }
      if (m.peakFlowTier >= 3) {
        this.store.grantAchievement(m.userId, 'flow_master');
      }

      const record: MatchResultRecord = {
        matchId: this.matchId,
        userId: m.userId,
        displayName: m.displayName,
        mode: this.mode,
        mapId: this.manifest.mapId,
        mapVersion: this.manifest.version,
        placement: ru.placement,
        finishMs: m.finishMs,
        status: m.status === 'finished' ? 'finished' : m.status === 'abandoned' ? 'abandoned' : 'dnf',
        lastCheckpointOrder: m.state.lastCheckpointOrder,
        checkpointSplitsMs: [...m.state.checkpointSplitsMs],
        ratingBefore: ru.ratingBefore,
        ratingDelta: isEligibleRanked ? ru.ratingDelta : 0,
        xpEarned,
        verified: true,
        createdAt: nowIso,
      };

      try {
        // Idempotent persist keyed by matchId + userId
        this.store.persistMatchResult(record, isEligibleRanked);
        results.push(record);
      } catch (err) {
        logEvent('result_persist_failed', {
          roomId: this.roomId,
          matchId: this.matchId,
          userId: m.userId,
          reason: err instanceof Error ? err.message : 'unknown',
        });
      }

      // Save verified ghost replay for finished runs
      if (m.status === 'finished' && m.finishMs !== null && m.ghostSamples.length >= 2) {
        const runId = `run_${crypto.randomBytes(6).toString('hex')}`;
        const ghost: GhostReplay = {
          runId,
          userId: m.userId,
          displayName: m.displayName,
          accentColor: m.cosmetics.accentColor,
          mapId: this.manifest.mapId,
          mapVersion: this.manifest.version,
          durationMs: m.finishMs,
          sampleRateHz: SIMULATION_CONFIG.tickRateHz / GHOST_SAMPLE_INTERVAL_TICKS,
          samples: m.ghostSamples,
          checksum: crypto
            .createHash('sha256')
            .update(`${runId}:${m.finishMs}:${m.ghostSamples.length}`)
            .digest('hex')
            .slice(0, 16),
          createdAt: nowIso,
        };
        try {
          this.store.saveGhostReplay(ghost);
          latestGhostId = runId;
        } catch {
          // Non-fatal ghost persistence error
        }
      }
    }

    results.sort((a, b) => a.placement - b.placement);
    this.results = results;

    logEvent('match_finished', {
      roomId: this.roomId,
      matchId: this.matchId,
      mode: this.mode,
      playerCount: results.length,
      ranked: isEligibleRanked,
    });

    this.broadcast({
      type: 'race.finished',
      results,
      ghostSavedRunId: latestGhostId,
    });
    this.broadcastSnapshot();
  }

  broadcastSnapshot(): void {
    const snapshot = this.buildSnapshot();
    this.broadcast({
      type: 'room.snapshot',
      snapshot,
      readyStates: this.getReadyStates(),
      hostId: this.hostId ?? undefined,
      playerCount: this.members.size,
    });
  }

  broadcast(msg: ServerMessage): void {
    for (const m of this.members.values()) {
      if (m.connected && m.socket) {
        this.callbacks.onSend(m.socket, msg);
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.phase = 'DISPOSING';
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    this.members.clear();
    logEvent('room_disposed', { roomId: this.roomId, mode: this.mode });
    this.callbacks.onDisposed(this.roomId);
  }
}
