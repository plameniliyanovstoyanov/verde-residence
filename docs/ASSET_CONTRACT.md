# Asset contract — draft v1

A real building is an external asset, not something the app should attempt to draw from boxes. Use the same coordinate system across all assets so transitions are spatially coherent.

## Geometry and metadata

- glTF 2.0 / GLB, meters, right-handed, Y-up in the exported scene. Floor elevation is configurable; no hardcoded assumption about floor height.
- Export a common origin, ground datum and orientation for all GLBs. A local world origin near the site avoids floating-point problems. If interiors use local origins, store a world transform in the manifest and apply it exactly once.
- Export named objects or custom properties (glTF `extras`) for stable IDs. Do not rely solely on duplicate object names. Validate every referenced node ID against the imported model. GLB names are conventions, not a requirement for arbitrary externally sourced assets.

Suggested hierarchy (illustrative, not a supplied asset):

```text
Site
  Building_B01
    Floor_F01
      Shell_F01
      Slab_F01
      Select_F01
      Apartment_A101
        Select_A101
        Room_Living
        Room_Bedroom
        Collision
      Apartment_A102
    Floor_F02
    ...
    Roof
  Context
    Roads
    Sidewalks
    Neighbors
    Vegetation
    Vehicles
    People
```

Keep roof, slabs, exterior shell, selection proxies, interior walls, furniture, and collision proxies separately controllable. Floor slabs/roof can occlude selection; isolate or disable their picking when required. Do not duplicate every apartment interior in the initial download.

## Asset packs (expected, not present)

| Asset | Purpose |
|---|---|
| `site.glb` | Terrain, roads, sidewalks, neighboring buildings |
| `building-exterior.glb` | Target building, segmented by storey, facade, roof and construction phases |
| `floor-F03.glb` | Detailed floor layout with selectable apartment proxies |
| `apartment-A301.glb` | Furnished model apartment, separately controllable roof/walls, collision mesh |
| `apartment-A302.glb` | Second apartment or verified reusable layout instance |
| HDR environment | Lighting/reflections, verified redistribution license |
| Texture packs | PBR materials, baked lighting where suitable |
| Optional context assets | Instanced trees, cars, people and street furniture |

Use a typed manifest describing project ID, asset URLs, node IDs, world transforms, storeys, apartment footprints, bounds, spawn/waypoint camera poses, construction phases, room IDs, collision mesh IDs, and optional day/night material targets. Validate it (e.g. Zod). Inventory records (status, price, area, rooms) link to stable apartment IDs and are separate data. All fictional data must be marked demo data.

Use GLB `extras`/sidecar metadata for mapping if possible; manual 3D tagging in Blender is acceptable for the first building. A future IFC import pipeline may extract `IfcBuildingStorey`, `IfcSpace` and geometry where available, but apartment grouping, materials and camera paths may still require human review. No manual pixel polygon drawing is part of the production flow.

## Visual production

Reference images: `references/visuals/concept.png` and its four crops. The art target is a contemporary Sofia-inspired residential development with detailed concrete/stone facade, warm timber accents, realistic glazing, balconies, lush plants, street life and a plausible city/mountain background. These fictional images are not survey drawings or a geometry source.

For professional assets, request original Revit/ArchiCAD/IFC/Blender or other exportable architectural model, dimensioned floor plans, material specifications, surrounding site information, and rights to use the assets. In Blender, prepare semantic groups and pivots, UVs and PBR textures, correct normals, lightmaps/AO as appropriate, and export GLBs. Blender world lighting and arbitrary shader graphs do not transfer directly to glTF. Bake/export appropriate maps and recreate environment lighting in Three.js. Verify texture color spaces and UV channels, avoid double-baked lighting when using dynamic lights.

Optimization: inspect baseline size and draw calls before compressing; use glTF Transform and Meshopt or Draco with matched local decoder, KTX2 only with configured transcoder; choose supported combinations. Keep collision meshes uncompressed or suitably simple. Use instancing, LODs and staged loading. Test material/metadata preservation after optimization.

## Licensing

Track each asset's filename, original URL/author, license, attribution, modifications and redistribution permission in `assets/ATTRIBUTION.md` (or equivalent). Do not assume a marketplace download can be redistributed. If no suitable building asset is available, make the asset blocker explicit; development proxies may test the controller but cannot meet the photoreal visual acceptance gate.
