import { describe, expect, it } from "vitest";
import type { ExperienceSnapshot } from "../engine/core/ExperienceController";
import { formatHash, parseHash } from "./deepLink";

const snapshot = (patch: Partial<ExperienceSnapshot>): ExperienceSnapshot => ({
  state: "EXTERIOR",
  sceneId: "exterior",
  variantId: "day",
  unitId: null,
  roomId: null,
  apartmentView: "APARTMENT_PLAN",
  navigationId: 0,
  transition: null,
  transitionKey: null,
  previousSceneId: null,
  ...patch,
});

describe("deep links", () => {
  it("parses unit, view and room", () => {
    expect(parseHash("")).toEqual({ unitId: null, view: null, roomId: null });
    expect(parseHash("#/A301/plan")).toEqual({ unitId: "A301", view: "APARTMENT_PLAN", roomId: null });
    expect(parseHash("#/A301/dollhouse")).toEqual({ unitId: "A301", view: "APARTMENT_DOLLHOUSE", roomId: null });
    expect(parseHash("#/A301/room/living")).toEqual({ unitId: "A301", view: "APARTMENT_PLAN", roomId: "living" });
    expect(parseHash("#A301")).toEqual({ unitId: "A301", view: null, roomId: null });
  });

  it("formats the snapshot so that parsing it round-trips", () => {
    expect(formatHash(snapshot({}))).toBe("");
    const cases = [
      snapshot({ state: "APARTMENT_PLAN", unitId: "A301" }),
      snapshot({ state: "APARTMENT_DOLLHOUSE", unitId: "A301" }),
      snapshot({ state: "INTERIOR_ROOM", unitId: "A301", roomId: "kitchen" }),
    ];
    expect(cases.map(formatHash)).toEqual(["#/A301/plan", "#/A301/dollhouse", "#/A301/room/kitchen"]);
    expect(parseHash(formatHash(cases[2]!)).roomId).toBe("kitchen");
  });
});
