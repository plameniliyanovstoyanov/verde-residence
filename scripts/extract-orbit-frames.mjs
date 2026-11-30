// Extract evenly spaced stills from an orbit video into a sequence folder.
// Usage: node scripts/extract-orbit-frames.mjs <video.mp4> <outDir> <frameCount>
import { mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import ffmpegPath from "ffmpeg-static";

const [videoArg, outArg, countArg] = process.argv.slice(2);
const frames = Number(countArg ?? 24);
if (!videoArg || !outArg || !Number.isFinite(frames) || frames < 2) {
  console.error("Usage: node scripts/extract-orbit-frames.mjs <video.mp4> <outDir> <frameCount>");
  process.exit(1);
}
const video = resolve(videoArg);
const outDir = resolve(outArg);
mkdirSync(outDir, { recursive: true });
for (const file of readdirSync(outDir)) {
  if (/^frame-\d+\.jpe?g$/i.test(file) || /^\d{3}\.jpe?g$/i.test(file)) unlinkSync(join(outDir, file));
}

const probe = spawnSync(ffmpegPath, ["-i", video], { encoding: "utf8" });
const durationMatch = `${probe.stderr}\n${probe.stdout}`.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
if (!durationMatch) {
  console.error("Could not read video duration");
  process.exit(2);
}
const duration = Number(durationMatch[1]) * 3600 + Number(durationMatch[2]) * 60 + Number(durationMatch[3]);
const step = duration / frames;
console.log(`duration=${duration.toFixed(3)}s frames=${frames} step=${step.toFixed(3)}s`);

for (let i = 0; i < frames; i += 1) {
  const t = Math.min(duration - 0.05, i * step);
  const out = join(outDir, `frame-${String(i).padStart(3, "0")}.jpg`);
  const result = spawnSync(
    ffmpegPath,
    ["-y", "-ss", t.toFixed(3), "-i", video, "-frames:v", "1", "-q:v", "2", out],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    console.error(result.stderr);
    process.exit(result.status ?? 3);
  }
  process.stdout.write(`extracted ${i + 1}/${frames}\r`);
}
console.log(`\nWrote ${frames} frames to ${outDir}`);
