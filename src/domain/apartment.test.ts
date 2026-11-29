import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { layoutSchema, roomIds, type Layout } from "../assets/layoutSchema";
import { inventorySchema } from "../assets/schema";
import {
  anchorPosition,
  colliders,
  dollhousePose,
  doors,
  furniturePlacements,
  grossArea,
  linkWaypoints,
  planPose,
  roomAt,
  roomPath,
  spaceAt,
  wallPieces,
  windowLights,
  windows,
} from "./apartment";
import { firstBlocker, overlapsCircle } from "./spatial";

const root = path.resolve(import.meta.dirname, "../..");
const layout: Layout = layoutSchema.parse(JSON.parse(readFileSync(path.join(root, "public/projects/verde/apartment-type-a.json"), "utf8")));
const inventory = inventorySchema.parse(JSON.parse(readFileSync(path.join(root, "public/projects/verde/inventory.json"), "utf8")));
const boxes = colliders(layout);
const bodyMin = 0.15;
const bodyMax = 1.7;
const walkRadius = 0.22;

describe("type A apartment layout", () => {
  it("keeps every wall piece inside the outline and below the ceiling", () => {
    const pieces = wallPieces(layout);
    expect(pieces.length).toBeGreaterThan(20);
    for (const piece of pieces) {
      expect(piece.min.x).toBeGreaterThanOrEqual(layout.outline.minX - 1e-6);
      expect(piece.max.x).toBeLessThanOrEqual(layout.outline.maxX + 1e-6);
      expect(piece.min.z).toBeGreaterThanOrEqual(layout.outline.minZ - 1e-6);
      expect(piece.max.z).toBeLessThanOrEqual(layout.outline.maxZ + 1e-6);
      expect(piece.max.y).toBeLessThanOrEqual(layout.wallHeight + 1e-6);
      if (piece.cut) expect(piece.min.y).toBeGreaterThanOrEqual(layout.cutHeight - 1e-6);
    }
  });

  it("only removes cutaway pieces from walls flagged as removable", () => {
    const cutWalls = new Set(layout.walls.filter((wall) => wall.cut).map((wall) => wall.id));
    for (const piece of wallPieces(layout)) if (piece.cut) expect(cutWalls.has(piece.wallId)).toBe(true);
    expect(windows(layout).every((item) => Math.abs(Math.hypot(item.inward.x, item.inward.z) - 1) < 1e-6)).toBe(true);
  });

  it("places every room anchor in its own space, clear of walls and furniture", () => {
    for (const id of roomIds) {
      const room = layout.rooms.find((entry) => entry.id === id);
      expect(room, id).toBeDefined();
      const anchor = anchorPosition(layout, id);
      expect(spaceAt(layout, anchor.x, anchor.z)).toBe(room!.space);
      const hit = boxes.find((box) => overlapsCircle(anchor.x, anchor.z, layout.bodyRadius, box, bodyMin, bodyMax));
      expect(hit?.id ?? null, `${id} anchor`).toBeNull();
    }
  });

  it("routes every guided room change through doorways without touching walls, doors or furniture", () => {
    for (const from of roomIds) {
      for (const to of roomIds) {
        if (from === to) continue;
        const pathPoints = roomPath(layout, anchorPosition(layout, from), to);
        expect(pathPoints, `${from} -> ${to}`).not.toBeNull();
        expect(firstBlocker(pathPoints!, boxes, walkRadius, bodyMin, bodyMax), `${from} -> ${to}`).toBeNull();
      }
    }
  });

  it("puts doorway waypoints on the expected sides", () => {
    const [a, b] = linkWaypoints(layout, "hall-bathroom", "hall", layout.eyeHeight);
    expect(spaceAt(layout, a!.x, a!.z)).toBe("hall");
    expect(spaceAt(layout, b!.x, b!.z)).toBe("bathroom");
    expect(roomAt(layout, -3, -2.5)).toBe("kitchen");
    expect(roomAt(layout, -3, 2)).toBe("living");
  });

  it("keeps colliding furniture inside its space and off the other furniture", () => {
    const placed = furniturePlacements(layout).filter((entry) => entry.item.collide !== false && entry.footprint);
    for (const entry of placed) {
      const rect = entry.footprint!;
      const space = spaceAt(layout, (rect.minX + rect.maxX) / 2, (rect.minZ + rect.maxZ) / 2);
      expect(space, entry.item.id).not.toBeNull();
      const bounds = layout.spaces.find((item) => item.id === space)!.rect;
      expect(rect.minX, entry.item.id).toBeGreaterThanOrEqual(bounds.minX - 0.02);
      expect(rect.maxX, entry.item.id).toBeLessThanOrEqual(bounds.maxX + 0.02);
      expect(rect.minZ, entry.item.id).toBeGreaterThanOrEqual(bounds.minZ - 0.02);
      expect(rect.maxZ, entry.item.id).toBeLessThanOrEqual(bounds.maxZ + 0.02);
    }
    for (let i = 0; i < placed.length; i += 1) {
      for (let j = i + 1; j < placed.length; j += 1) {
        const models = new Set([placed[i]!.item.model, placed[j]!.item.model]);
        if (models.has("dining-chair") && models.has("dining-table")) continue;
        const a = placed[i]!.footprint!;
        const b = placed[j]!.footprint!;
        const overlap = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) > 0.02 && Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ) > 0.02;
        expect(overlap, `${placed[i]!.item.id} / ${placed[j]!.item.id}`).toBe(false);
      }
    }
  });

  it("swings open doors into free space", () => {
    const open = doors(layout).filter((door) => door.leaf);
    expect(open.length).toBe(2);
    const furniture = boxes.filter((box) => box.id.startsWith("furniture-"));
    for (const door of open) {
      const leaf = door.leaf!;
      const clash = furniture.find((box) => Math.min(leaf.maxX, box.maxX) > Math.max(leaf.minX, box.minX) && Math.min(leaf.maxZ, box.maxZ) > Math.max(leaf.minZ, box.minZ));
      expect(clash?.id ?? null, door.id).toBeNull();
    }
  });

  it("frames the plan from above and the dollhouse from a raised three-quarter angle", () => {
    const plan = planPose(layout, 30, 16 / 9);
    expect(plan.position.y).toBeGreaterThan(12);
    expect(Math.hypot(plan.position.x - plan.target.x, plan.position.z - plan.target.z)).toBeLessThan(0.05);
    const doll = dollhousePose(layout, 30, 16 / 9);
    const horizontal = Math.hypot(doll.position.x - doll.target.x, doll.position.z - doll.target.z);
    expect(doll.position.y - doll.target.y).toBeGreaterThan(horizontal * 0.4);
    expect(doll.position.x).toBeGreaterThan(0);
    expect(doll.position.z).toBeGreaterThan(0);
  });

  it("matches the inventory area to the authored outline", () => {
    const gross = Math.round(grossArea(layout));
    for (const unit of inventory.units) expect(unit.areaSqm).toBe(gross);
  });

  it("merges window light into one panel per facade that spans its windows", () => {
    const panels = windowLights(layout);
    const facades = new Set(windows(layout).map((item) => item.wallId));
    expect(panels).toHaveLength(facades.size);
    for (const panel of panels) {
      const covered = windows(layout).filter((item) => item.wallId === panel.wallId);
      const along = (x: number, z: number) => (Math.abs(panel.inward.z) > 0.5 ? x : z);
      for (const item of covered) {
        expect(Math.abs(along(item.center.x, item.center.z) - along(panel.center.x, panel.center.z)) + item.width / 2).toBeLessThanOrEqual(panel.width / 2 + 1e-6);
      }
      expect(panel.coverage).toBeGreaterThan(0);
      expect(panel.coverage).toBeLessThanOrEqual(1);
    }
  });
});
