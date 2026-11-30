# Type C / A401 — panorama assets requiring external generation

Honest status for the node-based 360 room experience. The **viewer, room graph, doorway hotspots, mini-plan sync, and validation** are implemented. Photoreal equirectangular masters are **not** ready.

## Must regenerate (replace placeholders)

All files under `assets/source/generated/panoramas/type-c/`:

| File | Room id | Scene id | Notes |
|---|---|---|---|
| `living.jpg` | `living` | `type-c-pano-living` | Entry room; openings to kitchen, hall, bedroom-3, terrace |
| `kitchen.jpg` | `kitchen` | `type-c-pano-kitchen` | Open to living |
| `entrance.jpg` | `entrance` | `type-c-pano-entrance` | To hall, bathroom, study |
| `hall.jpg` | `hall` | `type-c-pano-hall` | Corridor to living, entrance, bedroom, bedroom-2 |
| `bathroom.jpg` | `bathroom` | `type-c-pano-bathroom` | Door back to entrance |
| `study.jpg` | `study` | `type-c-pano-study` | Door back to entrance |
| `bedroom.jpg` | `bedroom` | `type-c-pano-bedroom` | Bedroom 1 → hall |
| `bedroom-2.jpg` | `bedroom-2` | `type-c-pano-bedroom-2` | → hall |
| `bedroom-3.jpg` | `bedroom-3` | `type-c-pano-bedroom-3` | → living |
| `balcony.jpg` | `balcony` | `type-c-pano-balcony` | Terrace → living |

Also replace flat corridor fallback `hall-flat.jpg` when a dedicated corridor still is needed.

## Delivery requirements

- Equirectangular **2:1**, prefer **≥4096×2048** JPEG
- Match `layouts/type-c.json` walls, windows, doors, furniture kinds
- Consistent materials / lighting across the apartment
- Clear doorway framing for yaw/pitch hotspot calibration
- Set `provenance.kind` to `rendered` or `photographed` after drop-in
- Rebuild: `npm run assets:build -- verde`
- Recalibrate hotspots with `?panoDebug=1` (dev only) per `docs/ROOM_PANORAMA_SPEC.md`

Do **not** treat the current gradient placeholder masters as commercial imagery.
