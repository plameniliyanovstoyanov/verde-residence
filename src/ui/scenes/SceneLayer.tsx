import type { MutableRefObject } from "react";
import { useEngine, useLocale } from "../../app/context";
import type { Point } from "../../engine/config/schema";
import { ApartmentLayer } from "./ApartmentLayer";
import { ExteriorLayer } from "./ExteriorLayer";
import { PanoramaLayer } from "./PanoramaLayer";
import { RoomLayer } from "./RoomLayer";

export interface SceneLayerProps {
  sceneId: string;
  unitId: string | null;
  roomId: string | null;
  error: string | null;
  /** Only the settled top layer receives input. */
  interactive: boolean;
  /** Layers write the viewport-normalised point a transition should move towards. */
  originRef: MutableRefObject<Point | null>;
}

function MediaError({ assetId }: { assetId: string }) {
  const { t } = useLocale();
  const { controller } = useEngine();
  return (
    <div className="media-error" role="alert">
      <p className="eyebrow">{t("mediaErrorTitle")}</p>
      <p>{t("mediaErrorBody", { asset: assetId })}</p>
      <div className="media-error-actions">
        <button type="button" className="button ghost" onClick={() => controller.dispatch({ type: "BACK" })}>
          {t("back")}
        </button>
        <button type="button" className="button" onClick={() => window.location.reload()}>
          {t("retry")}
        </button>
      </div>
    </div>
  );
}

export function SceneLayer(props: SceneLayerProps) {
  const { scenes } = useEngine();
  const scene = scenes.scene(props.sceneId);
  if (props.error) {
    return (
      <div className="scene scene-studio" data-scene-type={scene.type}>
        <MediaError assetId={props.error} />
      </div>
    );
  }
  switch (scene.type) {
    case "EXTERIOR":
      return <ExteriorLayer scene={scene} {...props} />;
    case "APARTMENT_PLAN":
    case "APARTMENT_DOLLHOUSE":
      return <ApartmentLayer scene={scene} {...props} />;
    case "INTERIOR_ROOM":
      return <RoomLayer scene={scene} {...props} />;
    case "PANORAMA":
      return <PanoramaLayer scene={scene} {...props} />;
  }
}
