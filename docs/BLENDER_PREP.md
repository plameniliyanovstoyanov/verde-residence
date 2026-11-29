# Blender preparation

Blender was not available in the environment used to build this demo. Use this when a real architectural model arrives. The app loads glTF; it does not import `.blend` files.

1. Work in metres, Y-up, -Z forward if the DCC uses that, and apply scale before export.
2. Put every GLB on one site origin. If an interior is modelled at its own origin, store one world transform in the manifest and apply it once.
3. Name the groups the manifest will reference. Stable ids belong in glTF `extras` (`id`, `floorId`, `apartmentId`) as well as object names.
4. Keep these separable: storey shells, slabs, roof, selection proxies, interior walls, furniture, collision. Collision can be a simple mesh; do not rely on furniture density for walking.
5. UVs and PBR maps only. Blender shader nodes and world lighting do not survive glTF. Export base colour, normal, roughness/metallic or ORM. Set colour textures to sRGB and data textures to linear.
6. Export glTF 2.0 binary (`.glb`) with the official glTF 2.0 addon: https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html
7. Inspect the file:

```bash
npm run inspect:glb -- public/assets/models/building-exterior.glb
```

8. Register the paths, node ids, storeys and camera poses in a new project folder (see the README). Run `npm run validate:project -- my-project`.
9. Check that a floor can be isolated by hiding the authored groups, and that the entry path does not pass through collision meshes. Fix the path in the manifest if it does.

Draco, Meshopt and KTX2 are optional. If you use KTX2, keep the Basis transcoder that already ships in `public/assets/basis/`. Do not point the app at a decoder CDN.
