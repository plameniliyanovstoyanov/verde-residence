import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from "react";
import { useEngine, useLocale, useSelection, useSnapshot, useViewport } from "../../app/context";
import type { ExteriorScene, Point, Unit } from "../../engine/config/schema";
import { polygonBounds, shapeAnchor } from "../../engine/hotspots/geometry";
import { formatPrice } from "../strings";
import type { SceneLayerProps } from "./SceneLayer";
import { percent, usePresentation } from "./frame";

interface View {
  scale: number;
  left: number;
  top: number;
}

function clampView(view: View, width: number, height: number, vw: number, vh: number): View {
  const w = width * view.scale;
  const h = height * view.scale;
  const left = w >= vw ? Math.min(0, Math.max(vw - w, view.left)) : (vw - w) / 2;
  const top = h >= vh ? Math.min(0, Math.max(vh - h, view.top)) : (vh - h) / 2;
  return { scale: view.scale, left, top };
}

export function UnitTooltip({ unit, style, onOpen, touch }: { unit: Unit; style: CSSProperties; onOpen: () => void; touch: boolean }) {
  const { t, locale } = useLocale();
  const { loaded } = useEngine();
  return (
    <div className="unit-tooltip" style={style} role="tooltip" data-status={unit.status} onPointerDown={(event) => event.stopPropagation()}>
      <div className="unit-tooltip-head">
        <span className="unit-tooltip-id">{unit.id}</span>
        <span className="status-chip" data-status={unit.status}>
          {t(unit.status)}
        </span>
      </div>
      <div className="unit-tooltip-facts">
        <span>{t("floorN", { n: unit.floor })}</span>
        <span>{t("roomsN", { n: unit.rooms })}</span>
        <span>{t("area", { n: unit.areaSqm })}</span>
      </div>
      <div className="unit-tooltip-price">{formatPrice(unit.price, loaded.inventory.currency, locale)}</div>
      {touch ? (
        <button type="button" className="button small" onClick={onOpen}>
          {t("open")}
        </button>
      ) : null}
    </div>
  );
}

export function ExteriorLayer({ scene, interactive, originRef }: SceneLayerProps & { scene: ExteriorScene }) {
  const engine = useEngine();
  const snapshot = useSnapshot();
  const selection = useSelection();
  const viewport = useViewport();
  const { t } = useLocale();
  const variantId = snapshot.variantId;
  const presentation = usePresentation(scene.id, variantId);
  const base = presentation.fit;
  const initial = useMemo<View>(() => ({ scale: 1, left: base.offsetX, top: base.offsetY }), [base]);
  const [view, setView] = useState<View>(initial);
  const [animate, setAnimate] = useState(true);
  const [shownVariants, setShownVariants] = useState<string[]>([variantId]);
  const [touchPreview, setTouchPreview] = useState(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ startX: number; startY: number; view: View; distance: number; moved: boolean } | null>(null);
  const lastPointerType = useRef<string>("mouse");
  const hoverTracked = useRef(new Set<string>());
  const { min, max } = scene.zoom;

  useEffect(() => setView(initial), [initial]);
  useEffect(() => {
    setShownVariants((previous) => (previous.includes(variantId) ? previous : [...previous, variantId]));
  }, [variantId]);

  const clamp = useCallback((next: View) => clampView(next, base.width, base.height, viewport.width, viewport.height), [base, viewport]);

  const zoomAt = useCallback(
    (factor: number, px: number, py: number, smooth = true) => {
      setAnimate(smooth);
      setView((current) => {
        const scale = Math.min(max, Math.max(min, current.scale * factor));
        const ratio = scale / current.scale;
        return clamp({ scale, left: px - (px - current.left) * ratio, top: py - (py - current.top) * ratio });
      });
    },
    [clamp, max, min],
  );

  const shapes = engine.hotspots.unitShapes(scene, variantId);
  const hovered = interactive ? selection.hoveredUnitId : null;
  const hoveredUnit = engine.selection.unit(hovered);
  const hoveredShape = shapes.find((shape) => shape.unitId === hovered);

  const toViewport = useCallback(
    (point: Point): Point => [view.left + point[0] * base.width * view.scale, view.top + point[1] * base.height * view.scale],
    [view, base],
  );

  const select = useCallback(
    (unitId: string) => {
      const shape = shapes.find((entry) => entry.unitId === unitId);
      if (shape) {
        const [x, y] = toViewport(shapeAnchor(shape.polygons));
        originRef.current = [x / viewport.width, y / viewport.height];
      }
      engine.selection.hover(null);
      setTouchPreview(false);
      engine.analytics.track({ name: "unit_select", unitId });
      engine.controller.dispatch({ type: "SELECT_UNIT", unitId });
    },
    [shapes, toViewport, originRef, viewport, engine],
  );

  const hover = useCallback(
    (unitId: string | null) => {
      engine.selection.hover(unitId);
      if (unitId && !hoverTracked.current.has(unitId)) {
        hoverTracked.current.add(unitId);
        engine.analytics.track({ name: "unit_hover", unitId });
      }
    },
    [engine],
  );

  const onUnitClick = (unitId: string) => {
    if (gesture.current?.moved) return;
    if (lastPointerType.current === "touch" && (hovered !== unitId || !touchPreview)) {
      hover(unitId);
      setTouchPreview(true);
      return;
    }
    select(unitId);
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    lastPointerType.current = event.pointerType;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointers.current.values()];
    const distance = points.length === 2 ? Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y) : 0;
    gesture.current = { startX: event.clientX, startY: event.clientY, view, distance, moved: false };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = gesture.current;
    const points = [...pointers.current.values()];
    if (points.length === 2 && g.distance > 0) {
      const distance = Math.hypot(points[0]!.x - points[1]!.x, points[0]!.y - points[1]!.y);
      const cx = (points[0]!.x + points[1]!.x) / 2;
      const cy = (points[0]!.y + points[1]!.y) / 2;
      const scale = Math.min(max, Math.max(min, g.view.scale * (distance / g.distance)));
      const ratio = scale / g.view.scale;
      g.moved = true;
      setAnimate(false);
      setView(clamp({ scale, left: cx - (cx - g.view.left) * ratio, top: cy - (cy - g.view.top) * ratio }));
      return;
    }
    const dx = event.clientX - g.startX;
    const dy = event.clientY - g.startY;
    if (!g.moved && Math.hypot(dx, dy) < 6) return;
    const pannable = base.width * view.scale > viewport.width + 1 || base.height * view.scale > viewport.height + 1;
    if (!pannable) return;
    if (!g.moved) event.currentTarget.setPointerCapture(event.pointerId);
    g.moved = true;
    setAnimate(false);
    setView(clamp({ ...g.view, left: g.view.left + dx, top: g.view.top + dy }));
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size === 0) window.setTimeout(() => (gesture.current = null), 0);
  };

  const tooltipStyle = useMemo<CSSProperties | null>(() => {
    if (!hoveredShape) return null;
    const bounds = polygonBounds(hoveredShape.polygons);
    const [x, yTop] = toViewport([(bounds.minX + bounds.maxX) / 2, bounds.minY]);
    const [, yBottom] = toViewport([0, bounds.maxY]);
    const above = yTop > 190;
    const clampedX = Math.min(viewport.width - 130, Math.max(130, x));
    return above
      ? { left: clampedX, top: yTop - 12, transform: "translate(-50%, -100%)" }
      : { left: clampedX, top: Math.min(viewport.height - 20, yBottom + 12), transform: "translate(-50%, 0)" };
  }, [hoveredShape, toViewport, viewport]);

  const frame: CSSProperties = {
    width: base.width,
    height: base.height,
    transform: `translate3d(${view.left}px, ${view.top}px, 0) scale(${view.scale})`,
    transition: animate ? "transform 420ms cubic-bezier(0.22, 0.7, 0.18, 1)" : "none",
    ["--zoom" as string]: view.scale,
  };

  return (
    <div
      className="scene scene-exterior"
      data-scene-type="EXTERIOR"
      data-variant={variantId}
      data-zoom={view.scale.toFixed(2)}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerLeave={(event) => {
        if (event.pointerType === "mouse") hover(null);
      }}
      onWheel={(event) => zoomAt(Math.exp(-event.deltaY * 0.0012), event.clientX, event.clientY, false)}
      onDoubleClick={(event) => zoomAt(view.scale > 1.4 ? min / view.scale : 1.6, event.clientX, event.clientY)}
    >
      <div className="scene-frame zoomable" style={frame}>
        {scene.variants
          .filter((variant) => shownVariants.includes(variant.id))
          .map((variant) => (
            <img
              key={variant.id}
              className="scene-image variant-image"
              src={engine.assets.url(variant.asset)}
              alt=""
              draggable={false}
              data-visible={variant.id === variantId ? "true" : "false"}
            />
          ))}
        <svg className="hotspots" viewBox="0 0 1 1" preserveAspectRatio="none" aria-label={t("apartments")}>
          {shapes.map((shape) => {
            const unit = engine.selection.unit(shape.unitId);
            if (!unit) return null;
            return (
              <g
                key={shape.unitId}
                className="unit-hotspot"
                data-unit={shape.unitId}
                data-status={unit.status}
                data-hovered={hovered === shape.unitId ? "true" : "false"}
                data-dimmed={engine.selection.isDimmed(shape.unitId) ? "true" : "false"}
                role="button"
                tabIndex={interactive ? 0 : -1}
                aria-label={`${unit.id}, ${t("floorN", { n: unit.floor })}, ${t("roomsN", { n: unit.rooms })}, ${t("area", { n: unit.areaSqm })}, ${t(unit.status)}`}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") hover(shape.unitId);
                }}
                onFocus={() => hover(shape.unitId)}
                onBlur={(event) => {
                  if (event.relatedTarget instanceof Element && event.relatedTarget.closest(".unit-tooltip")) return;
                  hover(null);
                }}
                onClick={() => onUnitClick(shape.unitId)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    select(shape.unitId);
                  }
                }}
              >
                {shape.polygons.map((polygon, index) => (
                  <polygon key={index} points={polygon.map(([x, y]) => `${x},${y}`).join(" ")} vectorEffect="non-scaling-stroke" />
                ))}
              </g>
            );
          })}
        </svg>
        <div className="unit-markers" aria-hidden="true">
          {shapes.map((shape) => {
            const unit = engine.selection.unit(shape.unitId);
            if (!unit) return null;
            return (
              <span
                key={shape.unitId}
                className="unit-marker"
                data-status={unit.status}
                data-hovered={hovered === shape.unitId ? "true" : "false"}
                data-dimmed={engine.selection.isDimmed(shape.unitId) ? "true" : "false"}
                style={percent(shapeAnchor(shape.polygons))}
              />
            );
          })}
        </div>
      </div>
      {hoveredUnit && tooltipStyle ? (
        <UnitTooltip unit={hoveredUnit} style={tooltipStyle} touch={touchPreview} onOpen={() => select(hoveredUnit.id)} />
      ) : null}
      {interactive ? (
        <div className="zoom-controls" onPointerDown={(event) => event.stopPropagation()}>
          <button type="button" className="icon-button" aria-label={t("zoomIn")} onClick={() => zoomAt(1.35, viewport.width / 2, viewport.height / 2)}>
            +
          </button>
          <button type="button" className="icon-button" aria-label={t("zoomOut")} onClick={() => zoomAt(1 / 1.35, viewport.width / 2, viewport.height / 2)}>
            −
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={t("resetZoom")}
            disabled={view.scale === 1}
            onClick={() => {
              setAnimate(true);
              setView(initial);
            }}
          >
            ⤢
          </button>
        </div>
      ) : null}
    </div>
  );
}
