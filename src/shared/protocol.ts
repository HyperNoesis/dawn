import { z } from 'zod';
import type { CourseManifest } from './courseManifest';
import type {
  EmoteId,
  GameInvite,
  GameMode,
  MatchResultRecord,
  PartySummary,
  PresetQuickMessageId,
  RaceSnapshot,
} from './types';

export const InputFrameSchema = z.object({
  seq: z.number().int().min(1).max(0xffffffff),
  clientTick: z.number().int().min(0).max(0xffffffff),
  moveX: z.number().int().min(-127).max(127),
  moveY: z.number().int().min(-127).max(127),
  cameraYaw: z.number().int().min(0).max(65535),
  jumpPressed: z.boolean(),
  dashPressed: z.boolean(),
  slidePressed: z.boolean().optional(),
});

export type WireInputFrame = z.infer<typeof InputFrameSchema>;

export function quantizeYaw(yawRad: number): number {
  const twoPi = Math.PI * 2;
  const wrapped = ((yawRad % twoPi) + twoPi) % twoPi;
  return Math.round((wrapped / twoPi) * 65535) & 0xffff;
}

export function dequantizeYaw(quantized: number): number {
  const clamped = Math.max(0, Math.min(65535, quantized));
  return (clamped / 65535) * Math.PI * 2;
}

export function quantizeAxis(val: number): number {
  const c = Math.max(-1, Math.min(1, val));
  return Math.round(c * 127);
}

export function dequantizeAxis(val: number): number {
  return Math.max(-1, Math.min(1, val / 127));
}

const GameModeEnum = z.enum([
  'plaza',
  'rift_run_public',
  'rift_run_private',
  'practice',
  'daily_rift',
  'ghost_challenge',
  'creator_test',
  'circuit_race',
  'circuit_trial',
  'unknown_coop',
]);

export const ClientMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('auth.hello'), token: z.string().min(10).max(2048) }),
  z.object({
    type: z.literal('room.join'),
    mode: GameModeEnum,
    roomCode: z.string().min(4).max(12).optional(),
    mapId: z.string().min(2).max(64).optional(),
    mapVersion: z.number().int().min(1).max(1000).optional(),
    ghostRunId: z.string().min(2).max(64).optional(),
  }),
  z.object({ type: z.literal('room.leave') }),
  z.object({ type: z.literal('player.input'), frame: InputFrameSchema }),
  z.object({ type: z.literal('player.ready'), ready: z.boolean() }),
  z.object({ type: z.literal('player.emote'), emote: z.enum(['wave', 'cheer', 'ready', 'gg']) }),
  z.object({
    type: z.literal('player.quick_message'),
    messageId: z.enum([
      'ready_to_run',
      'good_luck',
      'nice_shortcut',
      'rematch',
      'gg_everyone',
      'follow_me',
      'hit_switch',
      'found_relic',
    ]),
  }),
  z.object({
    type: z.literal('player.reconnect'),
    roomId: z.string().min(2).max(64),
    sessionToken: z.string().min(10).max(256),
  }),
  z.object({
    type: z.literal('match.queue'),
    mode: z.enum(['rift_run_public', 'circuit_race', 'unknown_coop']),
    mapId: z.string().min(2).max(64).optional(),
    region: z.string().min(2).max(24).optional(),
  }),
  z.object({ type: z.literal('match.cancel') }),
  z.object({ type: z.literal('room.start_private') }),
  z.object({ type: z.literal('room.rematch') }),
  z.object({ type: z.literal('party.create') }),
  z.object({ type: z.literal('party.leave') }),
  z.object({
    type: z.literal('party.invite'),
    recipientId: z.string().min(2).max(64),
    roomCode: z.string().min(4).max(12).optional(),
  }),
  z.object({ type: z.literal('party.accept'), inviteId: z.string().min(2).max(64) }),
  z.object({ type: z.literal('party.decline'), inviteId: z.string().min(2).max(64) }),
  z.object({ type: z.literal('ping'), clientTime: z.number().finite() }),
]);

export type ClientMessage = z.infer<typeof ClientMessageSchema>;

export type ServerMessage =
  | {
      type: 'auth.ok';
      userId: string;
      displayName: string;
      region: string;
      sessionToken: string;
      pendingInvites: GameInvite[];
      party: PartySummary | null;
    }
  | {
      type: 'room.joined';
      roomId: string;
      roomCode?: string;
      mode: GameMode;
      manifest: CourseManifest;
      sessionToken: string;
      isHost: boolean;
      readyStates: Record<string, boolean>;
      serverTick: number;
    }
  | {
      type: 'room.snapshot';
      snapshot: RaceSnapshot;
      readyStates?: Record<string, boolean>;
      hostId?: string;
      playerCount: number;
    }
  | {
      type: 'race.countdown';
      startTick: number;
      serverTick: number;
      mapId: string;
      mapVersion: number;
    }
  | {
      type: 'race.checkpoint';
      playerId: string;
      order: number;
      label: string;
      splitMs: number;
    }
  | {
      type: 'race.finished';
      results: MatchResultRecord[];
      ghostSavedRunId?: string | null;
    }
  | {
      type: 'coop.event';
      kind: 'switch_activated' | 'relic_collected' | 'sanctuary_unlocked';
      label: string;
      playerId?: string;
    }
  | {
      type: 'queue.status';
      queued: boolean;
      mode: GameMode;
      waitingCount: number;
      minPlayers: number;
      elapsedMs: number;
      region: string;
    }
  | { type: 'party.updated'; party: PartySummary | null }
  | { type: 'invite.received'; invite: GameInvite }
  | { type: 'invite.updated'; invite: GameInvite }
  | { type: 'player.emote_event'; playerId: string; emote: EmoteId }
  | { type: 'player.quick_message_event'; playerId: string; messageId: PresetQuickMessageId }
  | { type: 'player.reconnect'; accepted: boolean; roomId?: string; reason?: string }
  | { type: 'pong'; clientTime: number; serverTime: number }
  | { type: 'system.error'; code: string; message: string };
