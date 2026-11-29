import type { ExperienceEvent, ExperienceState } from "./experience/machine";

declare global {
  interface Window {
    __VERDE__?: {
      getState: () => ExperienceState & { stage: string; cutaway: boolean };
      dispatch: (event: ExperienceEvent) => void;
    };
    __VERDE_DEBUG__?: { scene: import("three").Scene; camera: import("three").Camera; gl: import("three").WebGLRenderer };
    __VERDE_STATS__?: { calls: number; triangles: number; fps: number | null; worstFrameMs?: number };
  }
}

export {};
