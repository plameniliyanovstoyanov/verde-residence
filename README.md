# VERDE Residence — cinematic sales experience

Configuration-driven **premium cinematic real estate** demo. The default journey is photorealistic architectural imagery, interactive facade selection, floor-plan / dollhouse presentation and guided room exploration — not a real-time WebGL building simulator.

VERDE is the first demonstration project for a reusable PropTech experience engine. Customer projects are data under `public/projects/<id>/`.

**Functional gate:** exterior → apartment → rooms → back works without WebGL geometry; inventory, locales, day/evening and deep links are live.

**Visual gate:** conceptual AI architectural visualisation, clearly labelled in the UI. Suitable as a commercial *demo* of the product shape; not a survey-grade CGI package for a real building.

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
npm run assets:build -- verde
npm run capture:journey
```

`npm test` uses `scripts/node20-preload.mjs` because Vitest 5's reporter calls `Map.groupBy`, which Node 20 on this machine does not provide. Node 22+ can run `vitest` directly.

## Journey

1. Opens on a completed residential exterior (day). No construction intro.
2. Hover / focus facade apartments for refined highlights and tooltips (number, floor, rooms, m², price, status).
3. Select a unit → short cinematic zoom into the Type A floor plan on an ivory studio stage.
4. Toggle **Plan / 3D view** — sequence transition into the dollhouse cutaway.
5. Enter a room from the dollhouse or plan → guided photoreal interiors with room nav and minimap.
6. Day / evening variants on the exterior. Back / Escape / breadcrumbs reverse the stack. Hash deep links restore state.

Bulgarian is the default locale; **EN** switches copy. All inventory prices and statuses are demo data.

## Second project

1. Copy `public/projects/verde` to `public/projects/my-building`.
2. Replace masters under `assets/source/` (or point `assets.*.source` elsewhere) and rebuild with `npm run assets:build -- my-building`.
3. Edit `project.json` (branding, scenes, hotspots, transitions) and `inventory.json`.
4. `npm run validate:project -- my-building`
5. Open `http://127.0.0.1:5173/?project=my-building`

See `docs/ASSET_PIPELINE.md` for production prompts, naming and formats. See `docs/ASSET_CONTRACT.md` for the data model.

## Stack

Vite 8.4, React 19.3, TypeScript 7, GSAP 3.15, Zod 4.6, Vitest 5.1, Playwright 1.65, Sharp (media build). No Three.js / R3F / physics in the default path. Optional panorama WebGL is code-split and only loads when a `PANORAMA` scene is configured.

## Evidence

Desktop and mobile journey screenshots plus short WebM captures live in `docs/screenshots/`. Historical realtime-3D briefs are archived under `docs/history/`.
