import { createContext, useContext } from "react";
import type { GLTF } from "three-stdlib";
import type { LoadedProject } from "../assets/loadProject";

export const ProjectContext = createContext<LoadedProject | null>(null);
export const AssetContext = createContext<Record<string, GLTF>>({});

export function useProject(): LoadedProject {
  const project = useContext(ProjectContext);
  if (!project) throw new Error("Project is not loaded");
  return project;
}

export function useAssetMap(): Record<string, GLTF> {
  return useContext(AssetContext);
}
