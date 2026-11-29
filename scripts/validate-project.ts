import { readFile } from "node:fs/promises";
import path from "node:path";
import { loadProject } from "../src/assets/loadProject";
import { grossArea } from "../src/domain/apartment";

const projectId = process.argv[2] ?? "verde";
const publicRoot = path.resolve(import.meta.dirname, "..", "public");

const localFetch = (async (input: string | URL | Request) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.pathname : input.url;
  try {
    const body = await readFile(path.join(publicRoot, url.replace(/^\//, "")), "utf8");
    return new Response(body, { status: 200 });
  } catch {
    return new Response("missing", { status: 404 });
  }
}) as typeof fetch;

try {
  const project = await loadProject(projectId, localFetch);
  const layouts = Object.values(project.layouts).map((layout) => `${layout.id} ${grossArea(layout).toFixed(1)} m² gross, ${layout.furniture.length} furniture items`);
  console.log(`${project.manifest.projectId}: ${project.manifest.building.storeys.length} storeys, ${project.inventory.units.length} units`);
  for (const line of layouts) console.log(`  layout ${line}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
