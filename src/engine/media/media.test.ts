import { describe, expect, it } from "vitest";
import { effectiveSpec } from "../core/TransitionController";
import { AssetManager, pickFormat, pickWidth } from "./AssetManager";
import { frameAt } from "./ImageSequencePlayer";
import { clampView } from "./PanoramaViewer";

describe("AssetManager selection", () => {
  it("picks the smallest width covering the target, never upscaling past the largest", () => {
    expect(pickWidth([640, 1280], 500)).toBe(640);
    expect(pickWidth([1280, 640], 900)).toBe(1280);
    expect(pickWidth([640, 1280], 3000)).toBe(1280);
  });

  it("prefers AVIF, then WebP, then JPEG among offered and supported formats", () => {
    expect(pickFormat(["avif", "webp", "jpg"], ["avif", "webp", "jpg"])).toBe("avif");
    expect(pickFormat(["avif", "webp", "jpg"], ["webp", "jpg"])).toBe("webp");
    expect(pickFormat(["webp", "jpg"], ["jpg"])).toBe("jpg");
  });

  it("builds CDN-ready URLs for images, sequence frames and videos", () => {
    const provenance = { kind: "ai-generated" as const, license: "test" };
    const manager = new AssetManager({
      baseUrl: "https://cdn.example/verde",
      supported: ["webp", "jpg"],
      assets: {
        hero: { kind: "image", source: "a.jpg", width: 1280, height: 720, widths: [640, 1280], formats: ["avif", "webp", "jpg"], priority: "hero", focus: [0.5, 0.5], provenance },
        seq: { kind: "sequence", source: "f", width: 1280, height: 720, widths: [640, 1280], formats: ["webp", "jpg"], frames: 30, priority: "next", focus: [0.5, 0.5], provenance },
        clip: { kind: "video", source: "c.mp4", width: 1280, height: 720, formats: ["webm", "mp4"], priority: "lazy", provenance },
      } as never,
    });
    manager.setTargetWidth(390, 3);
    expect(manager.url("hero")).toBe("https://cdn.example/verde/hero/1280.webp");
    expect(manager.url("seq", 7, 600)).toBe("https://cdn.example/verde/seq/007-640.webp");
    expect(manager.videoSources("clip").map((source) => source.type)).toEqual(["video/webm", "video/mp4"]);
    expect(() => manager.url("unknown")).toThrow(/Unknown asset/);
  });
});

describe("frameAt", () => {
  it("eases from the first to the last frame and clamps outside the run", () => {
    expect(frameAt(0, 29, 0, 500)).toBe(0);
    expect(frameAt(0, 29, 250, 500)).toBe(15);
    expect(frameAt(0, 29, 9999, 500)).toBe(29);
    expect(frameAt(29, 0, 500, 500)).toBe(0);
    expect(frameAt(0, 29, 10, 0)).toBe(29);
  });
});

describe("effectiveSpec", () => {
  it("replaces motion with a short crossfade when reduced motion is requested", () => {
    expect(effectiveSpec({ kind: "zoom", durationMs: 650, reducedMotion: false })).toMatchObject({ kind: "zoom", durationMs: 650 });
    expect(effectiveSpec({ kind: "sequence", durationMs: 600, reducedMotion: true })).toMatchObject({ kind: "crossfade", durationMs: 180 });
    expect(effectiveSpec({ kind: "push", durationMs: 120, reducedMotion: true }).durationMs).toBe(120);
  });
});

describe("clampView", () => {
  it("wraps yaw into [-180, 180) and limits pitch and field of view", () => {
    expect(clampView({ yawDeg: 190, pitchDeg: 100, fovDeg: 10 })).toEqual({ yawDeg: -170, pitchDeg: 85, fovDeg: 35 });
    expect(clampView({ yawDeg: -540, pitchDeg: -100, fovDeg: 200 })).toEqual({ yawDeg: -180, pitchDeg: -85, fovDeg: 100 });
  });
});
