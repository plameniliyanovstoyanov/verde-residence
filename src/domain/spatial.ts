export interface Bounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface Pose {
  position: Vec3;
  target: Vec3;
}

export interface CollisionBox extends Bounds {
  id: string;
}

export interface FloorBand {
  id: string;
  index: number;
  minY: number;
  maxY: number;
}

export interface BuildingMetrics {
  bounds: Bounds;
  floors: FloorBand[];
}

/** Published envelope of the CC0 apartment block, centered on the ground. Not a VERDE survey. */
export const CATALOG_ENVELOPE: Bounds = {
  minX: -15.12,
  maxX: 15.12,
  minY: 0,
  maxY: 22.32,
  minZ: -8.65,
  maxZ: 8.65,
};

export function rectArea(rect: Rect): number {
  return Math.max(0, rect.maxX - rect.minX) * Math.max(0, rect.maxZ - rect.minZ);
}

export function equalBands(minY: number, maxY: number, ids: string[]): FloorBand[] {
  const height = maxY - minY;
  return ids.map((id, index) => ({
    id,
    index,
    minY: minY + (height * index) / ids.length,
    maxY: minY + (height * (index + 1)) / ids.length,
  }));
}

export function parseFloorIndex(floorId: string): number | null {
  const match = /^F0([1-6])$/.exec(floorId);
  return match ? Number(match[1]) - 1 : null;
}

export function parseApartment(id: string): { floorId: string; floorIndex: number; side: "west" | "east" } | null {
  const match = /^A([1-6])0([12])$/.exec(id);
  if (!match) return null;
  return { floorId: `F0${match[1]}`, floorIndex: Number(match[1]) - 1, side: match[2] === "1" ? "west" : "east" };
}

/** Selection volume of one unit on the exterior: half of a storey band, slightly inflated past the facade. */
export function unitVolume(bounds: Bounds, floor: FloorBand, side: "west" | "east", inflate = 0.25): Bounds {
  const midX = (bounds.minX + bounds.maxX) / 2;
  return {
    minX: side === "west" ? bounds.minX - inflate : midX + 0.05,
    maxX: side === "west" ? midX - 0.05 : bounds.maxX + inflate,
    minY: floor.minY + 0.05,
    maxY: floor.maxY - 0.05,
    minZ: bounds.minZ - inflate,
    maxZ: bounds.maxZ + inflate,
  };
}

export function boundsCenter(bounds: Bounds): Vec3 {
  return { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2, z: (bounds.minZ + bounds.maxZ) / 2 };
}

export function overlapsCircle(x: number, z: number, radius: number, box: CollisionBox, y0: number, y1: number): boolean {
  if (y1 < box.minY || y0 > box.maxY) return false;
  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz < radius * radius;
}

export function slideMove(
  x: number,
  z: number,
  dx: number,
  dz: number,
  radius: number,
  boxes: CollisionBox[],
  y0: number,
  y1: number,
): { x: number; z: number } {
  const blocked = (nx: number, nz: number) => boxes.some((item) => overlapsCircle(nx, nz, radius, item, y0, y1));
  const distance = Math.hypot(dx, dz);
  const steps = Math.max(1, Math.ceil(distance / Math.max(radius * 0.45, 0.05)));
  let nextX = x;
  let nextZ = z;
  const stepX = dx / steps;
  const stepZ = dz / steps;
  for (let step = 0; step < steps; step += 1) {
    if (!blocked(nextX + stepX, nextZ + stepZ)) {
      nextX += stepX;
      nextZ += stepZ;
      continue;
    }
    if (!blocked(nextX + stepX, nextZ)) {
      nextX += stepX;
      continue;
    }
    if (!blocked(nextX, nextZ + stepZ)) {
      nextZ += stepZ;
    }
  }
  return { x: nextX, z: nextZ };
}

export function firstBlocker(points: Vec3[], boxes: CollisionBox[], radius: number, bodyMin: number, bodyMax: number): string | null {
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index]!;
    const end = points[index + 1]!;
    const distance = Math.hypot(end.x - start.x, end.z - start.z);
    const steps = Math.max(1, Math.ceil(distance / 0.1));
    for (let step = 0; step <= steps; step += 1) {
      const t = step / steps;
      const x = start.x + (end.x - start.x) * t;
      const z = start.z + (end.z - start.z) * t;
      const hit = boxes.find((item) => overlapsCircle(x, z, radius, item, bodyMin, bodyMax));
      if (hit) return hit.id;
    }
  }
  return null;
}

export function pathIsClear(points: Vec3[], boxes: CollisionBox[], radius: number, bodyMin: number, bodyMax: number): boolean {
  return firstBlocker(points, boxes, radius, bodyMin, bodyMax) === null;
}

export function polylineLength(points: Vec3[]): number {
  let total = 0;
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index]!;
    const end = points[index + 1]!;
    total += Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z);
  }
  return total;
}

export function pointOnPolyline(points: Vec3[], t: number): Vec3 {
  if (points.length === 0) return { x: 0, y: 0, z: 0 };
  if (points.length === 1 || t <= 0) return points[0]!;
  if (t >= 1) return points[points.length - 1]!;
  const total = polylineLength(points);
  if (total === 0) return points[0]!;
  let remaining = t * total;
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index]!;
    const end = points[index + 1]!;
    const length = Math.hypot(end.x - start.x, end.y - start.y, end.z - start.z);
    if (remaining <= length || index === points.length - 2) {
      const span = length === 0 ? 0 : remaining / length;
      return {
        x: start.x + (end.x - start.x) * span,
        y: start.y + (end.y - start.y) * span,
        z: start.z + (end.z - start.z) * span,
      };
    }
    remaining -= length;
  }
  return points[points.length - 1]!;
}

export interface HeroView {
  azimuth: number;
  polar: number;
  distance: number;
  targetHeight: number;
}

export function explorePose(bounds: Bounds, view: HeroView): Pose {
  const target = {
    x: (bounds.minX + bounds.maxX) / 2,
    y: bounds.minY + (bounds.maxY - bounds.minY) * view.targetHeight,
    z: (bounds.minZ + bounds.maxZ) / 2,
  };
  const flat = Math.sin(view.polar) * view.distance;
  return {
    position: { x: target.x + Math.sin(view.azimuth) * flat, y: target.y + Math.cos(view.polar) * view.distance, z: target.z + Math.cos(view.azimuth) * flat },
    target,
  };
}

export function introPose(bounds: Bounds, view: HeroView): { from: Pose; to: Pose } {
  return {
    from: explorePose(bounds, { ...view, azimuth: view.azimuth - 0.32, polar: view.polar - 0.12 }),
    to: explorePose(bounds, view),
  };
}

export function orbitLimits(bounds: Bounds): { min: number; max: number } {
  const radius = Math.hypot(bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ) * 0.5;
  return { min: Math.max(6, radius * 1.1), max: radius * 4.5 };
}

export function insideRect(x: number, z: number, rect: Rect, margin: number): boolean {
  return x >= rect.minX + margin && x <= rect.maxX - margin && z >= rect.minZ + margin && z <= rect.maxZ - margin;
}
