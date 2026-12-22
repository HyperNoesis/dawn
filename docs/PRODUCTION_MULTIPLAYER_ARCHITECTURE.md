# Production Multiplayer Architecture — The District

## Executive decision

The game simulation is authoritative and room-scoped. A room is owned by exactly one game process for its lifetime. Redis is a coordination plane, not a simulation database and not a magic WebSocket router. The Redis adapter in this release provides expiring room leases, a shared room directory, cross-node presence events, and health reporting. It does **not** yet move a connected player or an active room between processes.

Therefore the honest deployment target for this build is a **single game-server instance per region** with Redis enabled for shared coordination and future scale-out. Do not deploy two public game-server instances behind an ordinary round-robin load balancer and assume that rooms, parties, queues, profiles, or WebSocket sessions are shared.

## Runtime planes

1. **Realtime simulation plane** — Node.js process, WebSocket endpoint `/ws`, authoritative `GameRoom` instances, 30 Hz simulation, server-side validation, input rate limits, room capacity limits. A room never has two writers.
2. **Coordination plane** — Redis. `genesis:district:v2:room:<id>` stores a short-lived room lease; `:rooms` indexes leases; `:room:events` distributes room upsert/removal; `:presence:<user>` is an expiring online lease; `:presence:events` propagates presence changes. A 15-second refresh maintains a 45-second room TTL; presence has a 50-second TTL and is refreshed on authenticated presence changes. Redis loss is visible in readiness.
3. **Identity plane** — Supabase Auth JWTs. The game server validates the bearer token; the service-role key is server-only. Standalone development sessions are disabled in production. `GAME_SESSION_SECRET` must be at least 32 characters and must be identical across all server replicas when signed room tokens are used.
4. **Durable data plane** — Supabase Postgres for profiles, match results, course versions, social graph, moderation and ratings. Object storage for ghost replay payloads. Local JSON/disk adapters are development-only and are not safe as shared multi-replica persistence.
5. **Delivery plane** — HTTPS/WSS edge, TLS, explicit origin allow-list, health probes, structured logs, metrics, alerting and controlled rollouts.

## Scale-out design required before adding a second game node

Use a **room-owner model**. The directory entry is a lease, not a lock. A production allocator must atomically claim room ownership with Redis `SET NX PX` (or a Lua compare-and-set script), renew the lease, and fence stale owners with a monotonically increasing owner epoch. Clients must connect to the owner endpoint or to a gateway that routes by `roomId`. A node that does not own the room must never simulate it.

Required next components:
- A region-aware matchmaking allocator that queries the directory, reserves capacity atomically, and selects the owner node.
- A signed short-lived room ticket containing user ID, room ID, owner node, region, owner epoch, expiry and nonce. The destination verifies it before joining.
- A WebSocket gateway or explicit owner redirect/reconnect flow. Sticky sessions alone are insufficient because they do not guarantee that the room owner and socket ingress are the same process.
- Cross-node party and matchmaking state in Redis/Postgres, with atomic membership transitions and idempotency keys.
- A durable profile and match-result repository with transactional writes. Do not use per-node JSON files for live production state.
- Node drain protocol: stop allocation, notify clients, finish or migrate rooms, release leases, then terminate.
- Owner crash recovery policy: expire lease, mark match abandoned or recover from a deliberate room snapshot. Never let two owners simulate the same match after a network partition.

## Failure behaviour

- Redis unavailable: node does not report ready when Redis is configured; it must not silently claim multi-node readiness.
- Supabase unavailable: authenticated persistence operations must fail visibly and retry only with bounded backoff/idempotency; do not silently acknowledge competitive result writes.
- Owner process lost: clients reconnect and receive a clear room-expired result unless a verified snapshot/recovery path exists.
- Stale room lease: remove from directory after TTL; never infer that a room is joinable only because a stale listing exists.
- Client sends: validate schema, payload size, message frequency, ownership and state transitions server-side.

## Security baseline

- Production startup fails without a 32+ character session secret and explicit allowed HTTPS origins.
- Development session endpoint is not exposed in production; standalone HMAC identities are not accepted in production.
- Never place `SUPABASE_SERVICE_ROLE_KEY`, Redis credentials, JWT secrets or ghost storage credentials in `VITE_*` variables or client bundles.
- Use RLS on every exposed Supabase table. Public leaderboard projection should not expose private user fields or storage object keys.
- Apply request limits, WebSocket limits, input validation, abuse reporting, moderation and retention policies before public launch.

## Capacity and operational targets (initial hypotheses, not measured guarantees)

- Keep rooms small: plaza 12, Rift Run 8, Circuit 8, co-op 4.
- Keep one region's authoritative simulation on one owner process per room.
- Begin with a single instance and a modest closed beta. Load test 2, 4 and 8 real clients per room, then ramp total concurrent rooms while watching event-loop delay, CPU, heap, outbound bandwidth, tick drift, p95/p99 message latency and reconnect rate.
- Do not advertise a player-concurrency number until a repeatable WAN load test has measured it on the actual deployment plan and region.

## Readiness checklist before public production

- [ ] Redis managed instance provisioned; `REDIS_URL` secret injected; connection and TTL behaviour verified under restart.
- [ ] Supabase staging project configured; migrations applied and reviewed; JWT issuer/audience/key rotation tested; service-role key server-only.
- [ ] Shared durable store replaces local JSON for profiles, social graph, ratings and match results.
- [ ] Ghost object storage bucket private; signed upload/download and lifecycle policy tested.
- [ ] Room-owner allocator, fencing, room tickets and gateway/redirect routing implemented and tested before multiple game nodes.
- [ ] Two-node fault tests: node kill, Redis restart, duplicate join, stale lease, partition, reconnect and room-owner race.
- [ ] WAN tests with real clients and packet loss/jitter; verify authoritative state and anti-cheat boundaries.
- [ ] Monitoring, alerting, backups, restore drill, incident runbook and rollback path in place.

## What this release actually implements

- Redis v5 client integration, connection startup, room lease writes/refresh/expiry, shared room directory cache, cross-node presence propagation, event publishing, graceful shutdown and readiness visibility.
- Production guardrails for session secret, explicit origins and disabling the standalone development session route/token acceptance.
- More restrictive RLS for profile and run rows.

## What remains deliberately incomplete

- Redis-backed atomic matchmaking and party state.
- Room-owner reservation, fencing epochs, signed owner tickets and gateway routing.
- Supabase-backed replacement of every local store operation and transactional result pipeline.
- Full deployment, live secrets, load testing and multi-node failure testing.

These are release blockers for a multi-node public launch, not optional polish.
