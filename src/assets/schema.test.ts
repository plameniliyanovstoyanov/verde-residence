import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { formatIssues, inventorySchema, manifestSchema } from "./schema";
import { layoutSchema } from "./layoutSchema";
import { loadProject } from "./loadProject";

const root = path.resolve(import.meta.dirname, "../..");
const readPublic = (relative: string): unknown => JSON.parse(readFileSync(path.join(root, "public", relative), "utf8"));

const localFetch = (async (input: string | URL | Request) => {
  const url = String(input);
  try {
    return new Response(readFileSync(path.join(root, "public", url)), { status: 200 });
  } catch {
    return new Response("missing", { status: 404 });
  }
}) as typeof fetch;

describe("project data", () => {
  it("accepts the verde manifest, inventory and layout through the loader", async () => {
    const project = await loadProject("verde", localFetch);
    expect(project.inventory.units).toHaveLength(12);
    expect(new Set(project.inventory.units.map((unit) => unit.id)).size).toBe(12);
    expect(Object.keys(project.layouts)).toEqual(["type-a"]);
  });

  it("rejects a manifest that names an unknown model", () => {
    const manifest = manifestSchema.parse(readPublic("projects/verde/manifest.json"));
    const broken = { ...manifest, building: { ...manifest.building, model: "not-a-key" } };
    const result = manifestSchema.safeParse(broken);
    expect(result.success).toBe(false);
    if (!result.success) expect(formatIssues(result.error)).toContain("not-a-key");
  });

  it("rejects sold units marked reservable", () => {
    const inventory = inventorySchema.parse(readPublic("projects/verde/inventory.json"));
    const units = inventory.units.map((unit) => (unit.id === "A302" ? { ...unit, reservable: true } : unit));
    expect(inventorySchema.safeParse({ ...inventory, units }).success).toBe(false);
  });

  it("rejects a layout opening that does not fit its wall and a link through a window", () => {
    const layout = layoutSchema.parse(readPublic("projects/verde/apartment-type-a.json"));
    const walls = layout.walls.map((wall) =>
      wall.id === "west" ? { ...wall, openings: wall.openings.map((opening) => ({ ...opening, width: 40 })) } : wall,
    );
    expect(layoutSchema.safeParse({ ...layout, walls }).success).toBe(false);
    const links = [...layout.links, { id: "bad", opening: "w-dining", between: ["living", "hall"] as [string, string] }];
    expect(layoutSchema.safeParse({ ...layout, links }).success).toBe(false);
  });

  it("fails loudly for the missing and invalid fixture projects", async () => {
    await expect(loadProject("invalid", localFetch)).rejects.toThrow();
  });
});
