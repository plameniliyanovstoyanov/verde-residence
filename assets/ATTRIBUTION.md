# Asset attribution

## Runtime media (cinematic demo)

VERDE demonstration stills and the plan→dollhouse sequence under `assets/source/generated/` and the built variants in `public/projects/verde/media/` are **conceptual AI architectural visualisations** produced for this project (Cursor GenerateImage / GenerateVideo workflows), directed from `references/visuals/*` and the Type A layout diagram.

| Asset | Based on | Notes |
|---|---|---|
| `verde-exterior-day.jpg` | `references/visuals/exterior-day.png`, `concept.png` | Hero facade — not a survey of a real building |
| `verde-exterior-evening.jpg` | Exterior day master | Relight / blue-hour variant |
| `verde-type-a-plan.jpg` | `assets/source/type-a-layout-clean.png` | Photoreal plan still |
| `verde-type-a-dollhouse.jpg` | Plan + layout | Matching cutaway |
| `plan-to-dollhouse-frames/` | Plan + dollhouse masters | 30 extracted frames from image-to-video |
| Room stills (`living`, `kitchen`, `bedroom`, `bathroom`, `entrance`, `terrace`) | Plan + dollhouse (+ interior concept refs) | Guided interiors; kitchen edited to remove plan-inconsistent island |
| Type C equirectangular panoramas (`assets/source/generated/panoramas/type-c/*.jpg`) | `layouts/type-c.json` door graph | **PLACEHOLDER** 4096×2048 masters for node-based 360 navigation. Must be replaced with photoreal Type C panoramas before commercial / investor use. See `docs/ROOM_PANORAMA_SPEC.md`. |

License: generated for this repository’s demo. Redistribute only with the in-product disclosure that data and imagery are conceptual / demo. Not a real property offer.

## References (not runtime)

- `references/` — supplied handoff HTML prototypes and art-direction imagery. Unmodified. Not served by the app.

## Fonts

- Cormorant Garamond and Manrope via `@fontsource` (SIL Open Font License), bundled locally.

## Retired realtime-3D pack

Previous CC0 GLBs / KTX2 materials / skies from [tevy.dev](https://tevy.dev) were removed from the default product path when the cinematic pivot landed. They are not required to run the app. Historical notes remain in `docs/history/`.
