# Genesis editor core (Master Plan, Phase 0)

New engine foundation under the current editor. Pure ES modules, no DOM, tested in Node.

```
node editor/tests/run.js      # all editor tests (also run by `npm run test:unit`)
```

| Path | Step | What |
|---|---|---|
| `core/time/ticks.js` | 0.8 / F133 | 240000 ticks per second, exact NTSC rates, frame maths, drop-frame + sub-frame timecode |
| `core/migrate/v4.js` | 0.2 | Project schema v4, pure v2/v3 to v4 migration, `legacyView()` for the current UI, `validateV4()` |

Status is tracked in `PHASE0_STATUS.md`.
