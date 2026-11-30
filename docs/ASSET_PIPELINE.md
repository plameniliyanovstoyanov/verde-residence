# Asset production pipeline

Architectural content is the bottleneck. Frontend consumes manifests; generation stays offline until approved.

## Manifest fields (per deliverable)

| Field | Purpose |
|---|---|
| `projectId` / `apartmentType` / `unitId` | Scope |
| `sourceReference` | Plan, dollhouse, exterior master, or BIM id |
| `camera` | Perspective / azimuth / height |
| `lighting` | Day / evening / interior |
| `designCollection` | japandi · contemporary-luxury · scandinavian · modern-urban · premium-natural |
| `windowOrientation` / `viewVariant` | Instance-specific views |
| `startFrame` / `endFrame` | Transition lock frames |
| `format` / `resolution` | Delivery |
| `license` / `provenance` | Redistribution |
| `generationStatus` / `approvalStatus` | Workflow |

Store drafts under `assets/source/generated/` and register in `project.json` only after visual approval. Run `npm run assets:build -- <projectId>`.

## Tooling (no unpaid spend)

- **GPT Image / Cursor GenerateImage** — conditioned stills (plan → dollhouse → rooms).
- **Higgsfield / Seedance** — short cinematic takes when credits are authorised; encode reverse for back nav.
- **ffmpeg** (`scripts/extract-orbit-frames.mjs`) — frame rings from orbit video.
- **sharp** (`scripts/build-media.mjs`) — AVIF/WebP/JPG variants.

Do not purchase credits or paid APIs without authorisation. Prefer precise prompts + reference images over unconditioned generation.

## Orbit

See `docs/ORBIT_ASSET_SPEC.md`. Prefer one locked CGI trajectory over per-frame invention.

## Mask generation (roadmap)

1. Calibrate exterior camera for each orbit keyframe.
2. Project apartment footprints from layout metres → image polygons.
3. Emit `frameHotspots` JSON; human-check corners and occlusion.
4. Until automated, maintain keyframes every ~15–30° and cull by unit `facade`.

## Validation

```bash
npm run validate:project -- verde
npm run validate:project -- harbor
npm test
npm run build
```

Missing masters must surface as explicit media errors — never silent blank canvas.
