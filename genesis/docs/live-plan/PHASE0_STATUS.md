# Phase 0 status (2 January 2027)

| Step | State | How checked |
|---|---|---|
| 0.1 Branch and deploy | Preview = `genesis-ultramatte-test.onrender.com`, which already auto-deploys `editor`. Nothing merged to `main`. **Open `/call.html` once on the phone, then tick.** | Render reports the `b23fc938` deploy live; page not opened |
| 0.2 Invite survives sign-up | Code done. **Not ticked**: the four paths pass with a stand-in Supabase only. | `tests/live_invite_e2e.py`, `tools/unit/auth-return.test.js` |
| 0.3 Short codes, 4-person cap | Done. | `tools/unit/meet-core.test.js`, `server/signaling-server.test.js` |
| 0.4 Accounts | LiveKit Cloud project created. **Open:** add the three secrets in Supabase, then join with a test token. | UNVERIFIED: no connection to LiveKit Cloud yet |
| 0.5 Test base | Done. Two browsers join a local LiveKit server with fake camera and mic, in CI. | `tests/live_room_e2e.py`; CI "Genesis Live tests" passed on `b23fc938` |

Baseline: `tools/unit/project-v3.test.js` fails before and after this work (P6).

## Re-check (2 January 2027, on `17ff5857`)

No code changes were needed. Still open: 0.1, 0.2 and 0.4, each waiting on John.

- VERIFIED: `auth-return`, `meet-core`, `sw-precache`, `single-client`, the signalling test, `live_invite_e2e.py` and `live_room_e2e.py` pass.
- VERIFIED: `scripts/build-site.sh` copies `call.html`, `return-to.js` and the LiveKit client. Render reports `17ff5857` live on the preview.
- VERIFIED: in `tools/unit/`, only `project-v3.test.js` fails (the baseline, P6).
- UNVERIFIED: the served page, real Supabase email and Google returns, and the LiveKit Cloud secrets.

## Checked on the live Supabase project (2 January 2027, on `d85fb3b9`)

- VERIFIED: none of `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` is set yet (0.4 stays open).
- VERIFIED: neither preview address below is on the Auth redirect allow-list (0.2 stays open).
- VERIFIED: Render reports `d85fb3b9` live on `genesis-ultramatte-test`, and fetching `/call.html` returns the call page.
- UNVERIFIED: that a test token connects to LiveKit Cloud, and the phone check (0.1).
- `live-check` (Edge Function, temporary) reports both settings without showing any secret. Delete it once 0.2 and 0.4 are ticked.
- Quickest way for 0.4: paste the three `NAME=value` lines together into the first Key box under Edge Functions > Secrets, then Save.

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

**For 0.4**

1. Create a free project at <https://cloud.livekit.io>.
2. In the project settings copy the project URL (`wss://...livekit.cloud`) and create an API key and secret.
3. Supabase > Edge Functions > Secrets: add `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`. Never put them in the repo or a chat.
4. Test: make a token in the LiveKit dashboard, open <https://meet.livekit.io>, choose **Custom**, paste the URL and token.
   This checks the LiveKit project. The Supabase secrets are first used in step 1.2.
