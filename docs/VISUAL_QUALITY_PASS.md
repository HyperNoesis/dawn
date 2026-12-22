# v2.1 Visual Quality Pass

This pass improves the existing standalone game without replacing its gameplay or server architecture.

## Implemented in this package

### Rendering
- Adds Babylon.js `DefaultRenderingPipeline` for FXAA, controlled bloom, image-processing contrast/exposure and high-preset sharpening.
- Adds high-preset `GlowLayer` for emissive portal, boost, visor and vehicle-light accents.
- Adds a quality-scaled directional shadow map: none on low, 512px on balanced and 1024px on high. Static collision geometry and selected skyline structures cast shadows; walkable surfaces receive them.
- Reconfigures and disposes render effects when graphics presets change and when the scene controller is disposed.

### World art direction
- Adds deterministic mineral grain to procedural architectural textures.
- Adds repeating facade atlases with window glass gradients, mullions, warm interior variation, panel seams and architectural fins.
- Adds podiums, setbacks, crowns and vertical fins to skyline buildings, plus a visible sun focal point.
- Replaces box-shaped cloud masses with layered, soft spherical cloud formations.
- Adds extra foliage clusters to plaza trees and concentric reflecting-pool ripples.

### Character and vehicle silhouettes
- Refines runner limbs into rounded capsule forms and shoulders into rounded geometry.
- Adds visor glass, a chest plate, collar, footwear and cuffs.
- Reworks the hover-coupe chassis and canopy into smoother forms and adds undertray, hood spine, side skirts, headlamps and wheel hubs.

## Intentional limits

This is still a stylised, procedural browser game. No one should describe it as GTA VI graphics or as photorealistic. Reaching that class of visual fidelity requires a properly produced art pipeline: rigged GLB characters and vehicles, detailed environment kits, authored PBR texture maps, polished animation clips, lighting studies, sound design and profiling across target devices. Those external assets are not fabricated or falsely claimed as part of this ZIP.

## Verification status

- TypeScript/TSX syntax parse: 43 files, zero syntax diagnostics.
- Full dependency install/build/typecheck/test suite: not rerun because dependency installation did not complete in the available environment. See `TEST_REPORT.md`.
- Physical Android and desktop graphics profiling remains required.

## Original GLB asset kit (v2.2 continuation)

Added a project-owned glTF 2.0 asset pack under `public/assets/district/`:

- `plaza_astrolabe.glb` — multi-layer limestone/brass landmark with fluted core, three orbital rings and polished nodes.
- `plaza_pavilion.glb` — eight-column social pavilion with layered canopy rings and radial ribs.
- `garden_tree.glb` — sculptural trunk, branching limbs, layered jade canopy and brass collars.
- `hover_coupe_asset.glb` — detailed vehicle art asset supplied for the next vehicle-rig replacement pass.
- `manifest.json` — stable asset IDs, roles, scale guidance and provenance.

The Plaza asynchronously loads the landmark, pavilion and six hero foliage instances. Existing procedural scene elements remain as a resilient fallback if a GLB fails to load. The new assets use glTF PBR material factors and are project-generated original meshes; they are not third-party or photogrammetric assets. The coupe GLB is included as a source asset but the current animated in-game vehicle rig remains active until a proper rig/animation integration pass is completed.

The client now depends on `@babylonjs/loaders` for glTF loading. Install dependencies after updating the package manifest before building.
