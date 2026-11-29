import { useEffect, useMemo, useRef, type RefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Html } from "@react-three/drei";
import { Color, DirectionalLight, HemisphereLight, Texture, Vector3, Vector4, type Group, type Material, type Mesh, type Object3D, type RectAreaLight } from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { useProject } from "../app/project";
import { layoutModelKeys, modelUrl } from "../assets/loadProject";
import { useAssets, useKtx2 } from "../assets/loaders";
import type { Layout, RoomId } from "../assets/layoutSchema";
import { area, linkCenter, spaceRoute, windowLights } from "../domain/apartment";
import { useExperience } from "../experience/store";
import { ApartmentModel } from "./ApartmentModel";
import { stageTextures } from "./runtime";
import { translate } from "../ui/strings";

let rectLightsReady = false;

function useStudioLayout(): Layout {
  const { layouts, inventory } = useProject();
  const apartmentId = useExperience((state) => state.apartmentId ?? state.pendingApartmentId);
  const unit = inventory.units.find((entry) => entry.id === apartmentId) ?? inventory.units[0]!;
  return layouts[unit.layout]!;
}

export function StudioStage() {
  const { manifest } = useProject();
  const layout = useStudioLayout();
  const gl = useThree((state) => state.gl);
  const keys = useMemo(() => layoutModelKeys(layout, manifest.apartment.door), [layout, manifest.apartment.door]);
  const urls = useMemo(() => keys.map((key) => modelUrl(manifest, key)), [keys, manifest]);
  const gltfList = useAssets(urls);
  const gltfs = useMemo(() => Object.fromEntries(keys.map((key, index) => [key, gltfList[index]!])), [keys, gltfList]);
  const m = manifest.materials;
  const oak = useKtx2([m.oak.color, m.oak.normal, m.oak.orm], gl);
  const plaster = useKtx2([m.plaster.color, m.plaster.normal, m.plaster.orm], gl);
  const tiles = useKtx2([m.tiles.color, m.tiles.normal, m.tiles.orm], gl);
  const maps = useMemo(() => ({ oak, plaster, tiles }), [oak, plaster, tiles]);
  const tileSizes = useMemo(() => ({ oak: m.oak.tile, plaster: m.plaster.tile, tiles: m.tiles.tile }), [m.oak.tile, m.plaster.tile, m.tiles.tile]);

  const stage = useExperience((state) => state.stage);
  const cutaway = useExperience((state) => state.cutaway);
  const phase = useExperience((state) => state.phase);
  const pendingMode = useExperience((state) => state.pendingMode);
  const generation = useExperience((state) => state.generation);
  const dispatch = useExperience((state) => state.dispatch);
  const setStudioReady = useExperience((state) => state.setStudioReady);

  const group = useRef<Group>(null);
  const studioReady = useExperience((state) => state.studioReady);
  useShaderWarmup(group, setStudioReady);

  useEffect(() => {
    if (studioReady && phase === "loading" && pendingMode === "plan") dispatch({ type: "LOAD_SUCCEEDED", generation });
  }, [studioReady, phase, pendingMode, generation, dispatch]);

  const visible = stage === "studio";
  return (
    <group ref={group} name="studio-stage" visible={visible}>
      <ApartmentModel layout={layout} maps={maps} tiles={tileSizes} gltfs={gltfs} door={gltfs[manifest.apartment.door]!} cutaway={cutaway} />
      <StudioLights layout={layout} cutaway={cutaway} visible={visible} />
      <mesh rotation-x={-Math.PI / 2} position={[0, -layout.slabThickness - 0.002, 0]} receiveShadow>
        <planeGeometry args={[80, 80]} />
        <shadowMaterial opacity={0.12} color="#4a3b2c" />
      </mesh>
      {/* Never shown: keeps the contact-shadow programs compiled and referenced for the instance below. */}
      <ContactShadows visible={false} resolution={64} frames={1} far={1.15} blur={2.4} />
      {visible ? (
        <ContactShadows
          position={[0, 0.004, 0]}
          scale={[layout.outline.maxX - layout.outline.minX + 0.2, layout.outline.maxZ - layout.outline.minZ + 0.2]}
          far={1.15}
          blur={2.4}
          opacity={0.5}
          resolution={1024}
          frames={1}
          color="#3b2e22"
        />
      ) : null}

      {visible ? <StudioLabels layout={layout} /> : null}
    </group>
  );
}

/**
 * Compiles every studio program in the background while the exterior is still on screen, using the studio's
 * light set, fog and environment, so the first studio frame does not stall on shader compilation.
 */
function useShaderWarmup(group: RefObject<Group | null>, setReady: (ready: boolean) => void) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const step = useRef<(() => void) | null>(null);
  const viewport = useMemo(() => new Vector4(), []);
  useEffect(() => {
    const studio = group.current;
    if (!studio) return;
    let cancelled = false;
    const exterior = scene.getObjectByName("exterior-stage");
    const asStudio = <T,>(run: () => T): T => {
      const saved = { studio: studio.visible, exterior: exterior?.visible ?? false, fog: scene.fog, environment: scene.environment, background: scene.background };
      studio.visible = true;
      if (exterior) exterior.visible = false;
      scene.fog = null;
      if (stageTextures.studio) scene.environment = stageTextures.studio;
      try {
        return run();
      } finally {
        studio.visible = saved.studio;
        if (exterior) exterior.visible = saved.exterior;
        scene.fog = saved.fog;
        scene.environment = saved.environment;
        scene.background = saved.background;
      }
    };
    const textures = new Set<Texture>();
    studio.traverse((object) => {
      const material = (object as Mesh).material as Material | Material[] | undefined;
      for (const entry of Array.isArray(material) ? material : material ? [material] : []) {
        for (const value of Object.values(entry)) if (value instanceof Texture) textures.add(value);
      }
    });
    const queue = [...textures];
    const started = performance.now();
    const timings = { compile: 0, upload: 0, render: 0 };
    const meshes: Mesh[] = [];
    studio.traverse((object) => {
      if ((object as Mesh).isMesh) meshes.push(object as Mesh);
    });
    let cursor = 0;
    let worstSlice = 0;
    const drawSlice = () => {
      if (cancelled) return;
      const sliceStart = performance.now();
      const slice = new Set(meshes.slice(cursor, cursor + 4));
      cursor += 4;
      const hidden: Mesh[] = [];
      const revealed: Object3D[] = [];
      for (const mesh of meshes) {
        if (!slice.has(mesh) && mesh.visible) {
          mesh.visible = false;
          hidden.push(mesh);
        }
      }
      const culled: Mesh[] = [];
      for (const mesh of slice) {
        if (mesh.frustumCulled) {
          mesh.frustumCulled = false;
          culled.push(mesh);
        }
        for (let node: Object3D | null = mesh; node && node !== studio; node = node.parent) {
          if (!node.visible) {
            node.visible = true;
            revealed.push(node);
          }
        }
      }
      // Drawn into a 1x1 scissored corner of the real canvas just before the regular frame clears and repaints it,
      // so the programs, framebuffer format and ANGLE draw-time variants are exactly those of the first studio frame.
      const autoClear = gl.autoClear;
      gl.getViewport(viewport);
      try {
        gl.autoClear = false;
        gl.setViewport(0, 0, 1, 1);
        gl.setScissor(0, 0, 1, 1);
        gl.setScissorTest(true);
        asStudio(() => gl.render(scene, camera));
      } finally {
        gl.setScissorTest(false);
        gl.setViewport(viewport);
        gl.autoClear = autoClear;
        for (const mesh of hidden) mesh.visible = true;
        for (const node of revealed) node.visible = false;
        for (const mesh of culled) mesh.frustumCulled = true;
      }
      const spent = performance.now() - sliceStart;
      if (import.meta.env.DEV && spent > 80) {
        const names = [...slice].map((mesh) => `${mesh.parent?.name || "?"}/${mesh.name}:${(mesh.material as Material).type}`).join(", ");
        console.info(`[verde] slow warm-up slice ${Math.round(spent)} ms at ${cursor - 4}: ${names}`);
      }
      timings.render += spent;
      worstSlice = Math.max(worstSlice, spent);
      if (cursor < meshes.length) return;
      step.current = null;
      if (import.meta.env.DEV) {
        console.info(
          `[verde] studio warm-up: compile ${Math.round(timings.compile)} ms, ${textures.size} textures ${Math.round(timings.upload)} ms, ${meshes.length} meshes drawn ${Math.round(timings.render)} ms (worst slice ${Math.round(worstSlice)} ms), total ${Math.round(performance.now() - started)} ms`,
        );
      }
      setReady(true);
    };
    const upload = () => {
      if (cancelled) return;
      const sliceStart = performance.now();
      while (queue.length > 0 && performance.now() - sliceStart < 6) gl.initTexture(queue.shift()!);
      timings.upload += performance.now() - sliceStart;
      if (queue.length === 0) step.current = drawSlice;
    };
    asStudio(() => gl.compileAsync(scene, camera))
      .catch(() => undefined)
      .then(() => {
        timings.compile = performance.now() - started;
        if (!cancelled) step.current = upload;
      });
    return () => {
      cancelled = true;
      step.current = null;
      setReady(false);
    };
  }, [group, gl, scene, camera, setReady, viewport]);
  useFrame(() => {
    const state = useExperience.getState();
    const idle = (state.mode === "building" && state.phase === "ready") || state.phase === "loading";
    if (idle) step.current?.();
  });
}

function StudioLights({ layout, cutaway, visible }: { layout: Layout; cutaway: boolean; visible: boolean }) {
  const { manifest } = useProject();
  const studio = manifest.lighting.studio;
  const sun = useRef<DirectionalLight>(null);
  const fill = useRef<HemisphereLight>(null);
  if (!rectLightsReady) {
    RectAreaLightUniformsLib.init();
    rectLightsReady = true;
  }
  const panels = useMemo(() => windowLights(layout), [layout]);
  const direction = useMemo(() => new Vector3(...studio.direction).normalize(), [studio.direction]);
  useEffect(() => {
    if (!sun.current) return;
    sun.current.position.copy(direction).multiplyScalar(18);
    sun.current.target.position.set(0, 0, 0);
    sun.current.target.updateMatrixWorld();
  }, [direction]);
  useFrame(() => {
    if (!visible) return;
    if (fill.current) fill.current.intensity = cutaway ? 0.95 : 0.62;
    if (sun.current) sun.current.intensity = cutaway ? studio.intensity : studio.intensity * 1.15;
  });
  return (
    <group>
      <hemisphereLight ref={fill} args={["#fffaf1", "#d9c6aa", 0.9]} />
      <directionalLight
        ref={sun}
        color={new Color(studio.color)}
        intensity={studio.intensity}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={2}
        shadow-camera-far={40}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-radius={4}
      />
      {panels.map((item) => (
        <WindowLight key={item.id} item={item} color={layout.windowLight.color} intensity={layout.windowLight.intensity * item.coverage * (cutaway ? 0.5 : 1)} />
      ))}
      {layout.lights.map((light) => (
        <pointLight
          key={light.id}
          position={light.at}
          color={light.color}
          intensity={cutaway ? light.intensity * 0.35 : light.intensity}
          distance={light.distance}
          decay={2}
        />
      ))}
    </group>
  );
}

function WindowLight({ item, color, intensity }: { item: ReturnType<typeof windowLights>[number]; color: string; intensity: number }) {
  const ref = useRef<RectAreaLight>(null);
  useEffect(() => {
    const light = ref.current;
    if (!light) return;
    const offset = item.depth / 2 + 0.02;
    light.position.set(item.center.x + item.inward.x * offset, item.center.y, item.center.z + item.inward.z * offset);
    light.lookAt(light.position.x + item.inward.x, light.position.y, light.position.z + item.inward.z);
  }, [item]);
  return <rectAreaLight ref={ref} width={item.width} height={item.height} color={color} intensity={intensity} />;
}

function StudioLabels({ layout }: { layout: Layout }) {
  const mode = useExperience((state) => state.mode);
  const phase = useExperience((state) => state.phase);
  const locale = useExperience((state) => state.locale);
  const roomId = useExperience((state) => state.roomId);
  const viewRoom = useExperience((state) => state.viewRoom);
  const dispatch = useExperience((state) => state.dispatch);
  if (phase !== "ready") return null;
  if (mode === "plan" || mode === "dollhouse") {
    return (
      <>
        {layout.spaces.map((space) => {
          const room = layout.rooms.find((entry) => entry.space === space.id && entry.id !== "kitchen");
          const x = (space.rect.minX + space.rect.maxX) / 2;
          const z = (space.rect.minZ + space.rect.maxZ) / 2;
          return (
            <Html key={space.id} position={[x, mode === "plan" ? 0.3 : 1.2, z]} center zIndexRange={[20, 0]}>
              <button
                type="button"
                className="plan-tag"
                data-testid={`plan-room-${space.id}`}
                disabled={!room}
                onClick={() => room && dispatch({ type: "ENTER_INTERIOR", roomId: room.id })}
              >
                {space.label[locale]}
                <small>{area(space.rect).toFixed(1)} m²</small>
              </button>
            </Html>
          );
        })}
      </>
    );
  }
  if (mode !== "interior") return null;
  const here = viewRoom ?? roomId;
  const currentSpace = layout.rooms.find((room) => room.id === here)?.space;
  const neighbours: Array<{ id: RoomId; position: [number, number, number] }> = [];
  for (const room of layout.rooms) {
    if (room.id === here) continue;
    if (room.space === currentSpace) {
      const center: [number, number, number] = [(room.rect.minX + room.rect.maxX) / 2, 0.9, (room.rect.minZ + room.rect.maxZ) / 2];
      neighbours.push({ id: room.id, position: center });
      continue;
    }
    const route = currentSpace ? spaceRoute(layout, currentSpace, room.space) : null;
    const center = route && route.length > 0 ? linkCenter(layout, route[0]!) : null;
    if (!center) continue;
    const stacked = neighbours.filter((entry) => Math.abs(entry.position[0] - center.x) < 0.01 && Math.abs(entry.position[2] - center.z) < 0.01).length;
    neighbours.push({ id: room.id, position: [center.x, 1.3 + stacked * 0.32, center.z] });
  }
  return (
    <>
      {neighbours.map((entry) => (
        <Html key={entry.id} position={entry.position} center zIndexRange={[20, 0]}>
          <button type="button" className="hotspot" data-testid={`hotspot-${entry.id}`} onClick={() => dispatch({ type: "GO_ROOM", roomId: entry.id })}>
            <i aria-hidden="true" />
            <span>{translate(locale, entry.id)}</span>
          </button>
        </Html>
      ))}
    </>
  );
}