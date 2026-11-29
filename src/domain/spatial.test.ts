import { describe, expect, it } from "vitest";
import { CATALOG_ENVELOPE, equalBands, pointOnPolyline, slideMove, unitVolume, type CollisionBox } from "./spatial";

describe("spatial helpers", () => {
  it("splits a storey into two non-overlapping unit volumes on the exterior", () => {
    const floors = equalBands(0, CATALOG_ENVELOPE.maxY, ["F01", "F02", "F03", "F04", "F05", "F06"]);
    const west = unitVolume(CATALOG_ENVELOPE, floors[2]!, "west");
    const east = unitVolume(CATALOG_ENVELOPE, floors[2]!, "east");
    expect(west.maxX).toBeLessThan(east.minX);
    expect(west.minY).toBeGreaterThan(floors[2]!.minY);
    expect(west.maxY).toBeLessThan(floors[2]!.maxY);
  });

  it("slides along a wall instead of crossing it", () => {
    const wall: CollisionBox = { id: "w", minX: -2, maxX: 2, minY: 0, maxY: 3, minZ: 0, maxZ: 0.2 };
    const moved = slideMove(0, -1, 0, 2, 0.3, [wall], 0.2, 1.7);
    expect(moved.z).toBeLessThan(wall.minZ);
  });

  it("samples a polyline by arc length", () => {
    expect(pointOnPolyline([{ x: 0, y: 0, z: 0 }, { x: 0, y: 10, z: 0 }], 0.5).y).toBeCloseTo(5);
    const bent = [{ x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, { x: 4, y: 0, z: 4 }];
    expect(pointOnPolyline(bent, 0.75).z).toBeCloseTo(2);
  });
});
