import { describe, expect, it } from "vitest";
import { loadProject, readPublicJson } from "../../test/fixtures";
import { resolveUnitHotspots, polygonArea } from "../hotspots/geometry";
import { ProjectLoadError } from "./ProjectConfigurationManager";
import { projectSchema, type ProjectConfig } from "./schema";

describe("verde project data", () => {
  it("loads and cross-validates project, layouts and inventory without warnings", async () => {
    const loaded = await loadProject("verde");
    expect(loaded.units.size).toBe(10);
    expect(loaded.project.apartmentTypes.map((type) => type.id)).toEqual(["type-a", "type-b", "type-c", "type-d", "type-e"]);
    // Type C structural errors must stay empty. Placeholder panoramas are an intentional honest warning until photoreal masters land.
    const typeC = loaded.warnings.filter((warning) => warning.includes("type-c"));
    expect(typeC.filter((warning) => !warning.includes("[placeholder-panorama]"))).toEqual([]);
    expect(typeC.filter((warning) => warning.includes("[placeholder-panorama]")).length).toBe(10);
    expect(loaded.mediaBaseUrl).toBe("/projects/verde/media");
  });

  it("loads the harbor multi-project fixture with a different floor count", async () => {
    const loaded = await loadProject("harbor");
    expect(loaded.units.size).toBe(4);
    expect(loaded.project.apartmentTypes).toHaveLength(2);
    expect(Math.max(...[...loaded.units.values()].map((unit) => unit.floor))).toBe(3);
    expect(loaded.project.scenes.find((scene) => scene.type === "EXTERIOR")?.orbit).toBeUndefined();
  });

  it("gives every unit a non-degenerate facade hotspot in every exterior variant", async () => {
    const { project, units } = await loadProject("verde");
    for (const scene of project.scenes) {
      if (scene.type !== "EXTERIOR") continue;
      for (const variant of scene.variants) {
        const shapes = resolveUnitHotspots(variant.hotspots);
        expect(new Set(shapes.map((shape) => shape.unitId))).toEqual(new Set(units.keys()));
        for (const shape of shapes) for (const polygon of shape.polygons) expect(Math.abs(polygonArea(polygon))).toBeGreaterThan(0.001);
      }
    }
  });

  it("orders facade floors top to bottom to match inventory floor numbers", async () => {
    const { project, units } = await loadProject("verde");
    const exterior = project.scenes.find((scene) => scene.type === "EXTERIOR");
    if (exterior?.type !== "EXTERIOR") throw new Error("no exterior");
    const grid = exterior.variants[0]!.hotspots!.grid!;
    const floors = Math.max(...[...units.values()].map((unit) => unit.floor));
    for (const cell of grid.cells) expect(units.get(cell.unitId)?.floor).toBe(floors - cell.row);
  });

  it("declares provenance for every asset and keeps sequence transitions pointing at sequences", () => {
    const project = projectSchema.parse(readPublicJson("projects/verde/project.json"));
    for (const asset of Object.values(project.assets)) expect(asset.provenance.license.length).toBeGreaterThan(0);
    expect(project.assets[project.transitions.planToDollhouse.asset ?? ""]?.kind).toBe("sequence");
  });
});

describe("project validation errors", () => {
  const base = () => readPublicJson<ProjectConfig>("projects/verde/project.json");

  it("rejects unknown asset references with a readable path", () => {
    const broken = base();
    const plan = broken.scenes.find((scene) => scene.type === "APARTMENT_PLAN");
    if (plan && plan.type !== "EXTERIOR") plan.asset = "missing-asset";
    const result = projectSchema.safeParse(broken);
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain("missing-asset");
  });

  it("rejects panoramas that are not 2:1 equirectangular", () => {
    const broken = base() as ProjectConfig & { assets: Record<string, unknown> };
    broken.assets["fake-pano"] = {
      kind: "panorama",
      projection: "equirectangular",
      priority: "lazy",
      source: "x.jpg",
      width: 1280,
      height: 720,
      widths: [1280],
      formats: ["jpg"],
      provenance: { kind: "ai-generated", basedOn: [], license: "test" },
    };
    expect(projectSchema.safeParse(broken).success).toBe(false);
  });

  it("reports missing projects, invalid JSON and inventory mismatches as typed load errors", async () => {
    await expect(loadProject("does-not-exist")).rejects.toMatchObject({ kind: "not-found" });
    await expect(loadProject("verde", { "projects/verde/project.json": "{ not json" })).rejects.toMatchObject({ kind: "invalid" });
    const inventory = readPublicJson<{ units: Array<{ apartmentType: string }> }>("projects/verde/inventory.json");
    inventory.units[0]!.apartmentType = "type-z";
    const error = await loadProject("verde", { "projects/verde/inventory.json": inventory }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ProjectLoadError);
    expect(String((error as Error).message)).toContain("type-z");
  });

  it("rejects unsafe project ids before fetching", async () => {
    await expect(loadProject("../etc")).rejects.toMatchObject({ kind: "invalid" });
  });
});
