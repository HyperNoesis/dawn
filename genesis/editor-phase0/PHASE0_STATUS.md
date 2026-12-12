# Phase 0 status (Genesis Editor Master Plan)

Updated 12 Dec 2026. Branch `editor-engine-phase0`. Run everything: `node editor/tests/run.js` (also part of `npm run test:unit`).

"Done" in Part 1 needs a check on a real phone. This session had no phone, so each step is **built and tested in Node / headless Chromium**, and the phone check is listed as the remaining gate. Nothing here is wired into the shipped editor UI yet (the UI still speaks v2/v3 through `legacyView()`); that is Phase 1.

| Step | Code state | Evidence | Still needed before ticking |
|---|---|---|---|
| 0.1 Ground safe | **done** | 3 failing tests were stale harnesses, not app bugs: audio chain test loaded a file that now needs `js/audio/*.js`; recorder-mime stub lacked `document.getElementById`; call.js close handler gained rejoin logic (camera and mic still stop). All repo `unit_*` and `tools/unit` tests pass. | Real-phone scorecard (see `SCORECARD_PHASE0.md`); swap in 5 real exported projects |
| 0.2 Schema v4 + migration | **done** | `core/migrate/v4.js`; 5 fixtures round-trip; reverse and speed curves now live in `source.timeMap` | Open 5 real saved projects |
| 0.3 Command bus + history | **done in core** | `core/commands/*`: 30 commands, patch history, drag coalescing, atomic batch, crash journal replay (state and history), undo/redo round-trip for every command type | Route the legacy UI's edits through the bus (Phase 1.2 shell) |
| 0.4 Media pipeline | **core done, device spike pending** | `engine/media/*`: ingest probe (rotation, HDR, VFR), backend chooser (WebCodecs, `<video>` fallback, honest HEVC message), frame cache (closes every frame), keyframe seek planner; 500 random seeks return the exact frame against a mock GOP decoder | Demuxer choice (mp4box.js vs Mediabunny, licence check) and `VideoDecoder` spike on the lowest-end phone. Plugged in behind the `decoder.decodeRange` interface |
| 0.5 GPU compositor | **WebGL2 done, WebGPU pending** | `engine/render/{describe,gl2,cpu}.js`: one pure layer-list function; WebGL2 ping-pong compositor (16-bit float) with transform, opacity, normal/multiply/screen, plugin effect chain; golden frames vs CPU reference differ by at most 1/255 in headless Chromium | WebGPU path; port the 14 effects, 14 transitions and 13 filters into manifests (one effect, `fx.adjust`, is ported as the pattern); run goldens on a real phone GPU |
| 0.6 Export on new engine | **core done** | `engine/export/plan.js`: segment planning (NTSC exact), preflight, resumable job runner, streaming sink holding one segment, queue | Connect `VideoEncoder` + muxer + OPFS writable to `runJob`; 10-minute A/V sync test on a phone; old export stays behind a flag |
| 0.7 Import, VFR (F055) | **core done** | `core/time/vfr.js`: VFR detection, frame lookup, constant-rate resample plan, drift measure | Ingest worker (needs a browser), OPFS |
| 0.8 Timeline editing (F133) | **core done** | `core/time/ticks.js` + `core/timeline/ops.js`: split, trim, move, delete/ripple, speed, cut points; keyframes cut exactly; speed curve and reverse keep the source span | Canvas timeline renderer (Phase 1) |
| 0.9 Beat-CapCut | **tests pass** | B14: kill at 50%, restore queue, resume -> output identical, no segment written twice, resume refused if the edit changed. B22: originals-only resolver plus an automated scan that export modules never touch proxies | B14 on a real killed tab |
| 0.10 Phase gate | **partly** | Regression run green. Scorecard: automated rows filled | Phone rows; re-check CapCut for new features |
