import { createContext, useContext, useEffect, useState, useSyncExternalStore } from "react";
import type { ExperienceEngine } from "../engine/createEngine";
import type { ExperienceSnapshot } from "../engine/core/ExperienceController";
import type { SelectionSnapshot } from "../engine/selection/PropertySelectionManager";
import { translate, type StringKey } from "../ui/strings";

export const EngineContext = createContext<ExperienceEngine | null>(null);

export function useEngine(): ExperienceEngine {
  const engine = useContext(EngineContext);
  if (!engine) throw new Error("useEngine outside EngineContext");
  return engine;
}

export function useSnapshot(): ExperienceSnapshot {
  const { controller } = useEngine();
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot);
}

export function useSelection(): SelectionSnapshot {
  const { selection } = useEngine();
  return useSyncExternalStore(selection.subscribe, selection.getSnapshot);
}

export interface LocaleState {
  locale: string;
  setLocale: (locale: string) => void;
  t: (key: StringKey, vars?: Record<string, string | number>) => string;
}

export const LocaleContext = createContext<LocaleState>({ locale: "bg", setLocale: () => undefined, t: (key, vars) => translate("bg", key, vars) });

export function useLocale(): LocaleState {
  return useContext(LocaleContext);
}

export function useViewport(): { width: number; height: number; dpr: number } {
  const read = () => ({ width: window.innerWidth, height: window.innerHeight, dpr: window.devicePixelRatio || 1 });
  const [size, setSize] = useState(read);
  useEffect(() => {
    const onResize = () => setSize(read());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return size;
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const list = window.matchMedia(query);
    const onChange = () => setMatches(list.matches);
    list.addEventListener("change", onChange);
    return () => list.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

export function useReducedMotion(): boolean {
  const forced = new URLSearchParams(window.location.search).get("motion") === "reduce";
  return useMediaQuery("(prefers-reduced-motion: reduce)") || forced;
}
