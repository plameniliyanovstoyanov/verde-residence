import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { Edges, Html } from "@react-three/drei";
import { clone as cloneObject } from "three/examples/jsm/utils/SkeletonUtils.js";
import type { Group } from "three";
import gsap from "gsap";
import { modelUrl } from "../assets/loadProject";
import { useAssetMap, useProject } from "../app/project";
import { useExperience } from "../experience/store";
import { parseApartment, unitVolume, type Bounds, type FloorBand } from "../domain/spatial";
import type { UnitRecord } from "../assets/schema";
import { splitBuilding } from "./splitBuilding";
import { constructionControl, visualState } from "./runtime";
import { translate } from "../ui/strings";

export function BuildingView() {
  const { manifest } = useProject();
  const assets = useAssetMap();
  const url = modelUrl(manifest, manifest.building.model);
  const gltf = assets[url];
  const storeyIds = manifest.building.storeys.map((storey) => storey.id).join("|");
  const split = useMemo(() => {
    if (!gltf) return null;
    const clone = cloneObject(gltf.scene) as Group;
    return splitBuilding(clone, storeyIds.split("|"));
  }, [gltf, storeyIds]);

  const setMetrics = useExperience((state) => state.setMetrics);
  useEffect(() => {
    if (!split) return;
    setMetrics({ bounds: split.bounds, floors: split.floors });
    visualState.lit = split.litMaterials;
    return () => {
      split.dispose();
      visualState.lit = [];
    };
  }, [split, setMetrics]);

  const mode = useExperience((state) => state.mode);
  const introEpoch = useExperience((state) => state.introEpoch);
  const reducedMotion = useExperience((state) => state.reducedMotion);
  const dispatch = useExperience((state) => state.dispatch);

  useEffect(() => {
    if (!split) return;
    const finish = () => {
      for (const phase of split.phases) phase.object.position.y = 0;
      visualState.dusk = 0;
    };
    constructionControl.finish = finish;
    if (mode !== "intro") {
      finish();
      constructionControl.stop = () => undefined;
      return () => {
        constructionControl.finish = () => undefined;
      };
    }
    for (const phase of split.phases) phase.object.position.y = 18;
    if (reducedMotion) {
      finish();
      dispatch({ type: "INTRO_FINISHED" });
      return () => {
        constructionControl.finish = () => undefined;
      };
    }
    const dusk = { value: 0 };
    const timeline = gsap.timeline({ onComplete: () => dispatch({ type: "INTRO_FINISHED" }) });
    split.phases.forEach((phase, index) => {
      timeline.to(phase.object.position, { y: 0, duration: 0.75, ease: "power2.out" }, 0.4 + index * 0.26);
    });
    timeline.to(
      dusk,
      {
        value: 1,
        duration: 0.7,
        yoyo: true,
        repeat: 1,
        onUpdate: () => {
          visualState.dusk = dusk.value;
        },
      },
      ">-0.15",
    );
    constructionControl.stop = () => {
      timeline.kill();
      visualState.dusk = 0;
    };
    return () => {
      timeline.kill();
      constructionControl.stop = () => undefined;
      constructionControl.finish = () => undefined;
    };
  }, [split, mode, introEpoch, reducedMotion, dispatch]);

  if (!split) return null;
  return (
    <group name="building" rotation={[0, manifest.building.rotationY, 0]}>
      <primitive object={split.root} />
      <UnitVolumes bounds={split.bounds} floors={split.floors} />
    </group>
  );
}

function UnitVolumes({ bounds, floors }: { bounds: Bounds; floors: FloorBand[] }) {
  const { inventory } = useProject();
  const mode = useExperience((state) => state.mode);
  const phase = useExperience((state) => state.phase);
  const stage = useExperience((state) => state.stage);
  const hovered = useExperience((state) => state.hoveredApartmentId);
  const pending = useExperience((state) => state.pendingApartmentId);
  const locale = useExperience((state) => state.locale);
  const dispatch = useExperience((state) => state.dispatch);
  const down = useRef<{ x: number; y: number } | null>(null);
  if (mode !== "building" || stage !== "exterior") return null;
  return (
    <>
      {inventory.units.map((unit) => {
        const parsed = parseApartment(unit.id);
        const floor = parsed ? floors[parsed.floorIndex] : undefined;
        if (!parsed || !floor) return null;
        return (
          <UnitVolume
            key={unit.id}
            unit={unit}
            volume={unitVolume(bounds, floor, parsed.side)}
            active={hovered === unit.id || pending === unit.id}
            enabled={phase === "ready"}
            locale={locale}
            down={down}
            onHover={(id) => dispatch({ type: "HOVER_APARTMENT", apartmentId: id })}
            onSelect={(id) => dispatch({ type: "SELECT_APARTMENT", apartmentId: id })}
          />
        );
      })}
    </>
  );
}

function UnitVolume({
  unit,
  volume,
  active,
  enabled,
  locale,
  down,
  onHover,
  onSelect,
}: {
  unit: UnitRecord;
  volume: Bounds;
  active: boolean;
  enabled: boolean;
  locale: "bg" | "en";
  down: MutableRefObject<{ x: number; y: number } | null>;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  const color = unit.status === "sold" ? "#9a958d" : unit.status === "reserved" ? "#e0b45c" : "#ff6a3d";
  const size: [number, number, number] = [volume.maxX - volume.minX, volume.maxY - volume.minY, volume.maxZ - volume.minZ];
  return (
    <mesh
      name={`unit-${unit.id}`}
      position={[(volume.minX + volume.maxX) / 2, (volume.minY + volume.maxY) / 2, (volume.minZ + volume.maxZ) / 2]}
      onPointerDown={(event) => {
        event.stopPropagation();
        down.current = { x: event.clientX, y: event.clientY };
      }}
      onPointerOver={(event) => {
        event.stopPropagation();
        onHover(unit.id);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        onHover(null);
        document.body.style.cursor = "";
      }}
      onClick={(event) => {
        event.stopPropagation();
        const start = down.current;
        if (!start || !enabled) return;
        const dx = event.clientX - start.x;
        const dy = event.clientY - start.y;
        if (dx * dx + dy * dy > 16) return;
        onSelect(unit.id);
      }}
    >
      <boxGeometry args={size} />
      <meshBasicMaterial color={color} transparent opacity={active ? 0.34 : 0} depthWrite={false} toneMapped={false} />
      {active ? <Edges color={color} threshold={20} /> : null}
      {active ? (
        <Html position={[0, size[1] / 2 + 0.6, size[2] / 2]} center zIndexRange={[30, 0]} style={{ pointerEvents: "none" }}>
          <div className="unit-tag">
            <strong>{unit.id}</strong>
            <span>
              {translate(locale, "rooms", { n: unit.rooms })} · {translate(locale, "area", { n: unit.areaSqm })}
            </span>
            <em className={unit.status}>{translate(locale, unit.status)}</em>
          </div>
        </Html>
      ) : null}
    </mesh>
  );
}
