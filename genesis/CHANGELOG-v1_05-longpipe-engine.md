# v1.05 – Longpipe as the single matting engine
- Matting now runs upstream Longpipe's own EffectsPipeline (worker, GPU-resident alpha, skip tiers with optical-flow fill, auto preset) with a small matte-output patch (see vendor/longpipe/VENDOR.md).
- Genesis provider reads the matte via a WebGL2 converter with no per-frame readPixels.
- Weights and bundles are served same-origin; the service worker caches them (shell v180, runtime v11).
- MODNet/Phone Lite and the engine picker are gone from the UI; stored engine values are ignored.
- New: /longpipe-lab.html (stock vs matte A/B, tier sweep, copy report); tests t71 and matte-engines-single.
- Unmeasured: phone fps, camera→matte latency. Check with the lab before relying on it.
