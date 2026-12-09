# Atelier architecture: build status

Source: `Genesis_Master_Build_Spec.md` v1.0 (10 Dec 2026), describing commit `e2ea851`.
Branch: `genesis/atelier-architecture`. Never merge to `main` without the owner's review: `main` publishes the live site.

## Layers (dependency direction)
screens -> workspaces -> services -> model. No screen reads IndexedDB directly.

| Layer | File | Status |
| --- | --- | --- |
| Model | `js/model/project-v3.js` | Built and unit-tested: `create`, `migrate` (v2 to v3, non-destructive), `validate`, `assetRecord`. **Not yet used by any screen.** |
| Services | `js/services/registry.js` | Contracts for store, matte, audio, scene, export, device, plus `register/get`. **No implementations registered yet.** |
| Tokens | `css/atelier-workspace.css` | Built. Charcoal default, light override, function and state colours, type, spacing, radius, motion, focus, 44 px targets, reduced motion. |

## Work package status
| ID | State | Notes |
| --- | --- | --- |
| W0 Baseline | Partial | Phone checklist written (`docs/PHONE_TEST_CHECKLIST.md`). Test media and the voice-changer echo test are not done. |
| W1 One store, Project v3 | Started | Model and migration function exist with tests. The store is not rewired; nothing is migrated at runtime. |
| W7 Tokens and charcoal workspaces | Started | Editor (`editor-pro.html`) now loads the token file, defaults to charcoal and has a skip link. Studio and Mix are not yet on it. `home.html` is unchanged. |
| W2-W6, W8-W10 | Not started | |

## What changed in the Editor
- Default theme is charcoal unless the user chose light (`genesis.appearance.v1` mode). Light still loads `editor-light.css`.
- Editor variables (`--bg`, `--panel`, `--key`...) now map onto Atelier tokens.
- Clips get a 3 px function-colour stripe (video, audio, text, effects). Clip body colours are unchanged.
- Primary button is flat champagne; danger and record buttons are outlined.
- Skip link to the preview. Focus ring on every control. Minimum 44 px hit area on icon buttons and 12 px text.
- Service worker cache bumped to v236 and the new CSS added to the shell list.

## UNVERIFIED (needs a real browser or phone)
No browser was available when this was written, so **nothing visual was viewed**. Unit tests ran in Node only.
- Charcoal and light rendering of the Editor at 360, 390, 768 and 1280 wide.
- Contrast of every pair in the Editor, including text on clip bodies.
- That `editor-light.css` still loads after `editor-pro.css` in light mode.
- Hit-area growth does not overlap neighbouring controls on the toolbar.
- Existing browser tests (`tests/*_e2e.py`) were not run.

## Next
W0 test media and e2e run, then W1 store wiring behind a flag, then W2 Library and after-record.
