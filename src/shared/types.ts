export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export type RoomPhase = 'WAITING' | 'COUNTDOWN' | 'ACTIVE' | 'FINISHED' | 'DISPOSING';

export type GameMode =
  | 'plaza'
  | 'rift_run_public'
  | 'rift_run_private'
  | 'practice'
  | 'daily_rift'
  | 'ghost_challenge'
  | 'creator_test'
  | 'circuit_race'
  | 'circuit_trial'
  | 'unknown_coop';

export type EmoteId = 'wave' | 'cheer' | 'ready' | 'gg';

export type PresetQuickMessageId =
  | 'ready_to_run'
  | 'good_luck'
  | 'nice_shortcut'
  | 'rematch'
  | 'gg_everyone'
  | 'follow_me'
  | 'hit_switch'
  | 'found_relic';

export interface PlayerCosmetics {
  accentColor: string;
  visorStyle: string;
  packStyle: string;
  trailStyle: string;
  nameplateStyle: string;
  vehiclePaint?: string;
}

export interface CosmeticItem {
  id: string;
  name: string;
  slot: 'accentColor' | 'visorStyle' | 'packStyle' | 'trailStyle' | 'nameplateStyle' | 'vehiclePaint';
  value: string;
  rarity: 'Standard' | 'Earned' | 'Veteran';
  unlockXp: number;
  description: string;
}

export interface PlayerProfile {
  userId: string;
  username: string;
  displayName: string;
  avatarId: string;
  cosmetics: PlayerCosmetics;
  xp: number;
  level: number;
  authMode: 'standalone_dev' | 'supabase_jwt';
  favoriteMapIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface PlayerStats {
  userId: string;
  seasonId: string;
  rating: number;
  ratingDeviation: number;
  provisional: boolean;
  matchesPlayed: number;
  rankedMatchesPlayed: number;
  wins: number;
  bestTimeMs: number | null;
  dailyCompletions: number;
  circuitWins?: number;
  unknownCompletions?: number;
  updatedAt: string;
}

export interface MatchResultRecord {
  matchId: string;
  userId: string;
  displayName: string;
  mode: GameMode;
  mapId: string;
  mapVersion: number;
  placement: number;
  finishMs: number | null;
  status: 'finished' | 'dnf' | 'abandoned';
  lastCheckpointOrder: number;
  checkpointSplitsMs: number[];
  ratingBefore: number;
  ratingDelta: number;
  xpEarned: number;
  verified: boolean;
  createdAt: string;
}

export interface GhostSample {
  t: number; // ticks since active start
  x: number;
  y: number;
  z: number;
  yaw: number;
  dashing: boolean;
}

export interface GhostReplay {
  runId: string;
  userId: string;
  displayName: string;
  accentColor: string;
  mapId: string;
  mapVersion: number;
  durationMs: number;
  sampleRateHz: number;
  samples: GhostSample[];
  checksum: string;
  createdAt: string;
}

export interface DailyChallenge {
  challengeId: string;
  dateKey: string;
  mapId: string;
  mapVersion: number;
  seed: number;
  rulesVersion: string;
  startsAt: string;
  endsAt: string;
  title: string;
  subtitle: string;
}

export interface FriendRecord {
  friendId: string;
  username: string;
  displayName: string;
  accentColor: string;
  status: 'pending_outgoing' | 'pending_incoming' | 'accepted' | 'blocked';
  online?: boolean;
  updatedAt: string;
}

export interface GameInvite {
  id: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  roomCode: string;
  mode: 'rift_run_private' | 'rift_run_public' | 'circuit_race' | 'unknown_coop';
  status: 'pending' | 'accepted' | 'declined' | 'expired';
  expiresAt: string;
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  reporterId: string;
  targetUserId: string | null;
  mapId: string | null;
  matchId: string | null;
  reason: 'griefing' | 'exploiting' | 'inappropriate_name' | 'harassment' | 'course_exploit';
  detailCode: string;
  status: 'open' | 'reviewed' | 'dismissed';
  createdAt: string;
}

export interface PartySummary {
  partyId: string;
  leaderId: string;
  members: Array<{
    userId: string;
    displayName: string;
    accentColor: string;
    ready: boolean;
  }>;
  roomCode: string | null;
  updatedAt: string;
}

export interface AchievementItem {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  unlockedAt?: string;
}

export type GraphicsPreset = 'low' | 'balanced' | 'high';

export interface UserSettings {
  graphicsPreset: GraphicsPreset;
  masterVolume: number;
  musicVolume: number;
  effectsVolume: number;
  muted: boolean;
  cameraSensitivity: number;
  reducedMotion: boolean;
  leftHandedMobile: boolean;
  joystickScale: number;
  showControlsHint: boolean;
}

export const DEFAULT_USER_SETTINGS: UserSettings = {
  graphicsPreset: 'balanced',
  masterVolume: 0.75,
  musicVolume: 0.35,
  effectsVolume: 0.8,
  muted: false,
  cameraSensitivity: 1.0,
  reducedMotion: false,
  leftHandedMobile: false,
  joystickScale: 1.0,
  showControlsHint: true,
};

export interface UnknownPuzzleState {
  activeSwitchIds: string[];
  unlockedBridgeIds: string[];
  collectedRelicIds: string[];
  totalRelics: number;
  sanctuaryUnlocked: boolean;
}

export interface PlayerSnapshotState {
  playerId: string;
  displayName: string;
  cosmetics: PlayerCosmetics;
  position: Vec3;
  velocity: Vec3;
  facing: number;
  grounded: boolean;
  dashing: boolean;
  sliding?: boolean;
  wallRunning?: -1 | 0 | 1;
  vaulting?: boolean;
  flowScore?: number;
  flowTier?: number;
  lap?: number;
  driftCharge?: number;
  speedBoostTicks?: number;
  dashCooldownTicks: number;
  lastCheckpointOrder: number;
  checkpointSplitsMs: number[];
  status: 'active' | 'finished' | 'disconnected' | 'dnf' | 'abandoned';
  finishTick?: number;
  finishMs?: number;
  placement?: number;
  lastAckSeq: number;
  emote?: EmoteId | null;
  quickMessage?: PresetQuickMessageId | null;
  zone?: string;
}

export interface RaceSnapshot {
  roomId: string;
  roomCode?: string;
  mode: GameMode;
  serverTick: number;
  startTick: number | null;
  phase: RoomPhase;
  players: PlayerSnapshotState[];
  hazardPhase: number;
  mapId: string;
  mapVersion: number;
  timeRemainingMs: number;
  countdownSecondsLeft: number;
  lapsTotal?: number;
  coopState?: UnknownPuzzleState;
  results?: MatchResultRecord[];
}
