import { describe, expect, it } from "vitest";
import type { ExperienceSnapshot } from "../engine/core/ExperienceController";
import { formatHash, parseHash } from "./deepLink";

function snapshot(patch: Partial<ExperienceSnapshot>): ExperienceSnapshot {
  return {
    state: "EXTERIOR",
    sceneId: "exterior",
    variantId: "day",
    unitId: null,
    roomId: null,
    apartmentView: "APARTMENT_DOLLHOUSE",
    navigationId: 0,
    transition: null,
    transitionKey: null,
    previousSceneId: null,
    ...patch,
  };
}

describe("deepLink", () => {
  it("parses apartment, dollhouse, plan and room hashes", () => {
    expect(parseHash("#/A301/plan")).toEqual({ unitId: "A301", view: "APARTMENT_DOLLHOUSE", roomId: null });
    expect(parseHash("#/A301/dollhouse")).toEqual({ unitId: "A301", view: "APARTMENT_DOLLHOUSE", roomId: null });
    expect(parseHash("#/A301/room/living")).toEqual({ unitId: "A301", view: "APARTMENT_DOLLHOUSE", roomId: "living" });
  });

  it("formats hashes from experience snapshots", () => {
    const cases = [
      snapshot({ state: "APARTMENT_PLAN", unitId: "A301" }),
      snapshot({ state: "APARTMENT_DOLLHOUSE", unitId: "A301" }),
      snapshot({ state: "PANORAMA", unitId: "A301", roomId: "kitchen" }),
    ];
    expect(cases.map(formatHash)).toEqual(["#/A301/dollhouse", "#/A301/dollhouse", "#/A301/room/kitchen"]);
  });
});
