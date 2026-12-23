# v1.09 Longpipe Direct inside Studio
- studio.html now uses Longpipe's own finished picture by default (the same path as direct.html). Studio adds overlays, graphics, watermark and annotations on top; recording and Go Live use the same canvas.
- Restore Longpipe matte routing while Studio Scene, a presenter layout, the manual brush, before/after preview or a person-only colour adjustment needs an alpha mask; return to Direct when those features are off.
- Moving-room frames continue to feed the shared compositor on the matte route, as well as Longpipe's background input on the Direct route. Replaced video-frame bitmaps are closed to bound memory during long sessions.
- On the direct route the realism effects (tone match, shadow, light wrap, grain) and edge sliders do not apply.
- Diagnostics reports the active route, backend, tier, dtype, frame rate, matte timing/coverage and recent errors. The separate Direct link was removed from Studio (direct.html still exists).
- Not measured: speed and quality on a real phone.
