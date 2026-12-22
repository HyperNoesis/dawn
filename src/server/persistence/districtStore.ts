import crypto from 'crypto';
import { isNameAllowed } from '../../shared/nameFilter';
import fs from 'fs';
import path from 'path';
import {
  DEFAULT_COSMETICS,
  isCosmeticValueUnlocked,
  xpToLevel,
} from '../../shared/cosmetics';
import {
  validateCourseManifest,
  withChecksum,
  type CourseManifest,
} from '../../shared/courseManifest';
import { dateKeyToSeed, generateDailyRiftManifest, getTodayUtcDateKey } from '../../shared/courses/dailyRift';
import { FIRST_LIGHT_V1, PLAZA_HUB_V1, RULES_VERSION } from '../../shared/courses/firstLight';
import { AZURE_SPIRE_V1, TERRACOTTA_CANOPY_V1 } from '../../shared/courses/officialCourses';
import { HARBOR_SWITCHBACK_V1, SOLARIS_LOOP_V1 } from '../../shared/courses/circuitTracks';
import { JADE_SANCTUARY_V1 } from '../../shared/courses/theUnknown';
import { LocalDiskGhostStorage, createGhostStorageFromEnv, type IGhostStorage } from '../storage/ghostStorage';
import { SupabaseStore } from './supabaseStore';
import type {
  AchievementItem,
  DailyChallenge,
  FriendRecord,
  GameInvite,
  GhostReplay,
  MatchResultRecord,
  PlayerCosmetics,
  PlayerProfile,
  PlayerStats,
  ReportRecord,
} from '../../shared/types';

import { CloudState } from './cloudState';

export const OFFICIAL_COURSES: CourseManifest[] = [
  FIRST_LIGHT_V1,
  TERRACOTTA_CANOPY_V1,
  AZURE_SPIRE_V1,
  SOLARIS_LOOP_V1,
  HARBOR_SWITCHBACK_V1,
  JADE_SANCTUARY_V1,
];

export const CURRENT_SEASON_ID = 'season_1';

interface StoredRelationship {
  userA: string;
  userB: string;
  initiator: string;
  status: 'pending' | 'accepted' | 'blocked';
  updatedAt: string;
}

interface StoredAchievement {
  userId: string;
  achievementId: string;
  unlockedAt: string;
}

interface DatabaseSchema {
  profiles: Record<string, PlayerProfile>;
  usernameIndex: Record<string, string>; // lowercased username -> userId
  stats: Record<string, PlayerStats>;
  matchResults: MatchResultRecord[];
  resultUniqueKeys: string[]; // `${matchId}:${userId}`
  ghostMeta: Array<Omit<GhostReplay, 'samples'>>;
  relationships: StoredRelationship[];
  invites: GameInvite[];
  reports: ReportRecord[];
  achievements: StoredAchievement[];
  courseDrafts: Record<string, CourseManifest>; // `${authorId}:${mapId}`
  publishedCourses: Array<CourseManifest & { publishedAt: string }>;
  dailyChallenges: Record<string, DailyChallenge>;
}

const ACHIEVEMENT_CATALOG: Array<{ id: string; title: string; description: string }> = [
  { id: 'first_finish', title: 'First Finish', description: 'Complete any Rift Run, Practice, or Daily Rift course.' },
  { id: 'first_win', title: 'Line Breaker', description: 'Place 1st in a multiplayer Rift Run match.' },
  { id: 'daily_runner', title: 'Daily Challenger', description: 'Post a verified time on the Daily Rift.' },
  { id: 'social_spark', title: 'District Regular', description: 'Add an accepted friend in The Plaza.' },
  { id: 'speed_run', title: 'Swift Stride', description: 'Finish First Light in under 38 seconds.' },
  { id: 'canopy_runner', title: 'Canopy Strider', description: 'Complete Terracotta Canopy or Azure Spire.' },
  { id: 'circuit_champion', title: 'Apex Pilot', description: 'Win or complete a 3-lap Circuit race.' },
  { id: 'sanctuary_explorer', title: 'Jade Seeker', description: 'Complete The Unknown: Jade Sanctuary expedition.' },
  { id: 'flow_master', title: 'Flow State', description: 'Reach Flow Tier 3 during a Rift Run.' },
  { id: 'architect', title: 'Course Architect', description: 'Validate and publish a custom course draft.' },
];

/**
 * Atomic file-backed relational repository mirroring the Supabase Postgres schema in /supabase/migrations/.
 * Enforces unique constraints, idempotent match result writes, immutable course versions, and path-safe ghost storage.
 * Optional production SupabaseStore & SupabaseGhostStorage adapters activate strictly when server env vars are supplied.
 */
export class DistrictStore {
  private readonly dataDir: string;
  private readonly dbFile: string;
  private readonly ghostsDir: string;
  readonly ghostStorage: IGhostStorage;
  readonly localGhostFallback: LocalDiskGhostStorage;
  readonly supabase: SupabaseStore | null;
  private db: DatabaseSchema;
  cloud: CloudState | null = CloudState.fromEnv();

  constructor(dataDir?: string) {
    this.dataDir = path.resolve(dataDir ?? process.env.GAME_DATA_DIR ?? path.join(process.cwd(), 'data'));
    this.dbFile = path.join(this.dataDir, 'district-store.json');
    this.ghostsDir = path.join(this.dataDir, 'ghosts');
    fs.mkdirSync(this.ghostsDir, { recursive: true });
    this.localGhostFallback = new LocalDiskGhostStorage(this.ghostsDir);
    this.ghostStorage = createGhostStorageFromEnv(this.ghostsDir);
    this.supabase = SupabaseStore.fromEnv();
    this.db = this.load();
    this.ensureOfficialCourses();
    this.ensureTodayDailyChallenge();
  }

  private emptySchema(): DatabaseSchema {
    return {
      profiles: {},
      usernameIndex: {},
      stats: {},
      matchResults: [],
      resultUniqueKeys: [],
      ghostMeta: [],
      relationships: [],
      invites: [],
      reports: [],
      achievements: [],
      courseDrafts: {},
      publishedCourses: [],
      dailyChallenges: {},
    };
  }

  private load(): DatabaseSchema {
    if (!fs.existsSync(this.dbFile)) {
      return this.emptySchema();
    }
    try {
      const raw = fs.readFileSync(this.dbFile, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseSchema>;
      return { ...this.emptySchema(), ...parsed };
    } catch {
      return this.emptySchema();
    }
  }

  private save(): void {
    const tmp = `${this.dbFile}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(this.db, null, 2), 'utf8');
    fs.renameSync(tmp, this.dbFile);
    if (this.hydrated) this.cloud?.push(JSON.stringify(this.db));
  }

  private hydrated = false;

  /** Call once before serving traffic: cloud data wins; a fresh project is seeded from local data. */
  async hydrate(): Promise<void> {
    if (!this.cloud) return;
    const remote = await this.cloud.load();
    if (remote) this.db = { ...this.emptySchema(), ...(remote as Partial<DatabaseSchema>) };
    this.hydrated = true;
    this.ensureOfficialCourses();
    this.ensureTodayDailyChallenge();
    this.save();
    await this.cloud.flush();
    if (this.cloud.lastError) throw new Error(this.cloud.lastError);
  }

  async flush(): Promise<void> {
    await this.cloud?.flush();
  }

  private ensureOfficialCourses(): void {
    let dirty = false;
    const now = new Date().toISOString();
    for (const course of OFFICIAL_COURSES) {
      const idx = this.db.publishedCourses.findIndex(
        (c) => c.mapId === course.mapId && c.version === course.version
      );
      if (idx === -1) {
        this.db.publishedCourses.push({ ...course, publishedAt: now });
        dirty = true;
      } else if (this.db.publishedCourses[idx].checksum !== course.checksum) {
        // Keep official bundled manifests synced with upgraded geometry
        this.db.publishedCourses[idx] = {
          ...course,
          publishedAt: this.db.publishedCourses[idx].publishedAt,
        };
        dirty = true;
      }
    }
    if (dirty) this.save();
  }

  ensureTodayDailyChallenge(dateKey = getTodayUtcDateKey()): { challenge: DailyChallenge; manifest: CourseManifest } {
    const manifest = generateDailyRiftManifest(dateKey);
    const existing = this.db.dailyChallenges[dateKey];
    if (existing) {
      return { challenge: existing, manifest };
    }
    const start = `${dateKey}T00:00:00.000Z`;
    const endDate = new Date(`${dateKey}T00:00:00.000Z`);
    endDate.setUTCDate(endDate.getUTCDate() + 1);
    const challenge: DailyChallenge = {
      challengeId: `daily_${dateKey}`,
      dateKey,
      mapId: manifest.mapId,
      mapVersion: manifest.version,
      seed: dateKeyToSeed(dateKey),
      rulesVersion: RULES_VERSION,
      startsAt: start,
      endsAt: endDate.toISOString(),
      title: `Daily Rift · ${dateKey}`,
      subtitle: 'Same seed for every runner. Best verified time leads the day.',
    };
    this.db.dailyChallenges[dateKey] = challenge;
    const existsCourse = this.db.publishedCourses.some(
      (c) => c.mapId === manifest.mapId && c.version === manifest.version
    );
    if (!existsCourse) {
      this.db.publishedCourses.push({
        ...manifest,
        publishedAt: start,
      });
    }
    this.save();
    return { challenge, manifest };
  }

  // ---- Profiles & Auth ----

  getOrCreateDevProfile(usernameInput: string, displayNameInput?: string): PlayerProfile {
    const cleanUsername = usernameInput
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '')
      .slice(0, 20);
    if (cleanUsername.length < 2) {
      throw new Error('Username must be at least 2 alphanumeric characters.');
    }

    const existingId = this.db.usernameIndex[cleanUsername];
    if (existingId && this.db.profiles[existingId]) {
      return this.db.profiles[existingId];
    }

    const userId = `usr_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const displayName = (displayNameInput?.trim() || usernameInput.trim()).slice(0, 24);
    const profile: PlayerProfile = {
      userId,
      username: cleanUsername,
      displayName,
      avatarId: 'runner_v1',
      cosmetics: { ...DEFAULT_COSMETICS },
      xp: 0,
      level: 1,
      authMode: 'standalone_dev',
      createdAt: now,
      updatedAt: now,
    };

    const stats: PlayerStats = {
      userId,
      seasonId: CURRENT_SEASON_ID,
      rating: 1000,
      ratingDeviation: 180,
      provisional: true,
      matchesPlayed: 0,
      rankedMatchesPlayed: 0,
      wins: 0,
      bestTimeMs: null,
      dailyCompletions: 0,
      updatedAt: now,
    };

    this.db.profiles[userId] = profile;
    this.db.usernameIndex[cleanUsername] = userId;
    this.db.stats[userId] = stats;
    this.save();
    return profile;
  }

  ensureProfileForExternalUser(userId: string, username: string, authMode: 'supabase_jwt' | 'standalone_dev'): PlayerProfile {
    const existing = this.db.profiles[userId];
    if (existing) return existing;
    const now = new Date().toISOString();
    const cleanUsername = username.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || userId.slice(0, 10);
    const profile: PlayerProfile = {
      userId,
      username: cleanUsername,
      displayName: isNameAllowed(username) ? username.slice(0, 24) || 'Runner' : 'Runner',
      avatarId: 'runner_v1',
      cosmetics: { ...DEFAULT_COSMETICS },
      xp: 0,
      level: 1,
      authMode,
      createdAt: now,
      updatedAt: now,
    };
    this.db.profiles[userId] = profile;
    this.db.usernameIndex[cleanUsername] = userId;
    this.db.stats[userId] = {
      userId,
      seasonId: CURRENT_SEASON_ID,
      rating: 1000,
      ratingDeviation: 180,
      provisional: true,
      matchesPlayed: 0,
      rankedMatchesPlayed: 0,
      wins: 0,
      bestTimeMs: null,
      dailyCompletions: 0,
      updatedAt: now,
    };
    this.save();
    return profile;
  }

  getProfile(userId: string): PlayerProfile | null {
    return this.db.profiles[userId] ?? null;
  }

  getPublicProfile(userId: string): Pick<PlayerProfile, 'userId' | 'username' | 'displayName' | 'cosmetics' | 'level'> | null {
    const p = this.db.profiles[userId];
    if (!p) return null;
    return {
      userId: p.userId,
      username: p.username,
      displayName: p.displayName,
      cosmetics: p.cosmetics,
      level: p.level,
    };
  }

  getStats(userId: string): PlayerStats {
    if (!this.db.stats[userId]) {
      const now = new Date().toISOString();
      this.db.stats[userId] = {
        userId,
        seasonId: CURRENT_SEASON_ID,
        rating: 1000,
        ratingDeviation: 180,
        provisional: true,
        matchesPlayed: 0,
        rankedMatchesPlayed: 0,
        wins: 0,
        bestTimeMs: null,
        dailyCompletions: 0,
        updatedAt: now,
      };
      this.save();
    }
    return this.db.stats[userId];
  }

  updateDisplayName(userId: string, displayName: string): PlayerProfile | null {
    const profile = this.db.profiles[userId];
    if (!profile) return null;
    const cleaned = displayName.trim().slice(0, 24);
    if (cleaned.length < 2) throw new Error('Display name must be at least 2 characters.');
    profile.displayName = cleaned;
    profile.updatedAt = new Date().toISOString();
    this.save();
    return profile;
  }

  updateCosmetics(userId: string, patch: Partial<PlayerCosmetics>): PlayerProfile {
    const profile = this.db.profiles[userId];
    if (!profile) throw new Error('Profile not found.');

    const next: PlayerCosmetics = { ...profile.cosmetics };
    const slots: Array<keyof PlayerCosmetics> = [
      'accentColor',
      'visorStyle',
      'packStyle',
      'trailStyle',
      'nameplateStyle',
      'vehiclePaint',
    ];
    for (const slot of slots) {
      const val = patch[slot];
      if (typeof val === 'string') {
        if (!isCosmeticValueUnlocked(slot, val, profile.xp)) {
          throw new Error(`Cosmetic ${slot}:${val} is locked for current XP (${profile.xp}).`);
        }
        next[slot] = val;
      }
    }
    profile.cosmetics = next;
    profile.updatedAt = new Date().toISOString();
    this.save();
    if (this.supabase) {
      this.supabase.upsertPlayerProfile(profile).catch(() => {});
    }
    return profile;
  }

  toggleFavoriteCourse(userId: string, mapId: string): PlayerProfile {
    const profile = this.db.profiles[userId];
    if (!profile) throw new Error('Profile not found.');
    const current = new Set(profile.favoriteMapIds ?? []);
    if (current.has(mapId)) current.delete(mapId);
    else current.add(mapId);
    profile.favoriteMapIds = Array.from(current).slice(0, 50);
    profile.updatedAt = new Date().toISOString();
    this.save();
    return profile;
  }

  // ---- Achievements ----

  grantAchievement(userId: string, achievementId: string): boolean {
    if (this.db.achievements.some((a) => a.userId === userId && a.achievementId === achievementId)) {
      return false;
    }
    this.db.achievements.push({
      userId,
      achievementId,
      unlockedAt: new Date().toISOString(),
    });
    this.save();
    return true;
  }

  getAchievements(userId: string): AchievementItem[] {
    const unlockedMap = new Map(
      this.db.achievements
        .filter((a) => a.userId === userId)
        .map((a) => [a.achievementId, a.unlockedAt])
    );
    return ACHIEVEMENT_CATALOG.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      unlocked: unlockedMap.has(item.id),
      unlockedAt: unlockedMap.get(item.id),
    }));
  }

  // ---- Idempotent Match Results & Progression ----

  persistMatchResult(record: MatchResultRecord, isRanked: boolean): { inserted: boolean } {
    const uniqueKey = `${record.matchId}:${record.userId}`;
    if (this.db.resultUniqueKeys.includes(uniqueKey)) {
      return { inserted: false };
    }

    this.db.resultUniqueKeys.push(uniqueKey);
    this.db.matchResults.unshift(record);
    // Bound historical array size in local dev file while retaining recent 2000 rows
    if (this.db.matchResults.length > 2000) {
      this.db.matchResults.length = 2000;
    }

    const profile = this.db.profiles[record.userId];
    const stats = this.getStats(record.userId);
    const now = new Date().toISOString();

    if (profile) {
      profile.xp = Math.max(0, profile.xp + record.xpEarned);
      profile.level = xpToLevel(profile.xp);
      profile.updatedAt = now;
    }

    stats.matchesPlayed += 1;
    if (isRanked) {
      stats.rankedMatchesPlayed += 1;
      stats.rating = Math.max(100, record.ratingBefore + record.ratingDelta);
      stats.provisional = stats.rankedMatchesPlayed < 10;
      stats.ratingDeviation = Math.max(50, stats.ratingDeviation - 12);
    }
    if (record.status === 'finished') {
      if (isRanked && record.placement === 1) {
        stats.wins += 1;
        this.grantAchievement(record.userId, 'first_win');
      }
      if (record.mapId === FIRST_LIGHT_V1.mapId && record.finishMs !== null) {
        if (stats.bestTimeMs === null || record.finishMs < stats.bestTimeMs) {
          stats.bestTimeMs = record.finishMs;
        }
        if (record.finishMs < 38_000) {
          this.grantAchievement(record.userId, 'speed_run');
        }
      }
      if (record.mode === 'daily_rift') {
        stats.dailyCompletions += 1;
        this.grantAchievement(record.userId, 'daily_runner');
      }
      if (record.mapId === TERRACOTTA_CANOPY_V1.mapId || record.mapId === AZURE_SPIRE_V1.mapId) {
        this.grantAchievement(record.userId, 'canopy_runner');
      }
      if (record.mode === 'circuit_race' || record.mode === 'circuit_trial') {
        if (record.placement === 1 || record.mode === 'circuit_trial') {
          stats.circuitWins = (stats.circuitWins ?? 0) + 1;
          this.grantAchievement(record.userId, 'circuit_champion');
        }
      }
      if (record.mode === 'unknown_coop') {
        stats.unknownCompletions = (stats.unknownCompletions ?? 0) + 1;
        this.grantAchievement(record.userId, 'sanctuary_explorer');
      }
      this.grantAchievement(record.userId, 'first_finish');
    }
    stats.updatedAt = now;

    this.save();
    if (this.supabase) {
      this.supabase.insertMatchResultIdempotent(record).catch(() => {});
      this.supabase.upsertPlayerStats(stats).catch(() => {});
      if (profile) this.supabase.upsertPlayerProfile(profile).catch(() => {});
    }
    return { inserted: true };
  }

  getMatchHistory(userId: string, limit = 25): MatchResultRecord[] {
    return this.db.matchResults.filter((r) => r.userId === userId).slice(0, limit);
  }

  // ---- Leaderboards (Real Persisted Records Only) ----

  getRatingLeaderboard(limit = 25): Array<{
    rank: number;
    userId: string;
    displayName: string;
    accentColor: string;
    level: number;
    rating: number;
    provisional: boolean;
    wins: number;
    matchesPlayed: number;
  }> {
    const entries = Object.values(this.db.stats)
      .filter((s) => s.matchesPlayed > 0)
      .sort((a, b) => {
        if (b.rating !== a.rating) return b.rating - a.rating;
        if (b.wins !== a.wins) return b.wins - a.wins;
        return a.userId.localeCompare(b.userId);
      })
      .slice(0, limit);

    return entries.map((s, idx) => {
      const p = this.db.profiles[s.userId];
      return {
        rank: idx + 1,
        userId: s.userId,
        displayName: p?.displayName ?? 'Runner',
        accentColor: p?.cosmetics.accentColor ?? '#F59E0B',
        level: p?.level ?? 1,
        rating: s.rating,
        provisional: s.provisional,
        wins: s.wins,
        matchesPlayed: s.matchesPlayed,
      };
    });
  }

  getCourseLeaderboard(mapId: string, mapVersion = 1, limit = 25): Array<{
    rank: number;
    userId: string;
    displayName: string;
    accentColor: string;
    finishMs: number;
    mode: string;
    ghostRunId: string | null;
    createdAt: string;
  }> {
    const bestByUser = new Map<string, MatchResultRecord>();
    for (const r of this.db.matchResults) {
      if (r.mapId !== mapId || r.mapVersion !== mapVersion || r.status !== 'finished' || r.finishMs === null) {
        continue;
      }
      const prev = bestByUser.get(r.userId);
      if (!prev || (prev.finishMs !== null && r.finishMs < prev.finishMs)) {
        bestByUser.set(r.userId, r);
      }
    }

    const sorted = Array.from(bestByUser.values())
      .sort((a, b) => (a.finishMs ?? Infinity) - (b.finishMs ?? Infinity))
      .slice(0, limit);

    return sorted.map((r, idx) => {
      const p = this.db.profiles[r.userId];
      const ghost = this.db.ghostMeta
        .filter((g) => g.userId === r.userId && g.mapId === mapId && g.mapVersion === mapVersion)
        .sort((a, b) => a.durationMs - b.durationMs)[0];
      return {
        rank: idx + 1,
        userId: r.userId,
        displayName: p?.displayName ?? r.displayName,
        accentColor: p?.cosmetics.accentColor ?? '#F59E0B',
        finishMs: r.finishMs!,
        mode: r.mode,
        ghostRunId: ghost?.runId ?? null,
        createdAt: r.createdAt,
      };
    });
  }

  // ---- Ghost Replays (Path-safe Blob Storage) ----

  private resolveGhostPath(runId: string): string {
    const safeId = runId.replace(/[^a-zA-Z0-9_-]/g, '');
    if (!safeId || safeId !== runId) {
      throw new Error('Invalid ghost run ID.');
    }
    const resolved = path.resolve(this.ghostsDir, `${safeId}.json`);
    if (!resolved.startsWith(this.ghostsDir + path.sep)) {
      throw new Error('Path confinement error.');
    }
    return resolved;
  }

  saveGhostReplay(ghost: GhostReplay): string {
    // Always write local copy for immediate low-latency replay; also push to Supabase Storage when configured
    this.localGhostFallback.save(ghost);
    if (this.ghostStorage.mode === 'supabase_storage') {
      Promise.resolve(this.ghostStorage.save(ghost)).catch(() => {});
    }

    const { samples: _samples, ...meta } = ghost;
    this.db.ghostMeta.unshift(meta);
    if (this.db.ghostMeta.length > 150) {
      const removed = this.db.ghostMeta.pop();
      if (removed) {
        this.localGhostFallback.remove(removed.runId);
        if (this.ghostStorage.mode === 'supabase_storage') {
          Promise.resolve(this.ghostStorage.remove(removed.runId)).catch(() => {});
        }
      }
    }
    this.save();
    return ghost.runId;
  }

  getGhostReplay(runId: string): GhostReplay | null {
    return this.localGhostFallback.load(runId);
  }

  listGhosts(mapId?: string, limit = 25): Array<Omit<GhostReplay, 'samples'>> {
    return this.db.ghostMeta
      .filter((g) => (!mapId ? true : g.mapId === mapId))
      .sort((a, b) => a.durationMs - b.durationMs)
      .slice(0, limit);
  }

  // ---- Friends, Blocks & Invites ----

  private pairKey(a: string, b: string): [string, string] {
    return a < b ? [a, b] : [b, a];
  }

  areAcceptedFriends(a: string, b: string): boolean {
    const [userA, userB] = this.pairKey(a, b);
    return this.db.relationships.some(
      (r) => r.userA === userA && r.userB === userB && r.status === 'accepted'
    );
  }

  isBlocked(a: string, b: string): boolean {
    const [userA, userB] = this.pairKey(a, b);
    return this.db.relationships.some(
      (r) => r.userA === userA && r.userB === userB && r.status === 'blocked'
    );
  }

  sendFriendRequest(senderId: string, targetUsernameOrId: string): FriendRecord {
    const target =
      this.db.profiles[targetUsernameOrId] ??
      this.db.profiles[this.db.usernameIndex[targetUsernameOrId.trim().toLowerCase()] ?? ''];
    if (!target) throw new Error('Player not found.');
    if (target.userId === senderId) throw new Error('Cannot add yourself.');

    const [userA, userB] = this.pairKey(senderId, target.userId);
    const existing = this.db.relationships.find((r) => r.userA === userA && r.userB === userB);
    const now = new Date().toISOString();

    if (existing) {
      if (existing.status === 'blocked') {
        throw new Error('Unable to send friend request to this player.');
      }
      if (existing.status === 'accepted') {
        return {
          friendId: target.userId,
          username: target.username,
          displayName: target.displayName,
          accentColor: target.cosmetics.accentColor,
          status: 'accepted',
          updatedAt: existing.updatedAt,
        };
      }
      if (existing.initiator !== senderId) {
        // Mutual request auto-accepts
        existing.status = 'accepted';
        existing.updatedAt = now;
        this.grantAchievement(senderId, 'social_spark');
        this.grantAchievement(target.userId, 'social_spark');
        this.save();
        return {
          friendId: target.userId,
          username: target.username,
          displayName: target.displayName,
          accentColor: target.cosmetics.accentColor,
          status: 'accepted',
          updatedAt: now,
        };
      }
      return {
        friendId: target.userId,
        username: target.username,
        displayName: target.displayName,
        accentColor: target.cosmetics.accentColor,
        status: 'pending_outgoing',
        updatedAt: existing.updatedAt,
      };
    }

    this.db.relationships.push({
      userA,
      userB,
      initiator: senderId,
      status: 'pending',
      updatedAt: now,
    });
    this.save();
    return {
      friendId: target.userId,
      username: target.username,
      displayName: target.displayName,
      accentColor: target.cosmetics.accentColor,
      status: 'pending_outgoing',
      updatedAt: now,
    };
  }

  respondFriendRequest(userId: string, friendId: string, accept: boolean): void {
    const [userA, userB] = this.pairKey(userId, friendId);
    const idx = this.db.relationships.findIndex((r) => r.userA === userA && r.userB === userB);
    if (idx === -1) throw new Error('Friend request not found.');
    const rel = this.db.relationships[idx];
    if (rel.status !== 'pending' || rel.initiator === userId) {
      throw new Error('No incoming pending request from this player.');
    }
    if (accept) {
      rel.status = 'accepted';
      rel.updatedAt = new Date().toISOString();
      this.grantAchievement(userId, 'social_spark');
      this.grantAchievement(friendId, 'social_spark');
    } else {
      this.db.relationships.splice(idx, 1);
    }
    this.save();
  }

  blockPlayer(userId: string, targetId: string): void {
    if (userId === targetId) return;
    const [userA, userB] = this.pairKey(userId, targetId);
    const now = new Date().toISOString();
    const existing = this.db.relationships.find((r) => r.userA === userA && r.userB === userB);
    if (existing) {
      existing.status = 'blocked';
      existing.initiator = userId;
      existing.updatedAt = now;
    } else {
      this.db.relationships.push({
        userA,
        userB,
        initiator: userId,
        status: 'blocked',
        updatedAt: now,
      });
    }
    // Expire pending invites between these two users
    for (const inv of this.db.invites) {
      if (
        inv.status === 'pending' &&
        ((inv.senderId === userId && inv.recipientId === targetId) ||
          (inv.senderId === targetId && inv.recipientId === userId))
      ) {
        inv.status = 'declined';
      }
    }
    this.save();
  }

  getFriends(userId: string): FriendRecord[] {
    const out: FriendRecord[] = [];
    for (const rel of this.db.relationships) {
      if (rel.userA !== userId && rel.userB !== userId) continue;
      const otherId = rel.userA === userId ? rel.userB : rel.userA;
      const p = this.db.profiles[otherId];
      if (!p) continue;
      if (rel.status === 'blocked') {
        if (rel.initiator === userId) {
          out.push({
            friendId: otherId,
            username: p.username,
            displayName: p.displayName,
            accentColor: p.cosmetics.accentColor,
            status: 'blocked',
            updatedAt: rel.updatedAt,
          });
        }
        continue;
      }
      const status: FriendRecord['status'] =
        rel.status === 'accepted'
          ? 'accepted'
          : rel.initiator === userId
          ? 'pending_outgoing'
          : 'pending_incoming';
      out.push({
        friendId: otherId,
        username: p.username,
        displayName: p.displayName,
        accentColor: p.cosmetics.accentColor,
        status,
        updatedAt: rel.updatedAt,
      });
    }
    return out;
  }

  searchPlayers(query: string, excludeUserId: string): Array<{
    userId: string;
    username: string;
    displayName: string;
    accentColor: string;
    level: number;
  }> {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return [];
    return Object.values(this.db.profiles)
      .filter(
        (p) =>
          p.userId !== excludeUserId &&
          !this.isBlocked(excludeUserId, p.userId) &&
          (p.username.includes(q) || p.displayName.toLowerCase().includes(q))
      )
      .slice(0, 12)
      .map((p) => ({
        userId: p.userId,
        username: p.username,
        displayName: p.displayName,
        accentColor: p.cosmetics.accentColor,
        level: p.level,
      }));
  }

  createInvite(senderId: string, recipientId: string, roomCode: string, mode: GameInvite['mode']): GameInvite {
    if (!this.areAcceptedFriends(senderId, recipientId)) {
      throw new Error('Invites are limited to accepted friends.');
    }
    const sender = this.db.profiles[senderId];
    if (!sender) throw new Error('Sender not found.');
    const now = Date.now();
    // Deduplicate active invite to same recipient/room
    const existing = this.db.invites.find(
      (i) =>
        i.senderId === senderId &&
        i.recipientId === recipientId &&
        i.roomCode === roomCode &&
        i.status === 'pending' &&
        Date.parse(i.expiresAt) > now
    );
    if (existing) return existing;

    const invite: GameInvite = {
      id: `inv_${crypto.randomBytes(5).toString('hex')}`,
      senderId,
      senderName: sender.displayName,
      recipientId,
      roomCode,
      mode,
      status: 'pending',
      expiresAt: new Date(now + 5 * 60 * 1000).toISOString(),
      createdAt: new Date(now).toISOString(),
    };
    this.db.invites.unshift(invite);
    this.save();
    return invite;
  }

  getPendingInvites(recipientId: string): GameInvite[] {
    const now = Date.now();
    let changed = false;
    for (const inv of this.db.invites) {
      if (inv.status === 'pending' && Date.parse(inv.expiresAt) <= now) {
        inv.status = 'expired';
        changed = true;
      }
    }
    if (changed) this.save();
    return this.db.invites.filter((i) => i.recipientId === recipientId && i.status === 'pending');
  }

  updateInviteStatus(inviteId: string, recipientId: string, status: 'accepted' | 'declined'): GameInvite {
    const inv = this.db.invites.find((i) => i.id === inviteId);
    if (!inv || inv.recipientId !== recipientId) throw new Error('Invite not found.');
    if (inv.status !== 'pending') throw new Error(`Invite already ${inv.status}.`);
    if (Date.parse(inv.expiresAt) <= Date.now()) {
      inv.status = 'expired';
      this.save();
      throw new Error('Invite has expired.');
    }
    if (status === 'accepted' && !this.areAcceptedFriends(inv.senderId, recipientId)) {
      inv.status = 'declined';
      this.save();
      throw new Error('Friendship is no longer active.');
    }
    inv.status = status;
    this.save();
    return inv;
  }

  // ---- Reports ----

  createReport(
    reporterId: string,
    payload: Pick<ReportRecord, 'targetUserId' | 'mapId' | 'matchId' | 'reason' | 'detailCode'>
  ): ReportRecord {
    const report: ReportRecord = {
      id: `rep_${crypto.randomBytes(5).toString('hex')}`,
      reporterId,
      targetUserId: payload.targetUserId ?? null,
      mapId: payload.mapId ?? null,
      matchId: payload.matchId ?? null,
      reason: payload.reason,
      detailCode: payload.detailCode.slice(0, 64),
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.db.reports.unshift(report);
    this.save();
    return report;
  }

  // ---- Courses & Creator Foundations ----

  getCourseManifest(mapId: string, version?: number): CourseManifest | null {
    if (mapId === PLAZA_HUB_V1.mapId) return PLAZA_HUB_V1;
    const official = OFFICIAL_COURSES.find((c) => c.mapId === mapId && (version === undefined || c.version === version));
    if (official) return official;
    const matches = this.db.publishedCourses
      .filter((c) => c.mapId === mapId && (version === undefined || c.version === version))
      .sort((a, b) => b.version - a.version);
    return matches[0] ?? null;
  }

  listPublishedCourses(): Array<CourseManifest & { publishedAt: string }> {
    return [...this.db.publishedCourses].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }

  discoverCourses(options: {
    query?: string;
    category?: string;
    sort?: 'featured' | 'popular' | 'new';
  } = {}): Array<{
    mapId: string;
    version: number;
    title: string;
    subtitle?: string;
    category: string;
    difficulty: string;
    theme?: string;
    moderationStatus: string;
    authorId?: string;
    authorName: string;
    isOfficial: boolean;
    publishedAt: string;
    playsCount: number;
    finishesCount: number;
    bestTimeMs: number | null;
    lapsTotal?: number;
  }> {
    const q = (options.query ?? '').trim().toLowerCase();
    const cat = (options.category ?? 'all').trim().toLowerCase();
    const sort = options.sort ?? 'featured';

    // Deduplicate to latest version per mapId, exclude daily generated archives from standard browse
    const latestMap = new Map<string, CourseManifest & { publishedAt: string }>();
    for (const c of this.db.publishedCourses) {
      if (c.mapId.startsWith('daily_rift_')) continue;
      const prev = latestMap.get(c.mapId);
      if (!prev || c.version > prev.version) latestMap.set(c.mapId, c);
    }

    const enriched = Array.from(latestMap.values()).map((c) => {
      const results = this.db.matchResults.filter((r) => r.mapId === c.mapId && r.mapVersion === c.version);
      const finishes = results.filter((r) => r.status === 'finished' && r.finishMs !== null);
      const bestTimeMs =
        finishes.length > 0 ? Math.min(...finishes.map((f) => f.finishMs!)) : null;
      const author = c.authorId ? this.db.profiles[c.authorId] : null;
      const isOfficial = c.moderationStatus === 'official';
      const category = c.category ?? (isOfficial ? 'rift_run' : 'community');
      return {
        mapId: c.mapId,
        version: c.version,
        title: c.title,
        subtitle: c.subtitle,
        category,
        difficulty: c.difficulty ?? 'Standard',
        theme: c.theme,
        moderationStatus: c.moderationStatus ?? 'validated',
        authorId: c.authorId,
        authorName: isOfficial ? 'Genesis Studio' : author?.displayName ?? 'Community Creator',
        isOfficial,
        publishedAt: c.publishedAt,
        playsCount: results.length,
        finishesCount: finishes.length,
        bestTimeMs,
        lapsTotal: c.lapsTotal,
      };
    });

    const filtered = enriched.filter((item) => {
      if (cat && cat !== 'all') {
        if (cat === 'official' && !item.isOfficial) return false;
        if (cat === 'community' && item.isOfficial) return false;
        if (cat !== 'official' && cat !== 'community' && item.category !== cat) return false;
      }
      if (q) {
        const hay = `${item.title} ${item.subtitle ?? ''} ${item.authorName} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sort === 'new') return b.publishedAt.localeCompare(a.publishedAt);
      if (sort === 'popular') {
        if (b.playsCount !== a.playsCount) return b.playsCount - a.playsCount;
        return Number(b.isOfficial) - Number(a.isOfficial);
      }
      // featured: official courses first, then real play counts, then newest
      if (a.isOfficial !== b.isOfficial) return Number(b.isOfficial) - Number(a.isOfficial);
      if (b.playsCount !== a.playsCount) return b.playsCount - a.playsCount;
      return b.publishedAt.localeCompare(a.publishedAt);
    });

    return filtered;
  }

  getInfraStatus() {
    return {
      persistence: this.supabase ? 'supabase_configured' : 'local_disk_atomic',
      ghostStorage: this.ghostStorage.mode,
      supabaseUrlConfigured: Boolean(process.env.SUPABASE_URL?.trim()),
      supabaseServiceRoleConfigured: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
      ghostBucketConfigured: Boolean(process.env.GHOST_STORAGE_BUCKET?.trim()),
    };
  }

  listUserDrafts(authorId: string): CourseManifest[] {
    return Object.entries(this.db.courseDrafts)
      .filter(([key]) => key.startsWith(`${authorId}:`))
      .map(([, manifest]) => manifest);
  }

  saveCourseDraft(authorId: string, manifestInput: Omit<CourseManifest, 'checksum'>): {
    manifest: CourseManifest;
    validation: ReturnType<typeof validateCourseManifest>;
  } {
    const cleanId = manifestInput.mapId
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '_')
      .slice(0, 48);
    const manifest = withChecksum({
      ...manifestInput,
      mapId: cleanId,
      authorId,
      moderationStatus: 'draft',
      rulesVersion: RULES_VERSION,
    });
    const validation = validateCourseManifest(manifest, { requireFinish: true });
    this.db.courseDrafts[`${authorId}:${cleanId}`] = manifest;
    this.save();
    return { manifest, validation };
  }

  publishCourseDraft(authorId: string, mapId: string): CourseManifest {
    const draft = this.db.courseDrafts[`${authorId}:${mapId}`];
    if (!draft) throw new Error('Draft not found.');
    const validation = validateCourseManifest(draft, { requireFinish: true });
    if (!validation.valid) {
      throw new Error(`Course failed validation: ${validation.errors.join('; ')}`);
    }
    const existingVersions = this.db.publishedCourses.filter((c) => c.mapId === mapId);
    const nextVersion = existingVersions.reduce((max, c) => Math.max(max, c.version), 0) + 1;

    const published = withChecksum({
      ...draft,
      version: nextVersion,
      authorId,
      moderationStatus: 'validated',
    });
    this.db.publishedCourses.unshift({
      ...published,
      publishedAt: new Date().toISOString(),
    });
    this.grantAchievement(authorId, 'architect');
    this.save();
    return published;
  }
}
