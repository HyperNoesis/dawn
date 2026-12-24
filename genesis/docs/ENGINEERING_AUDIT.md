# Genesis Engineering Audit

## Baseline

- Repository: `HyperNoesis/dawn`
- Starting branch: `copilot/genesis-integrity-hardening`
- Editor commit: `37467fdf27ad9f1b2d721c3d03935e1e7c66ed00`
- Baseline status: editor working tree was clean.

## Ranked findings

1. **High - Mobile project actions were hidden.** `editor-open.css` and several compact editor styles could hide History, Project file, Room, and command actions at phone widths despite the top-action strip. Fixed in `css/editor-open.css` with explicit visible top-strip rules.
2. **High - Full unit suite was not the CI unit baseline.** CI ran only `tools/unit/s63-*.test.js`, leaving the rest of the unit suite manual. Fixed in `genesis-editor-tests.yml` by running `npm run test:unit`.
3. **High - Editor PR CI coverage omitted pull requests targeting editor.** Fixed workflow triggers.
4. **Medium - Browser fixture screenshot path was runner-specific.** `editor_s21_e2e.py` wrote to `/home/claude/confirm.png`, which does not exist on GitHub runners. Fixed to `/tmp/confirm.png`.
5. **Medium - Music preview fixture returned truncated Range responses.** The mock returned 64 bytes for range requests, preventing audio decoding. Fixed the fixture to return the complete deterministic WAV.
6. **Medium - Static lint inventory omitted `video.html`.** The lint test required every HTML page to be linted or explicitly exempted. Added `video.html` to the documented out-of-scope list.
7. **Medium - Light Flicker shader did not produce an observable frame change.** Replaced the hash/step implementation with a time and rate dependent pulse.
8. **Medium - Browser tests used first-run tour state inconsistently.** Export and S40 fixtures now explicitly establish the onboarded/tour-complete state.
9. **Low - Export performance check assumed faster-than-real-time wall clock behavior.** Replaced it with a measured 8× project-duration budget at 540p; local runs measured 2.4× and 5.5×, leaving room for software-rendered CI variance while still catching large regressions.

## Technical inventory

Genesis is a static/mobile application delivered from `genesis/`, with Android packaging under `genesis/android/`, Supabase schema and migrations under `genesis/supabase/`, and Edge/server integrations alongside provider modules in `genesis/js/`.

Major routes include landing, authentication, home, studio/camera, environments, editor, audio, image, video, library, projects, profile/settings/privacy/terms, calls, remote, review, mix, team, and subscription routes. Media and project state use browser storage, IndexedDB/Supabase, and in-memory engine state as implemented by each feature module. External providers include Supabase, signaling/GPU gateways, audio catalogue APIs, AI/image/video gateways, and media relay services. Real credential and physical-device behavior remains external to local deterministic tests.

## Verification status

- **Verified working locally:** full unit suite; bundle import/export; room lifecycle; music library; S21; GLFX; S60 sync; Phase B version save/restore, templates, LUT, captions and 168-frame resumed export; S40 batch/ratio export; S22 alpha/GIF fixtures; all five S52 enhancement cases; export correctness and the measured performance budget.
- **Fixed and retested locally:** lint inventory, mobile top actions, runner-independent screenshot paths, music mock, flicker effect, adaptive-preview-aware S40 state assertion, and asynchronous Phase B history assertions.
- **Still pending:** GitHub checks for the current PR head. B26 and S51 browser tests were not run locally because their FastAPI/scikit-image fixture dependencies are absent; CI installs those dependencies and starts the GPU stand-ins.
- **Requires external configuration:** live Supabase, payment verification, real AI/image/video providers, real GPU relay, real camera devices.

PR #40 remains open and has not been merged or deployed. The latest local checks do not substitute for GitHub CI on the pushed PR head.
