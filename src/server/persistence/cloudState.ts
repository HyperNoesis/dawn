/** Durable copy of the game database in one Supabase row (server-only, service-role key).
 * The version column fences out a second writer so newer data is never overwritten. */
export class CloudState {
  private version = 0;
  private pending: string | null = null;
  private running: Promise<void> | null = null;
  private timer: NodeJS.Timeout | null = null;
  fenced = false;
  lastError: string | null = null;

  constructor(private url: string, private key: string, private delayMs = 750) {}

  static fromEnv(): CloudState | null {
    const url = process.env.SUPABASE_URL?.trim(), key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    return url && key ? new CloudState(url.replace(/\/$/, ''), key) : null;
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

  /** Returns the stored snapshot, or null for a fresh project. Throws if unreachable, so boot stops. */
  async load(): Promise<unknown | null> {
    const [row] = await this.request('?id=eq.district&select=data,version');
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
    const body = `{"id":"district","version":${next},"updated_at":"${new Date().toISOString()}","data":${snapshot}}`;
    const rows = this.version === 0
      ? await this.request('', { method: 'POST', body })
      : await this.request(`?id=eq.district&version=eq.${this.version}`, { method: 'PATCH', body });
    if (!rows.length) {
      // Either another server wrote, or our own earlier write landed but its reply was lost.
      this.fenced = true;
      throw new Error('version conflict: another writer owns game_state; restart this server');
    }
    this.version = next;
  }
}
