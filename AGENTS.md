# Project instructions

- This is a **premium cinematic real estate sales platform**. Visual quality, architectural consistency, performance and commercial reusability take priority over genuine real-time 3D.
- The default experience is configuration-driven pre-rendered CGI, AI-assisted architectural imagery, image sequences, cinematic transitions, interactive hotspots and optional panoramas. Read `docs/ASSET_CONTRACT.md` and `docs/ASSET_PIPELINE.md` before implementing.
- Keep everything under `references/` unchanged. HTML prototypes and concept images are historical / art-direction references, not the production runtime.
- Real-time WebGL geometry (Three.js procedural buildings, physics walkthroughs, collision controllers) must not be the default customer experience. Panorama viewing may use WebGL when supported, with a graceful fallback. Do not revive the retired brick-block / CC0 furniture demo as the hero.
- Historical realtime-3D briefs live under `docs/history/` and are superseded by this document and the cinematic engine in `src/engine/`.
- Do not claim photorealism, asset availability, browser compatibility, or passed tests without evidence. If an asset is missing, show a clear message. Label conceptual / AI / demo content explicitly in the product UI.
- Use strict TypeScript, composable modules, clear naming, stable mutually compatible dependencies and a lockfile. Prefer small, working vertical slices over excessive abstractions.
- Treat media paths, scene IDs, hotspot geometry, transitions and camera/viewport settings as data in `project.json`. Separate commercial inventory from presentation media. No customer-specific scene logic in the reusable experience engine.
- Keep a single owner of navigation/transitions (`ExperienceController` + `TransitionController`), cancel in-flight transitions on interruption, and clean up animation, media caches and any GPU resources (including panorama).
- Preserve stable apartment and room IDs across scenes, LODs and media variants. Hotspots use normalized coordinates or frame-dependent geometry.
- No paid asset purchases, unauthorized scraping, unlicensed models or silent external network dependencies. Record asset provenance and license in `assets/ATTRIBUTION.md`, and only redistribute if permitted.
- Always provide explicit load/error states. A blank stage between scenes is a failed acceptance test. The default journey must work without real-time 3D geometry.
- Run build, typecheck and tests after changes; report commands and actual results. Distinguish visual QA (screenshots / journey capture) from automated functional tests — passing tests alone never clears the visual quality gate.
