import type { InventoryProvider } from "../../platform/interfaces";
import { resolveUnitHotspots } from "../hotspots/geometry";
import { auditArchitecture } from "./architectureAudit";
import { formatIssues, layoutSchema, projectSchema, type Inventory, type Layout, type ProjectConfig, type Unit } from "./schema";

export interface LoadedProject {
  project: ProjectConfig;
  inventory: Inventory;
  units: ReadonlyMap<string, Unit>;
  layouts: ReadonlyMap<string, Layout>;
  /** Folder that holds the project's built media variants. */
  mediaBaseUrl: string;
  /** Non-fatal consistency problems, shown in the dev console and validation CLI. */
  warnings: string[];
}

export class ProjectLoadError extends Error {
  constructor(
    message: string,
    readonly kind: "not-found" | "invalid" | "network",
  ) {
    super(message);
  }
}

function withAssetVersion(url: string): string {
  const version = import.meta.env.VITE_ASSET_VERSION;
  if (!version) return url;
  return `${url}${url.includes("?") ? "&" : "?"}v=${encodeURIComponent(String(version))}`;
}

async function fetchJson(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(withAssetVersion(url), { cache: "no-cache" });
  } catch (error) {
    throw new ProjectLoadError(`Network error loading ${url}: ${String(error)}`, "network");
  }
  if (!response.ok) throw new ProjectLoadError(`Not found (${response.status}): ${url}`, "not-found");
  // SPA hosts and dev servers answer unknown paths with index.html and status 200.
  if (response.headers.get("content-type")?.includes("text/html")) throw new ProjectLoadError(`Not found: ${url}`, "not-found");
  try {
    return await response.json();
  } catch {
    throw new ProjectLoadError(`Not valid JSON: ${url}`, "invalid");
  }
}

/** Cross-checks that depend on inventory and layouts, not only on the project file. */
export function crossValidate(project: ProjectConfig, inventory: Inventory, layouts: ReadonlyMap<string, Layout>): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const typeIds = new Set(project.apartmentTypes.map((type) => type.id));
  const unitIds = new Set(inventory.units.map((unit) => unit.id));
  for (const unit of inventory.units) {
    if (!typeIds.has(unit.apartmentType)) errors.push(`Unit ${unit.id} uses unknown apartment type "${unit.apartmentType}"`);
  }
  for (const type of project.apartmentTypes) {
    const layout = layouts.get(type.layout);
    if (!layout) continue;
    const roomIds = new Set(layout.rooms.map((room) => room.id));
    for (const roomId of Object.keys(type.rooms)) {
      if (!roomIds.has(roomId)) errors.push(`Apartment type ${type.id} has a scene for "${roomId}", which is not a room in layout ${layout.id}`);
    }
  }
  for (const scene of project.scenes) {
    if (scene.type === "EXTERIOR") {
      for (const variant of scene.variants) {
        const shapes = [variant.hotspots, ...Object.values(variant.frameHotspots ?? {})].flatMap((entry) => resolveUnitHotspots(entry));
        for (const shape of shapes) {
          if (!unitIds.has(shape.unitId)) errors.push(`Hotspot in ${scene.id}/${variant.id} points to unknown unit ${shape.unitId}`);
        }
        const covered = new Set(shapes.map((shape) => shape.unitId));
        const missing = inventory.units.filter((unit) => !covered.has(unit.id)).map((unit) => unit.id);
        if (missing.length) warnings.push(`Variant ${scene.id}/${variant.id} has no facade hotspot for: ${missing.join(", ")}`);
      }
    }
    if ((scene.type === "APARTMENT_PLAN" || scene.type === "APARTMENT_DOLLHOUSE") && scene.rooms.length) {
      const type = project.apartmentTypes.find((entry) => entry.id === scene.apartmentType);
      for (const room of scene.rooms) {
        if (type && !type.rooms[room.roomId]) errors.push(`Scene ${scene.id} has a hotspot for room "${room.roomId}" without an interior scene`);
        if (scene.type === "APARTMENT_DOLLHOUSE" && !room.polygon && !room.anchor) errors.push(`Dollhouse ${scene.id} room "${room.roomId}" needs a polygon or anchor`);
      }
      if (scene.type === "APARTMENT_PLAN" && !scene.layoutFrame && scene.rooms.some((room) => !room.polygon)) {
        errors.push(`Plan ${scene.id} needs a layoutFrame to derive room hotspots from the layout`);
      }
    }
  }
  return { errors, warnings };
}

/** Loads, validates and links a project definition. One code path for every customer project. */
export class ProjectConfigurationManager {
  constructor(
    private readonly baseUrl: string,
    private readonly inventoryProvider: (url: string) => InventoryProvider,
    private readonly mediaBaseOverride?: string,
  ) {}

  async load(projectId: string): Promise<LoadedProject> {
    if (!/^[a-z0-9-]+$/.test(projectId)) throw new ProjectLoadError(`Invalid project id "${projectId}"`, "invalid");
    const root = `${this.baseUrl}projects/${projectId}`;
    const parsed = projectSchema.safeParse(await fetchJson(`${root}/project.json`));
    if (!parsed.success) throw new ProjectLoadError(`Invalid project configuration: ${formatIssues(parsed.error)}`, "invalid");
    const project = parsed.data;
    if (project.id !== projectId) throw new ProjectLoadError(`project.json declares id "${project.id}", expected "${projectId}"`, "invalid");

    const layoutEntries = await Promise.all(
      Object.entries(project.layouts).map(async ([id, path]) => {
        const layout = layoutSchema.safeParse(await fetchJson(`${root}/${path}`));
        if (!layout.success) throw new ProjectLoadError(`Invalid layout ${id}: ${formatIssues(layout.error)}`, "invalid");
        return [id, layout.data] as const;
      }),
    );
    const layouts = new Map(layoutEntries);

    let inventory: Inventory;
    try {
      inventory = await this.inventoryProvider(withAssetVersion(`${root}/${project.inventory}`)).load(projectId);
    } catch (error) {
      throw new ProjectLoadError(error instanceof Error ? error.message : String(error), "invalid");
    }

    const { errors, warnings } = crossValidate(project, inventory, layouts);
    if (errors.length) throw new ProjectLoadError(`Inconsistent project: ${errors.join("; ")}`, "invalid");

    const units = new Map(inventory.units.map((unit) => [unit.id, unit]));
    const architecture = auditArchitecture(project, layouts, units);
    for (const finding of architecture) {
      const line = `[${finding.code}] ${finding.apartmentType}${finding.roomId ? "/" + finding.roomId : ""}: ${finding.message}`;
      if (finding.severity === "error") errors.push(line);
      else warnings.push(line);
    }
    if (errors.length) throw new ProjectLoadError(`Inconsistent project: ${errors.join("; ")}`, "invalid");

    return {
      project,
      inventory,
      units,
      layouts,
      mediaBaseUrl: this.mediaBaseOverride ? `${this.mediaBaseOverride.replace(/\/$/, "")}/${projectId}` : `${root}/media`,
      warnings,
    };
  }
}
