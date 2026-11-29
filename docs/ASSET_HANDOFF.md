# Asset handoff — what is still missing

The running app is a technical demo on CC0 stand-in models. It is **not** the photoreal VERDE concept.

## Do not treat these as the building

- `references/visuals/*` are AI art direction. They are not plans, elevations or meshes.
- `public/assets/models/apartment-block.glb` is a generic six-storey brick/render block (tevy, CC0). It is not the limestone-and-timber Sofia concept.
- `apartment-room.glb` and the furniture kit are a reusable demonstration interior. They do not match the block’s window grid or the concept floor plan.

## Files that would complete the visual gate

Put glTF 2.0 / GLB files here and point `public/projects/<id>/manifest.json` at them. Metres, Y-up, shared site origin. See `docs/ASSET_CONTRACT.md` and `docs/BLENDER_PREP.md`.

| Path | What it must contain |
|---|---|
| `public/assets/models/site.glb` | Roads, sidewalks, neighbouring buildings, terrain. Same origin as the hero. |
| `public/assets/models/building-exterior.glb` | Target building split into storeys, facade, roof and construction phases (`Floor_F01` … `Roof`). |
| `public/assets/models/floor-F03.glb` | That building’s real floor plate and apartment footprints. |
| `public/assets/models/apartment-A301.glb` | Furnished apartment in the same frame, with hideable ceiling, collision meshes and a tested entry path. |
| `public/assets/models/apartment-A302.glb` | Second unit, or a documented reuse of A301. |
| HDR + PBR | Already possible with the local tevy skies and materials, or replacements listed in the manifest. |

Until those files exist, keep `demo: true` and the on-screen disclaimer. Do not describe the CC0 block as the VERDE design.

Blender is **not** installed on the machine that built this demo (`BLENDER_NOT_FOUND`).
