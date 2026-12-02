# Longpipe engine integration in Genesis

## Runtime route

Longpipe is registered inside the existing Genesis matting-engine picker. The selected engine is prepared before Genesis asks for camera permission. Its provider follows the same contract as the other engines:

```js
{ segmentationMask: HTMLCanvasElement }
```

Genesis remains responsible for the scene compositor, background/foreground layers, masks, recording, overlays and live publishing. Longpipe is used as an alpha-producing model layer, not as its separate EffectsPipeline output stream.

## Model/runtime

- SDK version: `longpipe@0.0.23`, model-layer entry.
- SDK source bundle: vendored by `scripts/vendor-longpipe.js` into `vendor/longpipe/model.js` when the build environment has access to the pinned npm CDN asset. The worker falls back to the same pinned ESM package URL if the build could not vendor the file.
- Weights: versioned at `https://cdn.longpipe.dev/models/v/0.0.5/`. The worker caches weight responses in CacheStorage. Video frames and alpha inference stay on-device; first-use weights need network access.
- Backend preference: WebGPU (f16 where supported), then WebGL2. Unsupported devices fail visibly; no silent switch to MODNet.
- Tiers: Auto, XS, Small, Medium, Large, XL. Auto selects XS for a low-memory/unknown-memory mobile device, including the project's 4 GB target phone.
- Portrait input transposes the tier's canvas and base resolutions as Longpipe's own renderer does.
- Model inference is serialised in a dedicated worker. The worker returns the first alpha channel as an 8-bit mask; the provider turns that into Genesis' full-frame mask canvas.

## Temporal behaviour

The public model-layer API supplies fresh alpha predictions but not Longpipe's separate learned optical-flow head and temporal stabilizer. Genesis therefore uses its existing asynchronous mask refresh and `MaskMotion` propagation between fresh Longpipe mattes. Low-confidence flow, stale mattes and scene cuts follow Genesis' existing protected-matte policy. This is not represented as Longpipe's full EffectsPipeline temporal path.

## Selection and safety

Longpipe is marked experimental in `EngineQualification`. It is not the Auto/default engine and is not auto-promoted. A user must explicitly select it in Studio's High-quality engine picker. The tier selector lives beside that picker. MODNet and other existing choices remain available as rollback options.

When the engine cannot initialise, Genesis stops camera startup and reports the error instead of silently substituting another model. When a running Longpipe request fails, Genesis keeps its private cutout path protected and shows the error in the Studio diagnostic/banner path.

## Qualification still required

The code-level integration does not certify visual quality or phone performance. Before considering this engine production-qualified, run on physical Android devices:

1. Stillness, slow motion, fast head turns, hands crossing the face, detailed hair against textured backgrounds, and low light.
2. A minimum 3-minute session for thermal, memory and sustained-FPS observation.
3. Repeated camera start/stop, front/back camera switch, background changes, recording, overlays, scene controls and live publishing.
4. GPU context-loss / WebGL fallback and worker teardown/restart.
5. A held-out, consented real-video evaluation set against the existing Genesis engines.

Record model tier/backend, model inference time, pipeline FPS, camera FPS, matte coverage, MaskMotion confidence/age, and visible edge failures. The engine must remain experimental until those gates pass. Never infer quality from pipeline FPS alone.
