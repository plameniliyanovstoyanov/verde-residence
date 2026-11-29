import { useEffect, useMemo } from "react";
import {
  Box3,
  BoxGeometry,
  Color,
  DoubleSide,
  InstancedMesh,
  LinearSRGBColorSpace,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Vector3,
  type BufferGeometry,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import type { GLTF } from "three-stdlib";
import type { Layout } from "../assets/layoutSchema";
import { doors, finishPanels, furniturePlacements, wallPieces, windows, type Piece } from "../domain/apartment";
import { mergedBoxes, metricBox, metricPlane } from "./geometry";

export interface SurfaceMaps {
  oak: Texture[];
  plaster: Texture[];
  tiles: Texture[];
}

interface Tiles {
  oak: number;
  plaster: number;
  tiles: number;
}

function tiled(source: Texture[], tile: number, rotate = false): Texture[] {
  return source.map((texture, index) => {
    const copy = texture.clone();
    copy.colorSpace = index === 0 ? SRGBColorSpace : LinearSRGBColorSpace;
    copy.wrapS = RepeatWrapping;
    copy.wrapT = RepeatWrapping;
    copy.repeat.set(1 / tile, 1 / tile);
    copy.anisotropy = 8;
    if (rotate) {
      copy.center.set(0.5, 0.5);
      copy.rotation = Math.PI / 2;
    }
    copy.needsUpdate = true;
    return copy;
  });
}

function pbr(maps: Texture[], color: string, extra: Partial<MeshStandardMaterial> = {}): MeshStandardMaterial {
  const material = new MeshStandardMaterial({
    color: new Color(color),
    map: maps[0] ?? null,
    normalMap: maps[1] ?? null,
    roughnessMap: maps[2] ?? null,
    aoMap: maps[2] ?? null,
    aoMapIntensity: 0.6,
    roughness: 1,
    metalness: 0,
  });
  Object.assign(material, extra);
  return material;
}

function useMaterials(maps: SurfaceMaps, tiles: Tiles) {
  return useMemo(() => {
    const textures = {
      oak: tiled(maps.oak, tiles.oak),
      slat: tiled(maps.oak, 1.2, true),
      plaster: tiled(maps.plaster, tiles.plaster),
      tiles: tiled(maps.tiles, tiles.tiles),
    };
    const materials = {
      wall: pbr(textures.plaster, "#f4efe7"),
      ceiling: pbr(textures.plaster, "#f7f3ec"),
      oak: pbr(textures.oak, "#f0e2cf", { envMapIntensity: 0.7 }),
      tiles: pbr(textures.tiles, "#f1ede6", { envMapIntensity: 0.9 }),
      slat: pbr(textures.slat, "#d9b48a"),
      cap: new MeshStandardMaterial({ color: "#34312d", roughness: 0.92, metalness: 0 }),
      slab: new MeshStandardMaterial({ color: "#e2ddd4", roughness: 0.95, metalness: 0 }),
      sill: new MeshStandardMaterial({ color: "#e9e4dc", roughness: 0.55, metalness: 0 }),
      frame: new MeshStandardMaterial({ color: "#3b3631", roughness: 0.42, metalness: 0.55 }),
      glass: new MeshPhysicalMaterial({
        color: "#e8f0f2",
        roughness: 0.04,
        metalness: 0,
        transparent: true,
        opacity: 0.16,
        envMapIntensity: 1.4,
        side: DoubleSide,
        depthWrite: false,
      }),
      downlight: new MeshStandardMaterial({ color: "#fff6e8", emissive: new Color("#fff1dc"), emissiveIntensity: 2.2, roughness: 0.4 }),
    };
    return { textures, materials };
  }, [maps, tiles.oak, tiles.plaster, tiles.tiles]);
}

function shadowed<T extends Mesh>(mesh: T, cast = true): T {
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

function isCap(piece: Piece, layout: Layout, cutWalls: Set<string>): "full" | "cut" | null {
  if (Math.abs(piece.max.y - layout.wallHeight) < 1e-4) return "full";
  if (cutWalls.has(piece.wallId) && !piece.cut && Math.abs(piece.max.y - layout.cutHeight) < 1e-4) return "cut";
  return null;
}

/** The shared Type A apartment, built from layout data at the local origin with the floor at y = 0. */
export function ApartmentModel({
  layout,
  maps,
  tiles,
  gltfs,
  door,
  cutaway,
}: {
  layout: Layout;
  maps: SurfaceMaps;
  tiles: Tiles;
  gltfs: Record<string, GLTF>;
  door: GLTF;
  cutaway: boolean;
}) {
  const { textures, materials } = useMaterials(maps, tiles);

  const shell = useMemo(() => {
    const pieces = wallPieces(layout);
    const cutWalls = new Set(layout.walls.filter((wall) => wall.cut).map((wall) => wall.id));
    const capThickness = 0.006;
    const capsFor = (kind: "full" | "cut") =>
      pieces
        .filter((piece) => !piece.cut && isCap(piece, layout, cutWalls) === kind)
        .map((piece) => ({
          min: { x: piece.min.x, y: piece.max.y, z: piece.min.z },
          max: { x: piece.max.x, y: piece.max.y + capThickness, z: piece.max.z },
        }));
    const finishes = finishPanels(layout);
    const walkable = layout.walls.flatMap((wall) =>
      wall.openings
        .filter((opening) => opening.kind !== "window")
        .map((opening) => {
          const half = wall.thickness / 2;
          return wall.axis === "x"
            ? { minX: opening.center - opening.width / 2, maxX: opening.center + opening.width / 2, minZ: wall.at - half, maxZ: wall.at + half }
            : { minX: wall.at - half, maxX: wall.at + half, minZ: opening.center - opening.width / 2, maxZ: opening.center + opening.width / 2 };
        }),
    );
    const o = layout.outline;
    const inner = layout.walls.find((wall) => wall.axis === "x")?.thickness ?? 0.25;
    return {
      fixed: mergedBoxes(pieces.filter((piece) => !piece.cut)),
      removable: mergedBoxes(pieces.filter((piece) => piece.cut)),
      capsFull: mergedBoxes(capsFor("full")),
      capsCut: mergedBoxes(capsFor("cut")),
      finishFixed: mergedBoxes(finishes.filter((piece) => !piece.cut)),
      finishRemovable: mergedBoxes(finishes.filter((piece) => piece.cut)),
      slab: metricBox({ x: o.minX, y: -layout.slabThickness, z: o.minZ }, { x: o.maxX, y: -0.001, z: o.maxZ }),
      floors: layout.spaces.map((space) => ({ id: space.id, kind: space.floor, geometry: metricPlane(space.rect, 0.002) })),
      thresholds: walkable.map((rect, index) => ({ id: `threshold-${index}`, geometry: metricPlane(rect, 0.0015) })),
      ceiling: metricPlane({ minX: o.minX + inner, maxX: o.maxX - inner, minZ: o.minZ + inner, maxZ: o.maxZ - inner }, layout.wallHeight - 0.001, true),
    };
  }, [layout]);

  const glazing = useMemo(() => {
    return windows(layout).map((item) => {
      const group: Mesh[] = [];
      const bar = 0.055;
      const depth = 0.07;
      const frame = (width: number, height: number, x: number, y: number) => {
        const mesh = new Mesh(new BoxGeometry(width, height, depth), materials.frame);
        mesh.position.set(x, y, 0);
        group.push(shadowed(mesh));
      };
      const w = item.width;
      const h = item.height;
      frame(w, bar, 0, h / 2 - bar / 2);
      frame(w, bar, 0, -h / 2 + bar / 2);
      frame(bar, h, -w / 2 + bar / 2, 0);
      frame(bar, h, w / 2 - bar / 2, 0);
      if (w > 1.5) frame(bar * 0.8, h - bar * 2, 0, 0);
      const glass = new Mesh(new BoxGeometry(w - bar, h - bar, 0.012), materials.glass);
      glass.renderOrder = 2;
      group.push(glass);
      const sill = new Mesh(new BoxGeometry(w + 0.04, 0.03, item.depth * 0.5 + 0.04), materials.sill);
      sill.position.set(0, -h / 2 - 0.015, item.depth * 0.25);
      group.push(shadowed(sill));
      return { item, meshes: group };
    });
  }, [layout, materials]);

  const doorObjects = useMemo(() => {
    return doors(layout).map((placement) => {
      const root = door.scene.clone(true);
      root.traverse((object) => {
        const mesh = object as Mesh;
        if (mesh.isMesh) shadowed(mesh);
      });
      const leaf = root.getObjectByName("door");
      if (leaf) leaf.rotation.y = -placement.angle;
      root.position.set(placement.position.x, 0, placement.position.z);
      root.rotation.y = placement.rotationY;
      if (placement.mirrored) root.scale.x = -1;
      return { id: placement.id, root };
    });
  }, [layout, door]);

  const slats = useMemo(() => {
    return layout.cladding.map((cladding) => {
      const pitch = cladding.slat + cladding.gap;
      const count = Math.max(1, Math.floor((cladding.to - cladding.from + cladding.gap) / pitch));
      const geometry = metricBox({ x: -cladding.slat / 2, y: 0, z: -cladding.depth / 2 }, { x: cladding.slat / 2, y: cladding.height, z: cladding.depth / 2 });
      const mesh = new InstancedMesh(geometry, materials.slat, count);
      const matrix = new Matrix4();
      const used = count * pitch - cladding.gap;
      const start = cladding.from + (cladding.to - cladding.from - used) / 2 + cladding.slat / 2;
      for (let index = 0; index < count; index += 1) {
        const along = start + index * pitch;
        const offset = cladding.at + cladding.side * (cladding.depth / 2);
        if (cladding.axis === "z") matrix.makeRotationY(Math.PI / 2).setPosition(offset, 0, along);
        else matrix.makeTranslation(along, 0, offset);
        mesh.setMatrixAt(index, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return { id: cladding.id, mesh: shadowed(mesh) };
    });
  }, [layout, materials]);

  const furniture = useMemo(() => {
    return furniturePlacements(layout).map((placement) => {
      const gltf = gltfs[placement.item.model];
      if (!gltf) return null;
      const root: Object3D = gltf.scene.clone(true);
      root.traverse((object) => {
        const mesh = object as Mesh;
        if (!mesh.isMesh) return;
        shadowed(mesh, placement.item.model !== "sheer-linen-curtains-open");
        mesh.raycast = () => undefined;
      });
      root.position.set(placement.position.x, placement.position.y, placement.position.z);
      root.rotation.y = placement.rotationY;
      return { id: placement.item.id, cut: placement.item.cut === true, root };
    });
  }, [layout, gltfs]);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const box = new Box3();
    const size = new Vector3();
    for (const placement of furniturePlacements(layout)) {
      const footprint = layout.footprints[placement.item.model];
      const gltf = gltfs[placement.item.model];
      if (!footprint || !gltf) continue;
      box.setFromObject(gltf.scene).getSize(size);
      const declared = Math.max(footprint[1] - footprint[0], footprint[3] - footprint[2]);
      if (Math.abs(Math.max(size.x, size.z) - declared) > 0.6) console.warn(`[layout] footprint for ${placement.item.model} differs from mesh bounds`);
    }
  }, [layout, gltfs]);

  useEffect(() => {
    return () => {
      const geometries: Array<BufferGeometry | null> = [
        shell.fixed,
        shell.removable,
        shell.capsFull,
        shell.capsCut,
        shell.finishFixed,
        shell.finishRemovable,
        shell.slab,
        shell.ceiling,
        ...shell.floors.map((floor) => floor.geometry),
        ...shell.thresholds.map((entry) => entry.geometry),
      ];
      geometries.forEach((geometry) => geometry?.dispose());
    };
  }, [shell]);

  useEffect(() => {
    return () => {
      glazing.forEach((entry) => entry.meshes.forEach((mesh) => mesh.geometry.dispose()));
      slats.forEach((entry) => entry.mesh.geometry.dispose());
    };
  }, [glazing, slats]);

  useEffect(() => {
    return () => {
      const list: Material[] = Object.values(materials);
      list.forEach((material) => material.dispose());
      Object.values(textures)
        .flat()
        .forEach((texture) => texture.dispose());
    };
  }, [materials, textures]);

  const full = !cutaway;
  return (
    <group name="apartment-type-a">
      <mesh geometry={shell.slab} material={materials.slab} receiveShadow castShadow />
      {shell.floors.map((floor) => (
        <mesh key={floor.id} geometry={floor.geometry} material={floor.kind === "tiles" ? materials.tiles : materials.oak} receiveShadow />
      ))}
      {shell.thresholds.map((entry) => (
        <mesh key={entry.id} geometry={entry.geometry} material={materials.oak} receiveShadow />
      ))}
      {shell.fixed ? <mesh geometry={shell.fixed} material={materials.wall} castShadow receiveShadow /> : null}
      {shell.removable ? <mesh geometry={shell.removable} material={materials.wall} castShadow receiveShadow visible={full} /> : null}
      {shell.finishFixed ? <mesh geometry={shell.finishFixed} material={materials.tiles} receiveShadow /> : null}
      {shell.finishRemovable ? <mesh geometry={shell.finishRemovable} material={materials.tiles} receiveShadow visible={full} /> : null}
      {shell.capsFull ? <mesh geometry={shell.capsFull} material={materials.cap} visible={cutaway} /> : null}
      {shell.capsCut ? <mesh geometry={shell.capsCut} material={materials.cap} visible={cutaway} /> : null}
      <mesh geometry={shell.ceiling} material={materials.ceiling} castShadow receiveShadow visible={full} />
      {full
        ? layout.lights.map((light) => (
            <mesh key={light.id} position={[light.at[0], layout.wallHeight - 0.004, light.at[2]]} rotation-x={Math.PI / 2} material={materials.downlight}>
              <circleGeometry args={[0.07, 24]} />
            </mesh>
          ))
        : null}
      {glazing.map(({ item, meshes }) => (
        <group key={item.id} position={[item.center.x, item.center.y, item.center.z]} rotation={[0, item.rotationY, 0]} visible={full || !item.cut}>
          {meshes.map((mesh, index) => (
            <primitive key={index} object={mesh} />
          ))}
        </group>
      ))}
      {doorObjects.map((entry) => (
        <primitive key={entry.id} object={entry.root} />
      ))}
      {slats.map((entry) => (
        <primitive key={entry.id} object={entry.mesh} />
      ))}
      {furniture.map((entry) => (entry ? <primitive key={entry.id} object={entry.root} visible={full || !entry.cut} /> : null))}
    </group>
  );
}