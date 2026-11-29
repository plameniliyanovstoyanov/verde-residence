import { describe, expect, it } from "vitest";
import { initialState, reduce, type ExperienceEvent, type ExperienceState } from "./machine";

function go(state: ExperienceState, events: ExperienceEvent[]): ExperienceState {
  return events.reduce(reduce, state);
}

function settle(state: ExperienceState): ExperienceState {
  return reduce(state, { type: "TRANSITION_FINISHED", generation: state.generation });
}

function atBuilding(): ExperienceState {
  return settle(reduce(initialState(), { type: "SKIP_INTRO" }));
}

function atPlan(apartmentId = "A301"): ExperienceState {
  let state = reduce(atBuilding(), { type: "SELECT_APARTMENT", apartmentId });
  state = reduce(state, { type: "LOAD_SUCCEEDED", generation: state.generation });
  return settle(state);
}

describe("experience machine", () => {
  it("skips the intro once and ignores a second skip", () => {
    const next = reduce(initialState(), { type: "SKIP_INTRO" });
    expect(next.mode).toBe("building");
    expect(next.phase).toBe("transitioning");
    expect(reduce(next, { type: "SKIP_INTRO" }).generation).toBe(next.generation);
  });

  it("ignores unit selection until the exterior is ready and keeps the first pending unit", () => {
    const moving = reduce(initialState(), { type: "SKIP_INTRO" });
    expect(reduce(moving, { type: "SELECT_APARTMENT", apartmentId: "A301" }).phase).toBe("transitioning");
    const loading = reduce(settle(moving), { type: "SELECT_APARTMENT", apartmentId: "A301" });
    expect(loading.phase).toBe("loading");
    expect(loading.mode).toBe("building");
    expect(reduce(loading, { type: "SELECT_APARTMENT", apartmentId: "A402" }).pendingApartmentId).toBe("A301");
    expect(reduce(atBuilding(), { type: "SELECT_APARTMENT", apartmentId: "B999" }).phase).toBe("ready");
  });

  it("goes from the exterior straight to the isolated plan and flags the automatic tilt", () => {
    const state = atPlan("A402");
    expect(state.mode).toBe("plan");
    expect(state.apartmentId).toBe("A402");
    expect(state.floorId).toBe("F04");
    expect(state.autoAdvance).toBe(true);
    const dollhouse = reduce(state, { type: "SHOW_DOLLHOUSE" });
    expect(dollhouse.mode).toBe("dollhouse");
    expect(dollhouse.autoAdvance).toBe(false);
  });

  it("enters the interior at the entry room and moves between rooms, interrupting a move", () => {
    let state = settle(reduce(atPlan(), { type: "SHOW_DOLLHOUSE" }));
    state = reduce(state, { type: "ENTER_INTERIOR" });
    expect(state.mode).toBe("interior");
    expect(state.roomId).toBe("living");
    state = settle(state);
    state = reduce(state, { type: "GO_ROOM", roomId: "bedroom" });
    const first = state.generation;
    state = reduce(state, { type: "GO_ROOM", roomId: "bathroom" });
    expect(state.generation).toBe(first + 1);
    expect(state.roomId).toBe("bathroom");
    expect(reduce(settle(state), { type: "GO_ROOM", roomId: "bathroom" }).generation).toBe(state.generation);
  });

  it("reverses interior, dollhouse and plan back to the exterior", () => {
    let state = settle(reduce(settle(reduce(atPlan(), { type: "SHOW_DOLLHOUSE" })), { type: "ENTER_INTERIOR", roomId: "kitchen" }));
    state = reduce(state, { type: "BACK" });
    expect(state.mode).toBe("dollhouse");
    expect(state.apartmentId).toBe("A301");
    state = reduce(state, { type: "BACK" });
    expect(state.mode).toBe("plan");
    state = reduce(state, { type: "BACK" });
    expect(state.mode).toBe("building");
    expect(state.apartmentId).toBeNull();
    expect(state.phase).toBe("transitioning");
  });

  it("drops a stale load after replay and cancels a pending load", () => {
    let state = reduce(atBuilding(), { type: "SELECT_APARTMENT", apartmentId: "A201" });
    const stale = state.generation;
    const cancelled = reduce(state, { type: "BACK" });
    expect(cancelled.mode).toBe("building");
    expect(cancelled.phase).toBe("ready");
    expect(reduce(cancelled, { type: "LOAD_SUCCEEDED", generation: stale }).mode).toBe("building");
    state = reduce(state, { type: "REPLAY" });
    state = reduce(state, { type: "LOAD_SUCCEEDED", generation: stale });
    expect(state.mode).toBe("intro");
    expect(state.apartmentId).toBeNull();
  });

  it("records a failed load without accepting a late success", () => {
    let state = reduce(atBuilding(), { type: "SELECT_APARTMENT", apartmentId: "A101" });
    const generation = state.generation;
    state = reduce(state, { type: "LOAD_FAILED", generation, message: "missing" });
    expect(state.phase).toBe("error");
    expect(state.mode).toBe("building");
    expect(reduce(state, { type: "LOAD_SUCCEEDED", generation }).phase).toBe("error");
  });

  it("does not enter the interior from the exterior", () => {
    const state = go(atBuilding(), [{ type: "ENTER_INTERIOR" }, { type: "GO_ROOM", roomId: "bedroom" }]);
    expect(state.mode).toBe("building");
  });
});
