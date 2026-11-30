import type { Layout, PanoramaScene, ProjectConfig, Unit } from "./schema";
import { layoutRectToImage, pointInPolygon, polygonArea, type Polygon } from "../hotspots/geometry";

export interface ArchitectureFinding {
  severity: "error" | "warning";
  apartmentType: string;
  roomId?: string;
  code: string;
  message: string;
}

/** Structural architectural checks — does not prove that an image depicts the right room. */
export function auditArchitecture(
  project: ProjectConfig,
  layouts: ReadonlyMap<string, Layout>,
  units: ReadonlyMap<string, Unit>,
): ArchitectureFinding[] {
  const findings: ArchitectureFinding[] = [];

  for (const type of project.apartmentTypes) {
    const layout = layouts.get(type.layout);
    if (!layout) {
      findings.push({ severity: "error", apartmentType: type.id, code: "missing-layout", message: `Layout "${type.layout}" not loaded` });
      continue;
    }

    const roomIds = layout.rooms.map((room) => room.id);
    if (new Set(roomIds).size !== roomIds.length) {
      findings.push({ severity: "error", apartmentType: type.id, code: "duplicate-room-id", message: "Layout has duplicate room ids" });
    }

    for (const roomId of Object.keys(type.rooms)) {
      if (!layout.rooms.some((room) => room.id === roomId)) {
        findings.push({ severity: "error", apartmentType: type.id, roomId, code: "unknown-room", message: `Apartment type references room "${roomId}" missing from layout` });
      }
    }

    const interior = layout.rooms.filter((room) => !room.outdoor).reduce((sum, room) => sum + room.rect[2] * room.rect[3], 0);
    const terrace = layout.rooms.filter((room) => room.outdoor).reduce((sum, room) => sum + room.rect[2] * room.rect[3], 0);
    for (const unit of units.values()) {
      if (unit.apartmentType !== type.id) continue;
      if (unit.interiorAreaSqm && Math.abs(unit.interiorAreaSqm - interior) > 8) {
        findings.push({
          severity: "warning",
          apartmentType: type.id,
          code: "area-mismatch",
          message: `Unit ${unit.id} interiorAreaSqm ${unit.interiorAreaSqm} vs layout interior ${interior.toFixed(1)}`,
        });
      }
      if (unit.terraceAreaSqm !== undefined && Math.abs(unit.terraceAreaSqm - terrace) > 5) {
        findings.push({
          severity: "warning",
          apartmentType: type.id,
          code: "terrace-mismatch",
          message: `Unit ${unit.id} terraceAreaSqm ${unit.terraceAreaSqm} vs layout terrace ${terrace.toFixed(1)}`,
        });
      }
    }

    const plan = project.scenes.find((scene) => scene.id === type.plan && scene.type === "APARTMENT_PLAN");
    if (plan && plan.type === "APARTMENT_PLAN" && plan.layoutFrame) {
      const polys: Array<{ roomId: string; polygon: Polygon }> = [];
      for (const entry of plan.rooms) {
        const layoutRoom = layout.rooms.find((room) => room.id === entry.roomId);
        const polygon = entry.polygon ?? (layoutRoom ? layoutRectToImage(layout, layoutRoom.rect, plan.layoutFrame) : null);
        if (!polygon) {
          findings.push({ severity: "error", apartmentType: type.id, roomId: entry.roomId, code: "missing-polygon", message: `Plan hotspot for "${entry.roomId}" has no polygon` });
          continue;
        }
        if (Math.abs(polygonArea(polygon)) < 1e-6) {
          findings.push({ severity: "error", apartmentType: type.id, roomId: entry.roomId, code: "degenerate-polygon", message: `Plan hotspot for "${entry.roomId}" is degenerate` });
        }
        if (polygon.some(([x, y]) => x < -0.02 || x > 1.02 || y < -0.02 || y > 1.02)) {
          findings.push({ severity: "warning", apartmentType: type.id, roomId: entry.roomId, code: "polygon-out-of-bounds", message: `Plan hotspot for "${entry.roomId}" leaves image bounds` });
        }
        polys.push({ roomId: entry.roomId, polygon });
      }
      for (let i = 0; i < polys.length; i += 1) {
        for (let j = i + 1; j < polys.length; j += 1) {
          const a = polys[i]!;
          const b = polys[j]!;
          const samples = a.polygon;
          const hits = samples.filter((point: [number, number]) => pointInPolygon(point, b.polygon)).length;
          if (hits >= 2) {
            findings.push({
              severity: "warning",
              apartmentType: type.id,
              roomId: a.roomId,
              code: "polygon-overlap",
              message: `Plan hotspots "${a.roomId}" and "${b.roomId}" appear to overlap`,
            });
          }
        }
      }
    }

    const sources = new Map<string, string[]>();
    for (const [roomId, sceneId] of Object.entries(type.rooms)) {
      const scene = project.scenes.find((entry) => entry.id === sceneId);
      if (!scene || scene.type !== "INTERIOR_ROOM") continue;
      const asset = project.assets[scene.asset];
      if (!asset || !("source" in asset)) continue;
      const list = sources.get(asset.source) ?? [];
      list.push(roomId);
      sources.set(asset.source, list);
    }
    for (const [source, rooms] of sources) {
      if (rooms.length > 1) {
        // Hard error for the Type C benchmark; warnings elsewhere until those types are rebuilt.
        findings.push({
          severity: type.id === "type-c" ? "error" : "warning",
          apartmentType: type.id,
          code: "duplicate-interior-source",
          message: `Rooms ${rooms.join(", ")} share the same master image ${source}`,
        });
      }
    }

    const panoramas = project.scenes.filter((scene): scene is PanoramaScene => scene.type === "PANORAMA" && scene.apartmentType === type.id);
    if (panoramas.length === 0) continue;

    const panoByRoom = new Map(panoramas.map((scene) => [scene.roomId, scene]));
    const layoutRoomIds = new Set(layout.rooms.map((room) => room.id));

    for (const room of layout.rooms) {
      if (!panoByRoom.has(room.id) && type.rooms[room.id]) {
        findings.push({
          severity: type.id === "type-c" ? "error" : "warning",
          apartmentType: type.id,
          roomId: room.id,
          code: "room-without-panorama",
          message: `Room "${room.id}" has an interior scene but no PANORAMA node`,
        });
      }
    }

    for (const scene of panoramas) {
      if (!layoutRoomIds.has(scene.roomId)) {
        findings.push({
          severity: "error",
          apartmentType: type.id,
          roomId: scene.roomId,
          code: "panorama-without-room",
          message: `PANORAMA scene "${scene.id}" references unknown layout room "${scene.roomId}"`,
        });
      }
      const asset = project.assets[scene.asset];
      if (!asset || asset.kind !== "panorama") {
        findings.push({
          severity: "error",
          apartmentType: type.id,
          roomId: scene.roomId,
          code: "missing-panorama-asset",
          message: `PANORAMA scene "${scene.id}" has no equirectangular asset`,
        });
      } else if (asset.provenance.kind === "placeholder" || asset.provenance.kind === "test-pattern") {
        findings.push({
          severity: "warning",
          apartmentType: type.id,
          roomId: scene.roomId,
          code: "placeholder-panorama",
          message: `Panorama "${scene.asset}" is ${asset.provenance.kind} — regenerate photoreal before commercial use`,
        });
      }
      if (Math.abs(scene.initialPitchDeg) > 85) {
        findings.push({
          severity: "error",
          apartmentType: type.id,
          roomId: scene.roomId,
          code: "invalid-pitch",
          message: `PANORAMA "${scene.id}" initialPitchDeg out of range`,
        });
      }
      for (const hotspot of scene.hotspots) {
        if (Math.abs(hotspot.pitchDeg) > 85) {
          findings.push({
            severity: "error",
            apartmentType: type.id,
            roomId: scene.roomId,
            code: "invalid-hotspot-pitch",
            message: `Hotspot "${hotspot.id}" pitchDeg out of range`,
          });
        }
        if (!panoByRoom.has(hotspot.to) && !type.rooms[hotspot.to]) {
          findings.push({
            severity: "error",
            apartmentType: type.id,
            roomId: scene.roomId,
            code: "missing-hotspot-target",
            message: `Hotspot "${hotspot.id}" targets unknown room "${hotspot.to}"`,
          });
        }
      }
    }

    // Connectivity of the panorama graph (ignore outdoor-only orphans if they link in).
    const adjacency = new Map<string, Set<string>>();
    for (const scene of panoramas) {
      const set = adjacency.get(scene.roomId) ?? new Set<string>();
      for (const hotspot of scene.hotspots) set.add(hotspot.to);
      adjacency.set(scene.roomId, set);
    }
    const start = type.entryRoom;
    if (panoByRoom.has(start)) {
      const seen = new Set<string>();
      const stack = [start];
      while (stack.length) {
        const node = stack.pop()!;
        if (seen.has(node)) continue;
        seen.add(node);
        for (const next of adjacency.get(node) ?? []) {
          if (panoByRoom.has(next)) stack.push(next);
        }
      }
      for (const scene of panoramas) {
        if (!seen.has(scene.roomId)) {
          findings.push({
            severity: type.id === "type-c" ? "error" : "warning",
            apartmentType: type.id,
            roomId: scene.roomId,
            code: "disconnected-panorama",
            message: `Panorama room "${scene.roomId}" is unreachable from entry "${start}"`,
          });
        }
      }
    }
  }

  const dollhouseSources = new Map<string, string[]>();
  for (const type of project.apartmentTypes) {
    if (!type.dollhouse) continue;
    const scene = project.scenes.find((entry) => entry.id === type.dollhouse);
    if (!scene || scene.type !== "APARTMENT_DOLLHOUSE") continue;
    const asset = project.assets[scene.asset];
    if (!asset || !("source" in asset)) continue;
    const list = dollhouseSources.get(asset.source) ?? [];
    list.push(type.id);
    dollhouseSources.set(asset.source, list);
  }
  for (const [source, types] of dollhouseSources) {
    if (types.length > 1) {
      for (const apartmentType of types) {
        findings.push({
          severity: "error",
          apartmentType,
          code: "shared-dollhouse-source",
          message: `Apartment types ${types.join(", ")} share dollhouse master ${source} — labels cannot match both layouts`,
        });
      }
    }
  }

  return findings;
}
