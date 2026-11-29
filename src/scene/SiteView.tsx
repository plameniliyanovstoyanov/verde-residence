import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useAnimations } from "@react-three/drei";
import { Mesh, RepeatWrapping, SRGBColorSpace, LinearSRGBColorSpace, type Group, type Texture } from "three";
import type { GLTF } from "three-stdlib";
import { modelUrl } from "../assets/loadProject";
import type { Manifest } from "../assets/schema";
import { useKtx2 } from "../assets/loaders";
import { useAssetMap, useProject } from "../app/project";
import { useExperience } from "../experience/store";
import { clone as cloneObject } from "three/examples/jsm/utils/SkeletonUtils.js";

function prepareMaps(textures: Texture[], tile: number, size: number): void {
  textures.forEach((texture, index) => {
    texture.colorSpace = index === 0 ? SRGBColorSpace : LinearSRGBColorSpace;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(size / tile, size / tile);
    texture.anisotropy = 16;
    texture.needsUpdate = true;
  });
}

function Ground() {
  const { manifest } = useProject();
  const gl = useThree((state) => state.gl);
  const grass = manifest.materials.grass;
  const paving = manifest.materials.paving;
  const size = manifest.site.groundSize;
  const plaza = manifest.site.plaza;
  const grassMaps = useKtx2([grass.color, grass.normal, grass.orm], gl);
  const pavingMaps = useKtx2([paving.color, paving.normal, paving.orm], gl);
  const plazaWidth = plaza.maxX - plaza.minX;
  const plazaDepth = plaza.maxZ - plaza.minZ;
  const grassTiles = useMemo(() => grassMaps.map((texture) => texture.clone()), [grassMaps]);
  const pavingTiles = useMemo(() => pavingMaps.map((texture) => texture.clone()), [pavingMaps]);
  useEffect(() => prepareMaps(grassTiles, grass.tile, size), [grassTiles, grass.tile, size]);
  useEffect(() => {
    pavingTiles.forEach((texture, index) => {
      texture.colorSpace = index === 0 ? SRGBColorSpace : LinearSRGBColorSpace;
      texture.wrapS = RepeatWrapping;
      texture.wrapT = RepeatWrapping;
      texture.repeat.set(plazaWidth / paving.tile, plazaDepth / paving.tile);
      texture.anisotropy = 8;
      texture.needsUpdate = true;
    });
  }, [pavingTiles, paving.tile, plazaWidth, plazaDepth]);
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial map={grassTiles[0]} normalMap={grassTiles[1]} roughnessMap={grassTiles[2]} aoMap={grassTiles[2]} color="#c9c2a4" roughness={1} metalness={0} aoMapIntensity={0.8} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[(plaza.minX + plaza.maxX) / 2, 0.012, (plaza.minZ + plaza.maxZ) / 2]} receiveShadow>
        <planeGeometry args={[plazaWidth, plazaDepth]} />
        <meshStandardMaterial map={pavingTiles[0]} normalMap={pavingTiles[1]} roughnessMap={pavingTiles[2]} aoMap={pavingTiles[2]} roughness={1} metalness={0} />
      </mesh>
    </>
  );
}

function expand(item: Manifest["context"][number]): Manifest["context"] {
  if (!item.repeat) return [item];
  const placed: Manifest["context"] = [];
  const start = -((item.repeat.count - 1) * item.repeat.step) / 2;
  for (let index = 0; index < item.repeat.count; index += 1) {
    const offset = start + index * item.repeat.step;
    const position: [number, number, number] = [item.position[0], item.position[1], item.position[2]];
    if (item.repeat.axis === "x") position[0] += offset;
    else position[2] += offset;
    placed.push({ ...item, id: `${item.id}-${index}`, position, repeat: undefined });
  }
  return placed;
}

function StaticModel({ gltf, position, rotationY, scale = 1 }: { gltf: GLTF; position: [number, number, number]; rotationY: number; scale?: number }) {
  const clone = useMemo(() => {
    const copy = cloneObject(gltf.scene);
    copy.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.raycast = () => undefined;
    });
    return copy;
  }, [gltf.scene]);
  return <primitive object={clone} position={position} rotation={[0, rotationY, 0]} scale={scale} />;
}

function Person({
  gltf,
  position,
  rotationY,
  animation,
  patrol,
}: {
  gltf: GLTF;
  position: [number, number, number];
  rotationY: number;
  animation?: string;
  patrol?: { axis: "x" | "z"; min: number; max: number; speed: number };
}) {
  const clone = useMemo(() => cloneObject(gltf.scene) as Group, [gltf.scene]);
  const { actions } = useAnimations(gltf.animations, clone);
  const direction = useRef(1);
  useEffect(() => {
    clone.position.set(position[0], position[1], position[2]);
    clone.rotation.y = rotationY;
    clone.traverse((object) => {
      const mesh = object as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.raycast = () => undefined;
    });
  }, [clone, position, rotationY]);
  useEffect(() => {
    const action = actions[animation ?? "idle"] ?? actions.idle;
    action?.reset().fadeIn(0.25).play();
    return () => {
      action?.fadeOut(0.2);
    };
  }, [actions, animation]);
  useFrame((_, delta) => {
    if (!patrol) return;
    const dt = Math.min(delta, 0.05);
    const axis = patrol.axis === "x" ? "x" : "z";
    clone.position[axis] += direction.current * patrol.speed * dt;
    if (clone.position[axis] > patrol.max || clone.position[axis] < patrol.min) {
      direction.current *= -1;
      clone.rotation.y = direction.current > 0 ? rotationY : rotationY + Math.PI;
    }
  });
  return <primitive object={clone} />;
}

export function SiteView() {
  const { manifest } = useProject();
  const assets = useAssetMap();
  const pieces = manifest.context.flatMap(expand);
  return (
    <group name="site">
      <Ground />
      {pieces.map((item) => {
        const gltf = assets[modelUrl(manifest, item.model)];
        if (!gltf) return null;
        return <StaticModel key={item.id} gltf={gltf} position={item.position} rotationY={item.rotationY} scale={item.scale ?? 1} />;
      })}
      {manifest.people.map((person) => {
        const gltf = assets[modelUrl(manifest, person.model)];
        if (!gltf) return null;
        return (
          <Person
            key={person.id}
            gltf={gltf}
            position={person.position}
            rotationY={person.rotationY}
            animation={person.animation}
            patrol={person.patrol}
          />
        );
      })}
      {manifest.lamps.map((lamp) => {
        const gltf = assets[modelUrl(manifest, lamp.model)];
        if (!gltf) return null;
        return (
          <group key={lamp.id} position={lamp.position} rotation={[0, lamp.rotationY, 0]}>
            <StaticModel gltf={gltf} position={[0, 0, 0]} rotationY={0} />
            <LampLight lamp={lamp} />
          </group>
        );
      })}
    </group>
  );
}

function LampLight({ lamp }: { lamp: Manifest["lamps"][number] }) {
  const time = useExperienceTime();
  return (
    <pointLight
      position={lamp.light}
      color={lamp.color}
      intensity={time === "night" ? lamp.intensity : 0}
      distance={lamp.distance}
      decay={2}
    />
  );
}

function useExperienceTime(): "day" | "night" {
  return useExperience((state) => state.timeOfDay);
}
