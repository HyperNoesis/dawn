import crypto from 'crypto';

export interface VerifiedIdentity {
  userId: string;
  username: string;
  authMode: 'standalone_dev' | 'supabase_jwt';
  issuedAt: number;
  expiresAt: number;
}

export interface RoomSessionClaims {
  userId: string;
  roomId: string;
  issuedAt: number;
  expiresAt: number;
}

/**
 * Ephemeral in-memory fallback secret for local standalone dev when GAME_SESSION_SECRET is unset.
 * Never written to disk or exposed to the client.
 */
const EPHEMERAL_SECRET = crypto.randomBytes(32);

function getSessionSecret(): Buffer {
  const configured = process.env.GAME_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  return EPHEMERAL_SECRET;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(input: string): string {
  const padLen = (4 - (input.length % 4)) % 4;
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signHmac(data: string, secret: Buffer | string): string {
  const sig = crypto.createHmac('sha256', secret).update(data).digest();
  return base64UrlEncode(sig);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export class GenesisIdentityAdapter {
  readonly supabaseConfigured: boolean;

  constructor() {
    this.supabaseConfigured = Boolean(
      process.env.SUPABASE_URL?.trim() &&
        (process.env.SUPABASE_JWT_SECRET?.trim() || process.env.SUPABASE_ANON_KEY?.trim())
    );
  }

  getAuthModeLabel(): 'standalone_dev' | 'supabase_jwt' {
    return this.supabaseConfigured ? 'supabase_jwt' : 'standalone_dev';
  }

  /** Issue a server-signed standalone development identity token (no second password DB). */
  issueDevToken(userId: string, username: string, ttlSeconds = 60 * 60 * 24 * 7): string {
    const now = Math.floor(Date.now() / 1000);
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = base64UrlEncode(
      JSON.stringify({
        sub: userId,
        usr: username,
        mode: 'standalone_dev',
        iss: 'genesis-district-standalone',
        iat: now,
        exp: now + ttlSeconds,
      })
    );
    const signature = signHmac(`${header}.${payload}`, getSessionSecret());
    return `${header}.${payload}.${signature}`;
  }

  /** Issue a room-scoped reconnect token honoring the 20s+ grace window. */
  issueRoomSessionToken(userId: string, roomId: string, ttlSeconds = 600): string {
    const now = Math.floor(Date.now() / 1000);
    const payload = base64UrlEncode(
      JSON.stringify({
        sub: userId,
        rid: roomId,
        typ: 'room_session',
        iat: now,
        exp: now + ttlSeconds,
      })
    );
    const signature = signHmac(payload, getSessionSecret());
    return `${payload}.${signature}`;
  }

  verifyRoomSessionToken(token: string): RoomSessionClaims | null {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payloadB64, sigB64] = parts;
    const expected = signHmac(payloadB64, getSessionSecret());
    if (!timingSafeEqualStr(sigB64, expected)) return null;
    try {
      const parsed = JSON.parse(base64UrlDecode(payloadB64));
      const now = Math.floor(Date.now() / 1000);
      if (parsed.typ !== 'room_session' || typeof parsed.sub !== 'string' || typeof parsed.rid !== 'string') {
        return null;
      }
      if (typeof parsed.exp !== 'number' || parsed.exp < now) return null;
      return {
        userId: parsed.sub,
        roomId: parsed.rid,
        issuedAt: parsed.iat ?? now,
        expiresAt: parsed.exp,
      };
    } catch {
      return null;
    }
  }

  /**
   * Verify bearer token against Supabase JWT secret / Auth endpoint when configured,
   * or against standalone HMAC signing key in development mode.
   * Never trusts an unsigned or base64-decoded-only JWT payload.
   */
  async verifyToken(token: string): Promise<VerifiedIdentity | null> {
    if (!token || typeof token !== 'string' || token.length > 2048) return null;

    // 1. Try standalone dev token verification
    const parts = token.split('.');
    if (parts.length === 3) {
      const [headerB64, payloadB64, sigB64] = parts;
      try {
        const header = JSON.parse(base64UrlDecode(headerB64));
        if (header.alg === 'HS256') {
          // Verify standalone token
          const expectedStandalone = signHmac(`${headerB64}.${payloadB64}`, getSessionSecret());
          if (process.env.NODE_ENV !== 'production' && timingSafeEqualStr(sigB64, expectedStandalone)) {
            const payload = JSON.parse(base64UrlDecode(payloadB64));
            const now = Math.floor(Date.now() / 1000);
            if (
              payload.iss === 'genesis-district-standalone' &&
              typeof payload.sub === 'string' &&
              typeof payload.exp === 'number' &&
              payload.exp >= now
            ) {
              return {
                userId: payload.sub,
                username: String(payload.usr ?? 'player'),
                authMode: 'standalone_dev',
                issuedAt: payload.iat ?? now,
                expiresAt: payload.exp,
              };
            }
          }

          // Verify Supabase HS256 JWT if secret is configured
          const sbSecret = process.env.SUPABASE_JWT_SECRET?.trim();
          if (sbSecret) {
            const expectedSb = signHmac(`${headerB64}.${payloadB64}`, sbSecret);
            if (timingSafeEqualStr(sigB64, expectedSb)) {
              const payload = JSON.parse(base64UrlDecode(payloadB64));
              const now = Math.floor(Date.now() / 1000);
              const expectedIssuer = process.env.SUPABASE_JWT_ISSUER?.trim();
              if (expectedIssuer && payload.iss !== expectedIssuer) return null;
              if (typeof payload.sub !== 'string' || typeof payload.exp !== 'number' || payload.exp < now) {
                return null;
              }
              return {
                userId: payload.sub,
                username: String(payload.user_metadata?.username ?? payload.sub.slice(0, 8)),
                authMode: 'supabase_jwt',
                issuedAt: payload.iat ?? now,
                expiresAt: payload.exp,
              };
            }
          }
        }
      } catch {
        return null;
      }
    }

    // 2. Fallback to Supabase Auth /user verification if URL + ANON_KEY configured (supports asymmetric ES256/RS256)
    const sbUrl = process.env.SUPABASE_URL?.trim();
    const sbAnon = process.env.SUPABASE_ANON_KEY?.trim();
    if (sbUrl && sbAnon) {
      try {
        const res = await fetch(`${sbUrl.replace(/\/$/, '')}/auth/v1/user`, {
          headers: {
            Authorization: `Bearer ${token}`,
            apikey: sbAnon,
          },
        });
        if (!res.ok) return null;
        const user = (await res.json()) as { id?: string; user_metadata?: { username?: string } };
        if (!user.id) return null;
        const now = Math.floor(Date.now() / 1000);
        return {
          userId: user.id,
          username: user.user_metadata?.username ?? user.id.slice(0, 8),
          authMode: 'supabase_jwt',
          issuedAt: now,
          expiresAt: now + 3600,
        };
      } catch {
        return null;
      }
    }

    return null;
  }
}
