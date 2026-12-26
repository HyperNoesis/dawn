import type { CourseManifest, CourseValidationResult } from '../../shared/courseManifest';
import type {
  AchievementItem,
  CosmeticItem,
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

export interface ServerConfig {
  authMode: 'standalone_dev' | 'supabase_jwt';
  region: string;
  rulesVersion: string;
  plazaCapacity: number;
  riftRunCapacity: number;
  circuitCapacity?: number;
  unknownCoopCapacity?: number;
  cosmeticCatalog: CosmeticItem[];
}

export interface DiscoverCourseItem {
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
}

export interface InfraStatusResponse {
  persistence: string;
  ghostStorage: string;
  supabaseUrlConfigured: boolean;
  supabaseServiceRoleConfigured: boolean;
  ghostBucketConfigured: boolean;
  authMode: string;
  region: string;
  coordinator: {
    mode: string;
    configuredUrlPresent: boolean;
    connected: boolean;
    notes: string;
  };
}

export interface MeResponse {
  profile: PlayerProfile;
  stats: PlayerStats;
  levelInfo: { level: number; current: number; required: number; ratio: number };
  achievements: AchievementItem[];
  dailyChallenge: DailyChallenge;
}

class ApiClient {
  private token: string | null = null;
  private refreshToken: string | null = null;
  private tokenExpiresAt = 0;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;
  private refreshInFlight: Promise<void> | null = null;
  onTokenRefresh?: (token: string) => void;

  setToken(token: string | null): void {
    this.token = token;
    this.refreshToken = null;
    this.tokenExpiresAt = 0;
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.refreshTimer = null;
  }

  setSupabaseSession(accessToken: string, refreshToken?: string, expiresIn = 3600): void {
    this.token = accessToken;
    this.refreshToken = refreshToken ?? null;
    this.tokenExpiresAt = Date.now() + Math.max(60, expiresIn) * 1000;
    this.scheduleTokenRefresh();
  }

  private scheduleTokenRefresh(): void {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    if (!this.refreshToken || !this.tokenExpiresAt) return;
    const refreshInMs = Math.max(5_000, this.tokenExpiresAt - Date.now() - 60_000);
    this.refreshTimer = setTimeout(() => {
      void this.refreshSupabaseSession().catch(() => {
        // The next authenticated request will surface an expired session to the user.
      });
    }, refreshInMs);
  }

  private async refreshSupabaseSession(): Promise<void> {
    if (!this.refreshToken) return;
    if (this.refreshInFlight) return this.refreshInFlight;
    const currentRefreshToken = this.refreshToken;
    this.refreshInFlight = (async () => {
      const result = await this.supabaseAuthRequest<{ access_token?: string; refresh_token?: string; expires_in?: number }>(
        'token?grant_type=refresh_token',
        { refresh_token: currentRefreshToken },
      );
      if (!result.access_token) throw new Error('Supabase session refresh did not return an access token.');
      this.token = result.access_token;
      this.refreshToken = result.refresh_token ?? currentRefreshToken;
      this.tokenExpiresAt = Date.now() + Math.max(60, result.expires_in ?? 3600) * 1000;
      this.onTokenRefresh?.(result.access_token);
      this.scheduleTokenRefresh();
    })().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  private async ensureFreshToken(): Promise<void> {
    if (this.refreshToken && this.tokenExpiresAt && this.tokenExpiresAt - Date.now() < 90_000) {
      await this.refreshSupabaseSession();
    }
  }

  async accountToken(): Promise<string | null> {
    await this.ensureFreshToken();
    return this.refreshToken ? this.token : null;
  }

  getToken(): string | null {
    return this.token;
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    await this.ensureFreshToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`;
    }
    const res = await fetch(path, { ...init, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
    }
    return data as T;
  }

  getConfig(): Promise<ServerConfig> {
    return this.request<ServerConfig>('/api/config');
  }

  createDevSession(username: string, displayName?: string): Promise<{
    token: string;
    authMode: 'standalone_dev';
    profile: PlayerProfile;
    stats: PlayerStats;
    levelInfo: { level: number; current: number; required: number; ratio: number };
  }> {
    return this.request('/api/auth/dev-session', {
      method: 'POST',
      body: JSON.stringify({ username, displayName }),
    });
  }

  private async supabaseAuthRequest<T>(endpoint: string, body: Record<string, unknown>): Promise<T> {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
    if (!supabaseUrl || !anonKey) {
      throw new Error('Production sign-in is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then rebuild.');
    }

    let response: Response;
    try {
      response = await fetch(`${supabaseUrl.replace(/\/+$/, '')}/auth/v1/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: anonKey },
        body: JSON.stringify(body),
      });
    } catch {
      throw new Error('Could not reach the authentication service. Check the Supabase URL and network connection.');
    }
    const data = await response.json().catch(() => ({})) as Record<string, unknown>;
    if (!response.ok) {
      const message = data.msg ?? data.message ?? data.error_description ?? data.error;
      throw new Error(typeof message === 'string' ? message : `Authentication failed (${response.status}).`);
    }
    return data as T;
  }

  signInWithSupabase(email: string, password: string): Promise<{ access_token?: string; refresh_token?: string; expires_in?: number; user?: { id: string } }> {
    return this.supabaseAuthRequest('token?grant_type=password', { email, password });
  }

  signUpWithSupabase(email: string, password: string): Promise<{ access_token?: string; refresh_token?: string; expires_in?: number; user?: { id: string } }> {
    const username = email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '').slice(0, 20) || 'runner';
    return this.supabaseAuthRequest('signup', { email, password, data: { username } });
  }

  getMe(): Promise<MeResponse> {
    return this.request<MeResponse>('/api/me');
  }

  updateDisplayName(displayName: string): Promise<{ profile: PlayerProfile }> {
    return this.request('/api/me/profile', {
      method: 'PATCH',
      body: JSON.stringify({ displayName }),
    });
  }

  updateCosmetics(patch: Partial<PlayerCosmetics>): Promise<{ profile: PlayerProfile }> {
    return this.request('/api/me/cosmetics', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  toggleFavorite(mapId: string): Promise<{ profile: PlayerProfile; favoriteMapIds: string[] }> {
    return this.request('/api/me/favorites', {
      method: 'POST',
      body: JSON.stringify({ mapId }),
    });
  }

  getInfraStatus(): Promise<InfraStatusResponse> {
    return this.request<InfraStatusResponse>('/api/infra/status');
  }

  getLeaderboards(board: 'rating' | 'first_light' | 'daily_rift' | 'course', mapId?: string, mapVersion?: number) {
    const params = new URLSearchParams({ board });
    if (mapId) params.set('mapId', mapId);
    if (mapVersion) params.set('mapVersion', String(mapVersion));
    return this.request<{
      board: string;
      mapId?: string;
      mapVersion?: number;
      entries: Array<Record<string, unknown>>;
    }>(`/api/leaderboards?${params.toString()}`);
  }

  getDaily() {
    return this.request<{
      challenge: DailyChallenge;
      manifest: CourseManifest;
      leaderboard: Array<Record<string, unknown>>;
      ghosts: Array<Omit<GhostReplay, 'samples'>>;
    }>('/api/daily');
  }

  getMatchHistory(): Promise<{ matches: MatchResultRecord[] }> {
    return this.request('/api/matches/history');
  }

  listGhosts(mapId?: string): Promise<{ ghosts: Array<Omit<GhostReplay, 'samples'>> }> {
    const q = mapId ? `?mapId=${encodeURIComponent(mapId)}` : '';
    return this.request(`/api/ghosts${q}`);
  }

  getGhost(runId: string): Promise<{ ghost: GhostReplay }> {
    return this.request(`/api/ghosts/${encodeURIComponent(runId)}`);
  }

  getActiveRooms() {
    return this.request<{
      connectedPlayers: number;
      queueSize: number;
      rooms: Array<{
        roomId: string;
        roomCode: string | null;
        mode: string;
        mapId: string;
        phase: string;
        players: number;
        capacity: number;
      }>;
    }>('/api/rooms/active');
  }

  searchPlayers(q: string) {
    return this.request<{
      players: Array<{ userId: string; username: string; displayName: string; accentColor: string; level: number }>;
    }>(`/api/players/search?q=${encodeURIComponent(q)}`);
  }

  getFriends(): Promise<{ friends: FriendRecord[] }> {
    return this.request('/api/friends');
  }

  sendFriendRequest(target: string): Promise<{ friend: FriendRecord }> {
    return this.request('/api/friends/request', {
      method: 'POST',
      body: JSON.stringify({ target }),
    });
  }

  respondFriendRequest(friendId: string, accept: boolean): Promise<{ ok: boolean; friends: FriendRecord[] }> {
    return this.request('/api/friends/respond', {
      method: 'POST',
      body: JSON.stringify({ friendId, accept }),
    });
  }

  blockPlayer(targetUserId: string): Promise<{ ok: boolean; friends: FriendRecord[] }> {
    return this.request('/api/friends/block', {
      method: 'POST',
      body: JSON.stringify({ targetUserId }),
    });
  }

  getInvites(): Promise<{ invites: GameInvite[] }> {
    return this.request('/api/invites');
  }

  submitReport(payload: {
    targetUserId?: string | null;
    mapId?: string | null;
    matchId?: string | null;
    reason: ReportRecord['reason'];
    detailCode?: string;
  }): Promise<{ report: ReportRecord }> {
    return this.request('/api/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listCourses(): Promise<{ plaza: CourseManifest; published: Array<CourseManifest & { publishedAt: string }> }> {
    return this.request('/api/courses');
  }

  discoverCourses(params: { q?: string; category?: string; sort?: 'featured' | 'popular' | 'new' } = {}): Promise<{
    courses: DiscoverCourseItem[];
  }> {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.category) sp.set('category', params.category);
    if (params.sort) sp.set('sort', params.sort);
    const qs = sp.toString();
    return this.request(`/api/courses/discover${qs ? `?${qs}` : ''}`);
  }

  listDrafts(): Promise<{ drafts: CourseManifest[] }> {
    return this.request('/api/courses/drafts');
  }

  validateCourse(manifest: CourseManifest): Promise<CourseValidationResult> {
    return this.request('/api/courses/validate', {
      method: 'POST',
      body: JSON.stringify(manifest),
    });
  }

  saveDraft(manifest: Omit<CourseManifest, 'checksum'>): Promise<{ manifest: CourseManifest; validation: CourseValidationResult }> {
    return this.request('/api/courses/save-draft', {
      method: 'POST',
      body: JSON.stringify(manifest),
    });
  }

  publishDraft(mapId: string): Promise<{ manifest: CourseManifest }> {
    return this.request('/api/courses/publish', {
      method: 'POST',
      body: JSON.stringify({ mapId }),
    });
  }
}

export const apiClient = new ApiClient();

/* Rejuvini's voice (public/voice) needs the signed-in player's Genesis account. Guests have none. */
if (typeof window !== 'undefined') (window as unknown as { districtToken: () => Promise<string | null> }).districtToken = () => apiClient.accountToken();
