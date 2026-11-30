import type { CoverFit } from "../hotspots/geometry";

export type Easing = (t: number) => number;
export const easeInOutCubic: Easing = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Frame index reached after `elapsed` ms of a from→to run, with easing. Exported for tests. */
export function frameAt(from: number, to: number, elapsed: number, durationMs: number, easing: Easing = easeInOutCubic): number {
  const t = durationMs <= 0 ? 1 : Math.min(1, Math.max(0, elapsed / durationMs));
  return Math.round(from + (to - from) * easing(t));
}

/** Computes where a frame is drawn, in canvas pixels. Shared with the still-image layers. */
export type FrameLayout = (canvasW: number, canvasH: number, imageW: number, imageH: number) => CoverFit;

/**
 * Draws a pre-decoded image sequence onto a canvas. Drives transitions (plan → dollhouse) and
 * drag-to-rotate exteriors from the same frames.
 */
export class ImageSequencePlayer {
  private frame = 0;
  private raf = 0;
  private resolveRun: (() => void) | null = null;
  private fit: CoverFit | null = null;
  private readonly context: CanvasRenderingContext2D;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly frames: readonly HTMLImageElement[],
    private readonly layout: FrameLayout,
    private readonly background: string | null = null,
    private readonly feather = 0,
  ) {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("2D canvas unavailable");
    this.context = context;
  }

  get length(): number {
    return this.frames.length;
  }

  get current(): number {
    return this.frame;
  }

  resize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void {
    const dpr = Math.min(devicePixelRatio, 2);
    this.canvas.width = Math.round(cssWidth * dpr);
    this.canvas.height = Math.round(cssHeight * dpr);
    const first = this.frames[0];
    if (first) this.fit = this.layout(this.canvas.width, this.canvas.height, first.naturalWidth, first.naturalHeight);
    this.draw(this.frame);
  }

  seek(frame: number): void {
    this.frame = Math.max(0, Math.min(this.frames.length - 1, Math.round(frame)));
    this.draw(this.frame);
  }

  /** Plays from one frame to another over `durationMs`. Resolves when finished or cancelled. */
  play(from: number, to: number, durationMs: number, easing: Easing = easeInOutCubic): Promise<void> {
    this.cancel();
    this.seek(from);
    return new Promise((resolve) => {
      this.resolveRun = resolve;
      const start = performance.now();
      const step = (now: number) => {
        const elapsed = now - start;
        this.seek(frameAt(from, to, elapsed, durationMs, easing));
        if (elapsed >= durationMs) {
          this.raf = 0;
          this.finish();
          return;
        }
        this.raf = requestAnimationFrame(step);
      };
      this.raf = requestAnimationFrame(step);
    });
  }

  /** Stops playback where it is and resolves the pending play() promise. */
  cancel(): void {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.finish();
  }

  dispose(): void {
    this.cancel();
    this.canvas.width = 0;
    this.canvas.height = 0;
  }

  private finish(): void {
    const resolve = this.resolveRun;
    this.resolveRun = null;
    resolve?.();
  }

  private draw(index: number): void {
    const image = this.frames[index];
    if (!image || !this.fit) return;
    if (this.background) {
      this.context.fillStyle = this.background;
      this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);
    } else {
      this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
    const { offsetX: x, offsetY: y, width: w, height: h } = this.fit;
    this.context.drawImage(image, x, y, w, h);
    if (this.background && this.feather > 0) this.featherEdges(x, y, w, h, this.background);
  }

  /** Fades the frame edges into the background; equals the CSS edge mask used on still layers. */
  private featherEdges(x: number, y: number, w: number, h: number, color: string): void {
    const fx = w * this.feather;
    const fy = h * this.feather;
    const edges: [number, number, number, number, number, number, number, number][] = [
      [x, y, x + fx, y, x, y, fx, h],
      [x + w, y, x + w - fx, y, x + w - fx, y, fx, h],
      [x, y, x, y + fy, x, y, w, fy],
      [x, y + h, x, y + h - fy, x, y + h - fy, w, fy],
    ];
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of edges) {
      const gradient = this.context.createLinearGradient(x0, y0, x1, y1);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, transparentOf(color));
      this.context.fillStyle = gradient;
      this.context.fillRect(rx, ry, rw, rh);
    }
  }
}

function transparentOf(hex: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match?.[1]) return "rgba(0,0,0,0)";
  const value = Number.parseInt(match[1], 16);
  return `rgba(${(value >> 16) & 255},${(value >> 8) & 255},${value & 255},0)`;
}
