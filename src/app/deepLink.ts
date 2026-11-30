import type { ApartmentView, ExperienceSnapshot } from "../engine/core/ExperienceController";

export interface DeepLink {
  unitId: string | null;
  view: ApartmentView | null;
  roomId: string | null;
}

/** `#/A301/plan`, `#/A301/dollhouse`, `#/A301/room/living` */
export function parseHash(hash: string): DeepLink {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  const [unitId = null, mode = null, roomId = null] = parts;
  return {
    unitId,
    view: mode === "dollhouse" ? "APARTMENT_DOLLHOUSE" : mode === "plan" || mode === "room" ? "APARTMENT_PLAN" : null,
    roomId: mode === "room" ? roomId : null,
  };
}

export function formatHash(snapshot: ExperienceSnapshot): string {
  if (!snapshot.unitId || snapshot.state === "EXTERIOR") return "";
  if (snapshot.roomId) return `#/${snapshot.unitId}/room/${snapshot.roomId}`;
  return `#/${snapshot.unitId}/${snapshot.state === "APARTMENT_DOLLHOUSE" ? "dollhouse" : "plan"}`;
}
