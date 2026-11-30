import type { AnalyticsAdapter, LeadCaptureAdapter } from "../platform/interfaces";
import type { LoadedProject } from "./config/ProjectConfigurationManager";
import { ExperienceController } from "./core/ExperienceController";
import { HotspotManager } from "./hotspots/HotspotManager";
import { AssetManager } from "./media/AssetManager";
import { SceneManager } from "./scene/SceneManager";
import { PropertySelectionManager } from "./selection/PropertySelectionManager";

export interface ExperienceEngine {
  loaded: LoadedProject;
  controller: ExperienceController;
  scenes: SceneManager;
  assets: AssetManager;
  hotspots: HotspotManager;
  selection: PropertySelectionManager;
  analytics: AnalyticsAdapter;
  leads: LeadCaptureAdapter;
  dispose(): void;
}

export async function createEngine(loaded: LoadedProject, adapters: { analytics: AnalyticsAdapter; leads: LeadCaptureAdapter }): Promise<ExperienceEngine> {
  const assets = new AssetManager({ baseUrl: loaded.mediaBaseUrl, assets: loaded.project.assets });
  await assets.init();
  const controller = new ExperienceController({ project: loaded.project, units: loaded.units });
  const engine: ExperienceEngine = {
    loaded,
    controller,
    scenes: new SceneManager(loaded.project, loaded.layouts, loaded.units),
    assets,
    hotspots: new HotspotManager(),
    selection: new PropertySelectionManager(
      loaded.units,
      new Map(loaded.project.apartmentTypes.map((type) => [type.id, type])),
      loaded.project.id,
    ),
    analytics: adapters.analytics,
    leads: adapters.leads,
    dispose() {
      controller.dispose();
      assets.dispose();
    },
  };
  return engine;
}
