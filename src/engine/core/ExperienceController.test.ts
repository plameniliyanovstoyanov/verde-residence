import { beforeAll, describe, expect, it } from "vitest";
import { loadProject } from "../../test/fixtures";
import type { LoadedProject } from "../config/ProjectConfigurationManager";
import { ExperienceController, initialSnapshot, reduce, type ControllerContext, type ExperienceEvent, type ExperienceSnapshot } from "./ExperienceController";

let context: ControllerContext;

beforeAll(async () => {
  const loaded: LoadedProject = await loadProject("verde");
  context = { project: loaded.project, units: loaded.units };
});

function run(events: ExperienceEvent[], from?: ExperienceSnapshot): ExperienceSnapshot {
  return events.reduce((snapshot, event) => reduce(context, snapshot, event), from ?? initialSnapshot(context));
}

describe("ExperienceController reducer", () => {
  it("starts on the exterior with the default variant", () => {
    const snapshot = initialSnapshot(context);
    expect(snapshot.state).toBe("EXTERIOR");
    expect(snapshot.variantId).toBe("day");
    expect(snapshot.navigationId).toBe(0);
  });

  it("walks the full journey with the configured transitions", () => {
    const dollhouse = run([{ type: "SELECT_UNIT", unitId: "A301" }]);
    expect(dollhouse).toMatchObject({
      state: "APARTMENT_DOLLHOUSE",
      unitId: "A301",
      transitionKey: "exteriorToPlan",
      apartmentView: "APARTMENT_DOLLHOUSE",
      navigationId: 1,
    });

    const living = run([{ type: "ENTER_ROOM", roomId: "living" }], dollhouse);
    expect(living).toMatchObject({ state: "PANORAMA", roomId: "living", sceneId: "type-c-pano-living", transitionKey: "apartmentToRoom" });

    const kitchen = run([{ type: "ENTER_ROOM", roomId: "kitchen" }], living);
    expect(kitchen).toMatchObject({ roomId: "kitchen", sceneId: "type-c-pano-kitchen", transitionKey: "roomToRoom", previousSceneId: "type-c-pano-living" });
  });

  it("goes back hierarchically: room → dollhouse → exterior", () => {
    const room = run([
      { type: "SELECT_UNIT", unitId: "A301" },
      { type: "ENTER_ROOM", roomId: "bedroom" },
    ]);
    expect(room.state).toBe("PANORAMA");
    const apartment = run([{ type: "BACK" }], room);
    expect(apartment).toMatchObject({ state: "APARTMENT_DOLLHOUSE", roomId: null, transitionKey: "back" });
    const exterior = run([{ type: "BACK" }], apartment);
    expect(exterior.state).toBe("EXTERIOR");
    expect(run([{ type: "BACK" }], exterior)).toBe(exterior);
  });

  it("HOME returns to the exterior from anywhere", () => {
    const room = run([
      { type: "SELECT_UNIT", unitId: "A502" },
      { type: "ENTER_ROOM", roomId: "bathroom" },
    ]);
    expect(run([{ type: "HOME" }], room)).toMatchObject({ state: "EXTERIOR", roomId: null });
  });

  it("rejects invalid events by returning the same snapshot object", () => {
    const start = initialSnapshot(context);
    expect(reduce(context, start, { type: "SELECT_UNIT", unitId: "NOPE" })).toBe(start);
    expect(reduce(context, start, { type: "ENTER_ROOM", roomId: "living" })).toBe(start);
    expect(reduce(context, start, { type: "SET_APARTMENT_VIEW", view: "APARTMENT_DOLLHOUSE" })).toBe(start);
    expect(reduce(context, start, { type: "SET_VARIANT", variantId: "midnight" })).toBe(start);
    const apartment = run([{ type: "SELECT_UNIT", unitId: "A301" }]);
    expect(reduce(context, apartment, { type: "SELECT_UNIT", unitId: "A302" })).toBe(apartment);
    expect(reduce(context, apartment, { type: "ENTER_ROOM", roomId: "garage" })).toBe(apartment);
    expect(reduce(context, apartment, { type: "SET_APARTMENT_VIEW", view: "APARTMENT_PLAN" })).toBe(apartment);
    expect(reduce(context, apartment, { type: "OPEN_PANORAMA" })).toBe(apartment);
  });

  it("opens Type C rooms as 360 panoramas", () => {
    const room = run([
      { type: "SELECT_UNIT", unitId: "A301" },
      { type: "ENTER_ROOM", roomId: "living" },
    ]);
    expect(room).toMatchObject({ state: "PANORAMA", sceneId: "type-c-pano-living" });
  });

  it("keeps flat interiors when no panorama exists for that type", () => {
    const room = run([
      { type: "SELECT_UNIT", unitId: "A202" },
      { type: "ENTER_ROOM", roomId: "kitchen" },
    ]);
    expect(room).toMatchObject({ state: "INTERIOR_ROOM", sceneId: "type-b-kitchen" });
    expect(reduce(context, room, { type: "OPEN_PANORAMA" })).toBe(room);
  });

  it("changes the exterior variant without counting as navigation", () => {
    const start = initialSnapshot(context);
    const evening = reduce(context, start, { type: "SET_VARIANT", variantId: "evening" });
    expect(evening.variantId).toBe("evening");
    expect(evening.navigationId).toBe(start.navigationId);
  });
});

describe("ExperienceController", () => {
  it("notifies subscribers only for accepted events and restores deep links", () => {
    const controller = new ExperienceController(context);
    const seen: string[] = [];
    const unsubscribe = controller.subscribe((snapshot) => seen.push(snapshot.state));
    expect(controller.dispatch({ type: "BACK" })).toBe(false);
    controller.restore("A401", "APARTMENT_DOLLHOUSE", "kitchen");
    expect(controller.getSnapshot()).toMatchObject({
      state: "PANORAMA",
      unitId: "A401",
      roomId: "kitchen",
      apartmentView: "APARTMENT_DOLLHOUSE",
      sceneId: "type-c-pano-kitchen",
    });
    expect(seen).toEqual(["APARTMENT_DOLLHOUSE", "PANORAMA"]);
    unsubscribe();
    controller.dispatch({ type: "HOME" });
    expect(seen).toHaveLength(2);
    controller.dispose();
  });

  it("ignores deep links to unknown units", () => {
    const controller = new ExperienceController(context);
    controller.restore("Z999", null, "living");
    expect(controller.getSnapshot().state).toBe("EXTERIOR");
  });
});
