# Asset production pipeline

Repeatable workflow for onboarding a customer building onto the cinematic experience engine without custom code.

## Principles

1. **Architecture first** — approved plans / BIM / survey drawings define walls, openings and areas.
2. **One layout type, many units** — shared plan/dollhouse/rooms; inventory differentiates floor, price, status, orientation.
3. **Masters → build** — only edit files under `assets/source/`; run `npm run assets:build -- <projectId>` for runtime media.
4. **Disclose conceptual work** — AI imagery must be labelled in `project.disclosure` until replaced with client CGI.
5. **No paid APIs / stock packs** without written approval.

## Pipeline stages

```text
Drawings / concept refs
        ↓
Layout JSON (normalized room polygons + labels)
        ↓
Master stills (exterior day/evening, plan, dollhouse, rooms [, panorama])
        ↓
Optional motion (plan↔dollhouse sequence, short transition video)
        ↓
Hotspot calibration (facade grid, room anchors)
        ↓
npm run assets:build → public/projects/<id>/media
        ↓
npm run validate:project → capture:journey / e2e
```

## Required masters (polished vertical slice)

Prioritize **one exterior** and **one apartment type** before multiplying inventory.

| Asset ID | Purpose | Format | Resolution | Camera / lighting | Consistency |
|---|---|---|---|---|---|
| `exterior-day` (sequence) | Hero orbit around the building | 12–36 JPG frames in a folder | ≥1280×720 (prefer 1920×1080) | Consistent clockwise (or surveyed) angles; same materials/lighting family | `frameHotspots` for selection angles; do not invent unrelated buildings between frames |
| `exterior-evening` (sequence) | Matching evening orbit | Same frame count/framing as day | Same | Relight of the same angles | Hotspot keys identical to day |
| `exterior-evening` | Blue-hour / warm window glow | Same framing as day | Same | Relight of the **same** building geometry — not a new invention | Hotspot grid identical to day |
| `type-*-plan` | Photoreal top-down plan | Studio ivory background | ≥1920×1080 | Orthographic / soft top light, oak floors, soft shadows, room labels baked or overlaid in UI | Matches `layouts/*.json` |
| `type-*-dollhouse` | Isometric cutaway | Same studio | Same | Matching furniture & openings as plan | Same layout |
| `type-*-{room}` | Guided interiors | Perspective stills | Same | Japandi / warm Scandinavian; oak, ivory, soft sun | Doors/windows align with plan |
| `type-*-plan-to-dollhouse` | Motion bridge | 24–30 frames or short video | Same | Morph plan → dollhouse | First/last frames = plan/dollhouse masters |
| `type-*-pano-*` (optional) | True 360 | Equirectangular | ≥4096×2048 | Level horizon | Same room as still |

### Naming

```text
assets/source/generated/<project>-exterior-day.jpg
assets/source/generated/<project>-exterior-evening.jpg
assets/source/generated/<project>-type-a-plan.jpg
assets/source/generated/<project>-type-a-dollhouse.jpg
assets/source/generated/<project>-type-a-living.jpg
assets/source/generated/plan-to-dollhouse-frames/000.jpg …
```

Runtime keys are the `assets` map in `project.json`, not the filename.

### Optimization targets

- Hero decode ≤ ~600 KB at 1280 WebP/AVIF; provide 640 for mobile
- Sequences: WebP preferred; keep frame count ≤ 30 for plan↔dollhouse
- Do not prefetch every room on first paint — hero only, then apartment bundle on unit select

## Generation prompts (external / AI assist)

Use these as starting prompts. Always attach the layout diagram and previous stills as references. Reject outputs that change wall topology.

### Exterior day

> Photoreal architectural photography of a contemporary five-storey limestone residential building with vertical timber fins, floor-to-ceiling glazing and glass balconies on a landscaped corner street. Warm late-afternoon light, realistic cars and pedestrians, mature trees, distant city and mountain backdrop. Premium developer brochure quality. No text, no logos, no watermark.

### Exterior evening

> Same building and camera as the day hero, blue hour, soft interior glow in windows, street lamps on, coherent materials and balcony rhythm. Photoreal, no text.

### Floor plan

> Photoreal furnished top-down apartment floor plan on a seamless ivory studio background. Accurate room boundaries from the reference layout diagram, oak flooring, soft architectural shadows, designer Japandi furniture, door swings, glazed terrace. No people, no UI chrome.

### Dollhouse

> Photoreal isometric apartment cutaway matching the floor plan reference exactly, ceiling removed, warm natural light from the terrace side, ivory studio backdrop, same furniture and materials as the plan.

### Interior room (living example)

> Photoreal interior of the living room looking toward the terrace, matching the dollhouse layout: oak floor, cream sofa, sheer curtains, soft sunlight, mountain view beyond the glass. Luxury architectural visualization, Japandi minimalism. No people, no text.

### Plan → dollhouse sequence

> Image-to-video (or frame interpolation) from the plan master to the dollhouse master, held framing, no camera shake, no morphing into a different floor plate.

## Calibration & QA

1. Overlay facade grid (`scripts/grid-overlay.mjs`) — every unit bay must sit on a real window/balcony group.
2. Confirm plan room polygons hit the correct spaces (`layouts/type-a.json`).
3. Play plan↔dollhouse sequence — first and last frames must match stills.
4. Walk every room nav path; no blank frames (`npm run capture:journey`).
5. Mobile crop: set `focus: [x, y]` on hero/interior assets so `object-position` keeps the building readable.

## Customer onboarding checklist

- [ ] Branding theme + wordmark + locales + contact
- [ ] Inventory CSV/JSON with stable unit IDs
- [ ] One layout type with measured rooms
- [ ] Exterior day (+ evening if sold)
- [ ] Plan + dollhouse + room set for the hero type
- [ ] Hotspots calibrated
- [ ] Media built & validated
- [ ] Disclosure copy reviewed by client
- [ ] Desktop + mobile journey capture signed off

## Tools (approved local / free path)

| Step | Tool |
|---|---|
| Layout diagram | `scripts/render-layout-diagram.mjs` or client CAD export |
| Stills | Client CGI (Twinmotion / Corona / V-Ray) or approved AI image tools |
| Sequence | AI image-to-video or Blender camera morph; extract frames |
| Encode | `scripts/build-media.mjs` (Sharp) + external ffmpeg for video |
| QA | Playwright e2e + `capture:journey` |

Do not depend on low-quality free GLB kits for the hero experience.
