import { gsap } from "gsap";
import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import { useEngine, useReducedMotion, useSnapshot, useViewport } from "../app/context";
import type { Point } from "../engine/config/schema";
import type { ExperienceSnapshot } from "../engine/core/ExperienceController";
import { effectiveSpec, TransitionController, type TransitionSpec } from "../engine/core/TransitionController";
import { ImageSequencePlayer } from "../engine/media/ImageSequencePlayer";
import { SceneLayer } from "./scenes/SceneLayer";
import { layoutScene, STUDIO_FEATHER } from "./scenes/frame";

interface LayerEntry {
  key: number;
  sceneId: string;
  unitId: string | null;
  roomId: string | null;
  error: string | null;
}

interface Pending {
  key: number;
  snapshot: ExperienceSnapshot;
  frames: HTMLImageElement[] | null;
  startedAt: number;
}

export interface StageTimings {
  key: string;
  ms: number;
  kind: string;
}

declare global {
  interface Window {
    __VERDE_TIMINGS__?: StageTimings[];
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([promise, new Promise<null>((resolve) => window.setTimeout(() => resolve(null), ms))]);
}

function entryFor(snapshot: ExperienceSnapshot, error: string | null): LayerEntry {
  return { key: snapshot.navigationId, sceneId: snapshot.sceneId, unitId: snapshot.unitId, roomId: snapshot.roomId, error };
}

/**
 * Owns what is on screen. Keeps the previous scene visible until the next one is decoded,
 * then hands over with the configured transition. New navigation interrupts a running one.
 */
export function Stage({ originRef }: { originRef: MutableRefObject<Point | null> }) {
  const engine = useEngine();
  const snapshot = useSnapshot();
  const reducedMotion = useReducedMotion();
  const viewport = useViewport();
  const [layers, setLayers] = useState<LayerEntry[]>(() => [entryFor(snapshot, null)]);
  const [busy, setBusy] = useState(false);
  const [sequenceActive, setSequenceActive] = useState(false);
  const layerElements = useRef(new Map<number, HTMLDivElement>());
  const transitions = useRef(new TransitionController());
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const player = useRef<ImageSequencePlayer | null>(null);
  const pending = useRef<Pending | null>(null);
  const handledKey = useRef(snapshot.navigationId);
  const theme = engine.loaded.project.branding.theme;

  useEffect(() => {
    const initial = engine.controller.getSnapshot();
    const assetId = engine.scenes.primaryAsset(initial.sceneId, initial.variantId, initial.unitId);
    let active = true;
    engine.assets.load(assetId, undefined, "hero").catch(() => {
      if (!active) return;
      setLayers((previous) => previous.map((layer) => (layer.key === initial.navigationId && !layer.error ? { ...layer, error: assetId } : layer)));
    });
    return () => {
      active = false;
    };
  }, [engine]);

  useEffect(() => {
    if (snapshot.navigationId === handledKey.current) return;
    handledKey.current = snapshot.navigationId;
    const target = snapshot;
    const startedAt = performance.now();
    transitions.current.finish();
    player.current?.cancel();
    setSequenceActive(false);
    setLayers((previous) => previous.slice(-1));
    setBusy(true);
    let cancelled = false;
    void (async () => {
      const presentation = engine.scenes.presentation(target.sceneId, target.variantId, target.unitId);
      let error: string | null = null;
      try {
        await engine.assets.load(presentation.assetId, undefined, "hero");
      } catch {
        error = presentation.assetId;
      }
      let frames: HTMLImageElement[] | null = null;
      const transition = target.transition;
      if (!error && !reducedMotion && transition?.kind === "sequence" && transition.asset) {
        frames = await withTimeout(engine.assets.loadSequence(transition.asset, "hero"), 1200).catch(() => null);
      }
      if (cancelled || engine.controller.getSnapshot().navigationId !== target.navigationId) return;
      setBusy(false);
      pending.current = { key: target.navigationId, snapshot: target, frames, startedAt };
      setLayers((previous) => [...previous.slice(-1), entryFor(target, error)]);
    })();
    return () => {
      cancelled = true;
      if (engine.controller.getSnapshot().navigationId !== target.navigationId) return;
      handledKey.current = -1;
    };
  }, [snapshot, engine, reducedMotion]);

  useLayoutEffect(() => {
    const job = pending.current;
    if (!job) return;
    const incoming = layerElements.current.get(job.key);
    if (!incoming) return;
    pending.current = null;
    const index = layers.findIndex((layer) => layer.key === job.key);
    const outgoingEntry = index > 0 ? layers[index - 1] : undefined;
    const outgoing = outgoingEntry ? (layerElements.current.get(outgoingEntry.key) ?? null) : null;
    const transition = job.snapshot.transition;
    const origin = originRef.current ?? undefined;
    originRef.current = null;

    let played: TransitionSpec["kind"] | "none" = "none";
    const run = async () => {
      if (!transition || !outgoing) {
        gsap.set(incoming, { opacity: 1, visibility: "visible" });
        return;
      }
      const canvas = canvasRef.current;
      if (transition.kind === "sequence" && job.frames && canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const sequence = new ImageSequencePlayer(
          canvas,
          job.frames,
          (canvasW, canvasH) => layoutScene(engine.scenes, job.snapshot.sceneId, job.snapshot.variantId, canvasW, canvasH, dpr),
          theme.ivory,
          STUDIO_FEATHER,
        );
        player.current = sequence;
        sequence.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio || 1);
        const last = job.frames.length - 1;
        const [from, to] = transition.reverse ? [last, 0] : [0, last];
        sequence.seek(from);
        played = "sequence";
        setSequenceActive(true);
        await sequence.play(from, to, transition.durationMs);
        if (player.current !== sequence) return;
        await transitions.current.run(outgoing, incoming, { kind: "sequence", durationMs: 120, reducedMotion });
        setSequenceActive(false);
        sequence.dispose();
        player.current = null;
        return;
      }
      const kind = transition.kind === "sequence" || transition.kind === "video" ? "crossfade" : transition.kind;
      const spec = { kind, durationMs: transition.durationMs, origin, reducedMotion };
      played = effectiveSpec(spec).kind;
      await transitions.current.run(outgoing, incoming, spec);
    };

    void run().then(() => {
      if (engine.controller.getSnapshot().navigationId !== job.key) return;
      const ms = Math.round(performance.now() - job.startedAt);
      const timing = { key: job.snapshot.transitionKey ?? "none", ms, kind: played };
      (window.__VERDE_TIMINGS__ ??= []).push(timing);
      engine.analytics.track({ name: "transition_timing", key: timing.key, ms });
      setLayers((previous) => previous.filter((layer) => layer.key === job.key));
    });
  }, [layers, engine, originRef, reducedMotion, theme.ivory]);

  useEffect(() => {
    const idle = window.setTimeout(() => engine.assets.prefetch(engine.scenes.prefetchPlan(snapshot), "lazy"), busy ? 1500 : 250);
    return () => window.clearTimeout(idle);
  }, [snapshot, busy, engine]);

  useEffect(() => {
    const controller = transitions.current;
    return () => {
      controller.dispose();
      player.current?.dispose();
    };
  }, []);

  useEffect(() => {
    player.current?.resize(viewport.width, viewport.height, viewport.dpr);
  }, [viewport]);

  const top = layers[layers.length - 1]!;
  return (
    <div className="stage" data-state={snapshot.state} data-busy={busy ? "true" : "false"} data-settled={layers.length === 1 && layers[0]?.key === snapshot.navigationId && !busy ? "true" : "false"}>
      {layers.map((layer) => (
        <div
          key={layer.key}
          className="stage-layer"
          data-scene={layer.sceneId}
          data-active={layer === top ? "true" : "false"}
          ref={(element) => {
            if (element) layerElements.current.set(layer.key, element);
            else layerElements.current.delete(layer.key);
          }}
        >
          <SceneLayer
            sceneId={layer.sceneId}
            unitId={layer.unitId}
            roomId={layer.roomId}
            error={layer.error}
            interactive={layer === top && layers.length === 1}
            originRef={originRef}
          />
        </div>
      ))}
      <canvas ref={canvasRef} className="stage-sequence" data-active={sequenceActive ? "true" : "false"} aria-hidden="true" />
      <div className="stage-progress" data-active={busy ? "true" : "false"} role="status" aria-live="polite" />
    </div>
  );
}
