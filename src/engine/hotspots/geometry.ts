import type { FacadeGrid, Layout, Point, Polygon, UnitHotspots } from "../config/schema";

export type { Polygon };

export interface UnitShape {
  unitId: string;
  polygons: Polygon[];
}

/** Turns a facade grid into one polygon per contiguous station span of every cell. */
export function resolveFacadeGrid(grid: FacadeGrid): UnitShape[] {
  const byUnit = new Map<string, Polygon[]>();
  for (const cell of grid.cells) {
    const top = grid.lines[cell.row];
    const bottom = grid.lines[cell.row + 1];
    if (!top || !bottom) throw new Error(`Facade cell for ${cell.unitId} references missing floor line ${cell.row}`);
    for (const [from, to] of cell.spans) {
      if (from >= to || to >= grid.stations.length) throw new Error(`Facade cell for ${cell.unitId} has invalid span ${from}-${to}`);
      const polygon: Polygon = [];
      for (let i = from; i <= to; i += 1) polygon.push([grid.stations[i]!, top[i]!]);
      for (let i = to; i >= from; i -= 1) polygon.push([grid.stations[i]!, bottom[i]!]);
      byUnit.set(cell.unitId, [...(byUnit.get(cell.unitId) ?? []), polygon]);
    }
  }
  return [...byUnit.entries()].map(([unitId, polygons]) => ({ unitId, polygons }));
}

export function resolveUnitHotspots(hotspots: UnitHotspots | undefined): UnitShape[] {
  if (!hotspots) return [];
  const shapes = hotspots.grid ? resolveFacadeGrid(hotspots.grid) : [];
  for (const entry of hotspots.polygons) {
    const existing = shapes.find((shape) => shape.unitId === entry.unitId);
    if (existing) existing.polygons.push(entry.polygon);
    else shapes.push({ unitId: entry.unitId, polygons: [entry.polygon] });
  }
  return shapes;
}

/** Picks the hotspot set for a sequence frame: exact match, otherwise the nearest defined frame. */
export function hotspotsForFrame(frameHotspots: Record<string, UnitHotspots> | undefined, frame: number): UnitHotspots | undefined {
  if (!frameHotspots) return undefined;
  const keys = Object.keys(frameHotspots).map(Number).filter(Number.isFinite);
  if (keys.length === 0) return undefined;
  const nearest = keys.reduce((best, key) => (Math.abs(key - frame) < Math.abs(best - frame) ? key : best), keys[0]!);
  return frameHotspots[String(nearest)];
}

/** Maps a layout rectangle in metres into normalised plan image coordinates. */
export function layoutRectToImage(layout: Layout, rect: [number, number, number, number], frame: [number, number, number, number]): Polygon {
  const [fx0, fy0, fx1, fy1] = frame;
  const sx = (fx1 - fx0) / layout.outline.width;
  const sy = (fy1 - fy0) / layout.outline.depth;
  const [x, y, w, h] = rect;
  const x0 = fx0 + x * sx;
  const y0 = fy0 + y * sy;
  const x1 = fx0 + (x + w) * sx;
  const y1 = fy0 + (y + h) * sy;
  return [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
}

export function pointInPolygon(point: Point, polygon: Polygon): boolean {
  const [px, py] = point;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const [xi, yi] = polygon[i]!;
    const [xj, yj] = polygon[j]!;
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function polygonArea(polygon: Polygon): number {
  let sum = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    sum += polygon[j]![0] * polygon[i]![1] - polygon[i]![0] * polygon[j]![1];
  }
  return sum / 2;
}

/** Area-weighted centroid; falls back to the vertex mean for degenerate polygons. */
export function polygonCentroid(polygon: Polygon): Point {
  const area = polygonArea(polygon);
  if (Math.abs(area) < 1e-9) {
    const n = polygon.length;
    return [polygon.reduce((s, p) => s + p[0], 0) / n, polygon.reduce((s, p) => s + p[1], 0) / n];
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const cross = polygon[j]![0] * polygon[i]![1] - polygon[i]![0] * polygon[j]![1];
    cx += (polygon[j]![0] + polygon[i]![0]) * cross;
    cy += (polygon[j]![1] + polygon[i]![1]) * cross;
  }
  return [cx / (6 * area), cy / (6 * area)];
}

/** Centroid of the largest polygon of a multi-part shape. */
export function shapeAnchor(polygons: Polygon[]): Point {
  const largest = polygons.reduce((best, polygon) => (Math.abs(polygonArea(polygon)) > Math.abs(polygonArea(best)) ? polygon : best), polygons[0]!);
  return polygonCentroid(largest);
}

export function polygonBounds(polygons: Polygon[]): { minX: number; minY: number; maxX: number; maxY: number } {
  const points = polygons.flat();
  return {
    minX: Math.min(...points.map((p) => p[0])),
    minY: Math.min(...points.map((p) => p[1])),
    maxX: Math.max(...points.map((p) => p[0])),
    maxY: Math.max(...points.map((p) => p[1])),
  };
}

export interface CoverFit {
  scale: number;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
}

/**
 * Geometry of an image drawn with object-fit: cover and a focal point into a viewport.
 * Shared by the image layers and the SVG overlays so hotspots stay pixel-aligned at any size.
 */
export function coverFit(imageW: number, imageH: number, viewW: number, viewH: number, focus: Point = [0.5, 0.5], mode: "cover" | "contain" = "cover"): CoverFit {
  const scale = mode === "cover" ? Math.max(viewW / imageW, viewH / imageH) : Math.min(viewW / imageW, viewH / imageH);
  const width = imageW * scale;
  const height = imageH * scale;
  return { scale, width, height, offsetX: (viewW - width) * focus[0], offsetY: (viewH - height) * focus[1] };
}

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Fits a region of interest (normalised [x0, y0, x1, y1]) into the viewport area left free by
 * UI insets, centring it. Used for studio presentations so the apartment, not the backdrop,
 * fills small screens. The image may extend past the viewport; its backdrop is the theme colour.
 */
export function regionFit(imageW: number, imageH: number, viewW: number, viewH: number, region: [number, number, number, number], insets: Insets, padding = 0.06): CoverFit {
  const availW = Math.max(1, viewW - insets.left - insets.right);
  const availH = Math.max(1, viewH - insets.top - insets.bottom);
  const regionW = Math.max(1, (region[2] - region[0]) * imageW);
  const regionH = Math.max(1, (region[3] - region[1]) * imageH);
  const scale = Math.min((availW * (1 - 2 * padding)) / regionW, (availH * (1 - 2 * padding)) / regionH);
  const width = imageW * scale;
  const height = imageH * scale;
  const centerX = ((region[0] + region[2]) / 2) * width;
  const centerY = ((region[1] + region[3]) / 2) * height;
  return { scale, width, height, offsetX: insets.left + availW / 2 - centerX, offsetY: insets.top + availH / 2 - centerY };
}

export function imageToViewport(point: Point, fit: CoverFit): Point {
  return [fit.offsetX + point[0] * fit.width, fit.offsetY + point[1] * fit.height];
}

export function viewportToImage(point: Point, fit: CoverFit): Point {
  return [(point[0] - fit.offsetX) / fit.width, (point[1] - fit.offsetY) / fit.height];
}

export function polygonToPath(polygon: Polygon, imageW: number, imageH: number): string {
  return `M${polygon.map(([x, y]) => `${(x * imageW).toFixed(2)},${(y * imageH).toFixed(2)}`).join("L")}Z`;
}
