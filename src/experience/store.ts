import { create } from "zustand";
import { type ExperienceEvent, type ExperienceState, initialState, reduce } from "./machine";
import type { BuildingMetrics } from "../domain/spatial";
import type { RoomId } from "../assets/layoutSchema";

export type Stage = "exterior" | "studio";

interface ExperienceStore extends ExperienceState {
  metrics: BuildingMetrics | null;
  frameReady: boolean;
  contextLost: boolean;
  /** Which presentation context is rendered. Written only by the camera director at masked moments. */
  stage: Stage;
  /** True while removable ceiling and wall segments are hidden (plan and dollhouse). */
  cutaway: boolean;
  /** Room under the camera while walking freely; guided moves set it through the machine. */
  viewRoom: RoomId | null;
  studioReady: boolean;
  dispatch: (event: ExperienceEvent) => void;
  setMetrics: (metrics: BuildingMetrics) => void;
  setFrameReady: (ready: boolean) => void;
  setContextLost: (lost: boolean) => void;
  setPresentation: (stage: Stage, cutaway: boolean) => void;
  setViewRoom: (room: RoomId | null) => void;
  setStudioReady: (ready: boolean) => void;
}

function slice(store: ExperienceStore): ExperienceState {
  return {
    mode: store.mode,
    phase: store.phase,
    pendingMode: store.pendingMode,
    apartmentId: store.apartmentId,
    pendingApartmentId: store.pendingApartmentId,
    floorId: store.floorId,
    roomId: store.roomId,
    autoAdvance: store.autoAdvance,
    generation: store.generation,
    timeOfDay: store.timeOfDay,
    introEpoch: store.introEpoch,
    errorMessage: store.errorMessage,
    locale: store.locale,
    hoveredApartmentId: store.hoveredApartmentId,
    reducedMotion: store.reducedMotion,
    webglAvailable: store.webglAvailable,
  };
}

export const useExperience = create<ExperienceStore>((set) => ({
  ...initialState(),
  metrics: null,
  frameReady: false,
  contextLost: false,
  stage: "exterior",
  cutaway: true,
  viewRoom: null,
  studioReady: false,
  dispatch: (event) => set((store) => reduce(slice(store), event)),
  setMetrics: (metrics) => set({ metrics }),
  setFrameReady: (frameReady) => set({ frameReady }),
  setContextLost: (contextLost) => set({ contextLost }),
  setPresentation: (stage, cutaway) => set((store) => (store.stage === stage && store.cutaway === cutaway ? store : { stage, cutaway })),
  setViewRoom: (viewRoom) => set((store) => (store.viewRoom === viewRoom ? store : { viewRoom })),
  setStudioReady: (studioReady) => set({ studioReady }),
}));
