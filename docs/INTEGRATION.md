# Genesis Integration Contract (v2)

This standalone project is structured so Genesis can integrate it cleanly without rewriting existing Me/Friends/Chat/Light Hop workflows.

## 1. Authentication & Player Identity
- Adapter location: `src/server/auth/genesisAuthAdapter.ts`
- Client sends its active Genesis access token in memory via:
  - REST header: `Authorization: Bearer <token>`
  - WebSocket handshake: `{ type: "auth.hello", token: "<token>" }`
- In local development, the server can issue temporary `standalone_dev` tokens through `POST /api/auth/dev-session`. This endpoint is disabled in production.
- Production browser sign-in and account creation use Supabase Auth email/password endpoints with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; the server validates access tokens using `SUPABASE_URL` and `SUPABASE_ANON_KEY`. Tokens remain in memory in the client.
- Never store bearer tokens in `localStorage` or expose service-role keys to the client.

## 2. Persistence & Storage Boundaries
- Default standalone store: `DistrictStore` (`src/server/persistence/districtStore.ts`) using atomic file writes in `data/district-store.json`.
- Production adapter: `SupabaseStore` (`src/server/persistence/supabaseStore.ts`) activates when `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are present server-side.
- Ghost replays: `IGhostStorage` (`src/server/storage/ghostStorage.ts`) with path-confined `LocalDiskGhostStorage` and `SupabaseGhostStorage` REST adapter.
- Room coordination & presence: `IRoomCoordinator` (`src/server/scaling/redisCoordinator.ts`).

## 3. Game Modes & Network Contract (v2)
All modes share `src/shared/protocol.ts`:
- `plaza` (cap 12)
- `rift_run_public` / `rift_run_private` (cap 8)
- `practice`, `daily_rift`, `ghost_challenge`, `creator_test` (cap 1)
- `circuit_race` (cap 8) / `circuit_trial` (cap 1) — hover-coupe physics, `vehiclePaint` cosmetic, 3-lap tracking
- `unknown_coop` (cap 4) — pressure switches, conditional bridges, 5 relics, live `coop.event` messages (`switch_activated`, `relic_collected`, `sanctuary_unlocked`)

## 4. Social, Discovery & Cosmetics
- `GET /api/friends` returns accepted/pending/blocked relationships with live `online` presence boolean from `IRoomCoordinator`.
- Invites strictly require an accepted friendship and are revalidated server-side on send and accept.
- `GET /api/courses/discover?q=&category=&sort=` powers `DiscoverModal.tsx` with real persisted run counts, best times, and `isOfficial` flags.
- `POST /api/me/favorites` persists per-user favorite course IDs.
- `PATCH /api/me/cosmetics` enforces XP unlock gates across `accentColor`, `visorStyle`, `packStyle`, `trailStyle`, `nameplateStyle`, and `vehiclePaint`.

## 5. Mounting Inside Genesis
- Route The District under a dedicated full-viewport view (e.g. `/game/`) so Babylon.js is lazy-loaded only when entering Play.
- Unmounting the React app cleanly disposes the Babylon `Engine`, WebGL resources, audio context, input listeners, and WebSocket connection.
