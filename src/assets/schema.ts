import { z } from "zod";

const vec3 = z.tuple([z.number(), z.number(), z.number()]);

const textureSet = z.object({
  color: z.string().min(1),
  normal: z.string().min(1),
  orm: z.string().min(1),
  tile: z.number().positive(),
});

const exteriorLight = z.object({
  url: z.string().min(1),
  direction: vec3,
  color: z.string().min(1),
  intensity: z.number(),
  windowGlow: z.number().min(0),
  fog: z.string().min(1),
});

const repeatSchema = z.object({
  axis: z.enum(["x", "z"]),
  count: z.number().int().positive(),
  step: z.number(),
});

export const manifestSchema = z
  .object({
    projectId: z.string().min(1),
    title: z.string().min(1),
    demo: z.literal(true),
    disclaimer: z.string().min(1),
    models: z.record(z.string(), z.string().min(1)),
    building: z.object({
      model: z.string().min(1),
      rotationY: z.number(),
      storeys: z.array(z.object({ id: z.string().regex(/^F0[1-6]$/), index: z.number().int().positive() })).min(1),
    }),
    lighting: z.object({
      day: exteriorLight,
      night: exteriorLight,
      studio: z.object({
        url: z.string().min(1),
        background: z.string().min(1),
        direction: vec3,
        color: z.string().min(1),
        intensity: z.number(),
      }),
    }),
    site: z.object({
      groundSize: z.number().positive(),
      plaza: z.object({ minX: z.number(), maxX: z.number(), minZ: z.number(), maxZ: z.number() }),
      /** Hero orbit around the building centre: azimuth from +z towards +x, polar from straight up, distance in metres. */
      view: z.object({ azimuth: z.number(), polar: z.number().positive(), distance: z.number().positive(), targetHeight: z.number().min(0).max(1) }),
    }),
    materials: z.object({
      grass: textureSet,
      paving: textureSet,
      oak: textureSet,
      plaster: textureSet,
      tiles: textureSet,
    }),
    apartment: z.object({
      layouts: z.record(z.string(), z.string().min(1)),
      door: z.string().min(1),
    }),
    context: z.array(
      z.object({
        id: z.string().min(1),
        model: z.string().min(1),
        position: vec3,
        rotationY: z.number(),
        scale: z.number().positive().optional(),
        repeat: repeatSchema.optional(),
      }),
    ),
    people: z.array(
      z.object({
        id: z.string().min(1),
        model: z.string().min(1),
        position: vec3,
        rotationY: z.number(),
        animation: z.string().optional(),
        patrol: z
          .object({ axis: z.enum(["x", "z"]), min: z.number(), max: z.number(), speed: z.number().positive() })
          .optional(),
      }),
    ),
    lamps: z.array(
      z.object({
        id: z.string().min(1),
        model: z.string().min(1),
        position: vec3,
        rotationY: z.number(),
        light: vec3,
        color: z.string().min(1),
        intensity: z.number(),
        distance: z.number().positive(),
      }),
    ),
  })
  .superRefine((manifest, ctx) => {
    const known = new Set(Object.keys(manifest.models));
    const requireKey = (key: string, path: (string | number)[]) => {
      if (!known.has(key)) {
        ctx.addIssue({ code: "custom", message: `Unknown model key "${key}"`, path });
      }
    };
    requireKey(manifest.building.model, ["building", "model"]);
    requireKey(manifest.apartment.door, ["apartment", "door"]);
    manifest.context.forEach((item, index) => requireKey(item.model, ["context", index, "model"]));
    manifest.people.forEach((item, index) => requireKey(item.model, ["people", index, "model"]));
    manifest.lamps.forEach((item, index) => requireKey(item.model, ["lamps", index, "model"]));
    const indexes = manifest.building.storeys.map((storey) => storey.index);
    if (new Set(indexes).size !== indexes.length) {
      ctx.addIssue({ code: "custom", message: "Storey indexes must be unique", path: ["building", "storeys"] });
    }
  });

export const unitSchema = z
  .object({
    id: z.string().regex(/^A[1-6]0[12]$/),
    floorId: z.string().regex(/^F0[1-6]$/),
    layout: z.string().min(1),
    status: z.enum(["available", "reserved", "sold"]),
    areaSqm: z.number().positive(),
    rooms: z.number().int().positive(),
    priceEur: z.number().positive(),
    orientation: z.string().min(1),
    reservable: z.boolean(),
    demo: z.literal(true),
    layoutNote: z.string().min(1),
  })
  .superRefine((unit, ctx) => {
    if (unit.reservable !== (unit.status !== "sold")) {
      ctx.addIssue({ code: "custom", message: `${unit.id} reservable flag must follow status`, path: ["reservable"] });
    }
    if (unit.floorId !== `F0${unit.id[1]}`) {
      ctx.addIssue({ code: "custom", message: `${unit.id} does not match ${unit.floorId}`, path: ["floorId"] });
    }
  });

export const inventorySchema = z.object({
  projectId: z.string().min(1),
  demo: z.literal(true),
  currency: z.literal("EUR"),
  units: z.array(unitSchema).min(2),
});

export type Manifest = z.infer<typeof manifestSchema>;
export type Inventory = z.infer<typeof inventorySchema>;
export type UnitRecord = z.infer<typeof unitSchema>;

export function formatIssues(error: z.ZodError): string {
  return error.issues.map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`).join("; ");
}
