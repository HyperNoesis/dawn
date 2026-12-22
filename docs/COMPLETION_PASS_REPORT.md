# Completion pass, 22 December 2026

## Fixed
1. Rematch results (XP, records, ratings) were silently discarded: the match id was reused.
2. After a page refresh and reconnect, the server rejected all input until the old sequence number was passed.
3. Input backlog after a network burst stayed as permanent lag; it is now capped at 3 frames without losing button presses.
4. A client that stopped sending (hidden tab) kept running; input now neutralises after 1 s.
5. Wall-run only worked on two wall faces, and wall-jump could push into the wall depending on facing.
6. Circuit DNF placement and XP input ignored completed laps (placement fixed; XP is still per checkpoint in the current lap).
7. Co-op could be finished with no relics. All relics are now required (design change), and reached bridges stay raised so nobody is stranded.
8. A host leaving mid-match left the room with no one able to rematch; rematch now removes departed players.

## Verified here
- Node 22 test files: all pass (31 original, 4 new in tests/completion_fixes.test.ts).
- A search bot using the real physics finished all six official courses, three sample Daily Rift seeds, and reached each co-op relic.
  It shows the routes are possible, not that they feel good.
- Test libraries differed from the lockfile (zod 3 instead of 4, Express 5 instead of 4; redis and dotenv stubbed).

## NOT run (package installs were unavailable)
- npm ci, npm run lint, npm run build, browser play, mobile checks. The App.tsx and districtScene.ts edits are uncompiled.

## Still open from the brief
Rigged animated characters (character GLBs sit unused in public/assets/kit), coupe integration, environment art pass,
audio identity, quality presets, Course Studio end-to-end QA, live Supabase/Redis verification, device QA,
single canonical persistence design.

## World pass (later the same day; supersedes the "NOT run" section above)
- Added CC0 KayKit models (public/assets/world, licences alongside): floating islands, ruins, forests, mountains, clouds, city parks.
- Camera now pulls in front of walls instead of hiding the player behind them.
- Jade Sanctuary no longer shows city towers.
- npm ci, tests, lint and build now run. Plaza, First Light, Daily Rift, Solaris Loop and Jade Sanctuary were viewed in headless Chromium (dev mode), before the tower removal.
- Not checked: camera fix by play, other courses, production bundle in a browser, real phones, frame rate.
- Next: reduce the 3D engine download (about 1.66 MB gzipped) using deep Babylon imports.

## Upgrade pass
- Engine download cut from about 1.86 MB to 0.77 MB gzipped (main, scene and shared chunks) (deep Babylon imports plus explicit side-effect imports in districtScene.ts). A missing one shows up only at runtime, so view each mode after changing imports.
- Added particle effects (jump, landing, dash, boost, checkpoint, finish; off with reduced motion), drifting clouds, a generated background melody, ring spawn markers.
- Course Studio: a new course no longer fails the checksum rule that kept Publish disabled.
- Viewed in headless Chromium with a test-mode build (guest sign-in): Plaza, First Light (desktop and phone size), Solaris Loop, Jade Sanctuary, Course Studio.
- Not checked: publishing a course end to end, hearing the audio, watching the particles in motion, other courses, real phones, frame rate.
