import type { AssetConfig } from "../config/schema";

export type ImageFormat = "avif" | "webp" | "jpg";
export type Priority = "hero" | "next" | "lazy";

export interface AssetManagerOptions {
  /** Base URL of the media folder, e.g. `/projects/verde/media` or a CDN origin. */
  baseUrl: string;
  assets: Record<string, AssetConfig>;
  /** Upper bound for decoded bitmap memory kept alive by the cache. */
  maxDecodedBytes?: number;
  concurrency?: number;
  supported?: ImageFormat[];
}

interface CacheEntry {
  url: string;
  image: HTMLImageElement;
  bytes: number;
  lastUsed: number;
}

const AVIF_PROBE =
  "data:image/avif;base64,AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAADybWV0YQAAAAAAAAAoaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAGxpYmF2aWYAAAAADnBpdG0AAAAAAAEAAAAeaWxvYwAAAABEAAABAAEAAAABAAABGgAAAB0AAAAoaWluZgAAAAAAAQAAABppbmZlAgAAAAABAABhdjAxQ29sb3IAAAAAamlwcnAAAABLaXBjbwAAABRpc3BlAAAAAAAAAAIAAAACAAAAEHBpeGkAAAAAAwgICAAAAAxhdjFDgQ0MAAAAABNjb2xybmNseAACAAIAAYAAAAAXaXBtYQAAAAAAAAABAAEEAQKDBAAAACVtZGF0EgAKCBgANogQEAwgMg8f8D///8WfhwB8+ErK42A=";
const WEBP_PROBE = "data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==";

function probe(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image.width > 0);
    image.onerror = () => resolve(false);
    image.src = src;
  });
}

export async function detectFormats(): Promise<ImageFormat[]> {
  const [avif, webp] = await Promise.all([probe(AVIF_PROBE), probe(WEBP_PROBE)]);
  return [...(avif ? (["avif"] as const) : []), ...(webp ? (["webp"] as const) : []), "jpg"];
}

/** Smallest configured width covering the requested pixel width, else the largest available. */
export function pickWidth(widths: readonly number[], targetPx: number): number {
  const sorted = [...widths].sort((a, b) => a - b);
  return sorted.find((width) => width >= targetPx) ?? sorted[sorted.length - 1]!;
}

export function pickFormat(offered: readonly ImageFormat[], supported: readonly ImageFormat[]): ImageFormat {
  return (["avif", "webp", "jpg"] as const).find((format) => offered.includes(format) && supported.includes(format)) ?? offered[offered.length - 1]!;
}

export class AssetLoadError extends Error {
  constructor(
    readonly assetId: string,
    readonly url: string,
  ) {
    super(`Could not load media "${assetId}" (${url})`);
  }
}

/**
 * Loads and caches decoded media. Images are decoded before they are handed out so a
 * transition never reveals a half-painted frame.
 */
export class AssetManager {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inflight = new Map<string, Promise<HTMLImageElement>>();
  private readonly queue: Array<{ run: () => Promise<unknown>; priority: Priority }> = [];
  private active = 0;
  private decodedBytes = 0;
  private supported: ImageFormat[];
  private readonly maxDecodedBytes: number;
  private readonly concurrency: number;
  private targetWidth = 1280;
  private disposed = false;

  constructor(private readonly options: AssetManagerOptions) {
    this.supported = options.supported ?? ["jpg"];
    this.maxDecodedBytes = options.maxDecodedBytes ?? 320 * 1024 * 1024;
    this.concurrency = options.concurrency ?? 4;
  }

  async init(): Promise<void> {
    if (!this.options.supported) this.supported = await detectFormats();
  }

  get formats(): readonly ImageFormat[] {
    return this.supported;
  }

  /** Physical pixel width media should cover (viewport width × capped DPR). */
  setTargetWidth(cssWidth: number, devicePixelRatio: number): void {
    this.targetWidth = Math.round(cssWidth * Math.min(devicePixelRatio, 2));
  }

  asset(id: string): AssetConfig {
    const asset = this.options.assets[id];
    if (!asset) throw new Error(`Unknown asset "${id}"`);
    return asset;
  }

  url(id: string, frame?: number, targetWidth = this.targetWidth): string {
    const asset = this.asset(id);
    const base = `${this.options.baseUrl}/${id}`;
    if (asset.kind === "video") {
      return `${base}/video.${asset.formats[0]}`;
    }
    const width = pickWidth(asset.widths, targetWidth);
    const format = pickFormat(asset.formats, this.supported);
    if (asset.kind === "sequence") {
      return `${base}/${String(frame ?? 0).padStart(3, "0")}-${width}.${format}`;
    }
    return `${base}/${width}.${format}`;
  }

  videoSources(id: string): Array<{ src: string; type: string }> {
    const asset = this.asset(id);
    if (asset.kind !== "video") throw new Error(`Asset "${id}" is not a video`);
    return asset.formats.map((format) => ({ src: `${this.options.baseUrl}/${id}/video.${format}`, type: `video/${format}` }));
  }

  isCached(id: string, frame?: number): boolean {
    return this.cache.has(this.url(id, frame));
  }

  /** Loads (or returns cached) a decoded image. */
  load(id: string, frame?: number, priority: Priority = "hero"): Promise<HTMLImageElement> {
    const url = this.url(id, frame);
    const cached = this.cache.get(url);
    if (cached) {
      cached.lastUsed = performance.now();
      return Promise.resolve(cached.image);
    }
    const pending = this.inflight.get(url);
    if (pending) return pending;
    const task = this.schedule(priority, () => this.fetchImage(id, url));
    this.inflight.set(url, task);
    task.finally(() => this.inflight.delete(url)).catch(() => undefined);
    return task;
  }

  /** Loads every frame of a sequence; resolves once all frames are decoded. */
  async loadSequence(id: string, priority: Priority = "next", onProgress?: (loaded: number, total: number) => void): Promise<HTMLImageElement[]> {
    const asset = this.asset(id);
    if (asset.kind !== "sequence") throw new Error(`Asset "${id}" is not a sequence`);
    let loaded = 0;
    return Promise.all(
      Array.from({ length: asset.frames }, (_, frame) =>
        this.load(id, frame, priority).then((image) => {
          loaded += 1;
          onProgress?.(loaded, asset.frames);
          return image;
        }),
      ),
    );
  }

  /** Background prefetch; failures are swallowed because the scene shows its own error when visited. */
  prefetch(ids: Iterable<string>, priority: Priority = "lazy"): void {
    for (const id of ids) {
      const asset = this.options.assets[id];
      if (!asset || asset.kind === "video") continue;
      const run = asset.kind === "sequence" ? this.loadSequence(id, priority) : this.load(id, undefined, priority);
      run.catch(() => undefined);
    }
  }

  stats(): { entries: number; decodedBytes: number; queued: number; active: number } {
    return { entries: this.cache.size, decodedBytes: this.decodedBytes, queued: this.queue.length, active: this.active };
  }

  dispose(): void {
    this.disposed = true;
    this.queue.length = 0;
    for (const entry of this.cache.values()) entry.image.src = "";
    this.cache.clear();
    this.decodedBytes = 0;
  }

  private schedule<T>(priority: Priority, run: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const job = { priority, run: () => run().then(resolve, reject) };
      const rank = { hero: 0, next: 1, lazy: 2 } as const;
      const index = this.queue.findIndex((entry) => rank[entry.priority] > rank[priority]);
      if (index === -1) this.queue.push(job);
      else this.queue.splice(index, 0, job);
      this.pump();
    });
  }

  private pump(): void {
    while (!this.disposed && this.active < this.concurrency && this.queue.length > 0) {
      const job = this.queue.shift()!;
      this.active += 1;
      job.run().finally(() => {
        this.active -= 1;
        this.pump();
      });
    }
  }

  private async fetchImage(id: string, url: string): Promise<HTMLImageElement> {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new AssetLoadError(id, url);
    }
    const bytes = image.naturalWidth * image.naturalHeight * 4;
    this.cache.set(url, { url, image, bytes, lastUsed: performance.now() });
    this.decodedBytes += bytes;
    this.evict();
    return image;
  }

  private evict(): void {
    if (this.decodedBytes <= this.maxDecodedBytes) return;
    const entries = [...this.cache.values()].sort((a, b) => a.lastUsed - b.lastUsed);
    for (const entry of entries) {
      if (this.decodedBytes <= this.maxDecodedBytes * 0.8) break;
      this.cache.delete(entry.url);
      this.decodedBytes -= entry.bytes;
    }
  }
}
