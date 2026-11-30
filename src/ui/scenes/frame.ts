import { useMemo, type CSSProperties } from "react";
import { useEngine, useViewport } from "../../app/context";
import { coverFit, regionFit, type CoverFit, type Insets } from "../../engine/hotspots/geometry";
import type { SceneManager } from "../../engine/scene/SceneManager";

export interface Presentation {
  assetId: string;
  src: string;
  width: number;
  height: number;
  fit: CoverFit;
}

/** Edge fade of studio images into the ivory background; must match `.scene-studio .scene-image` mask in styles.css. */
export const STUDIO_FEATHER = 0.05;

/** Space reserved for chrome around studio presentations (plan / dollhouse). */
export function studioInsets(width: number): Insets {
  if (width < 760) return { top: 64, right: 10, bottom: 236, left: 10 };
  if (width < 1100) return { top: 76, right: 24, bottom: 120, left: 24 };
  return { top: 76, right: 32, bottom: 104, left: 340 };
}

/**
 * Pixel rectangle of a scene image in a viewport of the given size. Images, SVG overlays and the
 * transition canvas all use this, so normalised coordinates line up at every screen size.
 */
export function layoutScene(scenes: SceneManager, sceneId: string, variantId: string, viewW: number, viewH: number, scale = 1): CoverFit {
  const info = scenes.presentation(sceneId, variantId);
  if (info.fit === "contain") {
    const insets = studioInsets(viewW / scale);
    const scaled = { top: insets.top * scale, right: insets.right * scale, bottom: insets.bottom * scale, left: insets.left * scale };
    return regionFit(info.width, info.height, viewW, viewH, info.region, scaled);
  }
  return coverFit(info.width, info.height, viewW, viewH, info.focus, "cover");
}

export function usePresentation(sceneId: string, variantId: string): Presentation {
  const { scenes, assets } = useEngine();
  const viewport = useViewport();
  return useMemo(() => {
    const info = scenes.presentation(sceneId, variantId);
    const fit = layoutScene(scenes, sceneId, variantId, viewport.width, viewport.height);
    return { assetId: info.assetId, src: assets.url(info.assetId), width: info.width, height: info.height, fit };
  }, [scenes, assets, sceneId, variantId, viewport.width, viewport.height]);
}

export function frameStyle(fit: CoverFit): CSSProperties {
  return { left: fit.offsetX, top: fit.offsetY, width: fit.width, height: fit.height };
}

export function percent(point: [number, number]): CSSProperties {
  return { left: `${(point[0] * 100).toFixed(3)}%`, top: `${(point[1] * 100).toFixed(3)}%` };
}
