# VERDE Residence — Video-driven experience redesign

## Reference and scope
Use `verde-video-reference.jpg` alongside the original MP4 and the existing VERDE concept images. The video defines the interaction choreography; the original VERDE concept defines the desired exterior architecture. The clip does not establish the underlying rendering technology, unrestricted movement, or a construction intro. Keep true real-time 3D as our own product requirement. Do not copy the other brand, exact architecture, or proprietary assets.

## Priority
Replace the current exposed-shell flow with three visually distinct but architecturally consistent 3D presentation contexts: exterior, isolated architectural floor/unit viewer, and immersive interior. Do not simply improve materials on the broken cutaway. Preserve existing project architecture and tests where useful. Implement a working vertical slice for one coherent furnished apartment before replicating it across floors. 

## Choreography
1. Exterior: complete premium building within a coherent city environment, attractive aerial composition, warm windows, realistic sky, vegetation, streets, vehicles and distant context. Constrained smooth orbit. Hover highlights the actual selectable unit/floor and shows minimal contextual information. Avoid large permanent overlay panels. 
2. Selection: keep floor/unit data and selection semantics. The intermediate full-floor picker is optional if direct unit selection is possible; the reference jumps from exterior to isolated unit. If a floor selector is needed, show a complete detached floor plate, not a cut-open shell. 
3. Plan: transition to a neutral warm-white studio background and a centered, complete apartment viewed from above. Hide the entire exterior, neighboring floors, road, grass and unrelated meshes. The apartment must have a continuous slab and correct geometry. 
4. Dollhouse: smoothly tilt/orbit into an architectural three-quarter view. Use intentionally removable ceiling and wall segments; all furniture, doors, windows and room layout remain coherent. Use orthographic framing or a suitable perspective with controlled distortion. 
5. Interior: perform a short camera push from dollhouse to a validated interior anchor, restoring full walls and ceiling and hiding cutaway-only geometry at an occluded or masked moment. Eye-height camera, natural perspective, guided room hotspots (bedroom, living room, kitchen, bathroom). Retain optional free navigation and collisions; the clip does not prove free movement. Room transitions must use valid doorway paths or a brief masked transition, not pass through solid walls. 
6. Back: reverse the flow, restore prior camera/selection, support interrupted transitions, and avoid blank frames. Intro remains a separate skippable feature, not a requirement demonstrated by the clip.

## Architecture
- Keep a shared spatial source of truth for apartment dimensions, shell openings, rooms, collision and camera anchors. Exterior and studio/interior presentation may use different local transforms, but must derive from a coherent architectural asset set.
- Use one Canvas/renderer and a single camera owner where practical; explicit visibility groups or stage scenes and deterministic state machine. Camera choreography and projection changes must be controlled, not competing timelines. Preload destination and compile materials before transition.
- Do not use images/videos as substitutes for geometry, and do not pretend disconnected free models are a matching architectural set.
- Obtain or create a legally usable, coherent premium architectural asset set; use Blender for preparation and baking. If the required asset is missing, document exact gaps and keep the visual gate failing. Do not claim photorealism based on code tests.

## Timing targets (proposed, not measurements of the clip)
- Hover response: 100–150 ms.
- Exterior to isolated plan: 400–700 ms once ready.
- Plan to dollhouse: 600–900 ms.
- Dollhouse to interior: 700–1000 ms.
- Guided room changes: 500–900 ms, subject to safe camera path.
- Back: 400–700 ms. Respect reduced motion. Show immediate input feedback and prevent simultaneous camera writers.

## Visual quality and acceptance
- Premium coherent architecture, materials and interior; soft shadows/contact grounding, indirect lighting or baked lighting, natural wood and fabrics, believable window light, controlled exposure. Do not try to solve geometry by adding bloom.
- Capture exterior, top-down plan, dollhouse, bedroom, living room and bathroom at comparable camera angles to the reference. Record a complete 15–25 second journey. Verify no grass, other floors, floating walls, furniture or facade geometry visible in studio/interior; no holes or missing ceilings in walkthrough; no camera clipping; no UI obstruction.
- Run build, typecheck, unit and end-to-end tests, plus a manual room walkthrough. Measure actual click-to-settled timing and FPS/frame times on identified hardware when available; distinguish SwiftShader from GPU results. Report technical and visual gates separately.
- Implement the scene isolation and camera flow first, then improve assets and visual quality. Do not stop at a plan. Do not spend effort on backend, SaaS or extra features until the vertical slice is visually convincing.
