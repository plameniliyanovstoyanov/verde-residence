# Implementation status

Audit was done before the app was written. References under `references/` were not modified.

## Checklist

- [x] Read `AGENTS.md`, `CURSOR_PROMPT.md`, `docs/ASSET_CONTRACT.md`, both HTML prototypes, their screenshots, and `references/visuals/*`.
- [x] ATELIER is the interaction reference. VERDE HTML is the UI/palette reference. Concept images are art direction only.
- [x] Blender is not installed (`where.exe blender` → not found).
- [x] Versions checked on npm before install: React 19.3.1, React DOM 19.3.1, Three 0.187.0, Fiber 9.8.2 (`react` `>=19 <19.4`), drei 10.7.9, Rapier 2.2.0, GSAP 3.15.1, Zustand 5.1.0, Zod 4.6.7, Vite 8.4.0, plugin-react 6.3.0, TypeScript 7.0.2, Vitest 5.1.2, Playwright 1.65.1. No `--force` or `--legacy-peer-deps`.
- [x] CC0 models, UltraHDR skies and KTX2 materials from tevy.dev, hashes checked. See `assets/ATTRIBUTION.md`.
- [x] Single persistent canvas, one camera owner, GSAP transitions with a timeout fallback if animation frames stall, Rapier character controller while walking.
- [x] Inventory is separate from meshes. Sold units are not reservable.
- [ ] Photoreal VERDE building and a matching interior. Blocked on real architectural GLBs. See `docs/ASSET_HANDOFF.md`.

## Commands and results

| Command | Result |
|---|---|
| `npx tsc --noEmit` | Pass, after the final camera and lighting edits |
| `npm test` | Pass, 14 tests, 3 files (Vitest 5.1.2 via the Node 20 preload) |
| `npm run build` | Pass. Client bundle `dist/assets/index-*.js` about 3.8 MB (1.3 MB gzip). Chunk-size warning only. |
| `npm run test:e2e` | Pass, 6/6 Playwright tests (Chromium). |

Local asset bytes: **35.8 MB** in `public/assets` (49 files). Exterior set used at startup (hero, context GLBs, day/night/dusk skies, meadow ground): **about 19.4 MB**. Interiors load on the first floor choice.

## What was tested in a browser

Cursor's browser, WebGL2, not a named desktop GPU and not a 60 fps benchmark:

- Exterior orbit view of the CC0 block, street, sidewalk, cars, people, trees, lamps, one neighbour tower.
- Floor 3 isolation with two inscribed apartments, oak floors and furniture.
- Apartment card for A301 (available, 144 m², 3 rooms, demo price) and eye-height interior after Enter.
- Night toggle: darker sky/exposure and emissive windows. Street and shell stay in the same place.
- Renderer stats while the exterior was up: about **277 draw calls**, **639k triangles**, **~30 fps** in that browser. Treat fps as an observation, not a pass against the 60 fps target.

Screenshots from that session: `docs/screenshots/exterior.png`, `floor.png`, `interior.png`, `night.png`. They are not the old prototype images.

Playwright (Chromium, SwiftShader flags in `playwright.config.ts`) checks navigation, skip/replay, a forced second floor click during a transition, back, day/night, desktop/mobile layout, invalid manifest, missing GLB, and no-WebGL. A software GL is not a GPU benchmark.

## Not claimed

- Photoreal match to `references/visuals/`.
- The interior layout matching the brick facade's windows or the AI floor plan.
- A measured 60 fps on a named phone or desktop GPU.
- Walking every room by hand in this session. The walk test reaches the interior camera; collision is Rapier cuboids plus a tested slide resolver and a footprint clamp. Room buttons set a guided target.

## Acceptance

| Gate | Status |
|---|---|
| Technical | Met for this demo: real meshes, orbit, floor raycast/list, isolation, apartment data, entry transition, walk mode, day/night lighting, explicit errors, build and unit tests recorded. |
| Visual | Not met. CC0 stand-ins only. |
