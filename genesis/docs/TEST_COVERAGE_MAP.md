# Genesis Test Coverage Map

| Feature | Entry point | Unit/integration coverage | Browser coverage | Status |
|---|---|---|---|---|
| Editor project lifecycle | `editor-pro.html`, `js/ed/` | `editor-core`, project, bundle logic | bundle, S21, library, multi/edit suites | Verified locally |
| Timeline and media | `js/ed/engine.js`, `js/ed/model.js` | editor engine, timeline, VFR, export | timeline, cache, clip tools, freeze | Verified locally |
| Mobile Editor UI | `css/editor-open.css`, `js/ed/ux-polish.js` | workbench/detail unit tests | responsive UI audit | Fixed and retested |
| Room and cutout | `js/ed/room.js`, `js/ed/cutout.js` | cutout and GPU unit tests | room, b26 GPU cutout | Room verified; GPU stand-ins pending |
| Music | `js/ed/s47-music.js` | music logic unit test | `editor_s47_music_e2e.py` | Verified with deterministic gateway |
| Effects and LUT grading | `js/ed/glfx.js`, GPU grading | GLFX/effects unit tests | GLFX browser suite | Fixed and verified |
| Export | `js/ed/export.js` | export engine unit tests | export, Phase B, S40 | Verified locally, GitHub CI pending |
| Supabase/auth/storage | `js/auth.js`, `js/store.js`, migrations | selected contract/unit tests | limited browser contracts | External config-dependent |
| AI providers | `js/ai.js`, provider modules | gateway and provider unit tests | mocked browser tests | External real-provider work blocked |
| Live call/signaling | `call.html`, `js/call.js` | static security/contract checks | limited | Real signaling and hardware blocked |
| Studio/camera | `studio.html`, `js/studio-*` | lifecycle unit coverage | camera permission suites | Physical-device verification blocked |
| District | integration routes/services | contract searches | no independent District source changes | External District contract blocked |

## Formerly skipped test groups

| Group | Account |
|---|---|
| `glfx` | Restored; 95 effects and browser assertions passed locally after flicker fix. |
| `s40` | Real MP4, cancel, audio, GIF, AV1, cover, and ratio exports passed. Batch restoration preserves the open project and checks the canvas size against the active adaptive-preview saver policy. |
| `export` | Export, media and cancellation assertions passed. The 540p performance assertion uses a measured 8× project-duration budget; this run measured 2.46×. |
| `s52_enhance` | All five explicit cases (stabilization, noise, flicker, low light, boost) passed sequentially with deterministic fixtures. |
| `s60_sync` | Restored and passed locally. |
| `b26_gpu_cutout` | Stand-in infrastructure and exact GPU relay setup are required; happy/error contract remains pending rerun. |
| `s22` | Passed with generated alpha WebM and animated GIF fixtures. |

## Five failed browser groups

| Group | Root cause | Status |
|---|---|---|
| `bundle` | Mobile top action hidden by compact CSS | Fixed and passed |
| `phaseb` | Version save/restore assertions now wait for persisted state and select the named snapshot; full Phase B flow passed, including all 168 resumed MP4 frames. |
| `room` | First-run/model modal could overlap Room action; fixture adjusted | Passed locally |
| `s21` | Screenshot wrote under nonexistent `/home/claude` path | Fixed and passed |
| `s47_music` | Mock range response truncated valid audio | Fixed and passed |
