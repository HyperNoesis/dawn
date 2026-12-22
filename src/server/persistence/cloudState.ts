/** Durable copy of the game database in one Supabase row (server-only).
 * Uses the service-role key, or a narrow server secret that only unlocks the two district_state_* functions.
 * The version column fences out a second writer so newer data is never overwritten. */
export class CloudState {
  private version = 0;
  private pending: string | null = null;
  private running: Promise<void> | null = null;
  private timer: NodeJS.Timeout | null = null;
  fenced = false;
  lastError: string | null = null;

  constructor(private url: string, private key: string, private delayMs = 750, private secret: string | null = null) {}

  static fromEnv(): CloudState | null {
    const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, '');
    if (!url) return null;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (serviceKey) return new CloudState(url, serviceKey);
    const anonKey = process.env.SUPABASE_ANON_KEY?.trim(), secret = process.env.DISTRICT_STATE_SECRET?.trim();
    return anonKey && secret ? new CloudState(url, anonKey, 750, secret) : null;
  }

  private async request(query: string, init: RequestInit = {}): Promise<Array<{ data: unknown; version: number }>> {
    const res = await fetch(`${this.url}/rest/v1/game_state${query}`, {
      ...init,
      signal: AbortSignal.timeout(10_000),
      headers: { apikey: this.key, authorization: `Bearer ${this.key}`, 'content-type': 'application/json', prefer: 'return=representation' },
    });
    if (!res.ok) throw new Error(`Supabase game_state ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json() as Promise<Array<{ data: unknown; version: number }>>;
  }

  /** Secret mode. The body carries the secret, so it is never logged. */
  private async rpc<T>(fn: string, body: string): Promise<T> {
    const res = await fetch(`${this.url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(10_000),
      headers: { apikey: this.key, 'content-type': 'application/json' },
    });
    if (!res.ok) throw new Error(`Supabase ${fn} ${res.status}: ${(await res.text()).slice(0, 200)}`);
    return res.json() as Promise<T>;
  }

  /** Returns the stored snapshot, or null for a fresh project. Throws if unreachable, so boot stops. */
  async load(): Promise<unknown | null> {
    const [row] = this.secret
      ? await this.rpc<Array<{ data: unknown; version: number }>>('district_state_load', JSON.stringify({ p_secret: this.secret }))
      : await this.request('?id=eq.district&select=data,version');
    if (!row) return null;
    this.version = row.version;
    return row.data;
  }

  push(snapshot: string): void {
    if (this.fenced) return;
    this.pending = snapshot;
    this.timer ??= setTimeout(() => { this.timer = null; void this.flush(); }, this.delayMs);
  }

  async flush(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    while (this.running) await this.running;
    if (this.pending === null || this.fenced) return;
    const snapshot = this.pending; this.pending = null;
    this.running = this.write(snapshot).then(
      () => { this.lastError = null; },
      (error: Error) => {
        this.lastError = error.message;
        console.error('[cloud-state] save failed:', error.message);
        if (!this.fenced) this.push(this.pending ?? snapshot); // retry with the newest data
      },
    ).finally(() => { this.running = null; });
    await this.running;
  }

  private async write(snapshot: string): Promise<void> {
    const next = this.version + 1;
    let saved: boolean;
    if (this.secret) {
      saved = await this.rpc<boolean>('district_state_save', `{"p_secret":${JSON.stringify(this.secret)},"p_version":${this.version},"p_data":${snapshot}}`);
    } else {
      const body = `{"id":"district","version":${next},"updated_at":"${new Date().toISOString()}","data":${snapshot}}`;
      const rows = this.version === 0
        ? await this.request('', { method: 'POST', body })
        : await this.request(`?id=eq.district&version=eq.${this.version}`, { method: 'PATCH', body });
      saved = rows.length > 0;
    }
    if (!saved) {
      // Either another server wrote, or our own earlier write landed but its reply was lost.
      this.fenced = true;
      throw new Error('version conflict: another writer owns game_state; restart this server');
    }
    this.version = next;
  }
}
