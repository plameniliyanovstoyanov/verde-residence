import { useEngine, useLocale, useReducedMotion, useViewport } from "../../app/context";
import type { InteriorScene, Point } from "../../engine/config/schema";
import { pick } from "../strings";
import type { SceneLayerProps } from "./SceneLayer";
import { frameStyle, percent, usePresentation } from "./frame";

export function RoomLayer({ scene, interactive, originRef }: SceneLayerProps & { scene: InteriorScene }) {
  const engine = useEngine();
  const viewport = useViewport();
  const reducedMotion = useReducedMotion();
  const { locale } = useLocale();
  const presentation = usePresentation(scene.id, "");
  const type = engine.scenes.apartmentType(scene.apartmentType);
  const layout = engine.scenes.layoutFor(type);
  const fallback = engine.loaded.project.locales.default;
  const fit = presentation.fit;

  const go = (roomId: string, anchor: Point) => {
    originRef.current = [(fit.offsetX + anchor[0] * fit.width) / viewport.width, (fit.offsetY + anchor[1] * fit.height) / viewport.height];
    engine.analytics.track({ name: "room_view", roomId, unitId: engine.controller.getSnapshot().unitId });
    engine.controller.dispatch({ type: "ENTER_ROOM", roomId });
  };

  return (
    <div className="scene scene-room" data-scene-type="INTERIOR_ROOM" data-room={scene.roomId}>
      <div className="scene-frame" style={frameStyle(fit)} data-drift={reducedMotion ? "false" : "true"}>
        <img className="scene-image" src={presentation.src} alt="" draggable={false} />
        {scene.links.map((link) => {
          const room = layout.rooms.find((entry) => entry.id === link.to);
          if (!room) return null;
          return (
            <button
              key={link.to}
              type="button"
              className="room-link"
              data-room={link.to}
              style={percent(link.anchor)}
              tabIndex={interactive ? 0 : -1}
              onClick={() => interactive && go(link.to, link.anchor)}
            >
              <span className="room-link-ring" aria-hidden="true" />
              <span className="room-link-label">{pick(room.label, locale, fallback)}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
