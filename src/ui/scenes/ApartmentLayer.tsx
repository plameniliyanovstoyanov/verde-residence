import { useMemo, useState } from "react";
import { useEngine, useLocale, useViewport } from "../../app/context";
import type { ApartmentScene, Point } from "../../engine/config/schema";
import { pick } from "../strings";
import type { SceneLayerProps } from "./SceneLayer";
import { frameStyle, percent, usePresentation } from "./frame";

function useHotspotDebug(): boolean {
  return useMemo(() => {
    if (typeof window === "undefined") return false;
    if (!import.meta.env.DEV) return false;
    return new URLSearchParams(window.location.search).get("hotspotDebug") === "1";
  }, []);
}

export function ApartmentLayer({ scene, interactive, originRef }: SceneLayerProps & { scene: ApartmentScene }) {
  const engine = useEngine();
  const viewport = useViewport();
  const { t, locale } = useLocale();
  const presentation = usePresentation(scene.id, "");
  const [hovered, setHovered] = useState<string | null>(null);
  const hotspotDebug = useHotspotDebug();
  const type = engine.scenes.apartmentType(scene.apartmentType);
  const layout = engine.scenes.layoutFor(type);
  const rooms = engine.hotspots.roomShapes(scene, layout);
  const fallback = engine.loaded.project.locales.default;
  const isPlan = scene.type === "APARTMENT_PLAN";
  const fit = presentation.fit;

  const enter = (roomId: string, anchor: Point) => {
    originRef.current = [(fit.offsetX + anchor[0] * fit.width) / viewport.width, (fit.offsetY + anchor[1] * fit.height) / viewport.height];
    engine.analytics.track({ name: "room_view", roomId, unitId: engine.controller.getSnapshot().unitId });
    engine.controller.dispatch({ type: "ENTER_ROOM", roomId });
  };

  return (
    <div className="scene scene-studio" data-scene-type={scene.type}>
      <div className="scene-frame" style={frameStyle(fit)}>
        <img className="scene-image" src={presentation.src} alt="" draggable={false} />
        {isPlan ? (
          <svg
            className="room-hotspots"
            viewBox="0 0 1 1"
            preserveAspectRatio="none"
            aria-hidden={hotspotDebug ? undefined : true}
            data-debug={hotspotDebug ? "true" : "false"}
          >
            {rooms.map((room) =>
              room.polygon ? (
                <g key={room.roomId}>
                  <polygon
                    className="room-hotspot"
                    data-room={room.roomId}
                    data-hovered={hovered === room.roomId ? "true" : "false"}
                    points={room.polygon.map(([x, y]) => `${x},${y}`).join(" ")}
                    vectorEffect="non-scaling-stroke"
                    onPointerEnter={() => interactive && setHovered(room.roomId)}
                    onPointerLeave={() => setHovered(null)}
                    onClick={() => interactive && enter(room.roomId, room.anchor)}
                  />
                  {hotspotDebug ? (
                    <text
                      x={room.anchor[0]}
                      y={room.anchor[1]}
                      className="hotspot-debug-label"
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      {room.roomId}
                    </text>
                  ) : null}
                </g>
              ) : null,
            )}
          </svg>
        ) : null}
        <div className="room-labels">
          {rooms.map((room) => {
            const layoutRoom = layout.rooms.find((entry) => entry.id === room.roomId);
            if (!layoutRoom) return null;
            const [, , w, h] = layoutRoom.rect;
            return (
              <button
                key={room.roomId}
                type="button"
                className={isPlan ? "room-label plan" : "room-label marker"}
                data-room={room.roomId}
                data-hovered={hovered === room.roomId ? "true" : "false"}
                data-compact={w < 2 ? "true" : "false"}
                aria-label={pick(layoutRoom.label, locale, fallback)}
                style={percent(room.anchor)}
                tabIndex={interactive ? 0 : -1}
                onPointerEnter={() => interactive && setHovered(room.roomId)}
                onPointerLeave={() => setHovered(null)}
                onFocus={() => setHovered(room.roomId)}
                onBlur={() => setHovered(null)}
                onClick={() => interactive && enter(room.roomId, room.anchor)}
              >
                {isPlan ? null : <span className="marker-dot" aria-hidden="true" />}
                <span className="room-label-name">{pick(layoutRoom.label, locale, fallback)}</span>
                <span className="room-label-meta">
                  {isPlan ? `${w.toFixed(2)} × ${h.toFixed(2)} m · ` : ""}
                  {t("area", { n: (w * h).toFixed(1) })}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
