# Genesis patches to vendored Longpipe `src/`

## 001-matte-output.patch (Task 4b, design B)
Adds background `'matte'`: the stock EffectsPipeline output track carries the grey alpha matte (r=g=b=alpha) instead of a composite. Alpha never leaves the GPU; flow/skip tiers and orientation are unchanged. The solid compositor treats `bgColor.r < 0` as "write (a,a,a,1)". Marked `GENESIS PATCH 1` in: composite_solid.glsl, composite_solid.wgsl, composite_solid_f16.wgsl, pipeline/background.ts, pipeline/worker/renderer.ts.

Verified: tools/e2e/t71_longpipe_matte_output.js (webgl2, f16, xs). WebGPU shaders patched identically, not run. Phone speed of B vs stock: NOT measured yet.
