# Genesis Segmentation — Milestone 0 Trace Instrumentation

**Status:** instrumentation committed to `main`; runtime execution and physical-device capture still pending.  
**Purpose:** establish a traceable baseline without changing segmentation model selection, matte thresholds, smoothing, or compositing behaviour.

## What is recorded

The Studio page loads `js/providers/seg-trace.js`, a bounded in-memory collector. It retains at most 600 structured events and aggregates stage timings. It records no camera pixels, does not upload diagnostics, and does not persist footage.

The live application records:

- `loop-frame`: each displayed-frame loop tick and output geometry.
- `source-snapshot`: immutable camera snapshot dimensions and capture path.
- `inference-start`, `inference`, `inference-empty`, `inference-error`: engine, inference duration, input/mask dimensions, and camera frame counter where available.
- `bitmap-prepare`: time and dimensions for the person/mask bitmap preparation.
- `render-dispatch`: render token and source-frame/mask-frame relationship.
- `matte-compose`: actual render-core matte route (`gl` or `legacy`) and elapsed time.
- `scene-compose`: downstream grade, scene and final drawing time.
- `render-total` and `render-ack`: total render-core duration and acknowledgement.

The render trace includes both `personFrameId` and `maskFrameId`. A difference is expected when a cached/propagated mask is reused; the value makes that age relationship inspectable instead of implicit.

## Accessing the trace

In the Studio page's browser/WebView developer console:

```js
VS.segTraceReport()
```

To copy a compact JSON report:

```js
copy(JSON.stringify(VS.segTraceReport()))
```

To clear the current in-memory trace before a fresh run:

```js
VS.segTraceClear()
```

To enable optional alpha-distribution sampling for a short diagnostic run:

```js
localStorage.setItem('vs_seg_trace_alpha', '1')
```

Reload Studio and run the camera briefly. Alpha sampling downsizes each returned mask to at most 256 px on its long edge and reads its alpha channel to report mean alpha, zero/soft/solid pixel percentages, and range. This adds CPU/readback overhead, so leave it disabled for normal use:

```js
localStorage.removeItem('vs_seg_trace_alpha')
```

The app also includes the bounded trace snapshot in `VS.diagState()` so it can accompany an existing diagnostics report.

## What this does not do

- It does not save or transmit camera frames or mask images.
- It does not alter segmentation quality, model choice, thresholds, smoothing, or the renderer's fallback behaviour.
- It does not yet calculate ground-truth alpha accuracy, hair recall, flicker against annotated video, or end-to-end camera-to-display latency.
- It does not prove the instrumentation has run on the user's Android phone.
- It does not replace the real-video benchmark or physical-device qualification.

## Next actions

1. Let the repository's GitHub Actions syntax/unit/browser gates run against the instrumentation commit.
2. Deploy only after CI is green and verify the deployed build contains the trace collector.
3. Capture one short controlled live session with alpha sampling off, then a short diagnostic session with alpha sampling on.
4. Compare raw mask statistics, mask-to-person frame IDs, matte route/timing, and render timing. Use those observations to select the first production-quality defect to fix.
