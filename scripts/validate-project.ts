// Validates a project folder exactly as the app loads it, then checks that every built media file exists.
// Usage: npm run validate:project -- <projectId> [--no-media]
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { ProjectConfigurationManager, ProjectLoadError } from "../src/engine/config/ProjectConfigurationManager";
import type { AssetConfig } from "../src/engine/config/schema";
import { StaticInventoryProvider } from "../src/platform/adapters";

const args = process.argv.slice(2);
const projectId = args.find((arg) => !arg.startsWith("--")) ?? "verde";
const checkMedia = !args.includes("--no-media");
const publicDir = path.resolve(import.meta.dirname, "../public");

globalThis.fetch = (async (input: RequestInfo | URL) => {
  const file = path.join(publicDir, decodeURIComponent(new URL(String(input), "http://local/").pathname));
  if (!file.startsWith(publicDir) || !existsSync(file)) return new Response("", { status: 404 });
  return new Response(readFileSync(file), { status: 200 });
}) as typeof fetch;

function expectedFiles(id: string, asset: AssetConfig): string[] {
  if (asset.kind === "video") return asset.formats.map((format) => `${id}/video.${format}`);
  const files: string[] = [];
  for (const width of asset.widths) {
    for (const format of asset.formats) {
      if (asset.kind === "sequence") {
        for (let frame = 0; frame < asset.frames; frame += 1) files.push(`${id}/${String(frame).padStart(3, "0")}-${width}.${format}`);
      } else {
        files.push(`${id}/${width}.${format}`);
      }
    }
  }
  return files;
}

try {
  const loaded = await new ProjectConfigurationManager("/", (url) => new StaticInventoryProvider(url)).load(projectId);
  console.log(`✓ ${projectId}: configuration, ${loaded.layouts.size} layout(s) and ${loaded.units.size} unit(s) are valid`);
  for (const warning of loaded.warnings) console.warn(`  warning: ${warning}`);
  console.log(`  note: structural validation ≠ visual room approval — see docs/TYPE_C_AUDIT.md`);
  let missing = 0;
  if (checkMedia) {
    const mediaDir = path.join(publicDir, "projects", projectId, "media");
    for (const [id, asset] of Object.entries(loaded.project.assets)) {
      const absent = expectedFiles(id, asset).filter((file) => !existsSync(path.join(mediaDir, file)));
      if (absent.length) {
        missing += absent.length;
        console.error(`  ✗ ${id}: ${absent.length} media file(s) missing, e.g. ${absent[0]} (run npm run assets:build -- ${projectId})`);
      }
    }
    if (!missing) console.log(`✓ ${projectId}: all media variants are built`);
  }
  process.exitCode = missing ? 1 : 0;
} catch (error) {
  const kind = error instanceof ProjectLoadError ? ` [${error.kind}]` : "";
  console.error(`✗ ${projectId}${kind}: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
