# Deployment Guide — Genesis: The District

## Supported deployment profile

**Single-instance closed beta.** One Node process hosts the Express API, static Vite client and authoritative 30 Hz WebSocket rooms. Keep one service instance and one persistent data volume. Do not horizontally scale the web service yet: active WebSocket room ownership and gateway routing are not implemented across nodes.

## Render

Use the included `render.yaml` Blueprint and follow [`../DEPLOY_TO_RENDER.md`](../DEPLOY_TO_RENDER.md). It provisions one Node web service and a persistent disk. Redis is intentionally not provisioned by the default blueprint because a Redis room directory does not make active simulation multi-node.

Build: `npm install --include=dev --no-audit --no-fund && npm run build`
Start: `npm run start`
Health: `GET /health/live` and `GET /health/ready`

## Docker

```bash
docker build -t genesis-the-district .
docker volume create district-data
docker run --rm -p 3000:3000 \
  -v district-data:/var/data/district \
  --env-file .env \
  genesis-the-district
```

## Required production configuration

| Variable | Required | Purpose |
|---|---:|---|
| `NODE_ENV=production` | Yes | Enables production security behavior. |
| `GAME_SESSION_SECRET` | Yes | At least 32 characters; Render blueprint generates one. |
| `GAME_ALLOWED_ORIGINS` | Yes | Exact HTTPS origin(s) allowed to open WebSocket sessions. |
| `SUPABASE_URL` | Yes for production login | Server-side Supabase Auth token verification. |
| `SUPABASE_ANON_KEY` | Yes for production login | Used by server to verify user tokens through Supabase Auth. |
| `VITE_SUPABASE_URL` | Yes for production login | Public Supabase Auth endpoint bundled into the browser. |
| `VITE_SUPABASE_ANON_KEY` | Yes for production login | Public anon/publishable key bundled into browser. Never use service-role here. |
| `GAME_DATA_DIR` | Recommended | Persistent directory for the authoritative local JSON store and ghost files. |
| `REDIS_URL` | Not for default beta | Optional room-directory/presence layer only; not multi-node simulation. |

Do not expose `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_JWT_SECRET` as `VITE_*` variables. Production sign-in uses Supabase email/password Auth; the temporary callsign login is disabled in production.

## Supabase setup

1. Create a Supabase project and enable Email Auth.
2. Configure the project Site URL to the deployed District HTTPS URL and review email-confirmation settings.
3. Set the four Supabase URL/key variables above.
4. Optionally apply SQL migrations in order if you are preparing to activate the game’s server-side Supabase mirror: `20261222000001_game_core.sql`, `20261222000002_game_social.sql`, and `20261222000003_game_creator.sql`. Review `supabase/migrations/ROLLBACK.md` first.
5. The local persistent JSON store remains the primary store in this release. Do not assume that applying migrations alone changes that data architecture.

## Multi-node scaling is not yet supported

`RedisRoomCoordinator` stores room-directory and presence metadata. It does not forward WebSocket sessions, transfer authoritative simulation state or fence a room owner across nodes. The app also continues to use the local JSON database as its primary repository. A multi-node release requires explicit room-owner routing, gateway/session routing, a genuinely shared durable repository, lease/fencing tests and WAN/load/failure testing.
