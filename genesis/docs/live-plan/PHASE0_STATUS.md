# Phase 0 status (2 January 2027)

| Step | State | How checked |
|---|---|---|
| 0.1 Branch and deploy | Preview = `genesis-ultramatte-test.onrender.com`, which already auto-deploys `editor`. Nothing merged to `main`. **Done.** | John opened it on his phone and it is fine (2 January) |
| 0.2 Invite survives sign-up | Code done. **Not ticked**: the four paths pass with a stand-in Supabase only. | `tests/live_invite_e2e.py`, `tools/unit/auth-return.test.js` |
| 0.3 Short codes, 4-person cap | Done. | `tools/unit/meet-core.test.js`, `server/signaling-server.test.js` |
| 0.4 Accounts | **Done.** The three LiveKit values are in Supabase Vault and a test token joined a room. | VERIFIED: `live-check` on the live project |
| 0.5 Test base | Done. Two browsers join a local LiveKit server with fake camera and mic, in CI. | `tests/live_room_e2e.py`; CI "Genesis Live tests" passed on `b23fc938` |

Baseline: `tools/unit/project-v3.test.js` fails before and after this work (P6).

## Group room, up to 100 (asked for by John, ahead of Phase 1)

`live.html`: invite link, mute, camera, flip, pages of 9 (phone) and 25 (laptop). A slice of 1.3 to 1.5, **none ticked**.

- VERIFIED locally: 12 browsers in one room (`tests/live_group_e2e.py`); with the real token claims, 100 join and the 101st is refused.
- VERIFIED: the function `live-token` is deployed (JWT check on) and matches the repo. Genesis Live tests pass in CI.
- **NOT APPLIED:** migration `20270102_live_token_limit.sql` (the approval prompt was cancelled by the app). John runs it in the SQL Editor.
  Until then Join says calls are not available.
- UNVERIFIED: against LiveKit Cloud, and on two real phones on different networks.
- Not built yet: waiting room, remove/mute others, chat, recording. Anyone signed in who has the code can join.
- LiveKit free plan: 100 people at once across all rooms, 5,000 participant-minutes a month. One full room of 100 uses the month in 50 minutes.
- Supabase Site URL: `https://genesis-studio.onrender.com` (no wildcard). John had overwritten it; asked to restore it.

## Re-check (2 January 2027, on `17ff5857`)

No code changes were needed. Still open at that time: 0.1, 0.2 and 0.4, each waiting on John.

- VERIFIED: `auth-return`, `meet-core`, `sw-precache`, `single-client`, the signalling test, `live_invite_e2e.py` and `live_room_e2e.py` pass.
- VERIFIED: `scripts/build-site.sh` copies `call.html`, `return-to.js` and the LiveKit client. Render reports `17ff5857` live on the preview.
- VERIFIED: in `tools/unit/`, only `project-v3.test.js` fails (the baseline, P6).
- UNVERIFIED at that time: the served page, real Supabase email and Google returns, and the LiveKit Cloud secrets.

## Checked on the live Supabase project (2 January 2027)

- VERIFIED: `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` are in Supabase Vault, and a test token connects (0.4).
- Step 1.2 must read them with `public.livekit_config()` (service role only), not `Deno.env`.
- VERIFIED: `anon` and `authenticated` are refused by `livekit_config()`.
- VERIFIED: neither preview address below is on the Auth redirect allow-list (0.2 stays open).
- VERIFIED: Render reports `d85fb3b9` live on `genesis-ultramatte-test`, and fetching `/call.html` returns the call page.
- UNVERIFIED: the phone check (0.1) and the four invite paths (0.2).
- `live-check` (Edge Function, temporary) reports these without showing any secret. Delete it once 0.2 is ticked.

## Corrections to the plan

- **P3 and P8 do not apply to the live server.** Render's `genesis-signaling` deploys from the repo `HyperNoesis/Studio`, whose server has
  no room-code check, no origin check and no `max`. The stricter server in `genesis/server` is not deployed. The page now enforces the
  6-character code and the 4-person cap itself.

## Your steps

**For 0.2** (Supabase > project `genesis-studio` > Authentication > URL Configuration > Redirect URLs), add:

- `https://genesis-ultramatte-test.onrender.com/**`
- `https://genesis-studio.onrender.com/**`

Without these, email links fall back to the Site URL and the invite is lost when the link opens in another browser.
Then, on the phone, open a `call.html?room=...` link while signed out and try each way in.
