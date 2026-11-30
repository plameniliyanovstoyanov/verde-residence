# Cursor Agent — implementation brief

Act as a senior creative frontend engineer, Three.js developer and technical art engineer. Implement VERDE Residence, a cinematic, photorealistic, browser-based real estate experience for a fictional six-storey residential development in a Sofia-inspired urban neighborhood. The long-term goal is a reusable platform for real construction companies. I am a senior React/TypeScript developer; prioritize maintainable code and a runnable implementation, not a tutorial or a plan-only response.

## 1. Read the supplied material

Inspect `AGENTS.md`, `docs/ASSET_CONTRACT.md`, both historical HTML prototypes and their screenshots, and all images in `references/visuals/` before coding. The ATELIER prototype shows the interaction flow but its procedural geometry looks like a toy. The VERDE prototype is a better visual/UI reference but is image-based. Neither is the desired product. The AI-generated concept is an art direction reference only, not a real architectural plan or 3D asset. Preserve the reference files.

## 2. Non-negotiable product goal

The primary experience must be a **real-time, genuine 3D world** rendered in the browser. The building, surrounding streets, sidewalks, neighboring buildings, vegetation, vehicles, people and interiors should have realistic geometry and physically based materials. The scene must respond to camera motion with real perspective, depth, occlusion and parallax. Aim for premium architectural visualization, not a stylized game, wireframe, box tower or a photo carousel.

Do not implement the required flow using SVG/pixel hotspots, 2D images, video, panoramas, fake perspective or CSS zoom. A fallback still image is acceptable only for unavailable WebGL, explicitly labelled. Do not write a custom rendering or tween engine: use Three.js and an experience controller. Do not pretend that generating a few primitive boxes or a texture projected onto a flat facade fulfills the visual requirement.

## 3. User journey and behavior

1. **Intro / construction** — open on a cinematic view of the urban site. Animate actual 3D construction groups in a plausible sequence (foundation, slabs/storeys, facade, roof, finish). Use smooth easing and subtle camera movement; the neighborhood remains visible. Introduce evening lighting and glowing windows as an optional final flourish. Provide Skip intro and Replay. Replay/skip must safely reset or complete every animated property.
2. **Building explorer** — user gains orbit, zoom and controlled pan around the real building, full horizontal 360° rotation, sensible distance and polar limits. Keep target building and context spatially consistent. Highlight hovered/selectable floors using raycastable 3D proxies and a tasteful outline/overlay, including on touch and from different angles. A floor list offers accessible alternative navigation. Show availability and floor labels. Day/night toggle updates actual lighting, sky and window emission.
3. **Floor isolation** — on selecting a floor, lock free camera controls, orbit/elevate the camera into a useful top-down/oblique position and hide or animate away obstructing upper floors/roof and shell. Reveal a geometrically correct floor plan. Transition must be reversible, and work regardless of starting orbit angle. Show the real apartments in that floor. Load the detailed floor model before revealing it. Do not fade between unrelated photographs.
4. **Apartment selection** — raycast actual apartment geometry or footprint proxies. Show demo inventory (available/reserved/sold), area, rooms, price, orientation and selected floor. Mark sold units as not reservable; optionally allow viewing. Keep data separate from mesh objects. Provide at least two selectable apartments on the detailed floor, with honest labels if a reusable layout is used. Back navigation restores the parent view.
5. **Cinematic entry** — when an apartment is selected, isolate it and show a furnished dollhouse view; on Enter apartment, bring back the appropriate walls and ceiling and move camera along a safe path into the apartment at human eye height. Use data-driven waypoints or computed paths validated against the geometry. If the path crosses geometry, fix the path rather than masking a broken camera transition. Preserve spatial orientation with a shared coordinate frame. Do not switch to a static image. Preload destination model, expose a progress state, and support interruption/back safely.
6. **Walkthrough** — actual first-person movement in 3D through at least living room, bedroom and another connected area. WASD/arrow keys, mouse look via user-initiated pointer lock, escape to release, collision against walls and solid objects, valid spawn and reset, optional room-to-room guided navigation. Add touch-friendly room navigation and look controls, with graceful degradation. Provide exit back to apartment, floor, or exterior. Free movement must not pass through walls or fall out of the model.

## 4. Stack and engineering decisions

- Vite + React 19 + TypeScript strict mode, Three.js, stable React Three Fiber v9 (verify actual peer dependencies), `@react-three/drei`, GSAP, Zustand, `@react-three/rapier` if compatible, Zod for manifest validation, Vitest and Playwright. Use an alternative library only for a documented compatibility reason. Verify current stable versions and peer dependency constraints before installing. Commit lockfile; no `--force` / `--legacy-peer-deps` to hide incompatibilities.
- WebGL2 for the initial version, not experimental WebGPU. Desktop-first, responsive UI. Keep app local and functional without a backend, account, API key, or remote runtime CDN. Asset downloads for setup may use the internet with permission; runtime assets should be local or explicitly configured.
- A single persistent Canvas, with staged model loading and scene groups; do not remount the renderer at every step. One camera owner at a time (orbit, transition or walkthrough), no competing per-frame writers. Use GSAP timelines to animate object transforms/material properties and a camera path/controller to drive camera pose and look direction. Update a target or quaternion consistently. Use delta time for movement, never React setState on every frame. Cancel and dispose timelines, event listeners, textures and geometries safely; avoid disposing shared cached resources still in use.
- Separate the flow/state machine from renderer and inventory. Represent mode (`intro`, `building`, `floor`, `apartment`, `walkthrough`) and explicit loading/transition/error state; define valid events and guards. Prevent rapid-click races, double transitions and stale promises, provide cancellation and return paths. Prefer a simple typed controller + Zustand store over a speculative framework.
- Use `useGLTF` / GLTFLoader, scene indexing, `Box3` bounds, named nodes or metadata, real raycasting, appropriate collision proxies. Derive camera targets from bounds/configuration rather than hardcoding one building's dimensions. Do not use any arbitrary generated building dimensions as if supplied by an architect.

Suggested app structure (adapt as needed):

```text
src/
  app/
  experience/    # state, events, transition orchestration
  scene/         # canvas, site, building, floors, apartment, lighting
  camera/        # camera ownership, paths, orbit and walkthrough
  assets/        # manifest, validation, loader, node registry
  interactions/  # raycast selection, hover, collision, picking
  inventory/     # apartment records and domain types
  ui/            # overlays, breadcrumbs, lists, loading/error states
  tests/
public/
  assets/        # local models, textures, environment maps and decoders
  projects/      # demo manifest and inventory
```

## 5. Asset acquisition is the first visual milestone

No real GLB/IFC asset is supplied. Do not silently downgrade the project to procedural art. Inspect available local tools (including Blender if installed) and existing assets first. Identify a genuine, suitably licensed detailed modern residential building model and compatible furnished interior model(s), plus realistic contextual assets. Look at original creator sources, public-domain/CC0 sources (e.g. Poly Haven for HDRIs/textures, ambientCG for materials), and other licensed model sources. Do not presume any asset from a marketplace can be redistributed or buy anything. Verify license and actual availability, save provenance, inspect dimensions and semantic structure. Download only permitted assets and only with needed approvals. Prefer one consistent building + floor + interior over unrelated assets; if separate demonstration models are used, label them as such and do not claim a matching architectural layout.

If no adequate segmented building and matching interior can be sourced, do not stop all engineering: implement the 3D controller and tests using clearly labelled development geometry or a licensed test model, plus a model validation/inspection utility and a Blender asset-preparation workflow. Document exactly which missing files prevent the premium scene from being delivered and where to put them. A placeholder is not visual completion. Do not fake a GLB from an image, claim image-to-3D reconstruction is architecturally accurate, or substitute a picture as the required primary scene. If access requires payment, credentials or user input, request the specific asset instead of silently bypassing it.

Follow `docs/ASSET_CONTRACT.md` for geometry, manifest, metadata, licensing and optimization. Use realistic PBR material textures (base color, normal, roughness, metallic/AO as appropriate), HDR environment and reflections, directional shadows, physically plausible exposure and tone mapping, baked lighting where useful, and subtle optional post-processing. Make night lighting credible; a glowing material by itself does not illuminate the room. Build the urban context with quality instanced assets and LODs, not an empty plane. Avoid overly aggressive bloom, plastic appearance and arbitrary repeated box meshes. Aim for a cohesive aesthetic comparable to the supplied exterior and interior concept. Explicitly separate technical and visual acceptance.

## 6. Premium UI

Use the VERDE reference for luxury art direction: edge-to-edge scene, understated warm ivory and charcoal/forest palette, elegant typography, slim top navigation, clear building/floor/apartment breadcrumb, quiet floating property details, status chips, day/night switch, compass, fullscreen and contextual back controls. The 3D scene is the hero. Do not let large dashboard cards obscure it. UI in Bulgarian by default, with strings ready for translation. Data is fictional; clearly mark as demo. Provide keyboard focus, accessible labels, reduced-motion mode, visible input guidance and mobile controls. Keep the error message readable even if the Canvas fails.

## 7. Implementation order and verification

A. Audit references and dependency/asset availability. Produce a short checklist in `docs/IMPLEMENTATION_STATUS.md`; then execute, do not stop after planning.
B. Scaffold the app and ensure `npm install`, `npm run dev`, typecheck and production build work. Render an actual GLB or explicit development geometry in WebGL with error boundary, progress, resize and context-loss handling. Provide an asset manifest and validation tool.
C. Implement vertical slice: exterior orbit → select real floor via raycast → isolate → select apartment → transition → walkthrough → back. Add intro, skip/replay and day/night. Keep the scene interactive during normal usage.
D. Integrate and optimize licensed realistic assets if available; otherwise provide a concrete asset handoff and a labelled technical demo. Record real load size, draw calls, triangle count and frame rate on a named device/browser if measured. Initial exterior transfer budget target ~15–30 MB, interior assets lazy-loaded, desktop 60 FPS target and mobile 30 FPS target where feasible. These are engineering targets, not guaranteed measurements. Use adaptive quality, cap DPR, instancing, compressed textures/meshes and loading progress. Avoid fetching all interiors on launch.
E. Add Vitest for state guards, manifest errors, inventory mapping and cancellation behavior. Add Playwright checks for navigation, skip/replay, repeated transitions, back, mobile/desktop layout, missing asset and no-WebGL error states. Run browser-based WebGL smoke test where possible and capture actual screenshots of exterior, floor and interior. A software renderer or UI-only test is not a GPU performance benchmark. If WebGL cannot be tested locally, report this explicitly and supply exact manual GPU test steps. Do not mark visual or 3D tests passed based solely on screenshots from the old reference prototypes.

## 8. Acceptance criteria

Technical gate: real mesh geometry renders; orbit reveals actual depth; floor selection works from multiple angles; floor isolation reveals apartment meshes; camera transitions are reversible and interruption-safe; walking and collision work; day/night changes actual scene lighting; no blank screens or uncaught errors; missing assets and unsupported browsers show explicit messages; build/typecheck/tests have recorded results. A technical placeholder may satisfy controller tests but is not the final product.

Visual gate: a realistic detailed building and urban neighborhood, with trees, sidewalks, roads, cars, people and credible lighting, and a geometrically matching furnished interior. Looks close to a premium architectural presentation rather than the old ATELIER demo. Review screenshots manually against references. If the assets are not available or the art quality is not verified, mark this gate as incomplete and list the required assets/work, even if all engineering tests pass.

## 9. Deliverables

Create a runnable React project in this folder, source and lockfile, a clean README section with exact setup commands, asset manifest and demo inventory, asset provenance/license register, automated tests, implementation status and screenshots from the actual app where supported. Include instructions for adding a second development using new GLBs and metadata. No admin panel, SaaS billing, authentication, CMS, or backend in this MVP. Do not delete the supplied reference prototypes.

Start now. Inspect the files, implement the first working vertical slice, run it and test it, then improve the actual 3D scene as far as the available assets and tools permit. In your final summary, list the exact commands to run, what is working, what was tested, what was not tested, any assets still missing, and whether both acceptance gates are met. Do not report the project complete if the photoreal scene is still missing.

## Official technical references

- React Three Fiber installation and version compatibility: https://r3f.docs.pmnd.rs/getting-started/installation
- Drei: https://drei.docs.pmnd.rs/
- Three.js: https://threejs.org/docs/
- GSAP: https://gsap.com/docs/v3/
- React Three Rapier: https://github.com/pmndrs/react-three-rapier
- Blender glTF export: https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html
- glTF Transform: https://gltf-transform.dev/
