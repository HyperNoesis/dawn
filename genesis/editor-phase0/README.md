# Genesis editor core (Master Plan, Phase 0)

New engine foundation under the current editor. Pure ES modules, no DOM, tested in Node.

```
node editor/tests/run.js      # all editor tests (also run by `npm run test:unit`)
```

| Path | Step | What |
|---|---|---|
| `core/time/ticks.js` | 0.8 / F133 | 240000 ticks per second, exact NTSC rates, frame maths, drop-frame + sub-frame timecode |
| `core/migrate/v4.js` | 0.2 | Project schema v4, pure v2/v3 to v4 migration, `legacyView()` for the current UI, `validateV4()` |

| `core/anim/evaluate.js` | 0.8 | Animatable values, cubic-bezier easing, exact split/window of keyframes |
| `core/timeline/ops.js` | 0.3 / 0.8 | split, trim, move, delete, speed, cut points on a v4 draft |
| `core/commands/` | 0.3 | `patch.js` (diff + inverse), `history.js`, `bus.js` (dispatch, batch, undo/redo, subscribe), `commands.js`, `journal.js` (crash replay) |
| `core/time/vfr.js` | 0.7 | variable-frame-rate table, lookup, constant-rate plan |
| `core/plugins.js` + `plugins/` | 0.5 | manifest check; first ported effect `fx.adjust` |
| `engine/media/` | 0.4 | probe, backend chooser, frame cache, seek planner, originals-only resolver |
| `engine/render/` | 0.5 | `describe.js` (one render path), `gl2.js` (WebGL2), `cpu.js` (reference) |
| `engine/export/plan.js` | 0.6 / 0.9 | segments, preflight, resumable runner, queue, streaming sink |

Golden frames: `node editor/tests/golden/run.mjs` (headless Chromium; skips if unavailable).
Status is tracked in `PHASE0_STATUS.md`; the phone scorecard in `SCORECARD_PHASE0.md`.
