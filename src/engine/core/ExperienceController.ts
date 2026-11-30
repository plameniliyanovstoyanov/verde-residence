import type { ApartmentType, ProjectConfig, SceneType, TransitionRef, Unit } from "../config/schema";

export type ExperienceState = SceneType;
export type ApartmentView = "APARTMENT_PLAN" | "APARTMENT_DOLLHOUSE";

export interface ExperienceSnapshot {
  state: ExperienceState;
  sceneId: string;
  variantId: string;
  unitId: string | null;
  roomId: string | null;
  /** Which apartment presentation the user last looked at; Back from a room returns there. */
  apartmentView: ApartmentView;
  /** Monotonic id of the last accepted navigation; the stage uses it to discard stale transitions. */
  navigationId: number;
  /** Transition the stage should play to reach `sceneId` from `previousSceneId`. */
  transition: TransitionRef | null;
  transitionKey: TransitionKey | null;
  previousSceneId: string | null;
}

export type TransitionKey = keyof ProjectConfig["transitions"];

export type ExperienceEvent =
  | { type: "SELECT_UNIT"; unitId: string }
  | { type: "SET_APARTMENT_VIEW"; view: ApartmentView }
  | { type: "ENTER_ROOM"; roomId: string }
  | { type: "OPEN_PANORAMA" }
  | { type: "BACK" }
  | { type: "HOME" }
  | { type: "SET_VARIANT"; variantId: string };

export interface ControllerContext {
  project: ProjectConfig;
  units: ReadonlyMap<string, Unit>;
}

function apartmentTypeFor(context: ControllerContext, unitId: string | null): ApartmentType | null {
  if (!unitId) return null;
  const unit = context.units.get(unitId);
  if (!unit) return null;
  return context.project.apartmentTypes.find((type) => type.id === unit.apartmentType) ?? null;
}

/** Prefer 360 room nodes when present. Test patterns never become the customer experience. */
function panoramaRoomScene(context: ControllerContext, apartmentTypeId: string, roomId: string) {
  const scene = context.project.scenes.find(
    (entry) => entry.type === "PANORAMA" && entry.apartmentType === apartmentTypeId && entry.roomId === roomId,
  );
  if (!scene || scene.type !== "PANORAMA") return null;
  const asset = context.project.assets[scene.asset];
  if (!asset || asset.kind !== "panorama") return null;
  if (asset.provenance.kind === "test-pattern") return null;
  return scene;
}

function apartmentEntry(type: ApartmentType): { sceneId: string; view: ApartmentView } {
  if (type.dollhouse) return { sceneId: type.dollhouse, view: "APARTMENT_DOLLHOUSE" };
  return { sceneId: type.plan, view: "APARTMENT_PLAN" };
}

function sceneType(context: ControllerContext, sceneId: string): ExperienceState {
  const scene = context.project.scenes.find((entry) => entry.id === sceneId);
  if (!scene) throw new Error(`Unknown scene ${sceneId}`);
  return scene.type;
}

export function initialSnapshot(context: ControllerContext): ExperienceSnapshot {
  const entry = context.project.scenes.find((scene) => scene.id === context.project.entryScene);
  if (!entry || entry.type !== "EXTERIOR") throw new Error("Project entry scene must be an EXTERIOR scene");
  return {
    state: "EXTERIOR",
    sceneId: entry.id,
    variantId: entry.defaultVariant,
    unitId: null,
    roomId: null,
    apartmentView: "APARTMENT_DOLLHOUSE",
    navigationId: 0,
    transition: null,
    transitionKey: null,
    previousSceneId: null,
  };
}

function resolveTransition(context: ControllerContext, unitId: string | null, key: TransitionKey): TransitionRef {
  const base = context.project.transitions[key];
  const type = apartmentTypeFor(context, unitId);
  const override = type?.transitions?.[key as "planToDollhouse" | "dollhouseToPlan"];
  return override ?? base;
}

function go(
  context: ControllerContext,
  current: ExperienceSnapshot,
  sceneId: string,
  key: TransitionKey,
  patch: Partial<ExperienceSnapshot> = {},
): ExperienceSnapshot {
  const unitId = patch.unitId !== undefined ? patch.unitId : current.unitId;
  return {
    ...current,
    ...patch,
    state: sceneType(context, sceneId),
    sceneId,
    previousSceneId: current.sceneId,
    navigationId: current.navigationId + 1,
    transition: resolveTransition(context, unitId, key),
    transitionKey: key,
  };
}

/** Pure transition function. Invalid events return the same snapshot object (no-op). */
export function reduce(context: ControllerContext, current: ExperienceSnapshot, event: ExperienceEvent): ExperienceSnapshot {
  const type = apartmentTypeFor(context, current.unitId);
  switch (event.type) {
    case "SELECT_UNIT": {
      if (current.state !== "EXTERIOR") return current;
      const target = apartmentTypeFor(context, event.unitId);
      if (!target) return current;
      const entry = apartmentEntry(target);
      return go(context, current, entry.sceneId, "exteriorToPlan", {
        unitId: event.unitId,
        roomId: null,
        apartmentView: entry.view,
      });
    }
    case "SET_APARTMENT_VIEW": {
      if (!type) return current;
      if (current.state !== "APARTMENT_PLAN" && current.state !== "APARTMENT_DOLLHOUSE") return current;
      if (current.state === event.view) return current;
      // 2D plan is retired from the customer journey when a dollhouse exists.
      if (event.view === "APARTMENT_PLAN" && type.dollhouse) return current;
      if (event.view === "APARTMENT_DOLLHOUSE") {
        if (!type.dollhouse) return current;
        return go(context, current, type.dollhouse, "planToDollhouse", { apartmentView: event.view });
      }
      return go(context, current, type.plan, "dollhouseToPlan", { apartmentView: event.view });
    }
    case "ENTER_ROOM": {
      if (!type) return current;
      const panorama = panoramaRoomScene(context, type.id, event.roomId);
      const flatId = type.rooms[event.roomId];
      const sceneId = panorama?.id ?? flatId;
      if (!sceneId) return current;
      if (current.roomId === event.roomId && (current.state === "PANORAMA" || current.state === "INTERIOR_ROOM") && current.sceneId === sceneId) {
        return current;
      }
      if (current.state === "INTERIOR_ROOM" || current.state === "PANORAMA") {
        return go(context, current, sceneId, "roomToRoom", { roomId: event.roomId });
      }
      if (current.state !== "APARTMENT_PLAN" && current.state !== "APARTMENT_DOLLHOUSE") return current;
      return go(context, current, sceneId, "apartmentToRoom", { roomId: event.roomId });
    }
    case "OPEN_PANORAMA": {
      if ((current.state !== "INTERIOR_ROOM" && current.state !== "PANORAMA") || !type || !current.roomId) return current;
      const panorama = panoramaRoomScene(context, type.id, current.roomId);
      if (!panorama || current.sceneId === panorama.id) return current;
      return go(context, current, panorama.id, "roomToRoom");
    }
    case "BACK": {
      if (current.state === "EXTERIOR") return current;
      if ((current.state === "PANORAMA" || current.state === "INTERIOR_ROOM") && type) {
        const entry = apartmentEntry(type);
        return go(context, current, entry.sceneId, "back", { roomId: null, apartmentView: entry.view });
      }
      return go(context, current, context.project.entryScene, "back", { roomId: null });
    }
    case "HOME": {
      if (current.state === "EXTERIOR") return current;
      return go(context, current, context.project.entryScene, "back", { roomId: null });
    }
    case "SET_VARIANT": {
      const scene = context.project.scenes.find((entry) => entry.id === context.project.entryScene);
      if (scene?.type !== "EXTERIOR" || !scene.variants.some((variant) => variant.id === event.variantId)) return current;
      if (current.variantId === event.variantId) return current;
      return { ...current, variantId: event.variantId };
    }
  }
}

type Listener = (snapshot: ExperienceSnapshot) => void;

/** Owns the navigation state. Rendering layers subscribe; they never mutate state directly. */
export class ExperienceController {
  private snapshot: ExperienceSnapshot;
  private readonly listeners = new Set<Listener>();

  constructor(private readonly context: ControllerContext) {
    this.snapshot = initialSnapshot(context);
  }

  getSnapshot = (): ExperienceSnapshot => this.snapshot;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Returns true when the event was accepted. */
  dispatch = (event: ExperienceEvent): boolean => {
    const next = reduce(this.context, this.snapshot, event);
    if (next === this.snapshot) return false;
    this.snapshot = next;
    for (const listener of this.listeners) listener(next);
    return true;
  };

  /** Restores a deep link (e.g. `#A301/living`) by replaying guarded events. */
  restore(unitId: string | null, view: ApartmentView | null, roomId: string | null): void {
    if (!unitId || !this.dispatch({ type: "SELECT_UNIT", unitId })) return;
    // SELECT_UNIT already lands on dollhouse when available; plan deep links stay on 3D.
    if (view === "APARTMENT_DOLLHOUSE") this.dispatch({ type: "SET_APARTMENT_VIEW", view });
    if (roomId) this.dispatch({ type: "ENTER_ROOM", roomId });
  }

  dispose(): void {
    this.listeners.clear();
  }
}
