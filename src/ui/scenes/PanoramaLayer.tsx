import { useEffect, useMemo, useRef, useState } from "react";
import { useEngine, useLocale, useReducedMotion, useViewport } from "../../app/context";
import type { PanoramaHotspot, PanoramaScene } from "../../engine/config/schema";
import type { PanoramaViewer } from "../../engine/media/PanoramaViewer";
import { pick } from "../strings";
import type { SceneLayerProps } from "./SceneLayer";

function usePanoramaDebug(): boolean {
  return useMemo(() => {
    if (typeof window === "undefined") return false;
    if (!import.meta.env.DEV) return false;
    return new URLSearchParams(window.location.search).get("panoDebug") === "1";
  }, []);
}

export function PanoramaLayer({ scene, interactive }: SceneLayerProps & { scene: PanoramaScene }) {
  const engine = useEngine();
  const { t, locale } = useLocale();
  const viewport = useViewport();
  const reducedMotion = useReducedMotion();
  const fallback = engine.loaded.project.locales.default;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewerRef = useRef<PanoramaViewer | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [hotspotScreen, setHotspotScreen] = useState<Array<PanoramaHotspot & { x: number; y: number }>>([]);
  const [viewLabel, setViewLabel] = useState({ yaw: scene.initialYawDeg, pitch: scene.initialPitchDeg ?? 0 });
  const debug = usePanoramaDebug();
  const type = engine.scenes.apartmentType(scene.apartmentType);
  const layout = engine.scenes.layoutFor(type);
  const asset = engine.loaded.project.assets[scene.asset];
  const placeholder = asset?.kind === "panorama" && (asset.provenance.kind === "placeholder" || asset.provenance.kind === "test-pattern");

  const syncHotspots = () => {
    const viewer = viewerRef.current;
    if (!viewer) return;
    const next: Array<PanoramaHotspot & { x: number; y: number }> = [];
    for (const hotspot of scene.hotspots) {
      const point = viewer.projectToCanvas(hotspot.yawDeg, hotspot.pitchDeg);
      if (!point) continue;
      next.push({ ...hotspot, x: point.x, y: point.y });
    }
    setHotspotScreen(next);
    const view = viewer.getView();
    setViewLabel({ yaw: view.yawDeg, pitch: view.pitchDeg });
  };

  useEffect(() => {
    let disposed = false;
    let unsub: (() => void) | undefined;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setLoading(true);
    setFailure(null);
    void (async () => {
      try {
        const [{ PanoramaViewer: Viewer }, image] = await Promise.all([
          import("../../engine/media/PanoramaViewer"),
          engine.assets.load(scene.asset, undefined, "hero"),
        ]);
        if (disposed) return;
        viewerRef.current?.dispose();
        const viewer = new Viewer(
          canvas,
          image,
          { yawDeg: scene.initialYawDeg, pitchDeg: scene.initialPitchDeg ?? 0 },
          () => setFailure(t("panoramaUnsupported")),
          { reducedMotion },
        );
        viewer.resize(viewport.width, viewport.height, viewport.dpr);
        viewerRef.current = viewer;
        unsub = viewer.subscribe(() => syncHotspots());
        canvas.focus();
        setLoading(false);
        for (const hotspot of scene.hotspots) {
          const next = engine.loaded.project.scenes.find(
            (entry) => entry.type === "PANORAMA" && entry.apartmentType === scene.apartmentType && entry.roomId === hotspot.to,
          );
          if (next?.type === "PANORAMA") void engine.assets.load(next.asset, undefined, "next").catch(() => undefined);
        }
      } catch (error) {
        if (disposed) return;
        const isMedia = error instanceof Error && error.message.startsWith("Could not load media");
        setFailure(isMedia ? t("mediaErrorBody", { asset: scene.asset }) : t("panoramaUnsupported"));
        setLoading(false);
      }
    })();
    return () => {
      disposed = true;
      unsub?.();
      viewerRef.current?.dispose();
      viewerRef.current = null;
    };
  }, [engine, scene, t, reducedMotion]);

  useEffect(() => {
    viewerRef.current?.resize(viewport.width, viewport.height, viewport.dpr);
    syncHotspots();
  }, [viewport.width, viewport.height, viewport.dpr, scene.hotspots]);

  const enter = (roomId: string) => {
    if (!interactive) return;
    engine.analytics.track({ name: "room_view", roomId, unitId: engine.controller.getSnapshot().unitId });
    engine.controller.dispatch({ type: "ENTER_ROOM", roomId });
  };

  return (
    <div className="scene scene-panorama" data-scene-type="PANORAMA" data-room={scene.roomId} data-debug={debug ? "true" : "false"}>
      <canvas ref={canvasRef} className="panorama-canvas" tabIndex={0} aria-label={t("panoramaTitle")} />
      {loading && !failure ? <div className="panorama-loading">{t("loadingScene")}</div> : null}
      {placeholder && !loading && !failure ? (
        <div className="panorama-placeholder-banner" role="status">
          {t("panoramaPlaceholder")}
        </div>
      ) : null}
      <div className="panorama-hotspots" aria-hidden={!interactive}>
        {hotspotScreen.map((hotspot) => {
          const room = layout.rooms.find((entry) => entry.id === hotspot.to);
          const label = hotspot.label
            ? pick(hotspot.label, locale, fallback)
            : room
              ? pick(room.label, locale, fallback)
              : hotspot.to;
          return (
            <button
              key={hotspot.id}
              type="button"
              className="panorama-hotspot"
              data-kind={hotspot.kind}
              style={{ left: hotspot.x, top: hotspot.y }}
              tabIndex={interactive ? 0 : -1}
              onClick={() => enter(hotspot.to)}
              aria-label={label}
            >
              <span className="panorama-hotspot-ring" aria-hidden="true" />
              <span className="panorama-hotspot-label">{label}</span>
            </button>
          );
        })}
      </div>
      {debug ? (
        <div className="panorama-debug" aria-hidden="true">
          <div>
            yaw {viewLabel.yaw.toFixed(1)}° · pitch {viewLabel.pitch.toFixed(1)}°
          </div>
          <div>
            {scene.roomId} · {scene.hotspots.length} hotspots · {hotspotScreen.length} visible
          </div>
        </div>
      ) : null}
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
