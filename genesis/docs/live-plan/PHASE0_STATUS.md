# Phase 0 status (2 January 2027)

| Step | State | How checked |
|---|---|---|
| 0.1 Branch and deploy | Preview = `genesis-ultramatte-test.onrender.com`, which already auto-deploys `editor`. Nothing merged to `main`. **Open `/call.html` once on the phone, then tick.** | Render reports `d85fb3b9` live and `/call.html` fetches; not yet opened on the phone |
| 0.2 Invite survives sign-up | Code done. **Not ticked**: the four paths pass with a stand-in Supabase only. | `tests/live_invite_e2e.py`, `tools/unit/auth-return.test.js` |
| 0.3 Short codes, 4-person cap | Done. | `tools/unit/meet-core.test.js`, `server/signaling-server.test.js` |
| 0.4 Accounts | **Done.** The three LiveKit values are in Supabase Vault and a test token joined a room. | VERIFIED: `live-check` on the live project |
| 0.5 Test base | Done. Two browsers join a local LiveKit server with fake camera and mic, in CI. | `tests/live_room_e2e.py`; CI "Genesis Live tests" passed on `b23fc938` |

Baseline: `tools/unit/project-v3.test.js` fails before and after this work (P6).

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
