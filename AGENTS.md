# Project instructions

- This is a genuine browser-rendered 3D property explorer. Read `CURSOR_PROMPT.md` and `docs/ASSET_CONTRACT.md` before implementing.
- Keep everything under `references/` unchanged. The HTML prototypes are historical references, not the production app. The generated imagery is art direction only.
- No image/SVG hotspots, pre-rendered video, 2.5D parallax, fake camera zoom, or panorama may replace any required 3D interaction. These may only be explicitly labelled optional fallback or supplementary media.
- Do not claim photorealism, asset availability, browser compatibility, or passed tests without evidence. If an asset is missing, show a clear message and label any development geometry as placeholder.
- Use strict TypeScript, composable modules, clear naming, stable mutually compatible dependencies and a lockfile. Prefer small, working vertical slices over excessive abstractions.
- Treat asset paths, IDs, camera poses and transforms as data. Separate commercial inventory from geometry. No project-specific geometry or hardcoded scene logic in the reusable controller.
- Keep a single owner of camera updates, cancel transitions on interruption, and clean up animation, input, and GPU resources.
- Use actual mesh raycasting and collision geometry. Preserve selection IDs across LODs and scene transitions.
- No paid asset purchases, unauthorized scraping, unlicensed models or silent external network dependencies. Record asset provenance and license, and only redistribute if permitted.
- Always provide explicit WebGL/load/error states. A blank canvas is a failed acceptance test. Image fallback is never a successful 3D test.
- Run build, typecheck and tests after changes; report commands and actual results. Distinguish WebGL rendering verification from software-renderer or UI-only tests.
