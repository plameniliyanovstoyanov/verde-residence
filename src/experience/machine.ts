import type { RoomId } from "../assets/layoutSchema";

export type Mode = "intro" | "building" | "plan" | "dollhouse" | "interior";
export type Phase = "ready" | "loading" | "transitioning" | "error";
export type TimeOfDay = "day" | "night";
export type Locale = "bg" | "en";

export interface ExperienceState {
  mode: Mode;
  phase: Phase;
  pendingMode: Mode | null;
  apartmentId: string | null;
  pendingApartmentId: string | null;
  floorId: string | null;
  roomId: RoomId | null;
  /** Set when the plan was reached from the exterior: the plan then tilts into the dollhouse on its own. */
  autoAdvance: boolean;
  generation: number;
  timeOfDay: TimeOfDay;
  introEpoch: number;
  errorMessage: string | null;
  locale: Locale;
  hoveredApartmentId: string | null;
  reducedMotion: boolean;
  webglAvailable: boolean;
}

export type ExperienceEvent =
  | { type: "HYDRATE"; reducedMotion: boolean; webglAvailable: boolean }
  | { type: "SKIP_INTRO" }
  | { type: "INTRO_FINISHED" }
  | { type: "REPLAY" }
  | { type: "SELECT_APARTMENT"; apartmentId: string }
  | { type: "SHOW_PLAN" }
  | { type: "SHOW_DOLLHOUSE" }
  | { type: "ENTER_INTERIOR"; roomId?: RoomId }
  | { type: "GO_ROOM"; roomId: RoomId }
  | { type: "BACK" }
  | { type: "LOAD_SUCCEEDED"; generation: number }
  | { type: "LOAD_FAILED"; generation: number; message: string }
  | { type: "ASSET_ERROR"; message: string }
  | { type: "TRANSITION_FINISHED"; generation: number }
  | { type: "SET_TIME"; time: TimeOfDay }
  | { type: "SET_LOCALE"; locale: Locale }
  | { type: "HOVER_APARTMENT"; apartmentId: string | null }
  | { type: "WEBGL_LOST" }
  | { type: "DISMISS_ERROR" };

export const DEFAULT_ROOM: RoomId = "living";

export function initialState(): ExperienceState {
  return {
    mode: "intro",
    phase: "ready",
    pendingMode: null,
    apartmentId: null,
    pendingApartmentId: null,
    floorId: null,
    roomId: null,
    autoAdvance: false,
    generation: 0,
    timeOfDay: "day",
    introEpoch: 0,
    errorMessage: null,
    locale: "bg",
    hoveredApartmentId: null,
    reducedMotion: false,
    webglAvailable: true,
  };
}

export function floorOf(apartmentId: string): string | null {
  const match = /^A([1-6])0[12]$/.exec(apartmentId);
  return match ? `F0${match[1]}` : null;
}

function move(state: ExperienceState, mode: Mode, patch: Partial<ExperienceState> = {}): ExperienceState {
  return { ...state, mode, phase: "transitioning", pendingMode: mode, generation: state.generation + 1, ...patch };
}

export function reduce(state: ExperienceState, event: ExperienceEvent): ExperienceState {
  switch (event.type) {
    case "HYDRATE":
      return { ...state, reducedMotion: event.reducedMotion, webglAvailable: event.webglAvailable };
    case "SET_TIME":
      return { ...state, timeOfDay: event.time };
    case "SET_LOCALE":
      return { ...state, locale: event.locale };
    case "HOVER_APARTMENT":
      return { ...state, hoveredApartmentId: event.apartmentId };
    case "WEBGL_LOST":
      return { ...state, phase: "error", errorMessage: "webgl-context-lost", webglAvailable: false, pendingMode: null };
    case "DISMISS_ERROR":
      if (state.phase !== "error" || !state.webglAvailable) return state;
      return { ...state, phase: "ready", errorMessage: null };
    case "REPLAY":
      if (!state.webglAvailable) return state;
      return {
        ...initialState(),
        timeOfDay: state.timeOfDay,
        locale: state.locale,
        reducedMotion: state.reducedMotion,
        webglAvailable: true,
        introEpoch: state.introEpoch + 1,
        generation: state.generation + 1,
      };
    case "SKIP_INTRO":
    case "INTRO_FINISHED":
      if (state.mode !== "intro" || state.phase === "error" || state.phase === "loading") return state;
      return move(state, "building");
    case "SELECT_APARTMENT": {
      const floorId = floorOf(event.apartmentId);
      if (state.mode !== "building" || state.phase !== "ready" || !floorId) return state;
      return {
        ...state,
        phase: "loading",
        pendingMode: "plan",
        pendingApartmentId: event.apartmentId,
        generation: state.generation + 1,
        errorMessage: null,
        hoveredApartmentId: null,
      };
    }
    case "LOAD_SUCCEEDED":
      if (event.generation !== state.generation || state.phase !== "loading" || state.pendingMode !== "plan" || !state.pendingApartmentId) {
        return state;
      }
      return {
        ...state,
        mode: "plan",
        phase: "transitioning",
        apartmentId: state.pendingApartmentId,
        floorId: floorOf(state.pendingApartmentId),
        pendingApartmentId: null,
        roomId: null,
        autoAdvance: true,
      };
    case "LOAD_FAILED":
      if (event.generation !== state.generation || state.phase !== "loading") return state;
      return { ...state, phase: "error", errorMessage: event.message, pendingMode: null, pendingApartmentId: null };
    case "ASSET_ERROR":
      return { ...state, phase: "error", errorMessage: event.message, pendingMode: null };
    case "TRANSITION_FINISHED":
      if (event.generation !== state.generation || state.phase !== "transitioning") return state;
      return { ...state, phase: "ready", pendingMode: null };
    case "SHOW_DOLLHOUSE":
      if (state.mode !== "plan" || state.phase !== "ready") return state;
      return move(state, "dollhouse", { autoAdvance: false });
    case "SHOW_PLAN":
      if (state.mode !== "dollhouse" || state.phase !== "ready") return state;
      return move(state, "plan", { autoAdvance: false });
    case "ENTER_INTERIOR":
      if ((state.mode !== "plan" && state.mode !== "dollhouse") || state.phase !== "ready" || !state.apartmentId) return state;
      return move(state, "interior", { roomId: event.roomId ?? DEFAULT_ROOM, autoAdvance: false });
    case "GO_ROOM":
      if (state.mode !== "interior" || state.phase === "loading" || state.phase === "error") return state;
      if (state.roomId === event.roomId && state.phase === "ready") return state;
      return move(state, "interior", { roomId: event.roomId });
    case "BACK": {
      if (state.phase === "error" || state.mode === "intro") return state;
      if (state.phase === "loading") {
        return { ...state, phase: "ready", pendingMode: null, pendingApartmentId: null, generation: state.generation + 1 };
      }
      if (state.mode === "interior") return move(state, "dollhouse", { autoAdvance: false });
      if (state.mode === "dollhouse") return move(state, "plan", { autoAdvance: false });
      if (state.mode === "plan") return move(state, "building", { apartmentId: null, floorId: null, roomId: null, autoAdvance: false });
      return state;
    }
    default:
      return state;
  }
}
