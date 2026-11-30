# Exterior orbit asset specification (production)

## Goal

Ship a **consistent** cinematic 360° exterior for configuration-driven `ExteriorSequenceViewer` — not independently invented building perspectives.

## Declared production target

| Field | Value |
|---|---|
| Target frame count | **180** (acceptable band **120–240** after visual/perf soak) |
| Aspect | 16:9 |
| Master width | ≥ 2560 (ship 1920 mobile + 2560/3840 desktop variants) |
| Formats | AVIF / WebP / JPG per frame |
| Day + evening | Separate sequences, same camera path |
| Loop | Frame *N* must blend seamlessly into frame *0* |

Current VERDE demo ships a **partial** 12-frame key-still orbit (`orbit.completeness: "partial"`). Do **not** claim full 360 exploration until a consistent production set replaces it.

## Preferred capture methods (in order)

1. **Controlled CGI camera orbit** around a locked architectural model (same facade, materials, neighbours).
2. **Frame extraction** from one continuous cinematic orbit video (constant angular velocity).
3. **AI-assisted multi-angle** only when conditioned on the same building reference + locked trajectory; reject frames that morph architecture.

Do **not** fake rotation by panning a single still. Do **not** mix unrelated AI buildings.

## Camera path

- Horizontal orbit only (yaw), fixed elevation and distance unless deliberately authored as a second product pass.
- Frame *i* azimuth = `startAzimuthDeg + i * (360 / frameCount)`.
- Keep neighbouring buildings, streets, landscape and roof geometry identical across the ring.

## Delivery layout

```
assets/source/<project>/exterior-day-orbit/
  000.jpg … 179.jpg          # zero-padded
assets/source/<project>/exterior-evening-orbit/
  000.jpg … 179.jpg
assets/source/<project>/exterior-day-orbit-mobile/   # optional 1280-wide masters
```

Register as `kind: "sequence"` with `frames`, `widths: [640, 1280, 2560]`, and provenance.

## Adaptive loading (runtime already supports)

1. Hero: primary frame only.
2. Prefetch ±3 neighbours.
3. Background ring fill via `preloadOrder()`.
4. Bound cache; dispose unused decodes on project switch.

## Hotspot / mask pipeline

- Calibrate facade grid on primary frame.
- Author `frameHotspots` for every ~15–30° keyframe; interpolate by nearest key.
- Tag each inventory unit with `facade` for occlusion culling.
- Long-term: project apartment footprints from BIM + calibrated cameras → per-frame masks (see `docs/ASSET_PIPELINE.md`).

## Acceptance gates

- Visual: architecture identical around the loop; no jump at wrap.
- Functional: pick units only on visible facades; day/evening switch preserves frame index.
- Performance: startup payload ≠ full sequence; mobile stays interactive at ≤12 concurrent decodes.
