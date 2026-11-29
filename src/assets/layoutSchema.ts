import { z } from "zod";

const rect = z
  .object({ minX: z.number(), maxX: z.number(), minZ: z.number(), maxZ: z.number() })
  .refine((value) => value.maxX > value.minX && value.maxZ > value.minZ, "Rect must have positive size");

const localized = z.object({ bg: z.string().min(1), en: z.string().min(1) });
const face = z.enum(["n", "s", "e", "w"]);

const opening = z.object({
  id: z.string().min(1),
  kind: z.enum(["window", "door", "passage", "entry"]),
  center: z.number(),
  width: z.number().positive(),
  sill: z.number().min(0),
  head: z.number().positive(),
  door: z
    .object({ hinge: z.enum(["start", "end"]), swing: z.union([z.literal(1), z.literal(-1)]), angle: z.number().min(0).max(Math.PI) })
    .optional(),
});

const wall = z.object({
  id: z.string().min(1),
  axis: z.enum(["x", "z"]),
  at: z.number(),
  from: z.number(),
  to: z.number(),
  thickness: z.number().positive(),
  cut: z.boolean(),
  openings: z.array(opening),
});

export const roomIds = ["living", "kitchen", "bedroom", "bathroom"] as const;
export type RoomId = (typeof roomIds)[number];

export const layoutSchema = z
  .object({
    id: z.string().min(1),
    name: localized,
    provenance: z.string().min(1),
    outline: rect,
    wallHeight: z.number().positive(),
    cutHeight: z.number().positive(),
    slabThickness: z.number().positive(),
    eyeHeight: z.number().positive(),
    bodyRadius: z.number().positive(),
    entryRoom: z.enum(roomIds),
    walls: z.array(wall).min(4),
    spaces: z
      .array(
        z.object({
          id: z.string().min(1),
          rect,
          floor: z.enum(["oak", "tiles"]),
          wallFinish: z.object({ material: z.literal("tiles"), height: z.number().positive() }).optional(),
          label: localized,
        }),
      )
      .min(1),
    rooms: z
      .array(
        z.object({
          id: z.enum(roomIds),
          space: z.string().min(1),
          rect,
          anchor: z.object({ position: z.tuple([z.number(), z.number()]), look: z.tuple([z.number(), z.number(), z.number()]) }),
        }),
      )
      .min(1),
    links: z.array(z.object({ id: z.string().min(1), opening: z.string().min(1), between: z.tuple([z.string(), z.string()]) })),
    cladding: z.array(
      z.object({
        id: z.string().min(1),
        axis: z.enum(["x", "z"]),
        at: z.number(),
        from: z.number(),
        to: z.number(),
        side: z.union([z.literal(1), z.literal(-1)]),
        height: z.number().positive(),
        depth: z.number().positive(),
        slat: z.number().positive(),
        gap: z.number().positive(),
      }),
    ),
    footprints: z.record(z.string(), z.tuple([z.number(), z.number(), z.number(), z.number()])),
    furniture: z.array(
      z.object({
        id: z.string().min(1),
        model: z.string().min(1),
        at: z.tuple([z.number(), z.number(), z.number()]),
        face,
        collide: z.boolean().optional(),
        cut: z.boolean().optional(),
      }),
    ),
    lights: z.array(
      z.object({
        id: z.string().min(1),
        at: z.tuple([z.number(), z.number(), z.number()]),
        color: z.string().min(1),
        intensity: z.number().min(0),
        distance: z.number().positive(),
      }),
    ),
    windowLight: z.object({ color: z.string().min(1), intensity: z.number().min(0) }),
    views: z.object({
      plan: z.object({ margin: z.number().positive() }),
      dollhouse: z.object({ azimuth: z.number(), polar: z.number().positive(), margin: z.number().positive(), targetY: z.number() }),
    }),
  })
  .superRefine((layout, ctx) => {
    const spaces = new Set(layout.spaces.map((space) => space.id));
    const openings = new Map(layout.walls.flatMap((item) => item.openings.map((entry) => [entry.id, entry] as const)));
    layout.rooms.forEach((room, index) => {
      if (!spaces.has(room.space)) ctx.addIssue({ code: "custom", message: `Unknown space ${room.space}`, path: ["rooms", index, "space"] });
    });
    if (!layout.rooms.some((room) => room.id === layout.entryRoom)) {
      ctx.addIssue({ code: "custom", message: "entryRoom must be one of the rooms", path: ["entryRoom"] });
    }
    layout.links.forEach((link, index) => {
      const target = openings.get(link.opening);
      if (!target || target.kind === "window" || target.kind === "entry") {
        ctx.addIssue({ code: "custom", message: `Link ${link.id} needs a walkable opening`, path: ["links", index, "opening"] });
      }
      for (const id of link.between) {
        if (!spaces.has(id)) ctx.addIssue({ code: "custom", message: `Unknown space ${id}`, path: ["links", index, "between"] });
      }
    });
    layout.walls.forEach((item, wallIndex) => {
      const length = item.to - item.from;
      item.openings.forEach((entry, openingIndex) => {
        const inside = entry.center - entry.width / 2 >= item.from && entry.center + entry.width / 2 <= item.to;
        if (!inside || entry.head > layout.wallHeight || entry.sill >= entry.head || length <= 0) {
          ctx.addIssue({ code: "custom", message: `Opening ${entry.id} does not fit wall ${item.id}`, path: ["walls", wallIndex, "openings", openingIndex] });
        }
      });
    });
    layout.furniture.forEach((item, index) => {
      if (item.collide !== false && !layout.footprints[item.model]) {
        ctx.addIssue({ code: "custom", message: `Colliding furniture ${item.id} needs a footprint for ${item.model}`, path: ["furniture", index, "model"] });
      }
    });
  });

export type Layout = z.infer<typeof layoutSchema>;
export type LayoutWall = Layout["walls"][number];
export type LayoutOpening = LayoutWall["openings"][number];
export type LayoutFurniture = Layout["furniture"][number];
export type LayoutRoom = Layout["rooms"][number];
export type LayoutSpace = Layout["spaces"][number];
