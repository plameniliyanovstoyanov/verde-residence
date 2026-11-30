import type { Inventory, Unit } from "../engine/config/schema";

/** Source of commercial availability. Static JSON today; a live sales API or CRM feed later. */
export interface InventoryProvider {
  load(projectId: string): Promise<Inventory>;
  /** Optional push updates (websocket / polling). Returns an unsubscribe function. */
  subscribe?(projectId: string, onChange: (units: Unit[]) => void): () => void;
}

export interface LeadRequest {
  projectId: string;
  unitId: string | null;
  name: string;
  contact: string;
  message?: string;
  locale: string;
  source: "unit-panel";
}

export interface LeadResult {
  ok: boolean;
  /** True when no real CRM received the lead (demo / offline adapters). */
  simulated: boolean;
  reference?: string;
}

export interface LeadCaptureAdapter {
  submit(lead: LeadRequest): Promise<LeadResult>;
}

export type AnalyticsEvent =
  | { name: "scene_view"; sceneId: string; state: string; unitId: string | null }
  | { name: "unit_hover"; unitId: string }
  | { name: "unit_select"; unitId: string }
  | { name: "room_view"; roomId: string; unitId: string | null }
  | { name: "variant_change"; variantId: string }
  | { name: "lead_submit"; unitId: string | null }
  | { name: "transition_timing"; key: string; ms: number };

export interface AnalyticsAdapter {
  track(event: AnalyticsEvent): void;
}
