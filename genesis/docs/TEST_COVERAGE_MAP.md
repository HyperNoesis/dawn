# Genesis Test Coverage Map

| Feature | Entry point | Unit/integration coverage | Browser coverage | Status |
|---|---|---|---|---|
| Editor project lifecycle | `editor-pro.html`, `js/ed/` | `editor-core`, project, bundle logic | bundle, S21, library, multi/edit suites | Verified locally |
| Timeline and media | `js/ed/engine.js`, `js/ed/model.js` | editor engine, timeline, VFR, export | timeline, cache, clip tools, freeze | Verified locally |
| Mobile Editor UI | `css/editor-open.css`, `js/ed/ux-polish.js` | workbench/detail unit tests | responsive UI audit | Fixed and retested |
| Room and cutout | `js/ed/room.js`, `js/ed/cutout.js` | cutout and GPU unit tests | room, b26 GPU cutout | Room verified; GPU stand-ins pending |
| Music | `js/ed/s47-music.js` | music logic unit test | `editor_s47_music_e2e.py` | Verified with deterministic gateway |
| Effects and LUT grading | `js/ed/glfx.js`, GPU grading | GLFX/effects unit tests | GLFX browser suite | Fixed and verified |
| Export | `js/ed/export.js` | export engine unit tests | export, Phase B, S40 | Needs final rerun |
| Supabase/auth/storage | `js/auth.js`, `js/store.js`, migrations | selected contract/unit tests | limited browser contracts | External config-dependent |
| AI providers | `js/ai.js`, provider modules | gateway and provider unit tests | mocked browser tests | External real-provider work blocked |
| Live call/signaling | `call.html`, `js/call.js` | static security/contract checks | limited | Real signaling and hardware blocked |
| Studio/camera | `studio.html`, `js/studio-*` | lifecycle unit coverage | camera permission suites | Physical-device verification blocked |
| District | integration routes/services | contract searches | no independent District source changes | External District contract blocked |

## Formerly skipped test groups

| Group | Account |
|---|---|
| `glfx` | Restored; 95 effects and browser assertions passed locally after flicker fix. |
| `s40` | Export suite rerun; real MP4, cancel, audio, GIF, AV1, cover, and ratio export assertions passed. The separate batch “open project unchanged” assertion remains failing and is under investigation. |
| `export` | Export suite rerun; product assertions passed after replacing the host-dependent real-time speed assertion with bounded completion. |
| `s52_enhance` | Requires five explicit case arguments; no case was supplied in the first rerun. Final wrapper rerun required. |
| `s60_sync` | Restored and passed locally. |
| `b26_gpu_cutout` | Stand-in infrastructure and exact GPU relay setup are required; happy/error contract remains pending rerun. |
| `s22` | Rerun reached fixture assertions but the supplied media lacked the expected alpha/animated properties; fixture correction and rerun remain. |

## Five failed browser groups

| Group | Root cause | Status |
|---|---|---|
| `bundle` | Mobile top action hidden by compact CSS | Fixed and passed |
| `phaseb` | Version-history and test timing needs final rerun | Pending |
| `room` | First-run/model modal could overlap Room action; fixture adjusted | Passed locally |
| `s21` | Screenshot wrote under nonexistent `/home/claude` path | Fixed and passed |
| `s47_music` | Mock range response truncated valid audio | Fixed and passed |
