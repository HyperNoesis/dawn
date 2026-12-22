# Genesis: The District — Original 3D Asset Pipeline v2.2

## Included GLB assets

All four GLB files in `public/assets/district/` are original project-generated meshes exported as glTF 2.0 with PBR material factors:

| Asset | Mesh parts | Intended use | Runtime status |
|---|---:|---|---|
| `plaza_astrolabe.glb` | 35 | Landmark / focal sculpture | Loaded into Plaza |
| `plaza_pavilion.glb` | 36 | Social gathering pavilion | Loaded into Plaza |
| `garden_tree.glb` | 32 | Hero foliage | Six Plaza instances |
| `hover_coupe_asset.glb` | 14 | Vehicle art replacement source | Included, not yet rig-integrated |

The mesh parts intentionally remain separate so materials and future animation/LOD authoring can evolve independently. Coordinates are converted to glTF Y-up before export. Asset IDs and provenance are in `manifest.json`.

## Runtime behaviour

The Babylon scene requests the Plaza assets asynchronously. This avoids blocking first-frame rendering. If an asset request fails, existing procedural geometry remains available as a fallback. Loaded static meshes are non-pickable and registered for shadow reception/casting.

## Quality boundary

These are detailed stylised procedural meshes, not photogrammetry, hand-sculpted hero assets, physically scanned materials or skinned animation rigs. The next character milestone requires an original/licensed rigged GLB with skin weights, facial/visor variants and authored animation clips. The coupe needs a separate mesh/rig integration and handling QA pass before replacing the current live vehicle.
