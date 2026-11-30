# Room panorama & doorway navigation — authoring spec

Node-based interior experience for VERDE. Not free-walk 3D. Not flat stills with decorative dots.

## Model

Each apartment type owns a **room graph**:

| Entity | Role |
|---|---|
| `layout` | Authoritative metres / rooms / openings (`layouts/<type>.json`) |
| `PANORAMA` scene | One equirectangular node per room |
| `hotspots[]` | Door / passage / terrace / return markers in yaw·pitch |
| `apartmentTypes.rooms` | Flat `INTERIOR_ROOM` fallbacks (optional when panorama exists) |

`ExperienceController` opens a `PANORAMA` on `ENTER_ROOM` **only** when the equirectangular asset is approved (`provenance.kind` is not `placeholder` / `test-pattern`). Placeholder panoramas never replace photoreal `INTERIOR_ROOM` stills in the customer journey.

## Panorama asset

```json
{
  "kind": "panorama",
  "projection": "equirectangular",
  "source": "assets/source/.../living.jpg",
  "width": 4096,
  "height": 2048,
  "widths": [2048, 4096],
  "formats": ["avif", "webp", "jpg"],
  "provenance": { "kind": "rendered", "tool": "...", "basedOn": ["layouts/type-c.json"], "license": "..." }
}
```

Hard rules:

- True 2:1 equirectangular only. Never stretch a perspective still.
- Photoreal quality, correct architecture, furniture, windows, materials, lighting.
- If quality fails review, set `provenance.kind` to `placeholder` (or omit the scene). Do not silently ship a weak image as finished.
- Build variants with `npm run assets:build -- <projectId>`.

## Scene + hotspot schema

```json
{
  "id": "type-c-pano-living",
  "type": "PANORAMA",
  "apartmentType": "type-c",
  "roomId": "living",
  "asset": "type-c-pano-living",
  "initialYawDeg": 0,
  "initialPitchDeg": 0,
  "hotspots": [
    {
      "id": "living-kitchen",
      "to": "kitchen",
      "kind": "passage",
      "yawDeg": -10,
      "pitchDeg": -2,
      "label": { "en": "Kitchen", "bg": "Кухня" }
    }
  ]
}
```

Hotspot fields:

| Field | Meaning |
|---|---|
| `id` | Stable id within the apartment type |
| `to` | Target `roomId` (must exist as panorama and/or `type.rooms`) |
| `kind` | `door` \| `passage` \| `terrace` \| `return` |
| `yawDeg` | Horizontal look direction toward the opening (−180…180) |
| `pitchDeg` | Vertical offset (usually near 0; ±85 max) |
| `label` | Optional override; otherwise layout room label |

Place markers on **visible openings** in the panorama, not room centres.

## Calibrating yaw / pitch

1. Open the room with `?panoDebug=1` (development builds only).
2. Drag until the doorway is centred; read yaw / pitch from the debug overlay.
3. Write those values into `project.json` (or regenerate via `scripts/build-type-c-panoramas.mjs` graph table).
4. Confirm the hotspot ring sits on the door / passage / terrace exit.
5. Click through every edge; confirm the destination room and mini-plan highlight match the floor plan.

Convention used by the WebGL viewer: yaw 0 looks along −Z in equirectangular space; pitch 0 is the horizon band.

## Room graph rules

- Bidirectional openings should appear as a hotspot in **both** rooms unless one side is intentionally one-way.
- Graph must be connected from `entryRoom`.
- No index-based implicit mapping. No “pick another room image” fallback.
- Mini-plan, breadcrumb / room nav, and panorama `roomId` stay synchronized through `ExperienceController` state.

## Type C / A401 benchmark

First corrected apartment:

1. Approve layout polygons (`layouts/type-c.json` → plan hotspots).
2. Author or replace each `type-c-pano-*` master.
3. Calibrate doorway hotspots against those masters.
4. Validate: `npm run validate:project -- verde` and architecture audit (missing asset, orphan / disconnected nodes, placeholder provenance, bad pitch).
5. Only then copy the pattern to other apartment types.

Generate / refresh Type C placeholders + scene wiring:

```bash
node scripts/build-type-c-panoramas.mjs
npm run assets:build -- verde
```

## External photoreal delivery checklist

For each room deliver one equirectangular JPEG/PNG (prefer ≥4096×2048):

- living, kitchen, entrance, hall (corridor), bathroom, study, bedroom, bedroom-2, bedroom-3, balcony (terrace)
- Matching Type C wall / window / door positions from `layouts/type-c.json`
- Consistent materials and lighting across the apartment
- Clear doorway framing so yaw/pitch hotspots can sit on real openings

Replace files under `assets/source/generated/panoramas/type-c/`, set provenance to `rendered` or `photographed`, rebuild media, recalibrate hotspots.

## Runtime behaviour

- Drag (mouse / touch) with inertia; wheel zoom within safe FOV; keyboard arrows; chrome fullscreen.
- Connected panoramas prefetch on enter.
- Room↔room uses configured `roomToRoom` transition (crossfade by default).
- Missing / failed panorama asset shows an explicit error — never a blank stage.
