import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Color, DirectionalLight, HemisphereLight, Vector3 } from "three";
import { useProject } from "../app/project";
import { useExperience } from "../experience/store";
import { visualState } from "./runtime";

/** Exterior sun, sky fill and facade window glow. Studio lighting lives with the studio stage. */
export function Lighting() {
  const { manifest } = useProject();
  const { day, night } = manifest.lighting;
  const light = useRef<DirectionalLight>(null);
  const fill = useRef<HemisphereLight>(null);
  const mobile = typeof window !== "undefined" && window.matchMedia("(max-width: 820px)").matches;
  const colors = useMemo(() => ({ day: new Color(day.color), night: new Color(night.color), mixed: new Color() }), [day.color, night.color]);
  const direction = useRef(new Vector3());
  const target = useMemo(() => new Vector3(0, 8, 0), []);

  useFrame(() => {
    const state = useExperience.getState();
    if (state.stage !== "exterior") return;
    const mix = Math.max(state.timeOfDay === "night" ? 1 : 0, visualState.dusk);
    const sun = mix > 0.5 ? night : day;
    direction.current.set(sun.direction[0], sun.direction[1], sun.direction[2]).normalize();
    if (light.current) {
      light.current.position.copy(target).addScaledVector(direction.current, 60);
      light.current.target.position.copy(target);
      light.current.target.updateMatrixWorld();
      light.current.intensity = day.intensity * (1 - mix) + night.intensity * mix;
      light.current.color.copy(colors.mixed.copy(colors.day).lerp(colors.night, mix));
    }
    if (fill.current) fill.current.intensity = 0.3 - mix * 0.12;
    const glow = day.windowGlow + (night.windowGlow - day.windowGlow) * mix;
    for (const material of visualState.lit) material.emissiveIntensity = glow;
  });

  return (
    <>
      <hemisphereLight ref={fill} args={["#f6efe2", "#6d6a5c", 0.3]} />
      <directionalLight
        ref={light}
        castShadow
        shadow-mapSize-width={mobile ? 1024 : 2048}
        shadow-mapSize-height={mobile ? 1024 : 2048}
        shadow-camera-near={1}
        shadow-camera-far={160}
        shadow-camera-left={-48}
        shadow-camera-right={48}
        shadow-camera-top={48}
        shadow-camera-bottom={-48}
        shadow-bias={-0.00035}
        shadow-normalBias={0.04}
      />
    </>
  );
}
