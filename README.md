# Genesis: The District (Standalone 1.0.0-beta.1)

An optimistic sunlit futuristic 3D multiplayer social world and competitive game platform built with **Babylon.js**, **TypeScript**, **React 19**, **Express**, and a **30 Hz server-authoritative WebSocket engine**. This package includes a focused visual-quality pass: cinematic post-processing tiers, selective emissive glow, quality-scaled directional shadows, architectural facade atlases, a more layered skyline, softer cloud formations, rounded runner proportions and a smoother hover-coupe silhouette.

> Standalone build — ready for independent execution or future integration into Genesis via the clean identity/persistence adapter boundary.

## What's Included

### Social Hub & Visual Direction
- **Visual rendering tiers**: FXAA, controlled bloom, image-processing contrast/exposure and high-preset sharpening; high-only emissive glow; balanced/high directional shadows with a lower-cost mobile fallback.
- **Architectural material pass**: deterministic mineral grain, bespoke repeating facade/window atlases, articulated tower podiums/setbacks/fins, a visible sun focal point and layered cloud forms.
- **Runner & vehicle silhouette pass**: rounded articulated limb forms, suit detailing, visor glass, footwear, cockpit canopy, smooth chassis, headlamps, hubs and aero trim.
- **The Plaza** (12-player instance capacity): Warm limestone terraces, terracotta arches, coastal reflecting water basin, kinetic dual-ring brass/teal astrolabe, stylized sky-garden trees, cloud deck, live **Plaza Leaderboard Monolith**, and 5 interactive activity portals.
- **Modular Runner Avatars & Hover-Coupe Vehicles**: Animated character rigs (idle breathing, sprint, jump, fall, slide, wall-run bank, dash, victory) with cosmetic visor/pack/accent/trail/nameplate unlocks, plus **The Circuit** hover-coupe rig with server-validated `vehiclePaint`, wheels, boost flame cone, and drift ring.

### Game Modes & Official Content (6 Courses)
1. **Rift Run** (2–8 player competitive parkour, matchmaking & private rooms):
   - `First Light` (v1) — Intro suspended transit district
   - `Terracotta Canopy` (v1) — Vertical garden wall-runs, boost strips, canopy lifts
   - `Azure Spire` (v1) — Technical viaduct built for Flow chaining and twin timing gates
2. **Practice & Daily Rift**: Solo unlimited practice and deterministic UTC-seeded daily course with **Ghost Replay** challenges.
3. **The Circuit** (Arcade Vehicle Racing, 2–8 players & solo time trial):
   - `Solaris Loop` (v1) — 3-lap coastal oval with drift sweepers and boost strips
   - `Harbor Switchback` (v1) — 3-lap twilight dockyard with jump ramp and fast straights
   - Features throttle/brake/steer physics, drift engagement, mini-turbo charge/release, curb deflection, and lap counting.
4. **The Unknown** (Co-op Expedition, 1–4 players):
   - `Jade Sanctuary` (v1) — 3 pressure switches that raise conditional co-op bridges, 5 hidden lantern relics, and live `coop.event` broadcasts.

### Upgraded Movement & Flow System
- Shared pure TypeScript fixed-step simulation (`src/shared/movementCore.ts`) running identically in browser prediction and on the 30 Hz Node server:
  - Run / steer, Jump (120 ms buffer + 100 ms coyote window), Air Control, Dash (cooldown enforced server-side)
  - **Slide** (`C` / `Ctrl` / Mobile Slide button) and **Slide-Jump** momentum carry
  - **Wall-Run** and **Wall-Jump** kick on `wallrun` surfaces
  - **Boost Pads** and automatic **Ledge Vaulting**
  - **Flow Score & Tiers (0–3)** rewarding chained movement with subtle speed retention

### 3D Visual Course Creator Studio & Discover Hub
- **Course Studio** (`src/client/ui/CreatorStudio.tsx` + `creatorScene.ts`): Full-viewport Babylon.js editor with `GizmoManager` (Move / Rotate / Scale), grid snap, undo/redo, approved asset palette (decks, ramps, wall-run panels, boost strips, moving lifts, trees, arches), numeric inspector, theme picker, live schema/reachability validation, drafts, instant Test in 3D, and immutable versioned Publish.
- **Discover Hub** (`src/client/ui/DiscoverModal.tsx`): Category tabs (`All`, `Rift Run`, `The Circuit`, `The Unknown`, `Community`, `Favorites`), search, sort (`Featured`, `Popular`, `New`), real persisted play counts/PBs, and server-saved favorites.

### Controls
- **Desktop**: `WASD`/Arrows move · `Space` jump/drift · `Shift` dash/boost · `C`/`Ctrl` slide/drift · Mouse drag camera · `E` interact · `Esc` pause/settings
- **Mobile**: Virtual joystick (left/right-handed option), Jump, Dash, and Slide/Drift buttons (`>=48px` targets)
- **Gamepad**: Standard Web Gamepad API polling for movement, jump, dash, slide/drift, and camera

## Install, test, and run locally

Use Node.js 22 and npm 10 or newer.

```bash
cp .env.example .env
npm install
npm test
npm run lint
npm run build
npm run start
```

Development mode (Express + Vite middleware): `npm run dev`. The local callsign identity is for development only; production sign-in uses Supabase Auth.

Development mode (Express + Vite middleware on port 3000):
```bash
npm run dev
```

Rebuild the downloadable standalone source ZIP:
```bash
npm run pack:zip
```

## Production Architecture & Documentation
- `/supabase/migrations/` — Additive SQL migrations (`core`, `social`, `creator`) + `ROLLBACK.md`
- `/DEPLOY_TO_RENDER.md` — End-to-end Render closed-beta deployment walkthrough
- `/docs/DEPLOYMENT.md` — Node, Render, Docker, Supabase Auth and single-instance operating guide
- `/docs/INTEGRATION.md` — Clean Genesis auth, identity, friends, and event adapter contract
- `/docs/INCOMPLETE_AND_EXTERNAL.md` — Honest list of external cloud setup & unverified items
- `/docs/TEST_REPORT.md` — Source test report and current verification scope
- `/docs/VISUAL_QUALITY_PASS.md` — Changes made in the v2.1 visual-quality pass and remaining art limits
- `/docs/AI_CONTINUATION_PROMPT.md` — Short next-pass instruction for an AI engineering agent
- `/docs/reference/GENESIS_THE_DISTRICT_GAME_ARCHITECTURE.pdf` — Original game architecture reference
- `/docs/reference/ORIGINAL_AI_STUDIO_BUILD_BRIEF.md` — Original AI Studio build brief

## Runtime Endpoints
- `GET /health/live` & `GET /health/ready`
- `GET /api/config` — Public non-secret runtime capacities & cosmetic catalog
- `GET /api/infra/status` — Honest status of persistence, ghost storage, and room coordinator adapters
- `GET /api/courses/discover` — Search, filter, and sort published official & community courses
- `POST /api/me/favorites` — Toggle saved favorite course
- `GET /api/download/source-zip` — Download the packaged standalone source ZIP

## Original 3D Asset Kit
- `public/assets/district/plaza_astrolabe.glb` — detailed central landmark asset.
- `public/assets/district/plaza_pavilion.glb` — layered social pavilion.
- `public/assets/district/garden_tree.glb` — stylised sculptural foliage.
- `public/assets/district/hover_coupe_asset.glb` — detailed vehicle art asset for subsequent rig integration.
- `public/assets/district/manifest.json` — asset manifest and provenance.

The Plaza loads the landmark, pavilion and hero foliage asynchronously. The existing procedural geometry remains as a fallback. The GLB assets are original stylised meshes, not photorealistic scans or finished AAA character rigs.

## Visual Fidelity Note
The updated renderer and procedural assets improve lighting, material detail, silhouettes and atmosphere, but this remains a stylised browser game. It is **not photorealistic or equivalent to GTA VI**. Achieving a much higher visual ceiling still requires original or properly licensed rigged GLB character/vehicle/environment assets, authored PBR texture sets, polished animation clips, audio/music and device-specific profiling.

## Strict Integrity & Scope Notes
- No fake online players, matchmaking bots, fabricated rankings, or undeployed cloud claims.
- No unrestricted public text chat, voice chat, monetization, loot boxes, or arbitrary JS in course manifests.
- All service-role credentials stay server-side only; client bearer tokens remain in memory (never `localStorage` or `VITE_*`).

## Deployment and multiplayer status

The included Render Blueprint and Dockerfile target a **single-instance closed beta** with persistent local data. Production sign-in and account creation use Supabase Auth and require the Supabase environment variables described in `DEPLOY_TO_RENDER.md`. Access and refresh tokens are kept in memory. The Redis adapter shares room-directory/presence metadata but does not route live sockets or active room simulation between nodes. Do not horizontally scale this deployment yet. See `docs/RELEASE_READINESS.md` for verification status and remaining blockers.
