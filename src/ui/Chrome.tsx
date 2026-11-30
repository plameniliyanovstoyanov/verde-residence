import { useEffect, useState, type FormEvent } from "react";
import { useEngine, useLocale, useSelection, useSnapshot } from "../app/context";
import type { Unit } from "../engine/config/schema";
import { formatPrice, pick } from "./strings";

function useFallbackLocale(): string {
  return useEngine().loaded.project.locales.default;
}

function TopBar({ onOpenUnits }: { onOpenUnits: () => void }) {
  const engine = useEngine();
  const snapshot = useSnapshot();
  const { t, locale, setLocale } = useLocale();
  const fallback = useFallbackLocale();
  const { project } = engine.loaded;
  const exterior = engine.scenes.exterior();
  const unit = engine.selection.unit(snapshot.unitId);
  const type = engine.scenes.apartmentTypeForUnit(snapshot.unitId);
  const room = type && snapshot.roomId ? engine.scenes.layoutFor(type).rooms.find((entry) => entry.id === snapshot.roomId) : undefined;
  const [switching, setSwitching] = useState<string | null>(null);
  const nextLocale = project.locales.available.find((entry) => entry !== locale) ?? locale;

  const setVariant = async (variantId: string) => {
    const variant = exterior.variants.find((entry) => entry.id === variantId);
    if (!variant || variantId === snapshot.variantId) return;
    setSwitching(variantId);
    try {
      await engine.assets.load(variant.asset);
      engine.controller.dispatch({ type: "SET_VARIANT", variantId });
      engine.analytics.track({ name: "variant_change", variantId });
    } finally {
      setSwitching(null);
    }
  };

  return (
    <header className="topbar">
      <div className="topbar-left">
        {snapshot.state !== "EXTERIOR" ? (
          <button type="button" className="icon-button back-button" aria-label={t("back")} onClick={() => engine.controller.dispatch({ type: "BACK" })}>
            <span aria-hidden="true">←</span>
          </button>
        ) : null}
        <button type="button" className="wordmark" onClick={() => engine.controller.dispatch({ type: "HOME" })} aria-label={project.branding.name}>
          <span className="wordmark-name">{project.branding.wordmark}</span>
          <span className="wordmark-tagline">{pick(project.branding.tagline, locale, fallback)}</span>
        </button>
      </div>
      <nav className="breadcrumb" aria-label="breadcrumb" data-visible={snapshot.state !== "EXTERIOR" ? "true" : "false"}>
        <button type="button" onClick={() => engine.controller.dispatch({ type: "HOME" })}>
          {t("building")}
        </button>
        {unit ? (
          <>
            <span aria-hidden="true">/</span>
            {snapshot.state === "INTERIOR_ROOM" || snapshot.state === "PANORAMA" ? (
              <button type="button" onClick={() => engine.controller.dispatch({ type: "BACK" })}>
                {unit.id} · {t("floorShort", { n: unit.floor })}
              </button>
            ) : (
              <span aria-current="page">
                {unit.id} · {t("floorShort", { n: unit.floor })}
              </span>
            )}
          </>
        ) : null}
        {room ? (
          <>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{pick(room.label, locale, fallback)}</span>
          </>
        ) : null}
      </nav>
      <div className="topbar-right">
        {snapshot.state === "EXTERIOR" && exterior.variants.length > 1 ? (
          <div className="segmented" role="group" aria-label={t("dayEvening")}>
            {exterior.variants.map((variant) => (
              <button
                key={variant.id}
                type="button"
                aria-pressed={snapshot.variantId === variant.id}
                data-loading={switching === variant.id ? "true" : "false"}
                onClick={() => void setVariant(variant.id)}
              >
                {pick(variant.label, locale, fallback)}
              </button>
            ))}
          </div>
        ) : null}
        {snapshot.state === "EXTERIOR" ? (
          <button type="button" className="pill-button hide-mobile" onClick={onOpenUnits}>
            {t("apartments")}
          </button>
        ) : null}
        {project.locales.available.length > 1 ? (
          <button type="button" className="pill-button" aria-label={t("language")} onClick={() => setLocale(nextLocale)}>
            {t("languageShort")}
          </button>
        ) : null}
        <button
          type="button"
          className="icon-button hide-mobile"
          aria-label={t("fullscreen")}
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void document.documentElement.requestFullscreen?.().catch(() => undefined);
          }}
        >
          <span aria-hidden="true">⛶</span>
        </button>
      </div>
    </header>
  );
}

function ExteriorIntro({ onOpenUnits }: { onOpenUnits: () => void }) {
  const engine = useEngine();
  const { t, locale } = useLocale();
  const fallback = useFallbackLocale();
  const counts = engine.selection.counts();
  const hero = engine.loaded.project.branding.hero;
  return (
    <>
      <section className="intro-card glass" aria-labelledby="intro-title">
        <p className="eyebrow">{pick(hero.eyebrow, locale, fallback)}</p>
        <h1 id="intro-title">{pick(hero.title, locale, fallback)}</h1>
        <p className="intro-body">{pick(hero.body, locale, fallback)}</p>
        <div className="intro-stats">
          <span>{t("apartmentsCount", { n: engine.loaded.inventory.units.length })}</span>
          <span className="dot" data-status="available" aria-hidden="true" />
          <span>{t("availableCount", { n: counts.available })}</span>
        </div>
        <button type="button" className="button" onClick={onOpenUnits}>
          {t("explore")}
        </button>
      </section>
    </>
  );
}

function UnitDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const engine = useEngine();
  const selection = useSelection();
  const { t, locale } = useLocale();
  const fallback = useFallbackLocale();
  const units = engine.selection.orderedUnits(true);
  const types = engine.loaded.project.apartmentTypes;
  const statusFilters: Array<Unit["status"] | null> = [null, "available", "reserved", "sold"];
  const compare = engine.selection.compareUnits();
  const floors = [...new Set(engine.loaded.inventory.units.map((unit) => unit.floor))].sort((a, b) => a - b);
  return (
    <aside className="unit-drawer glass" data-open={open ? "true" : "false"} aria-hidden={!open} aria-label={t("apartments")}>
      <div className="drawer-head">
        <h2>{t("apartments")}</h2>
        <button type="button" className="icon-button" aria-label={t("close")} onClick={onClose} tabIndex={open ? 0 : -1}>
          ×
        </button>
      </div>
      <div className="filter-row" role="group">
        {statusFilters.map((status) => (
          <button
            key={status ?? "all"}
            type="button"
            className="filter-chip"
            aria-pressed={selection.filters.status === status}
            data-status={status ?? "all"}
            tabIndex={open ? 0 : -1}
            onClick={() => engine.selection.setStatusFilter(status)}
          >
            {status ? t(status) : t("all")}
          </button>
        ))}
        <button
          type="button"
          className="filter-chip"
          aria-pressed={selection.filters.favoritesOnly}
          tabIndex={open ? 0 : -1}
          onClick={() => engine.selection.setFilters({ favoritesOnly: !selection.filters.favoritesOnly })}
        >
          {t("favorites")}
        </button>
      </div>
      <div className="filter-grid">
        <label>
          <span>{t("filterType")}</span>
          <select
            tabIndex={open ? 0 : -1}
            value={selection.filters.apartmentType ?? ""}
            onChange={(event) => engine.selection.setFilters({ apartmentType: event.target.value || null })}
          >
            <option value="">{t("all")}</option>
            {types.map((type) => (
              <option key={type.id} value={type.id}>
                {pick(type.name, locale, fallback)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t("filterFloor")}</span>
          <select
            tabIndex={open ? 0 : -1}
            value={selection.filters.floorMin ?? ""}
            onChange={(event) => {
              const value = event.target.value ? Number(event.target.value) : null;
              engine.selection.setFilters({ floorMin: value, floorMax: value });
            }}
          >
            <option value="">{t("all")}</option>
            {floors.map((floor) => (
              <option key={floor} value={floor}>
                {t("floorShort", { n: floor })}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t("filterBeds")}</span>
          <select
            tabIndex={open ? 0 : -1}
            value={selection.filters.bedroomsMin ?? ""}
            onChange={(event) => {
              const value = event.target.value === "" ? null : Number(event.target.value);
              engine.selection.setFilters({ bedroomsMin: value, bedroomsMax: value });
            }}
          >
            <option value="">{t("all")}</option>
            {[0, 1, 2, 3].map((beds) => (
              <option key={beds} value={beds}>
                {beds}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{t("filterTerrace")}</span>
          <select
            tabIndex={open ? 0 : -1}
            value={selection.filters.hasTerrace === null ? "" : selection.filters.hasTerrace ? "1" : "0"}
            onChange={(event) => {
              const raw = event.target.value;
              engine.selection.setFilters({ hasTerrace: raw === "" ? null : raw === "1" });
            }}
          >
            <option value="">{t("all")}</option>
            <option value="1">{t("filterTerrace")}</option>
          </select>
        </label>
      </div>
      <button type="button" className="text-button" tabIndex={open ? 0 : -1} onClick={() => engine.selection.clearFilters()}>
        {t("clearFilters")}
      </button>
      {compare.length > 0 ? (
        <div className="compare-bar" aria-label={t("compare")}>
          <strong>
            {t("compare")} · {compare.length}/3
          </strong>
          <ul>
            {compare.map((unit) => (
              <li key={unit.id}>
                {unit.id}
                <button type="button" tabIndex={open ? 0 : -1} onClick={() => engine.selection.toggleCompare(unit.id)} aria-label={`${t("compare")} ${unit.id}`}>
                  ×
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="text-button" tabIndex={open ? 0 : -1} onClick={() => engine.selection.clearCompare()}>
            {t("clearFilters")}
          </button>
        </div>
      ) : (
        <p className="compare-hint">{t("compareLimit")}</p>
      )}
      <ul className="unit-list">
        {units.map((unit) => (
          <li key={unit.id}>
            <button
              type="button"
              data-unit={unit.id}
              tabIndex={open ? 0 : -1}
              onPointerEnter={() => engine.selection.hover(unit.id)}
              onPointerLeave={() => engine.selection.hover(null)}
              onFocus={() => engine.selection.hover(unit.id)}
              onBlur={() => engine.selection.hover(null)}
              onClick={() => {
                onClose();
                engine.selection.hover(null);
                engine.analytics.track({ name: "unit_select", unitId: unit.id });
                engine.controller.dispatch({ type: "SELECT_UNIT", unitId: unit.id });
              }}
            >
              <span className="unit-list-id">{unit.id}</span>
              <span className="unit-list-meta">
                {t("floorShort", { n: unit.floor })} · {t("roomsN", { n: unit.rooms })} · {t("area", { n: unit.areaSqm })}
              </span>
              <span className="unit-list-price">{formatPrice(unit.price, engine.loaded.inventory.currency, locale)}</span>
              <span className="status-chip" data-status={unit.status}>
                {t(unit.status)}
              </span>
            </button>
            <div className="unit-list-actions">
              <button
                type="button"
                className="icon-button"
                aria-pressed={engine.selection.isFavorite(unit.id)}
                aria-label={t("favorites")}
                tabIndex={open ? 0 : -1}
                onClick={() => engine.selection.toggleFavorite(unit.id)}
              >
                {engine.selection.isFavorite(unit.id) ? "★" : "☆"}
              </button>
              <button
                type="button"
                className="icon-button"
                aria-pressed={engine.selection.isCompared(unit.id)}
                aria-label={t("compare")}
                tabIndex={open ? 0 : -1}
                onClick={() => engine.selection.toggleCompare(unit.id)}
              >
                ⇄
              </button>
            </div>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function ApartmentPanel({ onRequest }: { onRequest: () => void }) {
  const engine = useEngine();
  const snapshot = useSnapshot();
  const { t, locale } = useLocale();
  const fallback = useFallbackLocale();
  const unit = engine.selection.unit(snapshot.unitId);
  const type = engine.scenes.apartmentTypeForUnit(snapshot.unitId);
  const [expanded, setExpanded] = useState(false);
  if (!unit || !type) return null;
  const layout = engine.scenes.layoutFor(type);
  const terraceFromLayout = layout.rooms.find((room) => room.outdoor);
  const terraceSqm =
    unit.terraceAreaSqm ?? (terraceFromLayout ? Number((terraceFromLayout.rect[2] * terraceFromLayout.rect[3]).toFixed(1)) : undefined);
  const interiorSqm =
    unit.interiorAreaSqm ??
    Number(
      layout.rooms
        .filter((room) => !room.outdoor)
        .reduce((sum, room) => sum + room.rect[2] * room.rect[3], 0)
        .toFixed(1),
    );
  const compact = snapshot.state === "INTERIOR_ROOM" || snapshot.state === "PANORAMA";
  return (
    <section className="apartment-panel glass" data-compact={compact ? "true" : "false"} data-expanded={expanded ? "true" : "false"} aria-label={unit.id}>
      <button type="button" className="panel-head" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
        <span className="panel-id">{unit.id}</span>
        <span className="status-chip" data-status={unit.status}>
          {t(unit.status)}
        </span>
      </button>
      <p className="panel-type">
        {pick(type.name, locale, fallback)} · {t("floorN", { n: unit.floor })}
      </p>
      <dl className="panel-facts">
        <div>
          <dt>m²</dt>
          <dd>{unit.areaSqm}</dd>
        </div>
        <div>
          <dt>{t("rooms")}</dt>
          <dd>{unit.rooms}</dd>
        </div>
        <div>
          <dt>{t("filterArea")}</dt>
          <dd>{interiorSqm}</dd>
        </div>
        {terraceSqm ? (
          <div>
            <dt>{t("terrace")}</dt>
            <dd>{terraceSqm} m²</dd>
          </div>
        ) : null}
        {unit.orientation ? (
          <div>
            <dt>{t("orientation")}</dt>
            <dd>{pick(unit.orientation, locale, fallback)}</dd>
          </div>
        ) : null}
      </dl>
      <div className="panel-price">
        <span>{t("price")}</span>
        <strong>{formatPrice(unit.price, engine.loaded.inventory.currency, locale)}</strong>
      </div>
      {unit.status === "sold" ? (
        <p className="panel-note">{t("soldNote")}</p>
      ) : (
        <>
          {unit.status === "reserved" ? <p className="panel-note">{t("reservedNote")}</p> : null}
          <button type="button" className="button" onClick={onRequest}>
            {t("requestViewing")}
          </button>
        </>
      )}
      <p className="panel-disclosure">{pick(type.disclosure, locale, fallback)}</p>
    </section>
  );
}

function ViewSwitch() {
  const engine = useEngine();
  const snapshot = useSnapshot();
  const { t } = useLocale();
  const type = engine.scenes.apartmentTypeForUnit(snapshot.unitId);
  if (!type) return null;
  return (
    <div className="view-switch">
      <div className="segmented large" role="group">
        <button type="button" aria-pressed={snapshot.state === "APARTMENT_PLAN"} onClick={() => engine.controller.dispatch({ type: "SET_APARTMENT_VIEW", view: "APARTMENT_PLAN" })}>
          {t("plan")}
        </button>
        {type.dollhouse ? (
          <button
            type="button"
            aria-pressed={snapshot.state === "APARTMENT_DOLLHOUSE"}
            onClick={() => engine.controller.dispatch({ type: "SET_APARTMENT_VIEW", view: "APARTMENT_DOLLHOUSE" })}
          >
            {t("dollhouse")}
          </button>
        ) : null}
      </div>
      <button type="button" className="button dark" onClick={() => engine.controller.dispatch({ type: "ENTER_ROOM", roomId: type.entryRoom })}>
        {t("enter")} <span aria-hidden="true">→</span>
      </button>
      <p className="view-hint">{snapshot.state === "APARTMENT_PLAN" ? t("planHint") : t("dollhouseHint")}</p>
    </div>
  );
}

function Minimap() {
  const engine = useEngine();
  const snapshot = useSnapshot();
  const { t } = useLocale();
  const type = engine.scenes.apartmentTypeForUnit(snapshot.unitId);
  if (!type) return null;
  const plan = engine.scenes.scene(type.plan);
  if (plan.type !== "APARTMENT_PLAN") return null;
  const rooms = engine.hotspots.roomShapes(plan, engine.scenes.layoutFor(type));
  const [x0, y0, x1, y1] = plan.region;
  return (
    <div className="minimap glass" aria-label={t("minimap")}>
      <div className="minimap-frame" style={{ aspectRatio: `${(x1 - x0) * 16} / ${(y1 - y0) * 9}` }}>
        <svg viewBox={`${x0} ${y0} ${x1 - x0} ${y1 - y0}`} preserveAspectRatio="none">
          <image href={engine.assets.url(plan.asset, undefined, 640)} x="0" y="0" width="1" height="1" preserveAspectRatio="none" />
          {rooms.map((room) =>
            room.polygon ? (
              <polygon
                key={room.roomId}
                className="minimap-room"
                data-current={snapshot.roomId === room.roomId ? "true" : "false"}
                points={room.polygon.map(([x, y]) => `${x},${y}`).join(" ")}
                vectorEffect="non-scaling-stroke"
                onClick={() => engine.controller.dispatch({ type: "ENTER_ROOM", roomId: room.roomId })}
              >
                <title>{room.roomId}</title>
              </polygon>
            ) : null,
          )}
        </svg>
      </div>
    </div>
  );
}

function RoomNav() {
  const engine = useEngine();
  const snapshot = useSnapshot();
  const { t, locale } = useLocale();
  const fallback = useFallbackLocale();
  const type = engine.scenes.apartmentTypeForUnit(snapshot.unitId);
  if (!type) return null;
  const layout = engine.scenes.layoutFor(type);
  const roomIds = layout.rooms
    .map((room) => room.id)
    .filter((id) => {
      const sceneId = type.rooms[id];
      if (!sceneId) return false;
      const roomScene = engine.loaded.project.scenes.find((entry) => entry.id === sceneId);
      if (!roomScene || roomScene.type !== "INTERIOR_ROOM") return Boolean(sceneId);
      const asset = engine.loaded.project.assets[roomScene.asset];
      // Do not offer placeholder flat masters in the customer room rail.
      if (asset && "provenance" in asset && (asset.provenance.kind === "placeholder" || asset.provenance.kind === "test-pattern")) return false;
      return true;
    });
  const scene = engine.scenes.scene(snapshot.sceneId);
  const panoramaScene = engine.loaded.project.scenes.find(
    (entry) => entry.type === "PANORAMA" && entry.apartmentType === type.id && entry.roomId === snapshot.roomId,
  );
  const panoramaAsset = panoramaScene?.type === "PANORAMA" ? engine.loaded.project.assets[panoramaScene.asset] : undefined;
  const hasApprovedPanorama =
    panoramaAsset?.kind === "panorama" &&
    panoramaAsset.provenance.kind !== "placeholder" &&
    panoramaAsset.provenance.kind !== "test-pattern";
  const showingFlat = scene.type === "INTERIOR_ROOM" && hasApprovedPanorama;
  return (
    <nav className="room-nav glass" aria-label={t("rooms")}>
      {roomIds.map((roomId) => {
        const room = layout.rooms.find((entry) => entry.id === roomId)!;
        return (
          <button
            key={roomId}
            type="button"
            data-room={roomId}
            aria-current={snapshot.roomId === roomId ? "page" : undefined}
            onClick={() => engine.controller.dispatch({ type: "ENTER_ROOM", roomId })}
          >
            {pick(room.label, locale, fallback)}
          </button>
        );
      })}
      {showingFlat ? (
        <button type="button" className="pano-button" onClick={() => engine.controller.dispatch({ type: "OPEN_PANORAMA" })}>
          {t("panorama")}
        </button>
      ) : null}
    </nav>
  );
}

function LeadDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const engine = useEngine();
  const snapshot = useSnapshot();
  const { t, locale } = useLocale();
  const [result, setResult] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (open) setResult(null);
  }, [open]);
  if (!open) return null;
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setSending(true);
    const response = await engine.leads.submit({
      projectId: engine.loaded.project.id,
      unitId: snapshot.unitId,
      name: String(data.get("name") ?? ""),
      contact: String(data.get("contact") ?? ""),
      message: String(data.get("message") ?? ""),
      locale,
      source: "unit-panel",
    });
    setSending(false);
    engine.analytics.track({ name: "lead_submit", unitId: snapshot.unitId });
    setResult(response.simulated ? t("leadDemoSent", { ref: response.reference ?? "" }) : (response.reference ?? "OK"));
  };
  return (
    <div className="dialog-backdrop" role="presentation" onClick={onClose}>
      <div className="dialog glass" role="dialog" aria-modal="true" aria-labelledby="lead-title" onClick={(event) => event.stopPropagation()}>
        <div className="drawer-head">
          <h2 id="lead-title">
            {t("leadTitle")} {snapshot.unitId ? `· ${snapshot.unitId}` : ""}
          </h2>
          <button type="button" className="icon-button" aria-label={t("close")} onClick={onClose}>
            ×
          </button>
        </div>
        {result ? (
          <p className="lead-result" role="status">
            {result}
          </p>
        ) : (
          <form onSubmit={(event) => void submit(event)}>
            <label>
              {t("leadName")}
              <input name="name" required autoComplete="name" />
            </label>
            <label>
              {t("leadContact")}
              <input name="contact" required autoComplete="email" />
            </label>
            <label>
              {t("leadMessage")}
              <textarea name="message" rows={3} />
            </label>
            <button type="submit" className="button" disabled={sending}>
              {t("leadSubmit")}
            </button>
          </form>
        )}
        <p className="panel-disclosure">
          {t("contact")}: {engine.loaded.project.contact.phone} · {engine.loaded.project.contact.email}
        </p>
      </div>
    </div>
  );
}

export function Chrome() {
  const engine = useEngine();
  const snapshot = useSnapshot();
  const { locale } = useLocale();
  const fallback = useFallbackLocale();
  const [unitsOpen, setUnitsOpen] = useState(false);
  const [leadOpen, setLeadOpen] = useState(false);
  const state = snapshot.state;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (leadOpen) setLeadOpen(false);
      else if (unitsOpen) setUnitsOpen(false);
      else engine.controller.dispatch({ type: "BACK" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [engine, leadOpen, unitsOpen]);

  useEffect(() => {
    if (state !== "EXTERIOR") setUnitsOpen(false);
  }, [state]);

  return (
    <div className="chrome" data-state={state}>
      <TopBar onOpenUnits={() => setUnitsOpen(true)} />
      {state === "EXTERIOR" ? <ExteriorIntro onOpenUnits={() => setUnitsOpen(true)} /> : null}
      <UnitDrawer open={unitsOpen && state === "EXTERIOR"} onClose={() => setUnitsOpen(false)} />
      {state !== "EXTERIOR" ? <ApartmentPanel onRequest={() => setLeadOpen(true)} /> : null}
      {state === "APARTMENT_PLAN" || state === "APARTMENT_DOLLHOUSE" ? <ViewSwitch /> : null}
      {state === "INTERIOR_ROOM" || state === "PANORAMA" ? (
        <>
          <Minimap />
          <RoomNav />
        </>
      ) : null}
      <p className="disclosure">{pick(engine.loaded.project.disclosure, locale, fallback)}</p>
      <LeadDialog open={leadOpen} onClose={() => setLeadOpen(false)} />
    </div>
  );
}
