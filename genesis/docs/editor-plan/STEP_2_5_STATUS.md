# Step 2.5 status: split screen and collage (F182, F183)

Built in the live app (`js/ed/s25-layouts.js`). Plan box NOT ticked: no phone check yet.

- F182 split screen: Side by side, Top and bottom, Big left + 2, Big top + 2, Three columns, Three rows.
- F183 collage grids: 2x2, 3x2, 2x3, 3x3, Hero + 4, Mosaic of 5.
- Where: Canvas panel, sections "Split screen" and "Collage grids". Select clips (multi-select), pick "Fill cell" (crop to the cell) or "Show all" (letterbox), optional gaps, tap a layout.
- How: each clip gets `tf.x`, `tf.y`, `tf.s`, `crop`, `fit` for its cell, in selection order. The other clips move to their own overlay lanes and start with the first clip so every cell shows at once. No new rendering code, so preview, export, undo and keyframes use the existing paths. Layout replaces x, y, scale keyframes on those clips and clears their mask.
- Tests: `tools/unit/s25-layouts.test.js` (every layout covers the canvas without overlap; fill and fit land exactly in the cell, using the engine's draw maths), `tests/editor_s25_e2e.py` (headless Chromium at 390x844: 4 solid-colour photos in 2x2 show the right colour in each quarter, one undo restores everything, side by side, Show all keeps the picture uncropped). `sw.js` cache v304. All unit tests pass.

NOT verified: a real phone or desktop, video sources (e2e uses photos), an exported file (preview pixels only).
Limits: clips are placed once; changing the canvas ratio later does not re-fit them (run the layout again). Clips are not linked, so moving one does not move the others.
