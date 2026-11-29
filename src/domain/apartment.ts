import type { Layout, LayoutFurniture, LayoutOpening, LayoutWall, RoomId } from "../assets/layoutSchema";
import type { CollisionBox, Pose, Rect, Vec3 } from "./spatial";

export interface Piece {
  id: string;
  wallId: string;
  min: Vec3;
  max: Vec3;
  /** Upper part of a cutaway wall: hidden in the plan and dollhouse views. */
  cut: boolean;
}

export interface WindowGeometry {
  id: string;
  wallId: string;
  cut: boolean;
  center: Vec3;
  width: number;
  height: number;
  /** Unit vector pointing into the apartment interior. */
  inward: Vec3;
  rotationY: number;
  depth: number;
}

export interface DoorPlacement {
  id: string;
  position: Vec3;
  rotationY: number;
  mirrored: boolean;
  angle: number;
  leaf: CollisionBox | null;
}

export interface FurniturePlacement {
  item: LayoutFurniture;
  position: Vec3;
  rotationY: number;
  footprint: Rect | null;
}

const FACE_ROTATION: Record<LayoutFurniture["face"], number> = { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 };
const DOOR_LEAF = 0.9;
const DOOR_HALF = 0.45;

export function faceRotation(face: LayoutFurniture["face"]): number {
  return FACE_ROTATION[face];
}

function wallBox(wall: LayoutWall, start: number, end: number, minY: number, maxY: number): { min: Vec3; max: Vec3 } {
  const half = wall.thickness / 2;
  if (wall.axis === "x") {
    return { min: { x: start, y: minY, z: wall.at - half }, max: { x: end, y: maxY, z: wall.at + half } };
  }
  return { min: { x: wall.at - half, y: minY, z: start }, max: { x: wall.at + half, y: maxY, z: end } };
}

function sortedOpenings(wall: LayoutWall): LayoutOpening[] {
  return [...wall.openings].sort((a, b) => a.center - b.center);
}

/** Solid wall volumes around every opening; cutaway walls are split at the cut height. */
export function wallPieces(layout: Layout): Piece[] {
  const pieces: Piece[] = [];
  const push = (wall: LayoutWall, id: string, start: number, end: number, minY: number, maxY: number) => {
    if (end - start < 1e-3 || maxY - minY < 1e-3) return;
    const ranges: Array<[number, number, boolean]> = [];
    if (wall.cut && minY < layout.cutHeight && maxY > layout.cutHeight) {
      ranges.push([minY, layout.cutHeight, false], [layout.cutHeight, maxY, true]);
    } else {
      ranges.push([minY, maxY, wall.cut && minY >= layout.cutHeight]);
    }
    ranges.forEach(([low, high, cut], index) => {
      const box = wallBox(wall, start, end, low, high);
      pieces.push({ id: `${id}-${index}`, wallId: wall.id, min: box.min, max: box.max, cut });
    });
  };
  for (const wall of layout.walls) {
    let cursor = wall.from;
    for (const opening of sortedOpenings(wall)) {
      const start = opening.center - opening.width / 2;
      const end = opening.center + opening.width / 2;
      push(wall, `${wall.id}-solid-${opening.id}`, cursor, start, 0, layout.wallHeight);
      push(wall, `${wall.id}-sill-${opening.id}`, start, end, 0, opening.sill);
      push(wall, `${wall.id}-head-${opening.id}`, start, end, opening.head, layout.wallHeight);
      cursor = end;
    }
    push(wall, `${wall.id}-solid-end`, cursor, wall.to, 0, layout.wallHeight);
  }
  return pieces;
}

/** Direction pointing from the wall towards the apartment centre. */
function inwardNormal(layout: Layout, wall: LayoutWall): Vec3 {
  const centerX = (layout.outline.minX + layout.outline.maxX) / 2;
  const centerZ = (layout.outline.minZ + layout.outline.maxZ) / 2;
  if (wall.axis === "x") return { x: 0, y: 0, z: wall.at > centerZ ? -1 : 1 };
  return { x: wall.at > centerX ? -1 : 1, y: 0, z: 0 };
}

export function windows(layout: Layout): WindowGeometry[] {
  return layout.walls.flatMap((wall) =>
    wall.openings
      .filter((opening) => opening.kind === "window")
      .map((opening) => {
        const inward = inwardNormal(layout, wall);
        const center =
          wall.axis === "x"
            ? { x: opening.center, y: (opening.sill + opening.head) / 2, z: wall.at }
            : { x: wall.at, y: (opening.sill + opening.head) / 2, z: opening.center };
        return {
          id: opening.id,
          wallId: wall.id,
          cut: wall.cut,
          center,
          width: opening.width,
          height: opening.head - opening.sill,
          inward,
          rotationY: Math.atan2(inward.x, inward.z),
          depth: wall.thickness,
        };
      }),
  );
}

/** One light panel per facade spanning all of its windows; keeps the shader light count independent of window count. */
export function windowLights(layout: Layout): Array<WindowGeometry & { coverage: number }> {
  const byWall = new Map<string, WindowGeometry[]>();
  for (const item of windows(layout)) byWall.set(item.wallId, [...(byWall.get(item.wallId) ?? []), item]);
  return [...byWall.values()].map((group) => {
    const first = group[0]!;
    const along = (item: WindowGeometry) => (Math.abs(first.inward.z) > 0.5 ? item.center.x : item.center.z);
    const start = Math.min(...group.map((item) => along(item) - item.width / 2));
    const end = Math.max(...group.map((item) => along(item) + item.width / 2));
    const middle = (start + end) / 2;
    const width = end - start;
    const glazed = group.reduce((sum, item) => sum + item.width, 0);
    const center = Math.abs(first.inward.z) > 0.5 ? { ...first.center, x: middle } : { ...first.center, z: middle };
    return { ...first, id: `light-${first.wallId}`, center, width, coverage: glazed / width };
  });
}

export function doors(layout: Layout): DoorPlacement[] {
  const placements: DoorPlacement[] = [];
  for (const wall of layout.walls) {
    for (const opening of wall.openings) {
      if (!opening.door) continue;
      const axisNormal = wall.axis === "x" ? { x: 0, z: 1 } : { x: 1, z: 0 };
      const normal = { x: axisNormal.x * opening.door.swing, z: axisNormal.z * opening.door.swing };
      const rotationY = Math.atan2(normal.x, normal.z);
      const localX = { x: Math.cos(rotationY), z: -Math.sin(rotationY) };
      const along = wall.axis === "x" ? localX.x : localX.z;
      const naturalHinge = along > 0 ? "start" : "end";
      const mirrored = naturalHinge !== opening.door.hinge;
      const position = wall.axis === "x" ? { x: opening.center, y: 0, z: wall.at } : { x: wall.at, y: 0, z: opening.center };
      const sign = opening.door.hinge === "end" ? 1 : -1;
      const hinge = wall.axis === "x" ? { x: opening.center + sign * DOOR_HALF, z: wall.at } : { x: wall.at, z: opening.center + sign * DOOR_HALF };
      let leaf: CollisionBox | null = null;
      if (opening.door.angle > 0.2) {
        const tip = { x: hinge.x + normal.x * (DOOR_LEAF + wall.thickness / 2), z: hinge.z + normal.z * (DOOR_LEAF + wall.thickness / 2) };
        const pad = 0.03;
        leaf = {
          id: `${opening.id}-leaf`,
          minX: Math.min(hinge.x, tip.x) - pad,
          maxX: Math.max(hinge.x, tip.x) + pad,
          minY: 0,
          maxY: opening.head,
          minZ: Math.min(hinge.z, tip.z) - pad,
          maxZ: Math.max(hinge.z, tip.z) + pad,
        };
      }
      placements.push({ id: opening.id, position, rotationY, mirrored, angle: opening.door.angle, leaf });
    }
  }
  return placements;
}

/** Thin tile linings on the walls of spaces that declare a wall finish, interrupted by that wall's openings. */
export function finishPanels(layout: Layout): Piece[] {
  const panels: Piece[] = [];
  const thickness = 0.012;
  for (const space of layout.spaces) {
    if (!space.wallFinish) continue;
    const r = space.rect;
    const height = space.wallFinish.height;
    const sides = [
      { axis: "z" as const, coord: r.minX, inward: 1, from: r.minZ, to: r.maxZ },
      { axis: "z" as const, coord: r.maxX, inward: -1, from: r.minZ, to: r.maxZ },
      { axis: "x" as const, coord: r.minZ, inward: 1, from: r.minX, to: r.maxX },
      { axis: "x" as const, coord: r.maxZ, inward: -1, from: r.minX, to: r.maxX },
    ];
    sides.forEach((side, sideIndex) => {
      const wall = layout.walls.find(
        (entry) =>
          entry.axis === side.axis &&
          Math.abs(entry.at + side.inward * (entry.thickness / 2) - side.coord) < 0.02 &&
          entry.from < side.to &&
          entry.to > side.from,
      );
      const openings = (wall?.openings ?? [])
        .filter((entry) => entry.center + entry.width / 2 > side.from && entry.center - entry.width / 2 < side.to)
        .sort((a, b) => a.center - b.center);
      const spans: Array<[number, number, number, number]> = [];
      let cursor = side.from;
      for (const opening of openings) {
        const start = Math.max(side.from, opening.center - opening.width / 2);
        const end = Math.min(side.to, opening.center + opening.width / 2);
        spans.push([cursor, start, 0, height]);
        if (opening.sill > 0) spans.push([start, end, 0, Math.min(opening.sill, height)]);
        if (opening.head < height) spans.push([start, end, opening.head, height]);
        cursor = end;
      }
      spans.push([cursor, side.to, 0, height]);
      spans.forEach(([start, end, low, high], spanIndex) => {
        if (end - start < 1e-3 || high - low < 1e-3) return;
        const ranges: Array<[number, number, boolean]> =
          wall?.cut && low < layout.cutHeight && high > layout.cutHeight
            ? [
                [low, layout.cutHeight, false],
                [layout.cutHeight, high, true],
              ]
            : [[low, high, Boolean(wall?.cut) && low >= layout.cutHeight]];
        ranges.forEach(([y0, y1, cut], rangeIndex) => {
          const near = side.coord;
          const far = side.coord + side.inward * thickness;
          const min =
            side.axis === "z"
              ? { x: Math.min(near, far), y: y0, z: start }
              : { x: start, y: y0, z: Math.min(near, far) };
          const max =
            side.axis === "z"
              ? { x: Math.max(near, far), y: y1, z: end }
              : { x: end, y: y1, z: Math.max(near, far) };
          panels.push({ id: `${space.id}-finish-${sideIndex}-${spanIndex}-${rangeIndex}`, wallId: wall?.id ?? "", min, max, cut });
        });
      });
    });
  }
  return panels;
}

export function rotateFootprint(footprint: [number, number, number, number], rotationY: number, x: number, z: number): Rect {
  const [minX, maxX, minZ, maxZ] = footprint;
  const corners: Array<[number, number]> = [
    [minX, minZ],
    [maxX, minZ],
    [minX, maxZ],
    [maxX, maxZ],
  ];
  const cos = Math.cos(rotationY);
  const sin = Math.sin(rotationY);
  const xs = corners.map(([cx, cz]) => cx * cos + cz * sin + x);
  const zs = corners.map(([cx, cz]) => -cx * sin + cz * cos + z);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

export function furniturePlacements(layout: Layout): FurniturePlacement[] {
  return layout.furniture.map((item) => {
    const rotationY = faceRotation(item.face);
    const footprint = layout.footprints[item.model];
    return {
      item,
      position: { x: item.at[0], y: item.at[1], z: item.at[2] },
      rotationY,
      footprint: footprint ? rotateFootprint(footprint, rotationY, item.at[0], item.at[2]) : null,
    };
  });
}

/** Walls, glazing, closed doors, open door leaves and furniture footprints for walking and path checks. */
export function colliders(layout: Layout): CollisionBox[] {
  const boxes: CollisionBox[] = [];
  for (const piece of wallPieces(layout)) {
    boxes.push({ id: piece.id, minX: piece.min.x, maxX: piece.max.x, minY: piece.min.y, maxY: piece.max.y, minZ: piece.min.z, maxZ: piece.max.z });
  }
  for (const wall of layout.walls) {
    for (const opening of wall.openings) {
      if (opening.kind !== "window" && opening.kind !== "entry") continue;
      const box = wallBox(wall, opening.center - opening.width / 2, opening.center + opening.width / 2, 0, layout.wallHeight);
      boxes.push({ id: `${opening.id}-closed`, minX: box.min.x, maxX: box.max.x, minY: 0, maxY: layout.wallHeight, minZ: box.min.z, maxZ: box.max.z });
    }
  }
  for (const door of doors(layout)) if (door.leaf) boxes.push(door.leaf);
  for (const placement of furniturePlacements(layout)) {
    if (placement.item.collide === false || !placement.footprint) continue;
    const rect = placement.footprint;
    boxes.push({ id: `furniture-${placement.item.id}`, minX: rect.minX, maxX: rect.maxX, minY: 0, maxY: 1.2, minZ: rect.minZ, maxZ: rect.maxZ });
  }
  return boxes;
}

export function insideRectXZ(x: number, z: number, rect: Rect): boolean {
  return x >= rect.minX && x <= rect.maxX && z >= rect.minZ && z <= rect.maxZ;
}

export function spaceAt(layout: Layout, x: number, z: number): string | null {
  return layout.spaces.find((space) => insideRectXZ(x, z, space.rect))?.id ?? null;
}

export function roomAt(layout: Layout, x: number, z: number): RoomId | null {
  const matches = layout.rooms.filter((room) => insideRectXZ(x, z, room.rect));
  if (matches.length === 0) return null;
  matches.sort((a, b) => area(a.rect) - area(b.rect));
  return matches[0]!.id;
}

export function area(rect: Rect): number {
  return (rect.maxX - rect.minX) * (rect.maxZ - rect.minZ);
}

export function grossArea(layout: Layout): number {
  return area(layout.outline);
}

export function netArea(layout: Layout): number {
  return layout.spaces.reduce((sum, space) => sum + area(space.rect), 0);
}

function openingById(layout: Layout, id: string): { wall: LayoutWall; opening: LayoutOpening } | null {
  for (const wall of layout.walls) {
    const opening = wall.openings.find((entry) => entry.id === id);
    if (opening) return { wall, opening };
  }
  return null;
}

/** Two points either side of a doorway, ordered from `fromSpace` into the other space. */
export function linkWaypoints(layout: Layout, linkId: string, fromSpace: string, eye: number, clearance = 0.55): Vec3[] {
  const link = layout.links.find((entry) => entry.id === linkId);
  if (!link) return [];
  const found = openingById(layout, link.opening);
  if (!found) return [];
  const { wall, opening } = found;
  const center = wall.axis === "x" ? { x: opening.center, z: wall.at } : { x: wall.at, z: opening.center };
  const normal = wall.axis === "x" ? { x: 0, z: 1 } : { x: 1, z: 0 };
  const a = { x: center.x - normal.x * clearance, y: eye, z: center.z - normal.z * clearance };
  const b = { x: center.x + normal.x * clearance, y: eye, z: center.z + normal.z * clearance };
  return spaceAt(layout, a.x, a.z) === fromSpace ? [a, b] : [b, a];
}

export function linkCenter(layout: Layout, linkId: string): Vec3 | null {
  const link = layout.links.find((entry) => entry.id === linkId);
  const found = link ? openingById(layout, link.opening) : null;
  if (!found) return null;
  const { wall, opening } = found;
  return wall.axis === "x" ? { x: opening.center, y: 1.05, z: wall.at } : { x: wall.at, y: 1.05, z: opening.center };
}

/** Breadth-first search over doorway links between spaces. */
export function spaceRoute(layout: Layout, from: string, to: string): string[] | null {
  if (from === to) return [];
  const queue: Array<{ space: string; links: string[] }> = [{ space: from, links: [] }];
  const seen = new Set([from]);
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const link of layout.links) {
      if (!link.between.includes(current.space)) continue;
      const next = link.between[0] === current.space ? link.between[1] : link.between[0];
      if (seen.has(next)) continue;
      const route = [...current.links, link.id];
      if (next === to) return route;
      seen.add(next);
      queue.push({ space: next, links: route });
    }
  }
  return null;
}

export function anchorPosition(layout: Layout, roomId: RoomId): Vec3 {
  const room = layout.rooms.find((entry) => entry.id === roomId) ?? layout.rooms[0]!;
  return { x: room.anchor.position[0], y: layout.eyeHeight, z: room.anchor.position[1] };
}

export function anchorPose(layout: Layout, roomId: RoomId): Pose {
  const room = layout.rooms.find((entry) => entry.id === roomId) ?? layout.rooms[0]!;
  return {
    position: anchorPosition(layout, room.id),
    target: { x: room.anchor.look[0], y: room.anchor.look[1], z: room.anchor.look[2] },
  };
}

/** Eye-height path from a position to a room anchor that only crosses walls through doorways. */
export function roomPath(layout: Layout, from: Vec3, roomId: RoomId): Vec3[] | null {
  const target = layout.rooms.find((entry) => entry.id === roomId);
  if (!target) return null;
  const start = { x: from.x, y: layout.eyeHeight, z: from.z };
  const fromSpace = spaceAt(layout, from.x, from.z);
  if (!fromSpace) return null;
  const route = spaceRoute(layout, fromSpace, target.space);
  if (!route) return null;
  const points: Vec3[] = [start];
  let space = fromSpace;
  for (const linkId of route) {
    const pair = linkWaypoints(layout, linkId, space, layout.eyeHeight);
    points.push(...pair);
    const link = layout.links.find((entry) => entry.id === linkId)!;
    space = link.between[0] === space ? link.between[1] : link.between[0];
  }
  points.push(anchorPosition(layout, roomId));
  return points;
}

export function layoutSize(layout: Layout): { width: number; depth: number; center: Vec3 } {
  return {
    width: layout.outline.maxX - layout.outline.minX,
    depth: layout.outline.maxZ - layout.outline.minZ,
    center: { x: (layout.outline.minX + layout.outline.maxX) / 2, y: 0, z: (layout.outline.minZ + layout.outline.maxZ) / 2 },
  };
}

/** Camera distance that frames a width x depth footprint seen from above for a vertical FOV and aspect. */
export function fitDistance(width: number, depth: number, fovDeg: number, aspect: number, margin: number): number {
  const half = Math.tan((fovDeg * Math.PI) / 360);
  const byHeight = (depth * margin) / (2 * half);
  const byWidth = (width * margin) / (2 * half * Math.max(0.2, aspect));
  return Math.max(byHeight, byWidth);
}

export function orbitPose(target: Vec3, distance: number, polar: number, azimuth: number): Pose {
  return {
    position: {
      x: target.x + distance * Math.sin(polar) * Math.sin(azimuth),
      y: target.y + distance * Math.cos(polar),
      z: target.z + distance * Math.sin(polar) * Math.cos(azimuth),
    },
    target,
  };
}

export const PLAN_POLAR = 0.0008;

export function planPose(layout: Layout, fovDeg: number, aspect: number): Pose {
  const { width, depth, center } = layoutSize(layout);
  const distance = fitDistance(width, depth, fovDeg, aspect, layout.views.plan.margin) + layout.wallHeight;
  return orbitPose(center, distance, PLAN_POLAR, 0);
}

export function dollhousePose(layout: Layout, fovDeg: number, aspect: number): Pose {
  const { width, depth, center } = layoutSize(layout);
  const view = layout.views.dollhouse;
  const target = { x: center.x, y: view.targetY, z: center.z };
  const diagonal = Math.hypot(width, depth);
  const distance = fitDistance(diagonal * 0.92, diagonal * 0.62, fovDeg, aspect, view.margin);
  return orbitPose(target, distance, view.polar, view.azimuth);
}
