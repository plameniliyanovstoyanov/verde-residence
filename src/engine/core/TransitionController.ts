import { gsap } from "gsap";
import type { Point, TransitionRef } from "../config/schema";

export interface TransitionSpec {
  kind: TransitionRef["kind"];
  durationMs: number;
  /** Viewport-normalised point the camera "moves" towards (zoom / push). */
  origin?: Point;
  reducedMotion: boolean;
}

/** Reduced-motion users get a short opacity change, never scale or sequence playback. */
export function effectiveSpec(spec: TransitionSpec): TransitionSpec {
  if (!spec.reducedMotion) return spec;
  return { ...spec, kind: "crossfade", durationMs: Math.min(spec.durationMs, 180) };
}

/**
 * Animates the outgoing and incoming stage layers. The incoming layer is always fully
 * decoded before `run` is called, and the outgoing layer stays opaque underneath until the
 * incoming one covers it, so no frame is ever blank.
 */
export class TransitionController {
  private timeline: gsap.core.Timeline | null = null;
  private resolveRun: (() => void) | null = null;

  run(outgoing: HTMLElement | null, incoming: HTMLElement, input: TransitionSpec): Promise<void> {
    this.finish();
    const spec = effectiveSpec(input);
    const seconds = spec.durationMs / 1000;
    const origin = spec.origin ?? [0.5, 0.5];
    const transformOrigin = `${(origin[0] * 100).toFixed(2)}% ${(origin[1] * 100).toFixed(2)}%`;
    const timeline = gsap.timeline({ paused: true });

    gsap.set(incoming, { opacity: 0, scale: 1, transformOrigin, zIndex: 2, visibility: "visible" });
    if (outgoing) gsap.set(outgoing, { zIndex: 1, transformOrigin });

    switch (spec.kind) {
      case "zoom":
        if (outgoing) timeline.to(outgoing, { scale: 1.22, duration: seconds, ease: "power2.in" }, 0);
        timeline.fromTo(incoming, { opacity: 0, scale: 1.035 }, { opacity: 1, scale: 1, duration: seconds * 0.62, ease: "power2.out" }, seconds * 0.38);
        break;
      case "push":
        if (outgoing) timeline.to(outgoing, { scale: 1.55, duration: seconds, ease: "power3.in" }, 0);
        timeline.fromTo(incoming, { opacity: 0, scale: 1.1 }, { opacity: 1, scale: 1, duration: seconds * 0.6, ease: "power2.out" }, seconds * 0.4);
        break;
      case "sequence":
      case "video":
        // The sequence/video itself carried the motion; this only hands over to the still.
        timeline.to(incoming, { opacity: 1, duration: Math.min(seconds, 0.12), ease: "none" }, 0);
        break;
      case "crossfade":
      default:
        timeline.fromTo(incoming, { opacity: 0, scale: spec.reducedMotion ? 1 : 1.015 }, { opacity: 1, scale: 1, duration: seconds, ease: "power1.inOut" }, 0);
        break;
    }

    this.timeline = timeline;
    return new Promise((resolve) => {
      this.resolveRun = resolve;
      timeline.eventCallback("onComplete", () => this.finish());
      timeline.play(0);
    });
  }

  get running(): boolean {
    return this.timeline !== null;
  }

  /** Jumps the running transition to its end state (used on interruption). */
  finish(): void {
    const timeline = this.timeline;
    this.timeline = null;
    if (timeline) {
      timeline.progress(1);
      timeline.kill();
    }
    const resolve = this.resolveRun;
    this.resolveRun = null;
    resolve?.();
  }

  dispose(): void {
    this.finish();
  }
}
