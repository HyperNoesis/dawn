# Genesis Editor: progress log

Branch: `editor` on HyperNoesis/dawn. Plan: `GENESIS_EDITOR_MASTER_PLAN.md` (same folder). Code: `genesis/editor/`.
Run everything with `node genesis/tools/unit/run-all.js` (editor tests run as `editor-core.test.js`).

## 2026-12-12: Phase 0, steps 0.1 to 0.3

### Step 0.1 Make the ground safe: partly done
Done
- The three failing tests were stale, not product bugs, except one decision (below). All 47 `tools/e2e/unit_*.js` and every `tools/unit/*.test.js` now pass.
  - `unit_audio_chain`: `audio-chain.js` now wraps the shared engine (`js/audio/chain.js`, `duck.js`). The test did not load them. Fixed the test.
  - `unit_recorder_mime`: `storage.js` now calls `document.getElementById` at load. The test stub lacked it. Fixed the test.
  - `unit_security_sinks`: **needs your decision.** Live Call used to stop camera and microphone on every socket close. It now keeps them on while an auto-rejoin is pending, and after the retries run out it keeps the camera on and shows a Rejoin button ("Connection lost. Your camera is still on."). I changed the test to describe that rule. I did not change `call.js`. If you want the camera to stop after the retries are used up, that is a one-line change in `scheduleRejoin()` in `js/call.js`.
- 5 migration fixtures frozen in `genesis/editor/tests/fixtures/` (see below).

Not done (needs real devices)
- Scorecard baseline for Genesis and CapCut on the same phone (Part 3).
- The 5 fixtures are **built with the real editor model, not exported from real projects**. Please export 5 real projects from your phone (`.genp`) and we will add them as fixtures 06 to 10.

### Step 0.2 Project schema v4: done
- `core/time/ticks.js`: 240000 ticks per second. Whole ticks per frame for 24, 25, 30, 50, 60 and the NTSC rates. One hour at 29.97 fps drifts by 0 ticks.
- `core/migrate/v4.js`: `toV4()` (v2 or v3 to v4), `toLegacy()` (v4 back to the shape the current editor reads), `validate()`.
- Lossless: anything v4 has no home for yet is carried in a `legacy` bag and restored. Round trip is exact to 1 tick (about 4 microseconds).
- Test `tests/unit/migrate-v4.test.js`: all 5 fixtures round-trip, the old editor's `plan()` returns the same layers at 41 sample times, input is never mutated, v4 to legacy to v4 is identical.
- Where v4 differs from Part 5 section 4: keyframe `ease` is a preset name (`'back'`, `'bz:...'`) or a 4-number array, so old keyframes keep playing the same. A v2 `fx` clip becomes an `adjustment` item holding one effect. Canvas stores `ratio` too.

### Step 0.3 Command bus and history: core done, UI not yet routed
- `core/commands/patch.js`: records edits as patches plus inverse patches. No snapshots.
- `core/commands/bus.js`: `dispatch`, `undo`, `redo`, `history()` (for the visible list), coalescing (a drag is one undo step), subscribers, crash journal (`recover()` replays checkpoint + journal).
- `core/commands/timeline.js`: `clip.split`, `clip.trim`, `clip.delete` (with ripple), `clip.move`, `item.set`, `marker.add`, `marker.remove`, `project.rename`.
- `core/anim/`: easing and `valueAt()`, the one evaluator. Checked against the old editor's `propAt()`.
- Tests: 300-step fuzz of the patch recorder, plus random 150-edit sessions on 3 fixtures that undo all the way back and redo all the way forward. Two deliberate bugs were planted and both were caught.

Still open for 0.3 (so the step stays unticked)
- The current UI still uses its own snapshot undo. Routing every UI edit through the bus happens with the new shells (Phase 1).
- Journal is memory-only; the IndexedDB journal arrives when the bus is wired to the page.
- Not yet in the bus: split/trim of a clip with a speed curve, ripple trim, roll, slip, slide, link and group. They are listed in `timeline.js`.
- Types: plan says JSDoc checked by `tsc --noEmit`; not set up yet.

### Next
1. Export 5 real projects and a phone baseline (you).
2. Step 0.4: media pipeline spike (needs a real low-end phone to measure).
3. Then 0.5 compositor.
