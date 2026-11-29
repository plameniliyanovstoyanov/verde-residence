# VERDE Residence

Browser-based 3D property explorer for a fictional six-storey residence. The scene is a real-time WebGL2 world (Three.js), not the old image or box prototypes in `references/`.

**Technical gate:** met for the controller, loading, navigation, day/night lighting, and a walk-in viewpoint on CC0 geometry.

**Visual gate:** not met. The hero is a CC0 brick apartment block with a demonstration interior inscribed in its shell. It is not the limestone-and-timber concept in `references/visuals/`, and that concept is not an architectural model. See `docs/ASSET_HANDOFF.md`.

## Run

```bash
npm install
npm run dev
```

Open http://127.0.0.1:5173/

```bash
npm run typecheck
npm test
npm run build
npm run preview
npm run test:e2e
npm run validate:project -- verde
npm run inspect:glb -- public/assets/models/apartment-block.glb
```

`npm test` uses `scripts/node20-preload.mjs` because Vitest 5's reporter calls `Map.groupBy`, which this machine's Node 20 does not provide. Node 22 or newer can run `vitest` directly. No `--legacy-peer-deps` and no `--force`.

Assets are already in `public/assets/`. To fetch them again (CC0, from tevy.dev): `npm run assets:download`. That script expects the catalog JSON previously saved under the system temp `verde-audit` folder; the committed files are the source of truth for a normal checkout.

## What you can do

1. Intro builds the real exterior mesh in storey phases. Skip and Replay reset or finish those transforms.
2. Orbit the block (full yaw, limited pitch and distance). Floors are raycast proxies and a keyboard/button list.
3. Choosing a floor loads the interior set, then cuts the shell open on a horizontal plane and shows two apartment layouts.
4. An apartment opens a dollhouse view with demo price, area, rooms and status. Sold units can be viewed and cannot be reserved.
5. Enter moves the camera through open space into the unit at eye height. WASD / arrows, drag or pointer lock to look, Rapier collision plus a footprint clamp. Room buttons guide you. Back returns one level.

The UI is Bulgarian by default. EN switches the dictionary in `src/ui/strings.ts`. Data is fictional.

`?nowebgl=1` shows the no-WebGL message. `?project=invalid` and `?project=missing` show validation and missing-model errors.

## Second development

1. Copy `public/projects/verde` to `public/projects/my-building`.
2. Put GLBs in `public/assets/models/` and point `models` in the manifest at them.
3. Set storeys, plan numbers, interior model keys, and context placements. Inventory is a separate JSON file with the same `projectId`.
4. `npm run validate:project -- my-building`
5. Open `http://127.0.0.1:5173/?project=my-building`

Camera distances come from the measured bounds of the loaded building, not from a hardcoded VERDE size. Keep commercial fields (price, status) in the inventory, not on the meshes.

## Stack

Vite 8.4, React 19.3.1, TypeScript 7, Three 0.187, React Three Fiber 9.8.2, drei 10.7.9, Rapier 2.2, GSAP 3.15, Zustand 5.1, Zod 4.6, Vitest 5.1, Playwright 1.65. WebGL2 only. No backend, account, or runtime CDN. Draco is not requested from Google; KTX2 uses `public/assets/basis/`.
