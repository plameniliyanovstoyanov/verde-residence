# Type C / A401 architectural audit

Benchmark apartment for the consistency repair. Other types are **not** cleared until they pass the same process.

## Root causes found

1. **Independent generation** — layout JSON, AI plan image and interior stills were authored separately, so hotspots from `layoutFrame` did not follow visible walls.
2. **Hand-tuned polygons** for entrance/bathroom/study sat on the wrong image regions (bathroom labels on kitchen/living).
3. **Shared masters** — kitchen reused living; study/bedroom-2/bedroom-3 reused one bedroom still.
4. **Living hijack** — `windowViewAsset` replaced the living-room interior with a window close-up.
5. **Viewport** — studio insets + region fit cropped larger plans behind the info panel.

## Fixes applied (Type C only)

| Item | Status |
|---|---|
| Authoritative `layouts/type-c.json` with circulation corridor | Done |
| Geometric plan rendered from layout (`scripts/rebuild-type-c-from-layout.mjs`) | Done |
| Plan hotspots = `layoutRectToImage` only (no hand polygons) | Done |
| Dedicated kitchen / study / bedroom-2 / bedroom-3 / terrace / bathroom / entrance | Done |
| Living no longer replaced by window view | Done |
| Inventory A301/A401 areas aligned to layout (114 / 22 / 136) | Done |
| Dev hotspot debug `?hotspotDebug=1` (DEV only) | Done |
| Structural architecture audit (duplicate sources, overlap warnings) | Done |
| Photoreal plan matching geometric walls 1:1 | **Blocked** — geometric plan is interactive SoT |
| Dollhouse pixel-perfect match to layout | Partial — AI dollhouse conditioned on plan; needs visual sign-off |
| Bedroom 1 distinct camera vs 2/3 | Partial — bedroom-1 still older master |
| True 360 panorama room engine + doorway graph | Engine ready; Type C graph wired |
| Photoreal Type C room panoramas | **Blocked** — placeholders must not drive the customer journey |
| Customer room entry | Restored to photoreal `INTERIOR_ROOM` until approved panoramas exist |
| Door yaw/pitch calibrated on photoreal masters | Pending — calibrate only after photoreal masters land |

## Area truth (Type C)

| Measure | m² |
|---|---|
| Interior (incl. corridor) | 114.3 |
| Terrace | 22.1 |
| Gross | 136.4 |

## Visual acceptance (manual)

Use A401 (`#A401/plan`):

| Check | Result |
|---|---|
| Plan fits viewport (geometric SoT) | Pass — full labelled plan visible |
| Hotspots from layout metres | Pass — no hand polygons; corridor not clickable as fake room |
| Study opens office (not bedroom) | Pass — verified `#/A401/room/study` |
| Bathroom opens bathroom | Pass — verified `#/A401/room/bathroom` |
| Living not replaced by window crop | Pass — override removed |
| Dev hotspot debug | `npm run dev` + `?hotspotDebug=1` only |

## Room matrix (Type C)

| Room ID | Expected | Asset | Visual |
|---|---|---|---|
| kitchen | Kitchen | type-c-kitchen | Dedicated |
| living | Living | type-c-living | Dedicated |
| entrance | Entrance | type-c-entrance | Dedicated |
| bathroom | Bathroom | type-c-bathroom | Dedicated |
| study | Study/office | type-c-study | Dedicated |
| bedroom | Bedroom 1 | type-c-bedroom | Older master — needs refresh |
| bedroom-2 | Bedroom 2 | type-c-bedroom-2 | Dedicated |
| bedroom-3 | Bedroom 3 | type-c-bedroom-3 | Dedicated |
| balcony | Terrace | type-c-terrace | Dedicated |

## Remaining blockers before Type C is investor-ready

- Photoreal plan may replace geometric **only** if walls stay locked; geometric remains interactive SoT for now.
- Re-shoot Bedroom 1 to match bedrooms 2/3 design language.
- Dollhouse marker QA against the new still.
- Types A/B/D/E still carry duplicate-source / area warnings — **do not expand** until Type C is signed off.
