# Step 1.8: Clip transform and compositing

Built and tested in Node and headless Chromium. Not yet on screen: the shipped editor UI does not call this. "Done" per Part 1 still needs the UI and a real-phone check.

| Feature | Code | Tested | Still needed |
|---|---|---|---|
| F175 Crop handles on canvas | `engine/canvas/crop.js`: 8 handles + body drag, hit test with a touch radius that shrinks on tiny boxes, aspect lock (corner and edge), snap to picture edge, 5% minimum. Commands `crop.set` (coalesces a drag), `crop.reset`, `crop.aspect`. Crop values are animatable (`keyframe.set` on `crop.l` etc.). v2 `crop` now migrates into `item.crop` and back. Compositor crops by sampling the sub-rectangle and re-fitting the visible part (same as the shipped editor) | 2000-run fuzz that no drag gives an invalid crop; 12 more tests | Crop screen: show the picture uncropped (`uncropped(layer)`), draw the box and handles, call `dragCrop` on pointer move |
| F184 Borders and rounded corners | `style.set` {radius 0..1, borderWidth px, borderColor}; radius and width animatable; border is drawn inside the edge; anti-aliased; works on pictures, text, stickers, shapes; composes with crop, rotation, scale and effects | reference-render pixel checks plus 6 golden scenes | Sliders and colour picker |

Compositor facts: rounded rectangle is a signed-distance shape in the layer's local space; `radius` is a fraction of half the shorter side (1 = fully round); border width is in canvas pixels and scales with the layer. Legacy `fit: "fill"` now maps to cover-fit in `describeFrame`. CPU reference and WebGL2 agree within 1/255 on all 15 golden scenes. WebGPU path (Step 0.5) still pending.
