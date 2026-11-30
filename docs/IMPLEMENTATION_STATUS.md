# Implementation status — cinematic pivot

Realtime-3D prototype archived under `docs/history/`. Default product path is the configuration-driven cinematic engine.

## Checklist

- [x] Audit prior codebase, references, inventory and camera/navigation systems.
- [x] Remove default Three.js / R3F / Rapier / CC0 brick-block runtime (`public/assets` GLBs gone; deps removed).
- [x] Ship reusable engine: `ExperienceController`, `SceneManager`, `AssetManager`, `ImageSequencePlayer`, `VideoTransitionPlayer`, `HotspotManager`, `PanoramaViewer`, `TransitionController`, `PropertySelectionManager`, `ProjectConfigurationManager`.
- [x] VERDE demo: photoreal exterior day/evening **12-frame orbit**, facade hotspots + tooltips (frame-aware), four apartment types (A/B/C/D) with distinct plans/dollhouses/interiors.
- [x] `ExteriorSequenceViewer` — drag/click orbit, preload window, selection radius, day/evening sequence switching.
- [x] Premium UI (Cormorant / Manrope), BG/EN, lead form adapter, analytics adapter, deep links, reduced-motion.
- [x] Media pipeline (`scripts/build-media.mjs`), project validation, unit + e2e tests, desktop/mobile journey capture.
- [x] Document `ASSET_CONTRACT.md`, `ASSET_PIPELINE.md`, attribution for AI masters.
- [ ] Client-survey CGI / panorama pack for a real building (blocked on customer assets).
- [ ] Exterior rotation image sequence (intentionally omitted — no geometrically consistent orbit set).

## Commands and results

| Command | Result |
|---|---|
| `npm run typecheck` | Pass |
| `npm test` | Pass — 34 tests / 5 files |
| `npm run build` | Pass — main JS ~453 KB / ~144 KB gzip; panorama chunk code-split |
| `npm run validate:project -- verde` | Pass — config, layout, 10 units, media built |
| `npm run test:e2e` | Pass — 11/11 executed (1 desktop skip of `@mobile` tag); Chromium desktop + Pixel 7 project |
| `npm run capture:journey` | Screenshots + WebM in `docs/screenshots/` |

Hero media package (built variants for VERDE): on the order of **~7 MB** total across exterior, plan, dollhouse, sequence and rooms — far below the prior ~36 MB GLB set, with only the hero decoded at first paint.

## Visual QA (human)

Screenshots: `docs/screenshots/desktop-*.png`, `mobile-*.png`. Journey films: `*-journey.webm`.

| Gate | Status |
|---|---|
| Functional | Met for the demo: selection, plan/dollhouse, rooms, back stack, day/evening, locales, errors for invalid/missing projects, no blank stage in capture timings. |
| Visual | **Conditional pass for conceptual demo.** Looks like premium architectural marketing imagery rather than a low-poly game. Still AI-generated at 1280×720 masters; not survey-accurate CGI; disclosed in-product. Higher-res client renders would raise the commercial bar. |
| Performance | Met for demo intent: no WebGL on default path; responsive AVIF/WebP; measured transition timings within spec budgets in `desktop-report.json`. |

## Not claimed

- Photoreal match to a built Sofia address or ArchiVision production stills at print resolution.
- True 360 panoramas (engine ready; no equirectangular masters shipped).
- Multi-building inventory with unique layouts per unit.
- Live CRM / admin CMS (adapters stubbed only).
