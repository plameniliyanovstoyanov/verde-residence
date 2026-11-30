/**
 * Configuration-driven exterior orbit controller (no React).
 * Owns frame index, preload windows, day/evening variants, inertia and optional auto-orbit.
 * Hotspot geometry stays in HotspotManager; this class only navigates frames and reports azimuth.
 *
 * Completeness is honest: a partial sequence (e.g. 12 key stills) still loops, but
 * `completeness !== "complete"` until a consistent 120–240 frame production set ships.
 */

export type OrbitCompleteness = "partial" | "complete";
export type OrbitVariant = "day" | "evening";
export type FacadeId = "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";

export interface ExteriorOrbitConfig {
  frameCount: number;
  /** Preferred starting frame (usually the best-calibrated facade angle). */
  primaryFrame: number;
  /** Frames within this distance of a keyframed hotspot set allow apartment picking. */
  selectionRadius: number;
  /** Horizontal drag pixels that advance one frame. */
  pixelsPerFrame: number;
  /** Declared production target (120–240). Runtime still uses asset frameCount. */
  targetFrameCount: number;
  completeness: OrbitCompleteness;
  /** Degrees at frame 0: camera azimuth looking at the building (0 = looking north at south facade). */
  startAzimuthDeg: number;
  /** Automatic cinematic orbit revolutions per minute; 0 disables. */
  autoOrbitRpm: number;
  /** Half-angle (degrees) within which a facade remains pickable. */
  facadeHalfAngleDeg: number;
}

export interface ExteriorSequenceAssets {
  day: string;
  evening: string;
}

const DEFAULTS: ExteriorOrbitConfig = {
  frameCount: 24,
  primaryFrame: 0,
  selectionRadius: 2,
  pixelsPerFrame: 28,
  targetFrameCount: 180,
  completeness: "partial",
  /** Camera south of the building (sees the south / SW–SE corner on VERDE hero). */
  startAzimuthDeg: 180,
  autoOrbitRpm: 0,
  facadeHalfAngleDeg: 95,
};

/**
 * Compass bearing of the camera when it faces that facade
 * (0° = north of building looking south, 180° = south looking north).
 */
export const FACADE_AZIMUTH: Record<FacadeId, number> = {
  N: 0,
  NE: 45,
  E: 90,
  SE: 135,
  S: 180,
  SW: 225,
  W: 270,
  NW: 315,
};

export function shortestAngleDeg(a: number, b: number): number {
  const raw = Math.abs(((a - b) % 360) + 360) % 360;
  return Math.min(raw, 360 - raw);
}

export function frameAzimuthDeg(frame: number, frameCount: number, startAzimuthDeg: number): number {
  const step = 360 / Math.max(1, frameCount);
  return (((startAzimuthDeg + frame * step) % 360) + 360) % 360;
}

export function isFacadeVisibleAt(
  facade: FacadeId,
  cameraAzimuthDeg: number,
  halfAngleDeg = DEFAULTS.facadeHalfAngleDeg,
): boolean {
  return shortestAngleDeg(cameraAzimuthDeg, FACADE_AZIMUTH[facade]) <= halfAngleDeg;
}

export class ExteriorSequenceViewer {
  readonly config: ExteriorOrbitConfig;
  private frame: number;
  private variant: OrbitVariant = "day";
  private readonly listeners = new Set<(frame: number, variant: OrbitVariant) => void>();
  private dragOrigin: { x: number; frame: number; t: number } | null = null;
  private velocity = 0;
  private inertiaRaf = 0;
  private autoRaf = 0;
  private autoLastTs = 0;
  private readonly reducedMotion: boolean;

  constructor(
    config: Partial<ExteriorOrbitConfig> = {},
    readonly assets: ExteriorSequenceAssets,
    options: { initialFrame?: number; reducedMotion?: boolean } = {},
  ) {
    this.config = {
      ...DEFAULTS,
      ...config,
      frameCount: Math.max(2, config.frameCount ?? DEFAULTS.frameCount),
    };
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

  get azimuthDeg(): number {
    return frameAzimuthDeg(this.frame, this.config.frameCount, this.config.startAzimuthDeg);
  }

  get isProductionComplete(): boolean {
    return this.config.completeness === "complete" && this.config.frameCount >= Math.min(120, this.config.targetFrameCount);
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

  isFacadeVisible(facade: FacadeId | undefined, frame = this.frame): boolean {
    if (!facade) return true;
    const azimuth = frameAzimuthDeg(frame, this.config.frameCount, this.config.startAzimuthDeg);
    return isFacadeVisibleAt(facade, azimuth, this.config.facadeHalfAngleDeg);
  }

  beginDrag(clientX: number): void {
    this.stopAutoOrbit();
    this.cancelInertia();
    this.dragOrigin = { x: clientX, frame: this.frame, t: performance.now() };
    this.velocity = 0;
  }

  drag(clientX: number): boolean {
    if (!this.dragOrigin) return false;
    const now = performance.now();
    const dx = clientX - this.dragOrigin.x;
    const deltaFrames = -dx / this.config.pixelsPerFrame;
    const dt = Math.max(16, now - this.dragOrigin.t);
    this.velocity = (deltaFrames - (this.frame - this.dragOrigin.frame)) / (dt / 16);
    this.dragOrigin = { ...this.dragOrigin, t: now };
    const next = this.wrap(Math.round(this.dragOrigin.frame + deltaFrames));
    if (next === this.frame) return Math.abs(dx) > 4;
    this.frame = next;
    this.emit();
    return true;
  }

  endDrag(): void {
    this.dragOrigin = null;
    if (this.reducedMotion || Math.abs(this.velocity) < 0.25) {
      this.velocity = 0;
      return;
    }
    const tick = () => {
      this.velocity *= 0.88;
      if (Math.abs(this.velocity) < 0.06) {
        this.velocity = 0;
        this.inertiaRaf = 0;
        return;
      }
      const advance = Math.max(1, Math.round(Math.abs(this.velocity)));
      this.frame = this.wrap(this.frame + Math.sign(this.velocity) * advance);
      this.emit();
      this.inertiaRaf = requestAnimationFrame(tick);
    };
    this.inertiaRaf = requestAnimationFrame(tick);
  }

  startAutoOrbit(rpm = this.config.autoOrbitRpm): void {
    this.stopAutoOrbit();
    if (this.reducedMotion || rpm <= 0) return;
    this.autoLastTs = 0;
    const framesPerMs = (rpm / 60) * this.config.frameCount / 1000;
    let accum = 0;
    const tick = (ts: number) => {
      if (!this.autoLastTs) this.autoLastTs = ts;
      const dt = ts - this.autoLastTs;
      this.autoLastTs = ts;
      accum += framesPerMs * dt;
      if (accum >= 1) {
        const steps = Math.floor(accum);
        accum -= steps;
        this.frame = this.wrap(this.frame + steps);
        this.emit();
      }
      this.autoRaf = requestAnimationFrame(tick);
    };
    this.autoRaf = requestAnimationFrame(tick);
  }

  stopAutoOrbit(): void {
    if (this.autoRaf) cancelAnimationFrame(this.autoRaf);
    this.autoRaf = 0;
    this.autoLastTs = 0;
  }

  dispose(): void {
    this.cancelInertia();
    this.stopAutoOrbit();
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
