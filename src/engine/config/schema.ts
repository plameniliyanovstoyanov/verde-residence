import { z } from "zod";

/** Normalised image coordinate: [x, y], each 0..1 of the asset's intrinsic width/height. */
const point = z.tuple([z.number().min(-0.05).max(1.05), z.number().min(-0.05).max(1.05)]);
export const polygonSchema = z.array(point).min(3);

/** Text keyed by locale code. The project's default locale must always be present. */
export const localizedSchema = z.record(z.string(), z.string());

export const sceneTypes = ["EXTERIOR", "APARTMENT_PLAN", "APARTMENT_DOLLHOUSE", "INTERIOR_ROOM", "PANORAMA"] as const;
export type SceneType = (typeof sceneTypes)[number];

const provenanceSchema = z.object({
  kind: z.enum(["ai-generated", "rendered", "photographed", "test-pattern", "placeholder"]),
  tool: z.string().optional(),
  basedOn: z.array(z.string()).default([]),
  license: z.string(),
  note: z.string().optional(),
});

const imageAssetSchema = z.object({
  kind: z.literal("image"),
  /** Repository-relative master file consumed by `npm run assets:build`. */
  source: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  widths: z.array(z.number().int().positive()).min(1),
  formats: z.array(z.enum(["avif", "webp", "jpg"])).min(1),
  /** hero: blocks first paint; next: prefetched after hero; lazy: on demand. */
  priority: z.enum(["hero", "next", "lazy"]).default("lazy"),
  /** CSS object-position style focal point used for cover cropping on narrow screens. */
  focus: point.default([0.5, 0.5]),
  provenance: provenanceSchema,
});

const sequenceAssetSchema = z.object({
  kind: z.literal("sequence"),
  source: z.string().min(1),
  frames: z.number().int().min(2),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  widths: z.array(z.number().int().positive()).min(1),
  formats: z.array(z.enum(["avif", "webp", "jpg"])).min(1),
  priority: z.enum(["hero", "next", "lazy"]).default("lazy"),
  focus: point.default([0.5, 0.5]),
  provenance: provenanceSchema,
});

const videoAssetSchema = z.object({
  kind: z.literal("video"),
  source: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  formats: z.array(z.enum(["webm", "mp4"])).min(1),
  priority: z.enum(["hero", "next", "lazy"]).default("lazy"),
  focus: point.default([0.5, 0.5]),
  provenance: provenanceSchema,
});

const panoramaAssetSchema = z.object({
  kind: z.literal("panorama"),
  projection: z.literal("equirectangular"),
  source: z.string().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  widths: z.array(z.number().int().positive()).min(1),
  formats: z.array(z.enum(["avif", "webp", "jpg"])).min(1),
  priority: z.enum(["hero", "next", "lazy"]).default("lazy"),
  provenance: provenanceSchema,
});

export const assetSchema = z
  .discriminatedUnion("kind", [imageAssetSchema, sequenceAssetSchema, videoAssetSchema, panoramaAssetSchema])
  .superRefine((asset, ctx) => {
    if (asset.kind === "panorama" && Math.abs(asset.width / asset.height - 2) > 0.01) {
      ctx.addIssue({ code: "custom", message: "Equirectangular panoramas must have a 2:1 aspect ratio", path: ["width"] });
    }
  });

/**
 * Facade grid: x stations across the facade and, per floor line, the y of that line at every station.
 * A cell spans two consecutive lines (a storey) between two stations; perspective is captured by varying y.
 */
export const facadeGridSchema = z.object({
  stations: z.array(z.number()).min(2),
  lines: z.array(z.array(z.number())).min(2),
  cells: z.array(
    z.object({
      unitId: z.string().min(1),
      /** Index of the upper floor line; the storey spans lines[row]..lines[row + 1]. */
      row: z.number().int().min(0),
      spans: z.array(z.tuple([z.number().int().min(0), z.number().int().min(0)])).min(1),
    }),
  ),
});

const unitHotspotsSchema = z.object({
  grid: facadeGridSchema.optional(),
  polygons: z.array(z.object({ unitId: z.string().min(1), polygon: polygonSchema })).default([]),
});

const variantSchema = z.object({
  id: z.string().min(1),
  label: localizedSchema,
  asset: z.string().min(1),
  hotspots: unitHotspotsSchema.optional(),
  /** For image sequences: hotspots per frame index; missing frames inherit the nearest defined frame. */
  frameHotspots: z.record(z.string(), unitHotspotsSchema).optional(),
});

const roomHotspotSchema = z.object({
  roomId: z.string().min(1),
  polygon: polygonSchema.optional(),
  /** Marker anchor; defaults to the polygon centroid. */
  anchor: point.optional(),
});

const transitionRefSchema = z.object({
  kind: z.enum(["crossfade", "zoom", "push", "sequence", "video"]),
  durationMs: z.number().int().positive(),
  asset: z.string().optional(),
  /** Play the sequence backwards (e.g. dollhouse back to plan). */
  reverse: z.boolean().optional(),
});

const sceneBase = {
  id: z.string().min(1),
  title: localizedSchema.optional(),
};

const facadeIdSchema = z.enum(["N", "NE", "E", "SE", "S", "SW", "W", "NW"]);

const exteriorOrbitSchema = z.object({
  /** Prefer sequence assets on variants; still images remain valid for single-angle projects. */
  primaryFrame: z.number().int().min(0).default(0),
  /** Apartment picking is enabled within this ring-distance of a frameHotspots key. */
  selectionRadius: z.number().int().min(0).default(2),
  pixelsPerFrame: z.number().positive().default(28),
  /** Explicit keyframes that carry hotspot maps; defaults to primaryFrame only. */
  selectionFrames: z.array(z.number().int().min(0)).optional(),
  /** Production target for a full cinematic orbit (typically 120–240). */
  targetFrameCount: z.number().int().min(12).max(360).default(180),
  /** Honest status until a consistent full orbit ships. */
  completeness: z.enum(["partial", "complete"]).default("partial"),
  /** Camera azimuth at frame 0 (degrees). */
  startAzimuthDeg: z.number().default(225),
  /** Optional automatic cinematic orbit (revolutions per minute). */
  autoOrbitRpm: z.number().min(0).max(4).default(0),
  facadeHalfAngleDeg: z.number().positive().max(120).default(78),
});

const exteriorSceneSchema = z.object({
  ...sceneBase,
  type: z.literal("EXTERIOR"),
  variants: z.array(variantSchema).min(1),
  defaultVariant: z.string().min(1),
  zoom: z.object({ min: z.number().positive().default(1), max: z.number().positive().default(2) }).default({ min: 1, max: 2 }),
  orbit: exteriorOrbitSchema.optional(),
});

const apartmentSceneSchema = z.object({
  ...sceneBase,
  type: z.enum(["APARTMENT_PLAN", "APARTMENT_DOLLHOUSE"]),
  apartmentType: z.string().min(1),
  asset: z.string().min(1),
  /** Studio presentations are letterboxed on the theme ivory so the apartment is never cropped. */
  fit: z.enum(["cover", "contain"]).default("contain"),
  /** Normalised [x0, y0, x1, y1] that must stay visible; contain-fit scales to this region, not the whole image. */
  region: z.tuple([z.number(), z.number(), z.number(), z.number()]).default([0, 0, 1, 1]),
  /** Plan only: normalised image rect [x0, y0, x1, y1] of the layout outline, so rooms map from metres. */
  layoutFrame: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  rooms: z.array(roomHotspotSchema).default([]),
});

const roomLinkSchema = z.object({
  /** Room id within the same apartment type. */
  to: z.string().min(1),
  /** Where the doorway / direction marker sits in the room image. */
  anchor: point,
});

/** Door / passage hotspot on an equirectangular panorama (degrees). */
const panoramaHotspotSchema = z.object({
  id: z.string().min(1),
  to: z.string().min(1),
  kind: z.enum(["door", "passage", "terrace", "return"]).default("door"),
  yawDeg: z.number(),
  pitchDeg: z.number().default(0),
  label: localizedSchema.optional(),
});

const interiorSceneSchema = z.object({
  ...sceneBase,
  type: z.literal("INTERIOR_ROOM"),
  apartmentType: z.string().min(1),
  roomId: z.string().min(1),
  asset: z.string().min(1),
  /** Optional linked PANORAMA scene asset id; preferred when present. */
  panorama: z.string().optional(),
  links: z.array(roomLinkSchema).default([]),
});

const panoramaSceneSchema = z.object({
  ...sceneBase,
  type: z.literal("PANORAMA"),
  apartmentType: z.string().min(1),
  roomId: z.string().min(1),
  asset: z.string().min(1),
  initialYawDeg: z.number().default(0),
  initialPitchDeg: z.number().default(0),
  /** Doorway / passage hotspots in panorama space. */
  hotspots: z.array(panoramaHotspotSchema).default([]),
});

export const sceneSchema = z.discriminatedUnion("type", [exteriorSceneSchema, apartmentSceneSchema, interiorSceneSchema, panoramaSceneSchema]);

const designCollectionSchema = z.enum([
  "japandi",
  "contemporary-luxury",
  "scandinavian",
  "modern-urban",
  "premium-natural",
]);

const apartmentTypeSchema = z.object({
  id: z.string().min(1),
  name: localizedSchema,
  layout: z.string().min(1),
  plan: z.string().min(1),
  dollhouse: z.string().optional(),
  entryRoom: z.string().min(1),
  /** Bedrooms only (studio = 0). Inventory `rooms` may still include living spaces. */
  bedrooms: z.number().int().min(0).max(8).optional(),
  /** Reusable interior design collection for this layout. */
  designCollection: designCollectionSchema.optional(),
  /** roomId -> INTERIOR_ROOM scene id */
  rooms: z.record(z.string(), z.string()),
  /** Optional mirrored sibling type used by inventory instances. */
  mirroredOf: z.string().optional(),
  /** Per-type transition overrides (e.g. plan↔dollhouse sequence unique to this layout). */
  transitions: z
    .object({
      planToDollhouse: transitionRefSchema.optional(),
      dollhouseToPlan: transitionRefSchema.optional(),
    })
    .optional(),
  disclosure: localizedSchema,
});

export const projectSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().regex(/^[a-z0-9-]+$/),
    demo: z.boolean(),
    branding: z.object({
      name: z.string().min(1),
      tagline: localizedSchema,
      wordmark: z.string().min(1),
      hero: z.object({ eyebrow: localizedSchema, title: localizedSchema, body: localizedSchema }),
      theme: z.object({
        ink: z.string(),
        ivory: z.string(),
        accent: z.string(),
        available: z.string(),
        reserved: z.string(),
        sold: z.string(),
      }),
    }),
    locales: z.object({ default: z.string().min(2), available: z.array(z.string().min(2)).min(1) }),
    contact: z.object({ phone: z.string(), email: z.string(), office: localizedSchema }),
    disclosure: localizedSchema,
    inventory: z.string().min(1),
    layouts: z.record(z.string(), z.string().min(1)),
    assets: z.record(z.string(), assetSchema),
    apartmentTypes: z.array(apartmentTypeSchema).min(1),
    scenes: z.array(sceneSchema).min(1),
    entryScene: z.string().min(1),
    transitions: z.object({
      exteriorToPlan: transitionRefSchema,
      planToDollhouse: transitionRefSchema,
      dollhouseToPlan: transitionRefSchema,
      apartmentToRoom: transitionRefSchema,
      roomToRoom: transitionRefSchema,
      back: transitionRefSchema,
    }),
  })
  .superRefine((project, ctx) => {
    const assets = new Set(Object.keys(project.assets));
    const scenes = new Map(project.scenes.map((scene) => [scene.id, scene]));
    const needAsset = (id: string | undefined, path: (string | number)[]) => {
      if (id && !assets.has(id)) ctx.addIssue({ code: "custom", message: `Unknown asset "${id}"`, path });
    };
    const needScene = (id: string, path: (string | number)[]) => {
      if (!scenes.has(id)) ctx.addIssue({ code: "custom", message: `Unknown scene "${id}"`, path });
    };
    if (!project.locales.available.includes(project.locales.default)) {
      ctx.addIssue({ code: "custom", message: "Default locale must be listed in available locales", path: ["locales"] });
    }
    if (new Set(project.scenes.map((scene) => scene.id)).size !== project.scenes.length) {
      ctx.addIssue({ code: "custom", message: "Scene ids must be unique", path: ["scenes"] });
    }
    needScene(project.entryScene, ["entryScene"]);
    if (scenes.get(project.entryScene)?.type !== "EXTERIOR") {
      ctx.addIssue({ code: "custom", message: "Entry scene must be an EXTERIOR scene", path: ["entryScene"] });
    }
    project.scenes.forEach((scene, index) => {
      if (scene.type === "EXTERIOR") {
        scene.variants.forEach((variant, v) => needAsset(variant.asset, ["scenes", index, "variants", v, "asset"]));
        if (!scene.variants.some((variant) => variant.id === scene.defaultVariant)) {
          ctx.addIssue({ code: "custom", message: `Unknown default variant "${scene.defaultVariant}"`, path: ["scenes", index] });
        }
      } else {
        needAsset(scene.asset, ["scenes", index, "asset"]);
      }
      if (scene.type !== "EXTERIOR" && !project.apartmentTypes.some((type) => type.id === scene.apartmentType)) {
        ctx.addIssue({ code: "custom", message: `Unknown apartment type "${scene.apartmentType}"`, path: ["scenes", index, "apartmentType"] });
      }
      if (scene.type === "INTERIOR_ROOM") {
        const type = project.apartmentTypes.find((entry) => entry.id === scene.apartmentType);
        scene.links.forEach((link, l) => {
          if (type && !type.rooms[link.to]) ctx.addIssue({ code: "custom", message: `Link to unknown room "${link.to}"`, path: ["scenes", index, "links", l, "to"] });
        });
        needAsset(scene.panorama, ["scenes", index, "panorama"]);
        if (scene.panorama && project.assets[scene.panorama]?.kind !== "panorama") {
          ctx.addIssue({ code: "custom", message: `Asset "${scene.panorama}" is not an equirectangular panorama`, path: ["scenes", index, "panorama"] });
        }
      }
      if (scene.type === "PANORAMA") {
        if (project.assets[scene.asset]?.kind !== "panorama") {
          ctx.addIssue({ code: "custom", message: `PANORAMA scene needs a panorama asset`, path: ["scenes", index, "asset"] });
        }
        const type = project.apartmentTypes.find((entry) => entry.id === scene.apartmentType);
        scene.hotspots.forEach((hotspot, h) => {
          const hasPano = project.scenes.some(
            (entry) => entry.type === "PANORAMA" && entry.apartmentType === scene.apartmentType && entry.roomId === hotspot.to,
          );
          const hasFlat = Boolean(type?.rooms[hotspot.to]);
          if (!hasPano && !hasFlat) {
            ctx.addIssue({
              code: "custom",
              message: `Hotspot target room "${hotspot.to}" has no scene`,
              path: ["scenes", index, "hotspots", h, "to"],
            });
          }
          if (Math.abs(hotspot.pitchDeg) > 85) {
            ctx.addIssue({ code: "custom", message: "Hotspot pitchDeg must be within ±85", path: ["scenes", index, "hotspots", h, "pitchDeg"] });
          }
        });
      }
    });
    project.apartmentTypes.forEach((type, index) => {
      if (!project.layouts[type.layout]) ctx.addIssue({ code: "custom", message: `Unknown layout "${type.layout}"`, path: ["apartmentTypes", index, "layout"] });
      needScene(type.plan, ["apartmentTypes", index, "plan"]);
      if (type.dollhouse) needScene(type.dollhouse, ["apartmentTypes", index, "dollhouse"]);
      Object.entries(type.rooms).forEach(([roomId, sceneId]) => needScene(sceneId, ["apartmentTypes", index, "rooms", roomId]));
      if (!type.rooms[type.entryRoom]) ctx.addIssue({ code: "custom", message: `Entry room "${type.entryRoom}" has no scene`, path: ["apartmentTypes", index, "entryRoom"] });
    });
    for (const [key, transition] of Object.entries(project.transitions)) {
      if (transition.kind === "sequence" || transition.kind === "video") {
        needAsset(transition.asset, ["transitions", key, "asset"]);
        const kind = transition.asset ? project.assets[transition.asset]?.kind : undefined;
        if (kind && kind !== transition.kind) ctx.addIssue({ code: "custom", message: `Transition asset must be a ${transition.kind}`, path: ["transitions", key] });
      }
    }
  });

export const layoutSchema = z.object({
  id: z.string().min(1),
  name: localizedSchema,
  provenance: z.string().min(1),
  units: z.literal("m"),
  outline: z.object({ width: z.number().positive(), depth: z.number().positive() }),
  ceilingHeight: z.number().positive(),
  rooms: z
    .array(
      z.object({
        id: z.string().min(1),
        kind: z.enum(["living", "kitchen", "bedroom", "bathroom", "entrance", "balcony", "study", "dining", "other"]),
        label: localizedSchema,
        rect: z.tuple([z.number(), z.number(), z.number().positive(), z.number().positive()]),
        outdoor: z.boolean().optional(),
      }),
    )
    .min(1),
  openings: z.array(
    z.object({ id: z.string(), kind: z.string(), wall: z.string(), at: z.tuple([z.number(), z.number()]), width: z.number().positive(), rooms: z.array(z.string()) }).passthrough(),
  ),
  walls: z.array(z.object({ id: z.string(), from: z.tuple([z.number(), z.number()]), to: z.tuple([z.number(), z.number()]), kind: z.enum(["exterior", "interior"]) })),
  furniture: z.array(z.object({ id: z.string(), room: z.string(), label: z.string(), rect: z.tuple([z.number(), z.number(), z.number(), z.number()]) })).default([]),
});

export const unitSchema = z.object({
  id: z.string().min(1),
  floorId: z.string().min(1),
  floor: z.number().int(),
  apartmentType: z.string().min(1),
  status: z.enum(["available", "reserved", "sold"]),
  areaSqm: z.number().positive(),
  /** Interior area when different from marketed total. */
  interiorAreaSqm: z.number().positive().optional(),
  terraceAreaSqm: z.number().nonnegative().optional(),
  rooms: z.number().int().positive(),
  price: z.number().positive(),
  orientation: localizedSchema.optional(),
  /** Primary facade face used for orbit occlusion / highlight culling. */
  facade: facadeIdSchema.optional(),
  /** Compass view direction for window-view compositing. */
  viewDirection: facadeIdSchema.optional(),
  /** When true, presentation may flip the layout / prefer mirroredOf media. */
  mirrored: z.boolean().optional(),
  /** Optional marketing view label override (e.g. mountain / courtyard). */
  viewVariant: z.string().optional(),
  /** Optional per-instance window / balcony view still (asset id). */
  windowViewAsset: z.string().optional(),
  /** Optional per-instance design override. */
  designCollection: designCollectionSchema.optional(),
  demo: z.boolean(),
});

export const inventorySchema = z
  .object({
    projectId: z.string().min(1),
    demo: z.boolean(),
    currency: z.string().length(3),
    updatedAt: z.string().optional(),
    units: z.array(unitSchema).min(1),
  })
  .superRefine((inventory, ctx) => {
    const ids = inventory.units.map((unit) => unit.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "Unit ids must be unique", path: ["units"] });
  });

export type ProjectConfig = z.infer<typeof projectSchema>;
export type SceneConfig = z.infer<typeof sceneSchema>;
export type ExteriorScene = z.infer<typeof exteriorSceneSchema>;
export type ApartmentScene = z.infer<typeof apartmentSceneSchema>;
export type InteriorScene = z.infer<typeof interiorSceneSchema>;
export type PanoramaScene = z.infer<typeof panoramaSceneSchema>;
export type PanoramaHotspot = z.infer<typeof panoramaHotspotSchema>;
export type AssetConfig = z.infer<typeof assetSchema>;
export type ImageLikeAsset = Extract<AssetConfig, { kind: "image" | "sequence" | "panorama" }>;
export type FacadeGrid = z.infer<typeof facadeGridSchema>;
export type UnitHotspots = z.infer<typeof unitHotspotsSchema>;
export type Variant = z.infer<typeof variantSchema>;
export type TransitionRef = z.infer<typeof transitionRefSchema>;
export type ApartmentType = z.infer<typeof apartmentTypeSchema>;
export type ExteriorOrbit = z.infer<typeof exteriorOrbitSchema>;
export type Layout = z.infer<typeof layoutSchema>;
export type LayoutRoom = Layout["rooms"][number];
export type Unit = z.infer<typeof unitSchema>;
export type Inventory = z.infer<typeof inventorySchema>;
export type FacadeId = z.infer<typeof facadeIdSchema>;
export type DesignCollection = z.infer<typeof designCollectionSchema>;
export type Point = [number, number];
export type Polygon = Point[];
export type Localized = Record<string, string>;

export function formatIssues(error: z.ZodError): string {
  return error.issues.map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`).join("; ");
}
