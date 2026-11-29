import { formatIssues, inventorySchema, manifestSchema, type Inventory, type Manifest } from "./schema";
import { layoutSchema, type Layout } from "./layoutSchema";

export interface LoadedProject {
  manifest: Manifest;
  inventory: Inventory;
  layouts: Record<string, Layout>;
}

async function readJson(fetchImpl: typeof fetch, url: string, label: string): Promise<unknown> {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`${label} failed (${response.status})`);
  return response.json() as Promise<unknown>;
}

export async function loadProject(projectId: string, fetchImpl: typeof fetch = fetch): Promise<LoadedProject> {
  const [manifestJson, inventoryJson] = await Promise.all([
    readJson(fetchImpl, `/projects/${projectId}/manifest.json`, `Manifest ${projectId}`),
    readJson(fetchImpl, `/projects/${projectId}/inventory.json`, `Inventory ${projectId}`),
  ]);
  const manifestParsed = manifestSchema.safeParse(manifestJson);
  if (!manifestParsed.success) throw new Error(formatIssues(manifestParsed.error));
  const inventoryParsed = inventorySchema.safeParse(inventoryJson);
  if (!inventoryParsed.success) throw new Error(formatIssues(inventoryParsed.error));
  const manifest = manifestParsed.data;
  const inventory = inventoryParsed.data;
  if (inventory.projectId !== manifest.projectId) throw new Error("Inventory project id does not match the manifest");
  const layouts: Record<string, Layout> = {};
  await Promise.all(
    Object.entries(manifest.apartment.layouts).map(async ([id, url]) => {
      const parsed = layoutSchema.safeParse(await readJson(fetchImpl, url, `Layout ${id}`));
      if (!parsed.success) throw new Error(`Layout ${id}: ${formatIssues(parsed.error)}`);
      for (const furniture of parsed.data.furniture) {
        if (!manifest.models[furniture.model]) throw new Error(`Layout ${id}: unknown model ${furniture.model}`);
      }
      layouts[id] = parsed.data;
    }),
  );
  for (const unit of inventory.units) {
    if (!layouts[unit.layout]) throw new Error(`Unit ${unit.id} uses unknown layout ${unit.layout}`);
  }
  return { manifest, inventory, layouts };
}

export function modelUrl(manifest: Manifest, key: string): string {
  const url = manifest.models[key];
  if (!url) throw new Error(`Missing model URL for ${key}`);
  return url;
}

export function layoutModelKeys(layout: Layout, door: string): string[] {
  return [...new Set([...layout.furniture.map((item) => item.model), door])];
}
