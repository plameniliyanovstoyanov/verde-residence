import sharp from "sharp";
import { mkdirSync } from "node:fs";

const src = "assets/source/generated/panoramas/type-c/hall-flat.jpg";
const outDir = "public/projects/verde/media/type-c-hall";
mkdirSync(outDir, { recursive: true });
for (const width of [640, 1280]) {
  for (const format of ["jpg", "webp", "avif"]) {
    const out = `${outDir}/${width}.${format}`;
    let pipeline = sharp(src).resize({ width, kernel: "lanczos3" });
    if (format === "avif") pipeline = pipeline.avif({ quality: 52 });
    else if (format === "webp") pipeline = pipeline.webp({ quality: 80 });
    else pipeline = pipeline.jpeg({ quality: 84, mozjpeg: true });
    await pipeline.toFile(out);
    console.log(out);
  }
}
