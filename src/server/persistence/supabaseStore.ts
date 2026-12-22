import type { MatchResultRecord, PlayerProfile, PlayerStats, ReportRecord } from '../../shared/types';
import type { CourseManifest } from '../../shared/courseManifest';

export interface SupabaseStoreConfig {
  supabaseUrl: string;
  serviceRoleKey: string;
}

/**
 * Production server-side Supabase Postgres REST/RPC adapter matching /supabase/migrations/*.sql.
 * Never imported in client bundles; service-role keys stay strictly in server process.env.
 */
export class SupabaseStore {
  private readonly baseUrl: string;
  private readonly serviceKey: string;

  constructor(config: SupabaseStoreConfig) {
    this.baseUrl = config.supabaseUrl.replace(/\/+$/, '');
    this.serviceKey = config.serviceRoleKey;
  }

  static fromEnv(): SupabaseStore | null {
    const supabaseUrl = process.env.SUPABASE_URL?.trim();
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!supabaseUrl || !serviceRoleKey) return null;
    return new SupabaseStore({ supabaseUrl, serviceRoleKey });
  }

  private headers(prefer?: string): Record<string, string> {
    const h: Record<string, string> = {
      Authorization: `Bearer ${this.serviceKey}`,
      apikey: this.serviceKey,
      'Content-Type': 'application/json',
    };
    if (prefer) h.Prefer = prefer;
    return h;
  }

  async healthCheck(): Promise<{ reachable: boolean; status: number }> {
    try {
      const res = await fetch(`${this.baseUrl}/rest/v1/game_cosmetics?select=cosmetic_id&limit=1`, {
        headers: this.headers(),
      });
      return { reachable: res.ok, status: res.status };
    } catch {
      return { reachable: false, status: 0 };
    }
  }

  async upsertPlayerProfile(profile: PlayerProfile): Promise<void> {
    const res = await fetch(`${this.baseUrl}/rest/v1/game_player_profiles`, {
      method: 'POST',
      headers: this.headers('resolution=merge-duplicates,return=minimal'),
      body: JSON.stringify({
        user_id: profile.userId,
        avatar_id: profile.avatarId,
        equipped_cosmetic_ids: profile.cosmetics,
        xp: profile.xp,
        level: profile.level,
        updated_at: profile.updatedAt,
      }),
    });
    if (!res.ok) {
      throw new Error(`Supabase upsertPlayerProfile failed: HTTP ${res.status}`);
    }
  }

  async upsertPlayerStats(stats: PlayerStats): Promise<void> {
    const res = await fetch(`${this.baseUrl}/rest/v1/game_player_stats`, {
      method: 'POST',
      headers: this.headers('resolution=merge-duplicates,return=minimal'),
      body: JSON.stringify({
        user_id: stats.userId,
        season_id: stats.seasonId,
        rating: stats.rating,
        rating_deviation: stats.ratingDeviation,
        provisional: stats.provisional,
        matches_played: stats.matchesPlayed,
        ranked_matches_played: stats.rankedMatchesPlayed,
        wins: stats.wins,
        best_time_ms: stats.bestTimeMs,
        updated_at: stats.updatedAt,
      }),
    });
    if (!res.ok) {
      throw new Error(`Supabase upsertPlayerStats failed: HTTP ${res.status}`);
    }
  }

  async insertMatchResultIdempotent(record: MatchResultRecord): Promise<void> {
    const res = await fetch(`${this.baseUrl}/rest/v1/game_match_results`, {
      method: 'POST',
      headers: this.headers('resolution=ignore-duplicates,return=minimal'),
      body: JSON.stringify({
        match_id: record.matchId,
        user_id: record.userId,
        map_id: record.mapId,
        map_version: record.mapVersion,
        mode: record.mode,
        placement: record.placement,
        finish_ms: record.finishMs,
        status: record.status,
        checkpoint_splits: record.checkpointSplitsMs,
        rating_delta: record.ratingDelta,
        xp_earned: record.xpEarned,
        verified: record.verified,
        created_at: record.createdAt,
      }),
    });
    if (!res.ok) {
      throw new Error(`Supabase insertMatchResultIdempotent failed: HTTP ${res.status}`);
    }
  }

  async insertReport(report: ReportRecord): Promise<void> {
    const res = await fetch(`${this.baseUrl}/rest/v1/game_reports`, {
      method: 'POST',
      headers: this.headers('return=minimal'),
      body: JSON.stringify({
        id: report.id,
        reporter_id: report.reporterId,
        target_user_id: report.targetUserId,
        map_id: report.mapId,
        match_id: report.matchId,
        reason: report.reason,
        detail_code: report.detailCode,
        status: report.status,
        created_at: report.createdAt,
      }),
    });
    if (!res.ok) {
      throw new Error(`Supabase insertReport failed: HTTP ${res.status}`);
    }
  }

  async publishCourseVersion(manifest: CourseManifest): Promise<void> {
    const res = await fetch(`${this.baseUrl}/rest/v1/game_map_versions`, {
      method: 'POST',
      headers: this.headers('resolution=ignore-duplicates,return=minimal'),
      body: JSON.stringify({
        map_id: manifest.mapId,
        version: manifest.version,
        owner_id: manifest.authorId ?? null,
        title: manifest.title,
        manifest_json: manifest,
        checksum: manifest.checksum,
        moderation_status: manifest.moderationStatus ?? 'validated',
        published_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) {
      throw new Error(`Supabase publishCourseVersion failed: HTTP ${res.status}`);
    }
  }
}
