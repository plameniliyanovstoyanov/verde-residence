import { useEffect, useMemo, useRef, useState } from "react";
import { useProgress } from "@react-three/drei";
import { useExperience } from "../experience/store";
import { useProject } from "../app/project";
import { constructionControl, viewer, walkInput } from "../scene/runtime";
import { roomIds, type Layout, type RoomId } from "../assets/layoutSchema";
import { wallPieces } from "../domain/apartment";
import { translate, type StringKey } from "./strings";

const PLAN_HOLD_MS = 650;

function useAutoAdvance() {
  const mode = useExperience((state) => state.mode);
  const phase = useExperience((state) => state.phase);
  const autoAdvance = useExperience((state) => state.autoAdvance);
  const generation = useExperience((state) => state.generation);
  useEffect(() => {
    if (mode !== "plan" || phase !== "ready" || !autoAdvance) return;
    const timer = window.setTimeout(() => {
      const state = useExperience.getState();
      if (state.generation === generation && state.mode === "plan" && state.autoAdvance) state.dispatch({ type: "SHOW_DOLLHOUSE" });
    }, PLAN_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [mode, phase, autoAdvance, generation]);
}

export function Overlay() {
  const project = useProject();
  const mode = useExperience((state) => state.mode);
  const phase = useExperience((state) => state.phase);
  const apartmentId = useExperience((state) => state.apartmentId);
  const roomId = useExperience((state) => state.roomId);
  const viewRoom = useExperience((state) => state.viewRoom);
  const locale = useExperience((state) => state.locale);
  const time = useExperience((state) => state.timeOfDay);
  const errorMessage = useExperience((state) => state.errorMessage);
  const dispatch = useExperience((state) => state.dispatch);
  const { active, progress } = useProgress();
  const [fullscreen, setFullscreen] = useState(false);
  const t = (key: StringKey, vars?: Record<string, string | number>) => translate(locale, key, vars);
  useAutoAdvance();

  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dispatch({ type: "BACK" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch]);

  const unit = project.inventory.units.find((item) => item.id === apartmentId);
  const layout = unit ? project.layouts[unit.layout] : undefined;
  const floorIndex = unit ? Number(unit.floorId.slice(2)) : null;
  const currentRoom: RoomId | null = mode === "interior" ? (viewRoom ?? roomId) : null;
  const title = { intro: "introTitle", building: "buildingTitle", plan: "planTitle", dollhouse: "dollhouseTitle", interior: "interiorTitle" }[mode] as StringKey;
  const hint = { intro: "orbitHint", building: "orbitHint", plan: "planHint", dollhouse: "dollhouseHint", interior: "interiorHint" }[mode] as StringKey;
  const studio = mode === "plan" || mode === "dollhouse" || mode === "interior";

  if (errorMessage) {
    return (
      <div className="status-screen" role="alert">
        <div>
          <p className="eyebrow">VERDE</p>
          <h1>{errorMessage === "webgl-context-lost" ? t("contextLost") : t("assetError")}</h1>
          <p>{errorMessage === "webgl-context-lost" ? t("contextLost") : errorMessage}</p>
          {errorMessage !== "webgl-context-lost" ? (
            <button className="solid" type="button" onClick={() => dispatch({ type: "DISMISS_ERROR" })}>
              {t("dismiss")}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <>
      <div id="stage-veil" className="veil" aria-hidden="true" />
      <div className={`overlay ${studio ? "is-studio" : "is-exterior"}`}>
        <div className="loadbar" aria-hidden="true">{active ? <span style={{ width: `${progress}%` }} /> : null}</div>
        <header className="topbar">
          <div className="brand">
            {t("brand")}
            <small>{t("tagline")}</small>
          </div>
          <nav className="crumbs glass" aria-label="breadcrumb">
            <button className="texty" type="button" disabled={mode === "intro" || mode === "building"} aria-current={mode === "building" ? "page" : undefined} onClick={() => dispatch({ type: "BACK" })}>
              {t("breadcrumbHome")}
            </button>
            {unit ? (
              <>
                <span aria-hidden="true">›</span>
                <span>
                  {unit.id} · {t("floorShort", { n: floorIndex ?? "" })}
                </span>
              </>
            ) : null}
            {currentRoom ? (
              <>
                <span aria-hidden="true">›</span>
                <span data-testid="current-room">{t(currentRoom)}</span>
              </>
            ) : null}
          </nav>
          <div className="toolbar">
            {!studio ? (
              <div className="segmented glass" role="group">
                <button type="button" aria-pressed={time === "day"} onClick={() => dispatch({ type: "SET_TIME", time: "day" })}>
                  {t("day")}
                </button>
                <button type="button" aria-pressed={time === "night"} onClick={() => dispatch({ type: "SET_TIME", time: "night" })}>
                  {t("night")}
                </button>
              </div>
            ) : null}
            <button className="ghost" type="button" data-testid="replay" onClick={() => dispatch({ type: "REPLAY" })}>
              {t("replay")}
            </button>
            <button
              className="ghost"
              type="button"
              onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else void document.documentElement.requestFullscreen();
              }}
            >
              {fullscreen ? t("exitFullscreen") : t("fullscreen")}
            </button>
            <button className="ghost" type="button" onClick={() => dispatch({ type: "SET_LOCALE", locale: locale === "bg" ? "en" : "bg" })}>
              {t("language")}
            </button>
          </div>
        </header>

        {mode === "intro" ? (
          <section className="intro-copy glass">
            <p className="eyebrow">{t("eyebrow")}</p>
            <h1>{t("introTitle")}</h1>
            <p>{t("introBody")}</p>
            <button
              className="solid"
              type="button"
              data-testid="skip-intro"
              onClick={() => {
                constructionControl.stop();
                constructionControl.finish();
                dispatch({ type: "SKIP_INTRO" });
              }}
            >
              {t("skip")}
            </button>
          </section>
        ) : null}

        {mode === "building" ? <UnitRail /> : null}
        {phase === "loading" ? <p className="toast glass" role="status">{t("loadingApartment")}</p> : null}

        <footer className="bottombar">
          <div className="bottom-left">
            {studio ? (
              <button className="ghost back" type="button" data-testid="back" onClick={() => dispatch({ type: "BACK" })}>
                ← {mode === "interior" ? t("exit") : t("back")}
              </button>
            ) : null}
            {unit && (mode === "plan" || mode === "dollhouse") ? (
              <section className="card glass" data-testid="property-card">
                <p className="demo-line">{t("demo")}</p>
                <div className="card-head">
                  <h2>{unit.id}</h2>
                  <span className={`chip ${unit.status}`}>{t(unit.status)}</span>
                </div>
                <p className="card-sub">
                  {layout?.name[locale]} · {t("floorN", { n: floorIndex ?? "" })}
                </p>
                <div className="facts">
                  <div>
                    <span>m²</span>
                    <strong>{unit.areaSqm}</strong>
                  </div>
                  <div>
                    <span>{t("rooms", { n: "" }).trim()}</span>
                    <strong>{unit.rooms}</strong>
                  </div>
                  <div>
                    <span>{t("orientation")}</span>
                    <strong>{unit.orientation}</strong>
                  </div>
                  <div>
                    <span>EUR</span>
                    <strong>{new Intl.NumberFormat(locale === "bg" ? "bg-BG" : "en-GB", { maximumFractionDigits: 0 }).format(unit.priceEur)}</strong>
                  </div>
                </div>
                {unit.reservable ? null : <p className="muted">{t("cannotReserve")}</p>}
                <p className="fineprint">{unit.layoutNote}</p>
              </section>
            ) : null}
            {mode === "interior" && layout ? <Minimap layout={layout} current={currentRoom} /> : null}
          </div>

          <div className="bottom-center">
            {mode === "plan" || mode === "dollhouse" ? (
              <div className="segmented glass large" role="group">
                <button type="button" data-testid="view-plan" aria-pressed={mode === "plan"} disabled={phase !== "ready"} onClick={() => dispatch({ type: "SHOW_PLAN" })}>
                  {t("plan")}
                </button>
                <button type="button" data-testid="view-dollhouse" aria-pressed={mode === "dollhouse"} disabled={phase !== "ready"} onClick={() => dispatch({ type: "SHOW_DOLLHOUSE" })}>
                  {t("dollhouse")}
                </button>
                <button type="button" className="accent" data-testid="enter-apartment" disabled={phase !== "ready"} onClick={() => dispatch({ type: "ENTER_INTERIOR" })}>
                  {t("enter")} →
                </button>
              </div>
            ) : null}
            {mode === "interior" ? (
              <div className="segmented glass large rooms" role="group">
                {roomIds.map((id) => (
                  <button key={id} type="button" data-testid={`room-${id}`} aria-pressed={currentRoom === id} onClick={() => dispatch({ type: "GO_ROOM", roomId: id })}>
                    {t(id)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div className="bottom-right">
            <p className="hint glass">{active ? t("loading") : t(hint)}</p>
            {!studio ? (
              <div className="compass glass" aria-label={t("compass")}>
                <i id="compass-needle" />
                <span>{t("north")}</span>
              </div>
            ) : null}
          </div>
        </footer>
        {mode === "interior" ? <TouchControls labelLook={t("mobileLook")} labelMove={t("move")} /> : null}
        <p className="sr" aria-live="polite">
          {t(title)}
        </p>
      </div>
    </>
  );
}

function UnitRail() {
  const project = useProject();
  const phase = useExperience((state) => state.phase);
  const hovered = useExperience((state) => state.hoveredApartmentId);
  const locale = useExperience((state) => state.locale);
  const dispatch = useExperience((state) => state.dispatch);
  const storeys = [...project.manifest.building.storeys].reverse();
  return (
    <aside className="unit-rail glass" aria-label={translate(locale, "units")}>
      <p className="eyebrow">{translate(locale, "units")}</p>
      {storeys.map((storey) => (
        <div className="rail-row" key={storey.id}>
          <span className="rail-floor">{storey.index}</span>
          {project.inventory.units
            .filter((unit) => unit.floorId === storey.id)
            .map((unit) => (
              <button
                key={unit.id}
                type="button"
                className={`unit-chip ${unit.status}`}
                data-testid={`unit-${unit.id}`}
                aria-pressed={hovered === unit.id}
                disabled={phase !== "ready"}
                title={`${unit.id} · ${translate(locale, unit.status)}`}
                onMouseEnter={() => dispatch({ type: "HOVER_APARTMENT", apartmentId: unit.id })}
                onMouseLeave={() => dispatch({ type: "HOVER_APARTMENT", apartmentId: null })}
                onFocus={() => dispatch({ type: "HOVER_APARTMENT", apartmentId: unit.id })}
                onBlur={() => dispatch({ type: "HOVER_APARTMENT", apartmentId: null })}
                onClick={() => dispatch({ type: "SELECT_APARTMENT", apartmentId: unit.id })}
              >
                <i aria-hidden="true" />
                {unit.id}
              </button>
            ))}
        </div>
      ))}
    </aside>
  );
}

function Minimap({ layout, current }: { layout: Layout; current: RoomId | null }) {
  const locale = useExperience((state) => state.locale);
  const dispatch = useExperience((state) => state.dispatch);
  const marker = useRef<SVGGElement>(null);
  const o = layout.outline;
  const pieces = useMemo(() => wallPieces(layout).filter((piece) => piece.min.y < 0.5 && piece.max.y > 1.2), [layout]);
  useEffect(() => {
    let frame = 0;
    const tick = () => {
      if (marker.current) marker.current.setAttribute("transform", `translate(${viewer.x} ${viewer.z}) rotate(${(viewer.yaw * 180) / Math.PI})`);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  const pad = 0.3;
  return (
    <svg className="minimap glass" viewBox={`${o.minX - pad} ${o.minZ - pad} ${o.maxX - o.minX + pad * 2} ${o.maxZ - o.minZ + pad * 2}`} role="group" aria-label={translate(locale, "minimap")}>
      {layout.rooms.map((room) => (
        <rect
          key={room.id}
          className={`mini-room ${current === room.id ? "active" : ""}`}
          x={room.rect.minX}
          y={room.rect.minZ}
          width={room.rect.maxX - room.rect.minX}
          height={room.rect.maxZ - room.rect.minZ}
          onClick={() => dispatch({ type: "GO_ROOM", roomId: room.id })}
        >
          <title>{translate(locale, room.id)}</title>
        </rect>
      ))}
      {pieces.map((piece) => (
        <rect key={piece.id} className="mini-wall" x={piece.min.x} y={piece.min.z} width={piece.max.x - piece.min.x} height={piece.max.z - piece.min.z} />
      ))}
      <g ref={marker}>
        <path className="mini-cone" d="M0 0 L-0.9 -1.6 A1.8 1.8 0 0 1 0.9 -1.6 Z" />
        <circle className="mini-dot" r="0.22" />
      </g>
    </svg>
  );
}

function TouchControls({ labelLook, labelMove }: { labelLook: string; labelMove: string }) {
  const move = useRef<HTMLDivElement>(null);
  const look = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const bind = (pad: HTMLDivElement | null, kind: "move" | "look") => {
      if (!pad) return () => undefined;
      const knob = pad.querySelector("b");
      const start = (event: PointerEvent) => pad.setPointerCapture(event.pointerId);
      const pointer = (event: PointerEvent) => {
        if (!pad.hasPointerCapture(event.pointerId)) return;
        const rect = pad.getBoundingClientRect();
        const x = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
        const y = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
        if (knob) knob.style.transform = `translate(${x * 28}px, ${y * 28}px)`;
        if (kind === "move") {
          walkInput.x = x;
          walkInput.z = -y;
        } else {
          walkInput.lookX = x * 0.035;
          walkInput.lookY = y * 0.025;
        }
      };
      const end = () => {
        if (knob) knob.style.transform = "";
        if (kind === "move") {
          walkInput.x = 0;
          walkInput.z = 0;
        } else {
          walkInput.lookX = 0;
          walkInput.lookY = 0;
        }
      };
      pad.addEventListener("pointerdown", start);
      pad.addEventListener("pointermove", pointer);
      pad.addEventListener("pointerup", end);
      pad.addEventListener("pointercancel", end);
      return () => {
        pad.removeEventListener("pointerdown", start);
        pad.removeEventListener("pointermove", pointer);
        pad.removeEventListener("pointerup", end);
        pad.removeEventListener("pointercancel", end);
        end();
      };
    };
    const stopMove = bind(move.current, "move");
    const stopLook = bind(look.current, "look");
    return () => {
      stopMove();
      stopLook();
    };
  }, []);
  return (
    <div className="touch">
      <div className="joystick" ref={move} aria-label={labelMove}>
        <b />
      </div>
      <div className="lookpad" ref={look} aria-label={labelLook}>
        <b />
      </div>
    </div>
  );
}

export function StatusScreen({ title, body }: { title: string; body: string }) {
  return (
    <div className="status-screen" role="alert" data-testid="status-screen">
      <div>
        <p className="eyebrow">VERDE</p>
        <h1>{title}</h1>
        <p>{body}</p>
      </div>
    </div>
  );
}
