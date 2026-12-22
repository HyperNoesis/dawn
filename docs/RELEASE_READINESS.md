# Release Readiness — 22 December 2026

## Implemented in this package
- Single-process authoritative WebSocket game server and full District client.
- Plaza, Rift Run, Circuit, Unknown co-op, Course Studio, discovery, social, profiles, leaderboards, ghost replay and progression code.
- Original stylised GLB asset kit integrated into Plaza with procedural fallback.
- Redis 5 client lifecycle and shared room-directory/presence metadata adapter.
- Production startup guards and production Supabase email/password sign-in and account creation UI.
- Render single-instance persistent-disk Blueprint and Dockerfile.

## Verification status for this final package
- ZIP integrity check: performed after packaging.
- Full dependency install: not completed in this environment; npm registry resolution timed out. No npm lockfile is included, so the first network-enabled install resolves dependencies from the ranges in `package.json`; generate and commit `package-lock.json` from a successful staging build before a stable public release.
- Full TypeScript typecheck, production build and automated test rerun: not performed for this final package because dependencies were not installed.
- The earlier source ZIP reported 30/30 tests, lint and production build passing at that earlier revision. That result is historical, not a fresh validation of the integrated package.
- Supabase Auth / migrations / RLS / Storage: not live-tested; no project credentials were supplied.
- Redis: integration code present, but no live endpoint supplied or tested.
- Two-node WebSocket room routing: not implemented.
- Mobile-device and WAN/load/fault testing: not performed.

## Release decision
**Deployable single-instance closed-beta package, subject to Supabase configuration and a successful host build. Not a verified public production release and not a horizontally scaled multiplayer deployment.**

Before inviting external players, deploy to a staging service, verify the health endpoints, create and sign in with a test account, test two independent devices, inspect data persistence after restart, and run the automated suite in the network-enabled build environment.
