// Builds responsive, CDN-ready media variants for a project from its master files.
// Reads public/projects/<id>/project.json; writes public/projects/<id>/media/<assetId>/...
// Never upscales beyond the master resolution. Usage: node scripts/build-media.mjs <projectId> [--force]
import sharp from "sharp";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, copyFileSync } from "node:fs";
import { join, resolve } from "node:path";

const projectId = process.argv[2];
const force = process.argv.includes("--force");
if (!projectId) {
  console.error("Usage: node scripts/build-media.mjs <projectId> [--force]");
  process.exit(1);
}
const root = resolve(".");
const projectDir = join(root, "public", "projects", projectId);
const project = JSON.parse(readFileSync(join(projectDir, "project.json"), "utf8"));
const outRoot = join(projectDir, "media");
const QUALITY = { avif: 52, webp: 80, jpg: 84 };
const report = [];

function encoder(pipeline, format) {
  if (format === "avif") return pipeline.avif({ quality: QUALITY.avif, effort: 5 });
  if (format === "webp") return pipeline.webp({ quality: QUALITY.webp, effort: 5 });
  return pipeline.jpeg({ quality: QUALITY.jpg, mozjpeg: true, progressive: true });
}

async function variant(input, output, width, format) {
  if (!force && existsSync(output) && statSync(output).mtimeMs >= statSync(input).mtimeMs) return statSync(output).size;
  const meta = await sharp(input).metadata();
  const target = Math.min(width, meta.width);
  await encoder(sharp(input).resize({ width: target, kernel: "lanczos3" }), format).toFile(output);
  return statSync(output).size;
}

for (const [id, asset] of Object.entries(project.assets)) {
  const outDir = join(outRoot, id);
  mkdirSync(outDir, { recursive: true });
  const source = join(root, asset.source);
  if (!existsSync(source)) {
    console.error(`MISSING master for ${id}: ${asset.source}`);
    process.exitCode = 2;
    continue;
  }
  if (asset.kind === "video") {
    for (const format of asset.formats) {
      const input = source.replace(/\.[a-z0-9]+$/, `.${format}`);
      if (existsSync(input)) copyFileSync(input, join(outDir, `video.${format}`));
      else console.warn(`No ${format} master for video ${id}; encode externally (see docs/ASSET_PIPELINE.md).`);
    }
    continue;
  }
  const frames =
    asset.kind === "sequence"
      ? readdirSync(source)
          .filter((f) => /\.(jpe?g|png|webp)$/i.test(f) && !/^key-/i.test(f))
          .sort()
          .map((f) => join(source, f))
      : [source];
  if (asset.kind === "sequence" && frames.length !== asset.frames) {
    console.error(`Sequence ${id} declares ${asset.frames} frames but ${frames.length} were found`);
    process.exitCode = 2;
  }
  const meta = await sharp(frames[0]).metadata();
  if (meta.width !== asset.width || meta.height !== asset.height) {
    console.warn(`${id}: declared ${asset.width}x${asset.height}, master is ${meta.width}x${meta.height}`);
  }
  let bytes = 0;
  for (const [index, frame] of frames.entries()) {
    for (const width of asset.widths) {
      for (const format of asset.formats) {
        const name = asset.kind === "sequence" ? `${String(index).padStart(3, "0")}-${width}.${format}` : `${width}.${format}`;
        bytes += await variant(frame, join(outDir, name), width, format);
      }
    }
  }
  const { data } = await sharp(frames[0]).extract({ left: 4, top: 4, width: 8, height: 8 }).raw().toBuffer({ resolveWithObject: true });
  const corner = `#${[0, 1, 2].map((c) => data[c].toString(16).padStart(2, "0")).join("")}`;
  report.push({ id, kind: asset.kind, files: frames.length * asset.widths.length * asset.formats.length, kb: Math.round(bytes / 1024), corner });
}
writeFileSync(join(outRoot, "build-report.json"), JSON.stringify({ projectId, builtAt: new Date().toISOString(), assets: report }, null, 2));
console.table(report);
