# Step 1.7: Preview and canvas

Built and tested in Node and headless Chromium. Not yet on screen: the shipped editor UI does not call any of this. "Done" per Part 1 still needs the UI wired and a check on a real phone.

| Feature | Code | Tested | Still needed |
|---|---|---|---|
| F141 Centre and edge alignment guides | `engine/canvas/guides.js` `snapMove` (canvas centre, canvas edges, other layers; centre wins ties; layers toggle) | 2 tests | Draw the lines, pass threshold = 6 / zoom |
| F142 Rotation snap at 0 and 90 | `snapRotation` (0, 90, 180, -90; sticks then releases; `haptic` fires once) | 1 test | Call `navigator.vibrate` on `haptic` |
| F146 Preview quality | `engine/preview/quality.js` `previewSize`, `createAutoQuality` (steps down after 2 s of drops, up after 10 s clean, cooldown, never above the user's choice) | 2 tests | Resize the OffscreenCanvas; export stays full size |
| F147 Dropped-frame indicator | `engine/preview/monitor.js` (counts missed deadlines, ignores hidden-tab gaps, ok/warn/bad with advice) | 2 tests | Feed it from the render loop; small badge |
| F149 Edit text on canvas | `text.set` command (coalesces typing, 2000 chars max), `geometry.js` `pickLayer`/`hitLayer`/`layerCorners` for tap-to-select and placing the editor box | 2 tests | Overlay `<textarea>` and on-canvas text drawing |
| F150 Layer order | `layer.order` command (front, back, forward, backward within overlay or text lanes; makes a lane if none is free) | 3 tests | Buttons in the clip tools |
| F152 Compare before and after | `engine/preview/compare.js` (`describeOriginal`, hold or split state, `composeSplit`) | 2 tests | Hold button and a draggable divider; GPU split currently composes two renders |
| F159 Background blur amount | `project.setBackground {type:'blur', blur:0..1}`; background = bottom picture, cover-fitted, with new `fx.blur` plugin (24-tap disc). Blur 1.0 = 10% of width | 3 tests plus 4 golden frames | Slider |
| F160 Background image | `project.setBackground {type:'image', assetId}` (cover-fitted); colour background too | in the same tests | Picker from the media library |

Notes
- I read F159 as the canvas background blur (the fill behind a clip that does not cover the frame), like CapCut's canvas blur. If you meant blurring the person-segmentation background in Studio, that is a different feature.
- Compositor changes: layers carry `fit` (contain or cover); plugins can sample their layer with `SRC(uv)` and use `ASPECT`. The CPU reference and WebGL2 compositor agree to within 1/255 on all 10 golden scenes. The WebGPU path (Step 0.5) is still pending.
- Run: `node editor/tests/run.js`.
