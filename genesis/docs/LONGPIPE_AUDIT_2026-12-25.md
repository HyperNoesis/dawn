# Longpipe audit, 25 Dec 2026 (partial)

Setup: headless Chromium, software WebGL2 (no GPU), one still photo of a person with slight motion,
one run per case. Speeds compare tiers with each other only. They are not phone speeds.
This ran the upstream library in a test page, not the hosted demo site and not Studio.

## Code
- No difference in the vendored Longpipe source files compared with upstream 41c6aeb (0.0.29).
  Upstream's src/audio.ts and src/model.ts are not copied.
- Studio starts Longpipe with 'auto'. In this test setup auto chose xs.

## Results (frames per second)
| Case | xs | small | medium |
|---|---|---|---|
| Landscape, centred | 13.8 | 4.9 | 4.6 |
| Portrait | 8.6 | - | 2.5 |

- Centred: xs and medium masks overlap 0.83.
- Portrait: overlap 0.93.
- Small, far person: xs kept about 1% of the frame, medium 6%. xs lost most of the person.
- Off-centre: the repeat xs run kept a normal amount (27%, medium 26%).
- Two first runs returned the whole frame as foreground; treated as invalid. Cause not known.

## To check in Studio (read in code, not measured)
- While recording, live or showing layers, each frame is copied with a high-quality resize (js/app.js, directLoop).
- A landscape camera with a portrait output is centre-cropped (composition-engine.js, computeFrame).

## Not done
Studio speed and cutout, phone GPU, audio, recorded video.
