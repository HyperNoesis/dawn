# Automated Test Report — Genesis: The District (v2)

**Date**: 2026-12-22
**Command**: `npm test` (`tsx --test tests/*.test.ts`)
**Result**: **30 / 30 passed** (7 suites, 0 failed, 0 skipped, duration ~3.48 s)
**Typecheck**: `npm run lint` (`tsc --noEmit`) — **Passed (exit code 0)**
**Production Build**: `npm run build` (`vite build`) — **Passed**

## Suite Breakdown

1. **Course Manifest Validation & Daily Rift Determinism** (5/5 passed)
   - Official `FIRST LIGHT v1` manifest & checksum validation
   - `THE PLAZA` hub manifest validation without finish trigger
   - Tampered manifest checksum detection
   - Unreachable required route node detection
   - Deterministic Daily Rift manifest per UTC dateKey

2. **Pairwise Elo Rating Formula** (3/3 passed)
   - Provisional `K=32` positive/negative rating deltas
   - Post-provisional `K=20` adjustment after 10 ranked matches
   - DNF ordering after finishers by highest checkpoint reached

3. **Shared Movement Core** (8/8 passed)
   - Target ground speed & clean release stopping
   - Diagonal input normalization
   - Coyote window & no mid-air double jumping
   - Server-side dash cooldown enforcement
   - Countdown phase freeze
   - Kill-plane respawn at start
   - Bit-identical deterministic replay output
   - Checkpoint skip rejection at finish trigger

4. **Authoritative Multiplayer Server Integration** (7/7 passed)
   - Unauthenticated action & invalid token rejection
   - Two concurrent players visible in The Plaza + friend-only invite enforcement
   - Two-player matchmaking into authoritative `RiftRunRoom` + reconnect within grace window
   - Idempotent match result writes (no double XP) + server-locked cosmetics (`403`)
   - Custom course draft validation, save, and immutable versioned publish
   - Upgraded `/api/config` (`plazaCapacity: 12`, `circuitCapacity: 8`, `unknownCoopCapacity: 4`), `/api/courses/discover` (6 official courses), and honest `/api/infra/status`
   - Live WebSocket joins into `circuit_trial` (`solaris_loop`, `lapsTotal: 3`) and `unknown_coop` (`jade_sanctuary`, `coopState.totalRelics: 5`)

5. **Upgraded Movement Core & Flow System** (5/5 passed)
   - All 6 official courses pass full `validateCourseManifest` validation
   - Slide burst, Slide-Jump momentum carry & vertical impulse boost, Flow tier thresholds (0–3)
   - Wall-Run engagement on `wallrun` surfaces and Wall-Jump perpendicular kick
   - Boost Pad velocity surge and automatic Ledge Vaulting
   - Conditional co-op bridge collision gating (`requiresSwitchId`)

6. **The Circuit Vehicle Physics** (1/1 passed)
   - Throttle acceleration, boost pad surge, drift engagement + mini-turbo charge/release, curb deflection/scrub, and 3-lap completion progression

7. **DistrictStore v2 Discovery, Favorites, Cosmetics & Infra Status** (1/1 passed)
   - All 6 official courses registered
   - `discoverCourses()` category filter & search
   - `toggleFavoriteCourse()` persistence
   - `vehiclePaint` standard unlock vs veteran XP lock enforcement
   - Honest `getInfraStatus()` adapter reporting

## Not Verified in This Environment (Honest Scope)
- Physical Android / iOS Safari device touch controls, WebGL2 FPS profiling, and low-memory handling
- Live deployed Supabase Postgres migrations, RLS policy tests against real Supabase Auth JWTs, and Supabase Storage bucket upload/download
- Live Redis integration, multi-node room-owner routing and pub/sub failover (driver implementation is included, but no Redis service was supplied here)
- Sustained 8–12 player real-network WAN jitter/packet-loss load testing


## v2.1 Visual-Pass Verification Addendum
- All 43 TypeScript/TSX source files were parsed with the installed TypeScript transpiler after the visual-pass edits; **0 syntax diagnostics** were reported.
- Full `npm install`, typecheck, production build and automated test rerun were **not completed in this environment**: dependency installation exceeded the available command window and `node_modules` was not produced.
- The 30/30 test result above is the report supplied inside the uploaded v2 source ZIP. It is preserved as historical source evidence and is **not** represented as a fresh v2.1 test run.
- Before release, run `npm install`, `npm test`, `npm run lint`, and `npm run build`; then inspect the high/balanced/low presets and test multiplayer on physical target devices.


## Final integrated-package verification note
The deployable ZIP also adds production Supabase email/password authentication and Render/Docker deployment files. A fresh full build/test pass for that final package was not possible because npm dependency installation timed out in the packaging environment. The historical 30/30 result above applies to the earlier tested source revision only.
