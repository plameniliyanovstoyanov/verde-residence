import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const outDir = resolve("assets/source/generated/exterior-day-orbit-frames");
const cursorAssets = resolve("../.cursor/projects/c-Users-PC-Desktop-verde-cursor-handoff/assets");
// Fallback to absolute known path on this machine
const alt = "C:/Users/PC/.cursor/projects/c-Users-PC-Desktop-verde-cursor-handoff/assets";

const frames = [
  "assets/source/generated/verde-exterior-day.jpg",
  join(alt, "orbit-day-02.jpg"),
  join(outDir, "key-004.jpg"),
  join(alt, "orbit-day-05.jpg"),
  join(outDir, "key-008.jpg"),
  join(outDir, "key-008.jpg"),
  join(outDir, "key-012.jpg"),
  join(outDir, "key-012.jpg"),
  join(outDir, "key-016.jpg"),
  join(outDir, "key-016.jpg"),
  join(alt, "orbit-day-02.jpg"),
  "assets/source/generated/verde-exterior-day.jpg",
];

mkdirSync(outDir, { recursive: true });
for (const [i, input] of frames.entries()) {
  const out = join(outDir, `frame-${String(i).padStart(3, "0")}.jpg`);
  await sharp(input).resize(1280, 720, { fit: "cover" }).jpeg({ quality: 90, mozjpeg: true }).toFile(out);
  console.log(out);
}
console.log(`Assembled ${frames.length} day orbit frames`);
