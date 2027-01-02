# Phase 1 status (2 January 2027)

Push 1 (client): protocol, permissions, store, device pickers, mic meter, speaker view, pin, hands, reactions, low data, weak-network badge, private chat, rejoin.

Push 2 (server): `live_sessions`, `live_participants`, `live_messages` (`20270103_live_sessions.sql`); `live-token` now does saved chat, admit all, lock, co-host, chat off and end for all. `live-admin` from the plan is folded into `live-token`, so there is one function to deploy. Only the host can reopen an ended link.

VERIFIED locally: live unit tests; migration on Postgres 16, applied twice; `tests/sql/live_rls.sql`; `db.mjs` through PostgREST 12; the host-tool half of `tests/live_group_e2e.py`. The 10-person half fails the mic-count check in a one-CPU sandbox, with and without push 2.

**Not deployed.** Until both steps run, the site keeps the push 1 behaviour (no new buttons):
1. Apply `supabase/migrations/20270103_live_sessions.sql`.
2. Deploy `live-token` with all three files (`index.ts`, `core.mjs`, `db.mjs`), JWT check on.

UNVERIFIED: LiveKit Cloud, real phones. Phase gate (45 minutes, phone plus laptop) is open.
