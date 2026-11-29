import type { MeshStandardMaterial, Texture } from "three";

/** Loaded studio environment, shared so the studio can precompile its shaders against the exact environment it will use. */
export const stageTextures: { studio: Texture | null } = { studio: null };

export const visualState = {
  dusk: 0,
  lit: [] as MeshStandardMaterial[],
};

export const domCanvas: { current: HTMLCanvasElement | null } = { current: null };

export const constructionControl: { stop: () => void; finish: () => void } = {
  stop: () => undefined,
  finish: () => undefined,
};

/** Warm-white mask over the canvas used only at stage swaps; it matches the studio background. */
export const veil = {
  value: 0,
  set(opacity: number): void {
    veil.value = Math.max(0, Math.min(1, opacity));
    const element = document.getElementById("stage-veil");
    if (element) element.style.opacity = veil.value.toFixed(3);
  },
};

/** Keyboard, drag and touch intent for interior walking. The camera director consumes it. */
export const walkInput = {
  x: 0,
  z: 0,
  lookX: 0,
  lookY: 0,
};

/** Camera ground position and heading, published every frame for DOM widgets such as the minimap. */
export const viewer = { x: 0, z: 0, yaw: 0 };

export const FOV = { exterior: 38, studio: 30, interior: 56 } as const;
