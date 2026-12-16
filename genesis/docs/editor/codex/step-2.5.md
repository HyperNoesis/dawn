# Step 2.5 — Clip transform and compositing

Status: [~] existing implementation found; partial verification only.

## Contract

### F182 — Split-screen layouts
- **User action:** Select two or more video/photo clips on the timeline, open the Canvas (Ratio) panel, then tap a split-screen layout. Choose **Fill cell** or **Show all** and optionally toggle **Gaps between cells**.
- **Project data:** One undoable `edit()` updates the selected clips' `tf.x`, `tf.y`, `tf.s`, `crop` and `fit`. Clips that must overlap are moved to overlay lanes and aligned to the first selected clip's start. Extra clips beyond the layout cell count remain unchanged.
- **Preview:** `EdModel.plan`/`EdEngine` draw each clip using its stored transform and crop. The existing phone-width e2e checks distinct colours in each cell and the gaps.
- **Export:** The same engine render path is used to produce export frames, so the same project transforms are consumed. Export pixels/bytes have not been compared in a rendered file; this part remains unverified.

### F183 — Collage grids
- **User action:** In the same panel, choose a grid under **Collage grids** after selecting picture clips; choose Fill/Show all and gaps as above.
- **Project data:** The same cell placement fields and undo-aware edit are used. Six collage patterns are present, including 2×2, 3×2, 2×3, 3×3, Hero and Mosaic.
- **Preview:** The same renderer consumes the per-clip transforms. The existing e2e checks the 2×2 grid at 390px and verifies undo and fit behaviour.
- **Export:** Uses the same render path; exported pixel equivalence is not currently proven.

## Existing implementation and verification

- Existing implementation: `js/ed/s25-layouts.js`; already loaded by `editor-pro.html` and listed in `sw.js`.
- Existing unit test: `tools/unit/s25-layouts.test.js` — passed in an isolated Node fixture: `s25 layouts: ok`.
- Existing browser test: `tests/editor_s25_e2e.py` — present, not run here.
- No JS or test files need editing unless a full browser/export check exposes a defect. No source feature was rebuilt.

## Files touched for this audit

- `docs/editor/codex/step-2.5.md` — this contract and verification record.
- `docs/editor/GENESIS_EDITOR_MASTER_PLAN.md` — mark F182/F183 [~], not [x].
- `docs/editor/PROGRESS.md` — record what was checked and what remains unverified.
