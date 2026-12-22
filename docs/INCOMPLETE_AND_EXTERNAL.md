# External Setup & Remaining Production Work

This package contains the integrated standalone game, authored stylised GLB asset additions, a production email/password Supabase Auth flow, a single-instance deployment blueprint and a Redis room-directory adapter. The following items still require external services, device QA or additional engineering.

## 1. External configuration required
- **Supabase Auth**: create a project, enable Email Auth, configure the Site URL and supply server `SUPABASE_URL` / `SUPABASE_ANON_KEY` plus browser build-time `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`. Production sign-in is disabled until this is configured.
- **Supabase Postgres mirror**: the three additive migrations are included. No live project has been provisioned or migrated here. The current local JSON store remains the primary repository; Supabase mirrors selected writes only.
- **Supabase Storage**: a private ghost replay bucket and access policies must be created and tested before enabling cloud ghost storage.
- **Redis**: the Redis client/room-directory implementation is present, but no live Redis endpoint was supplied or verified. It shares room metadata and presence; it does not enable multi-node simulation.

## 2. QA not performed in this environment
- Physical Android/iOS Safari tests, touch-control ergonomics, WebGL2 performance and thermal profiling.
- Live Supabase Auth signup/sign-in, migrations, RLS ownership tests and Storage upload/download.
- Live Redis integration, reconnect/failover and multi-node room-owner routing.
- WAN tests with independent clients, packet loss, reconnects, process restarts and 8-player rooms.

## 3. Asset limits
- Included original stylised GLB assets: astrolabe landmark, social pavilion, sculptural garden tree and hover-coupe art asset. The Plaza integrates the astrolabe, pavilion and foliage asynchronously with procedural fallbacks.
- The avatar is still procedurally assembled rather than a skinned character GLB. The included coupe asset is not yet integrated into the live vehicle rig.
- This is a stylised browser game, not photorealistic or equivalent to a AAA open-world title. Rigged characters, authored PBR texture sets, animation clips, additional bespoke environment assets and target-device optimisation remain future art work.

## 4. Intentionally out of scope
- Unrestricted public text or voice chat; the game uses emotes and preset quick messages.
- Monetization, payments, loot boxes or pay-to-win stats.
- Arbitrary player-supplied JavaScript, custom shaders or untrusted external asset URLs in Course Studio.


## Update 2026-12-22 (performance and free-tier deploy)
- Startup bundle is ~94 kB gzipped; the 3D engine and Course Studio load only when a player enters the world or opens the studio.
- render.yaml now targets Render's free plan with no disk: player data persists in Supabase `game_state` (requires migration 20261222000004). Production boot fails fast without SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY unless ALLOW_EPHEMERAL_DATA=true.
- /health/ready now reports persistence status and returns 503 if cloud saves fail or this node was fenced.
- Still open: Redis cross-node room routing (keep one instance), live Supabase migration run, device QA, pavilion fix, UI redesign.
