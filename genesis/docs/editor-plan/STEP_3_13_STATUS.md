# Step 3.13 status: filters and colour (F402, F425, F426, F430, F432, F433, F436)

Built in the live app (`js/ed/s50-colour-pro-logic.js`, `js/ed/s50-colour-pro.js`, small hooks in `s34-colour.js` and `s23-batch.js`). Plan box NOT ticked: no browser, phone or desktop check yet.

- Where: select a clip, Adjust, colour grade controls. The new block is at the bottom.
- F436 log input: S-Log3, V-Log, LogC3 (EI 800), Log3G10 turn flat log footage into a normal Rec.709 look, with 18% grey kept at 18%. Constants were checked by the unit test (each camera's 18% grey code lands on 0.409). Canon Log is not included (constants not verified).
- F425 qualifiers: up to 4 per clip. Choose a colour (or tap the picture), width, softness, saturation and brightness range, then shift hue, saturation or brightness for only that colour. Invert supported.
- F433 skin protect: restores skin-tone colours (orange-red hues, moderate saturation) toward how they were filmed while the rest of the grade applies.
- F426 windows: copies the clip onto the layer above, limited to a soft circle using the existing mask tools, which already have tracking (3.6). A window is a grade on a copy, not a separate effect.
- F432 match colour: compares the preview of this clip with the preview of another and adds to the gain and offset wheels so mean and spread match. Tap again to refine.
- F430 parade: new tab on the scopes (red, green, blue side by side).
- F402 export grade as .cube: 33-point file including log input, qualifiers and skin protect.
- All colour-only parts bake into the clip's existing 3D LUT (33 points when these are used, 17 otherwise), so preview and export match.
- Tests: `tools/unit/s50-colour-pro.test.js` (log transforms, qualifier masks and inversion, skin protect, LUT size, .cube layout, match maths, parade). Existing s34 and s23 tests still pass. `sw.js` cache bumped.

NOT verified: anything in a browser or on a phone (panel layout, picking a colour from the picture, window copy, match using the live preview, .cube download, parade drawing). Qualifier accuracy on real footage and 33-point LUT banding were not looked at.
Limits: match colour reads the whole preview, so other layers on screen affect it; qualifier hue picking uses the graded preview colour; Canon Log not included; skin protect is a hue range, not face detection.
