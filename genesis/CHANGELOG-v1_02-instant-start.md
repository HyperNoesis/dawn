# v1.02 — Instant start (no black stage, no waiting on models)

## Root causes found
1. `flags.json` had `ultraDefault: 1`. That made UltraMatte (PP-MattingV2 + EdgeTAM, about 65 MB, several models) the engine Start waits for. `startCamera` only starts the render loop after the engine initialises (15 to 180 s timeouts), so the stage stayed black or on the raw camera for minutes.
2. On phones, Start used the light MediaPipe engine, but `MatteEngines.validateProvider('genesis-hybrid-tam', mediapipe)` demands EdgeTAM. It threw, `modelFailedKeepCamera` ran and the loop never started: "studio not working even though models are there".
3. Even with a ready engine, the first frame waited for one full inference before anything was drawn.

## What changed (4 implementation files, `app.js` untouched)
- `js/instant-start.js` (new): replaces `VS.MediaPipeSegmentationProvider` with an instant provider. `initialize()` returns within 450 ms. The first tick draws the person over the chosen background using a soft head-and-shoulders prior, then the real engine takes over with a 0.35 s cross-fade. A failed engine download retries (1.5 s, 5 s, 12 s). It also makes `validateProvider` accept the instant provider and holds heavy-engine dependency loads until the live picture has settled (about 2 s after the first real mask).
- `js/flags.js`: `ultraDefault` default 0, and it loads the shim before `app.js` on the Studio page (no `studio.html` edit needed).
- `flags.json`: `ultraDefault: 0`.
- `sw.js`: bumps the shell cache to v168 and precaches `js/instant-start.js`, so installed clients replace stale cached assets.

## Segmentation upgrade path (unchanged engines, new order)
Instant light engine, then the existing background upgrade tests UltraMatte, Hybrid, PP-MattingV2 and MODNet one by one and promotes the first whose measured time fits the live budget. The shim sets `vs_auto_experimental=1` (only if unset, and not on Save-Data or 2G/3G) so these experimental routes are allowed to be tested. Nothing is declared approved: no engine has phone evidence yet.

## Switches
- `?instant=0` in the URL or `localStorage.vs_instant = 0`: old behaviour.
- `localStorage.vs_auto_experimental = 0`: stop probing experimental engines.
- `VS.InstantStart.status()` in the console shows prior/real frame counts and engine load time.

## Verified / not verified
Verified in headless Chrome with a stubbed engine: shim ordering, instant initialize (451 ms vs 1200 ms engine), immediate first mask, prior shape and aspect, cross-fade, retry after failure, router patches, kill switch. NOT verified: the full Studio with the real camera, real MediaPipe files and a physical phone.