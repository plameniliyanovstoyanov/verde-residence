import { useEffect, useRef, useState } from "react";
import { useEngine, useLocale, useViewport } from "../../app/context";
import type { PanoramaScene } from "../../engine/config/schema";
import type { SceneLayerProps } from "./SceneLayer";

export function PanoramaLayer({ scene }: SceneLayerProps & { scene: PanoramaScene }) {
  const engine = useEngine();
  const { t } = useLocale();
  const viewport = useViewport();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewerRef = useRef<{ resize: (w: number, h: number, dpr: number) => void; dispose: () => void } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    let disposed = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    void (async () => {
      try {
        const [{ PanoramaViewer }, image] = await Promise.all([import("../../engine/media/PanoramaViewer"), engine.assets.load(scene.asset)]);
        if (disposed) return;
        const viewer = new PanoramaViewer(canvas, image, { yawDeg: scene.initialYawDeg }, () => setFailure(t("panoramaUnsupported")));
        viewer.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
        viewerRef.current = viewer;
        canvas.focus();
      } catch (error) {
        if (disposed) return;
        const isMedia = error instanceof Error && error.message.startsWith("Could not load media");
        setFailure(isMedia ? t("mediaErrorBody", { asset: scene.asset }) : t("panoramaUnsupported"));
      }
    })();
    return () => {
      disposed = true;
      viewerRef.current?.dispose();
      viewerRef.current = null;
    };
  }, [engine, scene, t]);

  useEffect(() => {
    viewerRef.current?.resize(viewport.width, viewport.height, viewport.dpr);
  }, [viewport]);

  return (
    <div className="scene scene-panorama" data-scene-type="PANORAMA">
      <canvas ref={canvasRef} className="panorama-canvas" tabIndex={0} aria-label={t("panoramaTitle")} />
      {failure ? (
        <div className="media-error" role="alert">
          <p>{failure}</p>
          <button type="button" className="button" onClick={() => engine.controller.dispatch({ type: "BACK" })}>
            {t("back")}
          </button>
        </div>
      ) : null}
    </div>
  );
}
