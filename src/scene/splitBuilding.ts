import { Box3, BufferAttribute, BufferGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Material } from "three";
import type { Bounds, FloorBand } from "../domain/spatial";
import { equalBands } from "../domain/spatial";

export interface SplitPhase {
  id: string;
  floorIndex: number | null;
  object: Group;
}

export interface SplitBuilding {
  root: Group;
  phases: SplitPhase[];
  floors: FloorBand[];
  bounds: Bounds;
  litMaterials: MeshStandardMaterial[];
  dispose: () => void;
}

function isLit(material: Material): boolean {
  const standard = material as MeshStandardMaterial;
  return material.name.toLowerCase().includes("lit") || (standard.emissiveIntensity ?? 0) > 0.2;
}

/** Share the decoded vertex buffers and only rewrite the index. Quantized CC0 meshes break if those buffers are copied. */
function subset(source: BufferGeometry, triangles: number[]): BufferGeometry | null {
  if (triangles.length === 0) return null;
  const sourceIndex = source.getIndex();
  const next = new Uint32Array(triangles.length * 3);
  for (let entry = 0; entry < triangles.length; entry += 1) {
    const triangle = triangles[entry]!;
    if (sourceIndex) {
      next[entry * 3] = sourceIndex.getX(triangle * 3);
      next[entry * 3 + 1] = sourceIndex.getX(triangle * 3 + 1);
      next[entry * 3 + 2] = sourceIndex.getX(triangle * 3 + 2);
    } else {
      next[entry * 3] = triangle * 3;
      next[entry * 3 + 1] = triangle * 3 + 1;
      next[entry * 3 + 2] = triangle * 3 + 2;
    }
  }
  const geometry = new BufferGeometry();
  for (const name of Object.keys(source.attributes)) geometry.setAttribute(name, source.getAttribute(name)!);
  geometry.setIndex(new BufferAttribute(next, 1));
  return geometry;
}

export function splitBuilding(source: Group, storeyIds: string[]): SplitBuilding {
  source.updateMatrixWorld(true);
  const meshes: Mesh[] = [];
  source.traverse((object) => {
    const mesh = object as Mesh;
    if (mesh.isMesh) meshes.push(mesh);
  });
  const provisional = new Box3().setFromObject(source);
  const floors = equalBands(provisional.min.y, provisional.max.y, storeyIds);
  const top = floors[floors.length - 1];
  const buckets = new Map<string, { floorIndex: number | null; meshes: Mesh[] }>();
  const ensure = (id: string, floorIndex: number | null) => {
    let bucket = buckets.get(id);
    if (!bucket) {
      bucket = { floorIndex, meshes: [] };
      buckets.set(id, bucket);
    }
    return bucket;
  };
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const ab = new Vector3();
  const ac = new Vector3();
  const world = new Vector3();
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute("position");
    const index = mesh.geometry.getIndex();
    const triangleCount = index ? Math.floor(index.count / 3) : Math.floor(position.count / 3);
    const groups = new Map<string, number[]>();
    for (let triangle = 0; triangle < triangleCount; triangle += 1) {
      const i0 = index ? index.getX(triangle * 3) : triangle * 3;
      const i1 = index ? index.getX(triangle * 3 + 1) : triangle * 3 + 1;
      const i2 = index ? index.getX(triangle * 3 + 2) : triangle * 3 + 2;
      a.fromBufferAttribute(position, i0);
      b.fromBufferAttribute(position, i1);
      c.fromBufferAttribute(position, i2);
      a.applyMatrix4(mesh.matrixWorld);
      b.applyMatrix4(mesh.matrixWorld);
      c.applyMatrix4(mesh.matrixWorld);
      world.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      ab.subVectors(b, a);
      ac.subVectors(c, a);
      ab.cross(ac);
      const ny = ab.y / (ab.length() || 1);
      let floorIndex = floors.findIndex((floor) => world.y >= floor.minY && world.y <= floor.maxY + 1e-3);
      if (floorIndex < 0) floorIndex = world.y <= floors[0]!.minY ? 0 : floors.length - 1;
      const floor = floors[floorIndex]!;
      const roof = Boolean(top && floor.index === top.index && world.y > top.minY + (top.maxY - top.minY) * 0.55 && ny > 0.45);
      const key = roof ? "roof" : `${floor.id}-${ny > 0.62 ? "slab" : "facade"}`;
      const list = groups.get(key) ?? [];
      list.push(triangle);
      groups.set(key, list);
    }
    for (const [key, triangles] of groups) {
      const geometry = subset(mesh.geometry, triangles);
      if (!geometry) continue;
      const piece = new Mesh(geometry, mesh.material);
      piece.name = `${key}-${mesh.name}`;
      piece.matrix.copy(mesh.matrixWorld);
      piece.matrixAutoUpdate = false;
      piece.castShadow = true;
      piece.receiveShadow = true;
      piece.raycast = () => undefined;
      const floor = floors.find((entry) => key.startsWith(entry.id));
      ensure(key, key === "roof" ? null : (floor?.index ?? 0)).meshes.push(piece);
    }
  }
  const root = new Group();
  root.name = "building-root";
  const phases: SplitPhase[] = [];
  const litMaterials: MeshStandardMaterial[] = [];
  const order = [...floors.flatMap((floor) => [`${floor.id}-slab`, `${floor.id}-facade`]), "roof"];
  for (const key of order) {
    const bucket = buckets.get(key);
    if (!bucket || bucket.meshes.length === 0) continue;
    const group = new Group();
    group.name = `phase-${key}`;
    for (const mesh of bucket.meshes) {
      group.add(mesh);
      const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const standard = material as MeshStandardMaterial;
      if (standard && isLit(standard) && !litMaterials.includes(standard)) litMaterials.push(standard);
    }
    root.add(group);
    phases.push({ id: key, floorIndex: bucket.floorIndex, object: group });
  }
  const placed = new Box3().setFromObject(root);
  root.position.set(-((placed.min.x + placed.max.x) / 2), -placed.min.y, -((placed.min.z + placed.max.z) / 2));
  root.updateMatrixWorld(true);
  const box = new Box3().setFromObject(root);
  return {
    root,
    phases,
    floors: equalBands(0, box.max.y, storeyIds),
    bounds: { minX: box.min.x, maxX: box.max.x, minY: 0, maxY: box.max.y, minZ: box.min.z, maxZ: box.max.z },
    litMaterials,
    dispose: () => undefined,
  };
}
