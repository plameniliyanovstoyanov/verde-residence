import { useLayoutEffect, useMemo } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { Color, EquirectangularReflectionMapping, Fog } from "three";
import { UltraHDRLoader } from "three/examples/jsm/loaders/UltraHDRLoader.js";
import { useProject } from "../app/project";
import { useExperience } from "../experience/store";
import { stageTextures, visualState } from "./runtime";

/** Owns background, environment, fog and exposure for whichever presentation stage is active. */
export function StageEnvironment() {
  const { manifest } = useProject();
  const { day, night, studio } = manifest.lighting;
  const [dayTexture, nightTexture, studioTexture] = useLoader(UltraHDRLoader, [day.url, night.url, studio.url]);
  const scene = useThree((state) => state.scene);
  const gl = useThree((state) => state.gl);
  const stage = useExperience((state) => state.stage);
  const time = useExperience((state) => state.timeOfDay);
  const studioColor = useMemo(() => new Color(studio.background), [studio.background]);
  const fog = useMemo(() => new Fog(day.fog, 120, 430), [day.fog]);

  useLayoutEffect(() => {
    for (const texture of [dayTexture, nightTexture, studioTexture]) texture!.mapping = EquirectangularReflectionMapping;
    stageTextures.studio = studioTexture!;
    return () => {
      stageTextures.studio = null;
    };
  }, [dayTexture, nightTexture, studioTexture]);

  useLayoutEffect(() => {
    if (stage === "exterior") {
      const sky = time === "night" ? nightTexture! : dayTexture!;
      scene.background = sky;
      scene.environment = sky;
      fog.color.set(time === "night" ? night.fog : day.fog);
      scene.fog = fog;
    } else {
      scene.background = studioColor;
      scene.environment = studioTexture!;
      scene.fog = null;
    }
    return () => {
      scene.fog = null;
    };
  }, [stage, time, scene, dayTexture, nightTexture, studioTexture, studioColor, fog, day.fog, night.fog]);

  useFrame(() => {
    const state = useExperience.getState();
    if (state.stage === "exterior") {
      const mix = Math.max(state.timeOfDay === "night" ? 1 : 0, visualState.dusk);
      scene.environmentIntensity = 1 - mix * 0.45;
      scene.backgroundIntensity = 1.45 - mix * 0.45;
      gl.toneMappingExposure = 1.0 - mix * 0.2;
    } else {
      scene.environmentIntensity = state.cutaway ? 0.5 : 0.36;
      gl.toneMappingExposure = state.cutaway ? 1.0 : 1.08;
    }
  });
  return null;
}
