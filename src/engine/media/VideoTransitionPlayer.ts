export type VideoOutcome = "ended" | "cancelled" | "failed";

/**
 * Plays a short transition clip in a supplied <video> element. Any decode/format failure or
 * stall resolves as "failed" so the caller can fall back to a still-image transition.
 */
export class VideoTransitionPlayer {
  private settle: ((outcome: VideoOutcome) => void) | null = null;
  private cleanup: (() => void) | null = null;

  constructor(private readonly video: HTMLVideoElement) {
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
  }

  play(sources: Array<{ src: string; type: string }>, playbackRate = 1, stallTimeoutMs = 2500): Promise<VideoOutcome> {
    this.cancel();
    const video = this.video;
    const playable = sources.find((source) => video.canPlayType(source.type) !== "");
    if (!playable) return Promise.resolve("failed");
    return new Promise((resolve) => {
      let timer = 0;
      const done = (outcome: VideoOutcome) => {
        window.clearTimeout(timer);
        this.cleanup?.();
        this.cleanup = null;
        this.settle = null;
        resolve(outcome);
      };
      this.settle = done;
      const onEnded = () => done("ended");
      const onError = () => done("failed");
      video.addEventListener("ended", onEnded);
      video.addEventListener("error", onError);
      this.cleanup = () => {
        video.removeEventListener("ended", onEnded);
        video.removeEventListener("error", onError);
      };
      timer = window.setTimeout(() => done("failed"), stallTimeoutMs);
      if (video.src !== playable.src) video.src = playable.src;
      video.currentTime = 0;
      video.playbackRate = playbackRate;
      video.play().then(
        () => {
          window.clearTimeout(timer);
          const remaining = Number.isFinite(video.duration) ? (video.duration / playbackRate) * 1000 + stallTimeoutMs : stallTimeoutMs * 4;
          timer = window.setTimeout(() => done("failed"), remaining);
        },
        () => done("failed"),
      );
    });
  }

  cancel(): void {
    if (!this.settle) return;
    this.video.pause();
    this.settle("cancelled");
  }

  dispose(): void {
    this.cancel();
    this.video.removeAttribute("src");
    this.video.load();
  }
}
