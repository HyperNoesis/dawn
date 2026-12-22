import fs from 'fs';
import path from 'path';
import type { GhostReplay } from '../../shared/types';

export interface IGhostStorage {
  readonly mode: 'local_disk' | 'supabase_storage';
  save(ghost: GhostReplay): Promise<string> | string;
  load(runId: string): Promise<GhostReplay | null> | GhostReplay | null;
  remove(runId: string): Promise<void> | void;
}

function sanitizeRunId(runId: string): string {
  const safeId = runId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId || safeId !== runId) {
    throw new Error('Invalid ghost run ID.');
  }
  return safeId;
}

/**
 * Path-confined local filesystem ghost replay storage for standalone development.
 */
export class LocalDiskGhostStorage implements IGhostStorage {
  readonly mode = 'local_disk' as const;
  private readonly dir: string;

  constructor(dir: string) {
    this.dir = path.resolve(dir);
    fs.mkdirSync(this.dir, { recursive: true });
  }

  private resolvePath(runId: string): string {
    const safeId = sanitizeRunId(runId);
    const resolved = path.resolve(this.dir, `${safeId}.json`);
    if (!resolved.startsWith(this.dir + path.sep)) {
      throw new Error('Path confinement violation.');
    }
    return resolved;
  }

  save(ghost: GhostReplay): string {
    const filePath = this.resolvePath(ghost.runId);
    fs.writeFileSync(filePath, JSON.stringify(ghost), 'utf8');
    return ghost.runId;
  }

  load(runId: string): GhostReplay | null {
    try {
      const filePath = this.resolvePath(runId);
      if (!fs.existsSync(filePath)) return null;
      return JSON.parse(fs.readFileSync(filePath, 'utf8')) as GhostReplay;
    } catch {
      return null;
    }
  }

  remove(runId: string): void {
    try {
      const filePath = this.resolvePath(runId);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // ignore missing cleanup file
    }
  }
}

/**
 * Production Supabase Storage REST adapter for ghost replay blobs.
 * Activated only when SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and GHOST_STORAGE_BUCKET are set server-side.
 */
export class SupabaseGhostStorage implements IGhostStorage {
  readonly mode = 'supabase_storage' as const;
  private readonly baseUrl: string;
  private readonly serviceKey: string;
  private readonly bucket: string;

  constructor(config: { supabaseUrl: string; serviceRoleKey: string; bucket: string }) {
    this.baseUrl = config.supabaseUrl.replace(/\/+$/, '');
    this.serviceKey = config.serviceRoleKey;
    this.bucket = config.bucket.replace(/[^a-zA-Z0-9_-]/g, '');
  }

  private objectUrl(runId: string): string {
    const safeId = sanitizeRunId(runId);
    return `${this.baseUrl}/storage/v1/object/${this.bucket}/ghosts/${safeId}.json`;
  }

  async save(ghost: GhostReplay): Promise<string> {
    const res = await fetch(this.objectUrl(ghost.runId), {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.serviceKey}`,
        apikey: this.serviceKey,
        'Content-Type': 'application/json',
        'x-upsert': 'true',
      },
      body: JSON.stringify(ghost),
    });
    if (!res.ok) {
      throw new Error(`Supabase ghost upload failed: HTTP ${res.status}`);
    }
    return ghost.runId;
  }

  async load(runId: string): Promise<GhostReplay | null> {
    const res = await fetch(this.objectUrl(runId), {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.serviceKey}`,
        apikey: this.serviceKey,
      },
    });
    if (!res.ok) return null;
    return (await res.json()) as GhostReplay;
  }

  async remove(runId: string): Promise<void> {
    await fetch(this.objectUrl(runId), {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${this.serviceKey}`,
        apikey: this.serviceKey,
      },
    });
  }
}

export function createGhostStorageFromEnv(localDir: string): IGhostStorage {
  const supabaseUrl = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const bucket = process.env.GHOST_STORAGE_BUCKET?.trim();

  if (supabaseUrl && serviceRoleKey && bucket) {
    return new SupabaseGhostStorage({ supabaseUrl, serviceRoleKey, bucket });
  }
  return new LocalDiskGhostStorage(localDir);
}
