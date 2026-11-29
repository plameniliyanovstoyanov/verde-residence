import { BoxGeometry, BufferGeometry, Float32BufferAttribute } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Rect, Vec3 } from "../domain/spatial";

/** Axis-aligned box whose UVs are in metres, so tiled materials keep their scale on every face. */
export function metricBox(min: Vec3, max: Vec3): BufferGeometry {
  const sx = max.x - min.x;
  const sy = max.y - min.y;
  const sz = max.z - min.z;
  const geometry = new BoxGeometry(sx, sy, sz);
  const uv = geometry.getAttribute("uv");
  const faceSize: Array<[number, number]> = [
    [sz, sy],
    [sz, sy],
    [sx, sz],
    [sx, sz],
    [sx, sy],
    [sx, sy],
  ];
  const offset: Array<[number, number]> = [
    [min.z, min.y],
    [min.z, min.y],
    [min.x, min.z],
    [min.x, min.z],
    [min.x, min.y],
    [min.x, min.y],
  ];
  for (let face = 0; face < 6; face += 1) {
    const [width, height] = faceSize[face]!;
    const [u0, v0] = offset[face]!;
    for (let vertex = 0; vertex < 4; vertex += 1) {
      const index = face * 4 + vertex;
      uv.setXY(index, u0 + uv.getX(index) * width, v0 + uv.getY(index) * height);
    }
  }
  geometry.translate((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
  return geometry;
}

export function mergedBoxes(boxes: Array<{ min: Vec3; max: Vec3 }>): BufferGeometry | null {
  if (boxes.length === 0) return null;
  const parts = boxes.map((box) => metricBox(box.min, box.max));
  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());
  return merged;
}

/** Horizontal quad at height y facing up (or down), UVs in metres. */
export function metricPlane(rect: Rect, y: number, facingDown = false): BufferGeometry {
  const geometry = new BufferGeometry();
  const { minX, maxX, minZ, maxZ } = rect;
  const positions = [minX, y, minZ, maxX, y, minZ, maxX, y, maxZ, minX, y, maxZ];
  const uvs = [minX, -minZ, maxX, -minZ, maxX, -maxZ, minX, -maxZ];
  const normalY = facingDown ? -1 : 1;
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute([0, normalY, 0, 0, normalY, 0, 0, normalY, 0, 0, normalY, 0], 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(facingDown ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
  return geometry;
}
