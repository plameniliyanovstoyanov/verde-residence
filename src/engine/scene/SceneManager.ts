import type { ApartmentType, ExteriorScene, InteriorScene, Layout, ProjectConfig, SceneConfig, Unit } from "../config/schema";
import type { ExperienceSnapshot } from "../core/ExperienceController";

/** Read-only queries over a validated project. Contains no project-specific logic. */
export class SceneManager {
  private readonly scenes: Map<string, SceneConfig>;

  constructor(
    readonly project: ProjectConfig,
    readonly layouts: ReadonlyMap<string, Layout>,
    readonly units: ReadonlyMap<string, Unit>,
  ) {
    this.scenes = new Map(project.scenes.map((scene) => [scene.id, scene]));
  }

  scene(id: string): SceneConfig {
    const scene = this.scenes.get(id);
    if (!scene) throw new Error(`Unknown scene "${id}"`);
    return scene;
  }

  exterior(): ExteriorScene {
    const scene = this.scene(this.project.entryScene);
    if (scene.type !== "EXTERIOR") throw new Error("Entry scene is not an exterior");
    return scene;
  }

  apartmentType(id: string): ApartmentType {
    const type = this.project.apartmentTypes.find((entry) => entry.id === id);
    if (!type) throw new Error(`Unknown apartment type "${id}"`);
    return type;
  }

  apartmentTypeForUnit(unitId: string | null): ApartmentType | null {
    const unit = unitId ? this.units.get(unitId) : undefined;
    return unit ? this.apartmentType(unit.apartmentType) : null;
  }

  layoutFor(type: ApartmentType): Layout {
    const layout = this.layouts.get(type.layout);
    if (!layout) throw new Error(`Layout "${type.layout}" not loaded`);
    return layout;
  }

  roomScenes(type: ApartmentType): InteriorScene[] {
    return Object.values(type.rooms)
      .map((id) => this.scene(id))
      .filter((scene): scene is InteriorScene => scene.type === "INTERIOR_ROOM");
  }

  /** Primary still image shown for a scene (variant-aware for exteriors). */
  primaryAsset(sceneId: string, variantId: string, unitId?: string | null): string {
    const scene = this.scene(sceneId);
    if (scene.type === "EXTERIOR") return (scene.variants.find((variant) => variant.id === variantId) ?? scene.variants[0]!).asset;
    // Instance window views may override terrace / balcony only — never replace a living-room interior.
    if (scene.type === "INTERIOR_ROOM" && unitId && scene.roomId === "balcony") {
      const unit = this.units.get(unitId);
      if (unit?.windowViewAsset && this.project.assets[unit.windowViewAsset]) return unit.windowViewAsset;
    }
    if (scene.type === "PANORAMA" && unitId) {
      const unit = this.units.get(unitId);
      if (unit?.windowViewAsset && this.project.assets[unit.windowViewAsset]?.kind === "panorama") {
        return unit.windowViewAsset;
      }
    }
    return scene.asset;
  }

  /** How a scene's primary image is laid out: intrinsic size, focal point and fit mode. */
  presentation(
    sceneId: string,
    variantId: string,
    unitId?: string | null,
  ): { assetId: string; width: number; height: number; focus: [number, number]; fit: "cover" | "contain"; region: [number, number, number, number] } {
    const scene = this.scene(sceneId);
    const assetId = this.primaryAsset(sceneId, variantId, unitId);
    const asset = this.project.assets[assetId];
    if (!asset) throw new Error(`Unknown asset "${assetId}"`);
    const focus: [number, number] = "focus" in asset ? asset.focus : [0.5, 0.5];
    const studio = scene.type === "APARTMENT_PLAN" || scene.type === "APARTMENT_DOLLHOUSE";
    return { assetId, width: asset.width, height: asset.height, focus, fit: studio ? scene.fit : "cover", region: studio ? scene.region : [0, 0, 1, 1] };
  }

  /**
   * Assets worth prefetching from the current state: the likely next destinations, in order.
   * Keeps initial load to the hero image and pulls the rest in the background.
   */
  prefetchPlan(snapshot: ExperienceSnapshot): string[] {
    const out: string[] = [];
    const add = (id: string | undefined) => {
      if (id && !out.includes(id)) out.push(id);
    };
    const exterior = this.exterior();
    const type = this.apartmentTypeForUnit(snapshot.unitId);
    switch (snapshot.state) {
      case "EXTERIOR": {
        for (const variant of exterior.variants) add(variant.asset);
        for (const typeEntry of this.project.apartmentTypes) add(this.primaryAsset(typeEntry.plan, snapshot.variantId));
        break;
      }
      case "APARTMENT_PLAN":
      case "APARTMENT_DOLLHOUSE": {
        if (!type) break;
        if (type.dollhouse) add(this.primaryAsset(type.dollhouse, snapshot.variantId));
        add(this.project.transitions.planToDollhouse.asset);
        add(this.primaryAsset(type.rooms[type.entryRoom]!, snapshot.variantId));
        for (const room of this.roomScenes(type)) add(room.asset);
        break;
      }
      case "INTERIOR_ROOM": {
        const scene = this.scene(snapshot.sceneId);
        if (scene.type !== "INTERIOR_ROOM" || !type) break;
        for (const link of scene.links) {
          const target = type.rooms[link.to];
          if (target) add(this.primaryAsset(target, snapshot.variantId));
        }
        add(this.primaryAsset(type.plan, snapshot.variantId));
        break;
      }
      case "PANORAMA": {
        const scene = this.scene(snapshot.sceneId);
        if (scene.type !== "PANORAMA" || !type) break;
        add(scene.asset);
        for (const hotspot of scene.hotspots) {
          const next = this.project.scenes.find(
            (entry) => entry.type === "PANORAMA" && entry.apartmentType === type.id && entry.roomId === hotspot.to,
          );
          if (next?.type === "PANORAMA") add(next.asset);
        }
        add(this.primaryAsset(type.plan, snapshot.variantId));
        break;
      }
    }
    return out;
  }
}
