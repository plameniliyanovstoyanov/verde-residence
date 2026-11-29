# Asset attribution

All runtime models, skies and PBR materials below are **CC0 1.0** from [tevy.dev](https://tevy.dev) (GitHub: [iruizsalinas/tevy](https://github.com/iruizsalinas/tevy)). The site states that every asset is dedicated to the public domain under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Redistribution is permitted. No payment, account or remote CDN is required at runtime.

Pinned downloads are versioned URLs such as `https://tevy.dev/models/apartment-block/v2/lod0.glb`. SHA-256 values were checked against `https://tevy.dev/models.json`, `skies.json` and `materials.json` by `scripts/download-assets.mjs`.

| Local file | Original | Notes |
|---|---|---|
| `public/assets/models/apartment-block.glb` | tevy `apartment-block` v2 LOD0 | Hero exterior. Single shell, not authored as storey groups. The app splits triangles by height and keeps the original quantized vertex buffers. |
| `public/assets/models/apartment-room.glb` | tevy `apartment-room` v2 LOD0 | Furnished living-room module. Shell, glass and blinds are hidden. It does **not** match the apartment-block plan. |
| Context GLBs (trees, road, sidewalk, cars, people, lamps, planters, neighbours) | tevy LOD0 models named in `public/projects/verde/manifest.json` | Instanced by cloning. Neighbours are different buildings, labelled only as context. |
| Interior furniture and wall GLBs | tevy LOD0 models listed under `interiorModels` | Lazy-loaded on the first floor selection. Reused for both apartments. |
| `public/assets/skies/*.jpg` | tevy UltraHDR skies `scattered-cumulus`, `moonlit-night`, `dusk` | Day, night and an unused dusk file kept for the lighting set. |
| `public/assets/materials/*` | tevy 1K KTX2 PBR sets | Meadow ground, paving, oak floorboards, white plaster. Local Basis transcoder in `public/assets/basis/`. |

## Modifications

- No GLB bytes were rewritten on disk.
- At runtime the apartment block is reindexed into storey phases. Vertex buffers stay shared with the decoded glTF.
- Furniture and wall modules are moved onto a demonstration plan inscribed in the measured shell. That plan is not an architectural drawing of VERDE or of the CC0 block.

## Not from tevy

- `references/` is the supplied handoff (HTML prototypes and AI concept art). It is not redistributed as a 3D asset and is not a survey.
- Fonts: Cormorant Garamond and Manrope via `@fontsource` (SIL Open Font License), bundled locally.

## Still required for the visual acceptance gate

A real architectural model of the VERDE building (segmented storeys, facade, roof, matching floor plates and a furnished apartment in the same coordinate frame), plus a surveyed or designed site. See `docs/ASSET_HANDOFF.md` and `docs/BLENDER_PREP.md`.
