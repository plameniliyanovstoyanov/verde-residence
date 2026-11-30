import type { ApartmentScene, ExteriorScene, Layout, Point, Polygon } from "../config/schema";
import { hotspotsForFrame, layoutRectToImage, polygonCentroid, resolveUnitHotspots, shapeAnchor, type UnitShape } from "./geometry";

export interface RoomShape {
  roomId: string;
  polygon: Polygon | null;
  anchor: Point;
}

/** Resolves configured hotspot geometry into normalised polygons for the current view. */
export class HotspotManager {
  private readonly unitCache = new Map<string, UnitShape[]>();

  unitShapes(scene: ExteriorScene, variantId: string, frame?: number): UnitShape[] {
    const key = `${scene.id}/${variantId}/${frame ?? "still"}`;
    const cached = this.unitCache.get(key);
    if (cached) return cached;
    const variant = scene.variants.find((entry) => entry.id === variantId) ?? scene.variants[0]!;
    const source = frame !== undefined && variant.frameHotspots ? hotspotsForFrame(variant.frameHotspots, frame) : variant.hotspots;
    const shapes = resolveUnitHotspots(source);
    this.unitCache.set(key, shapes);
    return shapes;
  }

  unitAnchor(scene: ExteriorScene, variantId: string, unitId: string, frame?: number): Point | null {
    const shape = this.unitShapes(scene, variantId, frame).find((entry) => entry.unitId === unitId);
    return shape ? shapeAnchor(shape.polygons) : null;
  }

  /**
   * Room hotspots for plan and dollhouse views. Plans derive polygons from the metric layout
   * through `layoutFrame`, so room boundaries come from the same data as everything else.
   */
  roomShapes(scene: ApartmentScene, layout: Layout): RoomShape[] {
    return scene.rooms.map((room) => {
      let polygon: Polygon | null = room.polygon ?? null;
      if (!polygon && scene.layoutFrame) {
        const layoutRoom = layout.rooms.find((entry) => entry.id === room.roomId);
        if (layoutRoom) polygon = layoutRectToImage(layout, layoutRoom.rect, scene.layoutFrame);
      }
      const anchor = room.anchor ?? (polygon ? polygonCentroid(polygon) : ([0.5, 0.5] as Point));
      return { roomId: room.roomId, polygon, anchor };
    });
  }
}
