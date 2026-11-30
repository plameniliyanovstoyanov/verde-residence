# Asset contract — cinematic experience (v2)

This contract supersedes the realtime-3D GLB hierarchy. Runtime media is **pre-rendered / AI-assisted imagery**, optional image sequences, optional video transitions and optional equirectangular panoramas. Geometry packages (glTF) are out of scope for the default product path.

## Project package

Each customer lives under `public/projects/<projectId>/`:

| File | Role |
|---|---|
| `project.json` | Branding, locales, contact, asset registry, apartment types, scenes, transitions |
| `inventory.json` | Commercial unit records (`id`, floor, status, price, area, rooms, orientation, layout type) — separate from media |
| `layouts/<type>.json` | Architectural layout: room polygons/labels in normalized plan space |
| `media/<assetId>/` | Built CDN-ready variants (never edit by hand; produce via `npm run assets:build`) |

Validate with `npm run validate:project -- <projectId>`.

## Experience states

Scenes declare one of:

- `EXTERIOR` — hero building imagery or an orbit **image sequence** (production target 120–240 frames; demos may ship partial rings with `orbit.completeness: "partial"`); hotspots for unit selection; day/evening variants; optional `orbit` + `frameHotspots`
- `APARTMENT_PLAN` — photoreal top-down plan on a studio background
- `APARTMENT_DOLLHOUSE` — isometric / cutaway dollhouse
- `INTERIOR_ROOM` — guided room stills with optional link anchors
- `PANORAMA` — equirectangular 360 only when a true panorama asset exists (never a perspective still). Doorway navigation uses yaw/pitch hotspots; see `docs/ROOM_PANORAMA_SPEC.md`.

See `docs/ORBIT_ASSET_SPEC.md` for the production orbit delivery contract.

### Apartment types

`apartmentTypes[]` is the reusable product model. Each type owns layout, plan, dollhouse, room scenes, optional `bedrooms` / `designCollection`, and transition overrides. Inventory **instances** reference a type plus commercial fields (`price`, `status`, `mirrored`, `facade`, `viewDirection`, `viewVariant`, `windowViewAsset`, area splits). Do not hardcode a single layout for every unit. Multi-project: load with `?project=<id>` (e.g. `harbor`).

Navigation and timing are owned by `ExperienceController` + `TransitionController`. Transition kinds: `zoom`, `push`, `crossfade`, `sequence`, `video`.

## Asset kinds

| Kind | Master | Built outputs |
|---|---|---|
| `image` | JPG/PNG/WebP master | `{width}.{avif,webp,jpg}` for each declared width |
| `sequence` | Folder of frames | `{frame}-{width}.{webp,jpg}` |
| `video` | Externally encoded WebM/MP4 | Copied as `video.{webm,mp4}` |
| `panorama` | Equirectangular master | Same responsive image set; viewer is WebGL with CSS fallback |

Never upscale beyond the master. Prefer AVIF/WebP with JPG fallback. Hero assets use `priority: "hero"`; everything else loads on demand / prefetch.

## Hotspots

- **Facade grid** — `stations` (x) × `lines` (y per storey band) with cell spans → unit polygons in normalized image space `[0,1]`. Recalibrate when the exterior master changes (`scripts/calibrate-facade.mjs`, `scripts/grid-overlay.mjs`).
- **Polygons / anchors** — room picks on plan/dollhouse/interior, also normalized to the framed media region.
- **Frame-dependent geometry** — for rotation sequences, hotspot sets may be keyed by frame index so highlights stay aligned while the building turns. Do not fake rotation with unrelated inconsistent AI frames.

## Architectural consistency

All media for one `apartmentType` must share the same layout: wall positions, doors, windows, proportions, materials and furniture placement where visible. Demo projects may use AI conceptual architecture if the UI discloses it. Real customer projects must start from approved drawings / BIM; AI may furnish and light, not invent a different plan.

## Provenance

Every asset entry should carry `provenance` (`kind`, tool, basedOn, license). Record redistribution notes in `assets/ATTRIBUTION.md`. No silent CDN dependencies at runtime unless the project explicitly sets `VITE_MEDIA_BASE_URL`.

## Out of scope for v2

- Procedural building meshes, physics character controllers, Rapier collision, storey construction animations
- Purchasing marketplace 3D kits without approval
- Presenting ordinary perspective photos as 360 panoramas
