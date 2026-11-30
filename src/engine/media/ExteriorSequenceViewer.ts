/**
 * Configuration-driven exterior orbit controller (no React).
 * Owns frame index, preload windows, and day/evening sequence asset ids.
 * Hotspot geometry stays in HotspotManager; this class only navigates frames.
 */
export interface ExteriorOrbitConfig {
  frameCount: number;
  /** Preferred starting frame (usually the best-calibrated facade angle). */
  primaryFrame: number;
  /** Frames within this distance of a keyframed hotspot set allow apartment picking. */
  selectionRadius: number;
  /** Horizontal drag pixels that advance one frame. */
  pixelsPerFrame: number;
}

export interface ExteriorSequenceAssets {
  day: string;
  evening: string;
}

export type OrbitVariant = "day" | "evening";

const DEFAULTS: ExteriorOrbitConfig = {
  frameCount: 24,
  primaryFrame: 0,
  selectionRadius: 2,
  pixelsPerFrame: 28,
};

export class ExteriorSequenceViewer {
  readonly config: ExteriorOrbitConfig;
  private frame: number;
  private variant: OrbitVariant = "day";
  private readonly listeners = new Set<(frame: number, variant: OrbitVariant) => void>();
  private dragOrigin: { x: number; frame: number } | null = null;
  private velocity = 0;
  private inertiaRaf = 0;
  private readonly reducedMotion: boolean;

  constructor(
    config: Partial<ExteriorOrbitConfig> = {},
    readonly assets: ExteriorSequenceAssets,
    options: { initialFrame?: number; reducedMotion?: boolean } = {},
  ) {
    this.config = { ...DEFAULTS, ...config, frameCount: Math.max(2, config.frameCount ?? DEFAULTS.frameCount) };
    this.frame = this.wrap(options.initialFrame ?? this.config.primaryFrame);
    this.reducedMotion = Boolean(options.reducedMotion);
  }

  get currentFrame(): number {
    return this.frame;
  }

  get currentVariant(): OrbitVariant {
    return this.variant;
  }

  get assetId(): string {
    return this.variant === "evening" ? this.assets.evening : this.assets.day;
  }

  subscribe(listener: (frame: number, variant: OrbitVariant) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  setVariant(variant: OrbitVariant): void {
    if (variant === this.variant) return;
    this.variant = variant;
    this.emit();
  }

  seek(frame: number): void {
    this.cancelInertia();
    this.frame = this.wrap(Math.round(frame));
    this.emit();
  }

  step(delta: number): void {
    this.seek(this.frame + delta);
  }

  /** Frames that should be decoded around the current index (ring). */
  preloadWindow(radius = 3): number[] {
    const out: number[] = [];
    for (let d = -radius; d <= radius; d += 1) out.push(this.wrap(this.frame + d));
    return [...new Set(out)];
  }

  /** Priority order: current, neighbours, then remaining around the ring. */
  preloadOrder(): number[] {
    const seen = new Set<number>();
    const order: number[] = [];
    const push = (frame: number) => {
      const wrapped = this.wrap(frame);
      if (seen.has(wrapped)) return;
      seen.add(wrapped);
      order.push(wrapped);
    };
    push(this.frame);
    for (let r = 1; r < this.config.frameCount; r += 1) {
      push(this.frame + r);
      push(this.frame - r);
    }
    return order;
  }

  isSelectableFrame(frame = this.frame, keyFrames: number[] = [this.config.primaryFrame]): boolean {
    if (keyFrames.length === 0) return true;
    const distance = (a: number, b: number) => {
      const raw = Math.abs(a - b);
      return Math.min(raw, this.config.frameCount - raw);
    };
    return keyFrames.some((key) => distance(frame, key) <= this.config.selectionRadius);
  }

  beginDrag(clientX: number): void {
    this.cancelInertia();
    this.dragOrigin = { x: clientX, frame: this.frame };
    this.velocity = 0;
  }

  drag(clientX: number): boolean {
    if (!this.dragOrigin) return false;
    const dx = clientX - this.dragOrigin.x;
    const deltaFrames = -dx / this.config.pixelsPerFrame;
    this.velocity = deltaFrames;
    const next = this.wrap(Math.round(this.dragOrigin.frame + deltaFrames));
    if (next === this.frame) return Math.abs(dx) > 4;
    this.frame = next;
    this.emit();
    return true;
  }

  endDrag(): void {
    this.dragOrigin = null;
    if (this.reducedMotion || Math.abs(this.velocity) < 0.35) {
      this.velocity = 0;
      return;
    }
    const tick = () => {
      this.velocity *= 0.86;
      if (Math.abs(this.velocity) < 0.08) {
        this.velocity = 0;
        this.inertiaRaf = 0;
        return;
      }
      this.frame = this.wrap(Math.round(this.frame + Math.sign(this.velocity)));
      this.emit();
      this.inertiaRaf = requestAnimationFrame(tick);
    };
    this.inertiaRaf = requestAnimationFrame(tick);
  }

  dispose(): void {
    this.cancelInertia();
    this.listeners.clear();
  }

  private cancelInertia(): void {
    if (this.inertiaRaf) cancelAnimationFrame(this.inertiaRaf);
    this.inertiaRaf = 0;
    this.velocity = 0;
  }

  private wrap(frame: number): number {
    const n = this.config.frameCount;
    return ((Math.round(frame) % n) + n) % n;
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.frame, this.variant);
  }
}
