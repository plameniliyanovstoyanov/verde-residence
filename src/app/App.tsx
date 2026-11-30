import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ProjectConfigurationManager, ProjectLoadError } from "../engine/config/ProjectConfigurationManager";
import type { Point } from "../engine/config/schema";
import { createEngine, type ExperienceEngine } from "../engine/createEngine";
import { DemoLeadAdapter, MemoryAnalytics, StaticInventoryProvider } from "../platform/adapters";
import { Chrome } from "../ui/Chrome";
import { Stage } from "../ui/Stage";
import { translate } from "../ui/strings";
import { EngineContext, LocaleContext, type LocaleState } from "./context";
import { formatHash, parseHash } from "./deepLink";

declare global {
  interface Window {
    __VERDE__?: { engine: ExperienceEngine; analytics: MemoryAnalytics };
  }
}

type Boot = { status: "loading"; progress: string } | { status: "error"; title: string; detail: string } | { status: "ready"; engine: ExperienceEngine };

function StatusScreen({ title, detail, busy }: { title: string; detail?: string; busy?: boolean }) {
  return (
    <main className="status-screen" data-status={busy ? "loading" : "error"} role={busy ? "status" : "alert"} aria-live="polite">
      <div className="status-mark" aria-hidden="true" data-busy={busy ? "true" : "false"} />
      <p className="status-title">{title}</p>
      {detail ? <p className="status-detail">{detail}</p> : null}
    </main>
  );
}

export function App() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const projectId = params.get("project") ?? "verde";
  const [boot, setBoot] = useState<Boot>({ status: "loading", progress: "" });
  const [locale, setLocale] = useState<string>(() => params.get("lang") ?? "bg");
  const originRef = useRef<Point | null>(null);

  useEffect(() => {
    let cancelled = false;
    let created: ExperienceEngine | null = null;
    const manager = new ProjectConfigurationManager(import.meta.env.BASE_URL, (url) => new StaticInventoryProvider(url), import.meta.env.VITE_MEDIA_BASE_URL);
    void (async () => {
      try {
        const loaded = await manager.load(projectId);
        const analytics = new MemoryAnalytics();
        const engine = await createEngine(loaded, { analytics, leads: new DemoLeadAdapter() });
        if (cancelled) {
          engine.dispose();
          return;
        }
        created = engine;
        engine.assets.setTargetWidth(window.innerWidth, window.devicePixelRatio || 1);
        const { unitId, view, roomId } = parseHash(window.location.hash);
        engine.controller.restore(unitId, view, roomId);
        const snapshot = engine.controller.getSnapshot();
        try {
          await engine.assets.load(engine.scenes.primaryAsset(snapshot.sceneId, snapshot.variantId, snapshot.unitId), undefined, "hero");
        } catch {
          // The stage renders an explicit media error for this scene; boot continues.
        }
        if (cancelled) return;
        if (!params.has("lang")) setLocale(loaded.project.locales.default);
        for (const warning of loaded.warnings) console.warn(`[${projectId}] ${warning}`);
        window.__VERDE__ = { engine, analytics };
        setBoot({ status: "ready", engine });
      } catch (error) {
        if (cancelled) return;
        const detail = error instanceof Error ? error.message : String(error);
        const kind = error instanceof ProjectLoadError ? error.kind : "invalid";
        setBoot({ status: "error", title: kind, detail });
      }
    })();
    return () => {
      cancelled = true;
      created?.dispose();
    };
  }, [projectId, params]);

  const engine = boot.status === "ready" ? boot.engine : null;

  useEffect(() => {
    if (!engine) return;
    return engine.controller.subscribe((snapshot) => {
      const hash = formatHash(snapshot);
      if (hash !== window.location.hash) window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${hash}`);
      engine.analytics.track({ name: "scene_view", sceneId: snapshot.sceneId, state: snapshot.state, unitId: snapshot.unitId });
    });
  }, [engine]);

  useEffect(() => {
    document.documentElement.lang = locale;
    if (engine) document.title = engine.loaded.project.branding.name;
  }, [locale, engine]);

  const localeState = useMemo<LocaleState>(() => ({ locale, setLocale, t: (key, vars) => translate(locale, key, vars) }), [locale]);

  if (boot.status === "loading") return <StatusScreen title={translate(locale, "loading")} busy />;
  if (boot.status === "error") return <StatusScreen title={translate(locale, "errorTitle")} detail={boot.detail} />;

  const theme = boot.engine.loaded.project.branding.theme;
  const style = {
    "--ink": theme.ink,
    "--ivory": theme.ivory,
    "--accent": theme.accent,
    "--available": theme.available,
    "--reserved": theme.reserved,
    "--sold": theme.sold,
  } as CSSProperties;

  return (
    <EngineContext.Provider value={boot.engine}>
      <LocaleContext.Provider value={localeState}>
        <main className="app" style={style} data-project={boot.engine.loaded.project.id}>
          <Stage originRef={originRef} />
          <Chrome />
        </main>
      </LocaleContext.Provider>
    </EngineContext.Provider>
  );
}
