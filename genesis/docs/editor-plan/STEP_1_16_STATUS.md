# Step 1.16 status: video effects (F454, F455, F457)

Built in the live app (`js/ed/`). Plan box NOT ticked.

- F454 per-effect controls: `M.FX_PARAMS` table in `model.js`, values in `clip.fxp`. Defaults equal the old hard-coded numbers; default values are not stored, so old projects look identical. Panel builds controls from the table; "Reset effect settings".
- F455 stacking: "Add another effect on top" creates an overlapping fx clip on its own lane (`M.stackFx`); effects draw bottom lane to top lane.
- F457 one-layer effects: `clip.target = clipId`. Targeted effects run on that clip's layer canvas before compositing (`_tfx`, also for both sides of a transition); the global pass skips them. Deleting the target orphans the effect (draws nothing, panel says so).
- Tests: `tools/unit/s116-effects.test.js` (pure, 6 pass). `sw.js` cache v281.

NOT verified: pixel output (no `canvas` here), a real browser, phone and desktop touch/layout. Effects that read the frame behind them (glow, ghost, blur on a layer) on a targeted layer should be eyeballed on a device.
