import { formatIssues, inventorySchema, type Inventory } from "../engine/config/schema";
import type { AnalyticsAdapter, AnalyticsEvent, InventoryProvider, LeadCaptureAdapter, LeadRequest, LeadResult } from "./interfaces";

export class StaticInventoryProvider implements InventoryProvider {
  constructor(private readonly url: string) {}

  async load(projectId: string): Promise<Inventory> {
    const response = await fetch(this.url, { cache: "no-cache" });
    if (!response.ok) throw new Error(`Inventory not found (${response.status}): ${this.url}`);
    const parsed = inventorySchema.safeParse(await response.json());
    if (!parsed.success) throw new Error(`Invalid inventory: ${formatIssues(parsed.error)}`);
    if (parsed.data.projectId !== projectId) throw new Error(`Inventory belongs to "${parsed.data.projectId}", expected "${projectId}"`);
    return parsed.data;
  }
}

/** Keeps leads in this browser only and says so; never pretends a sales team received them. */
export class DemoLeadAdapter implements LeadCaptureAdapter {
  async submit(lead: LeadRequest): Promise<LeadResult> {
    const reference = `DEMO-${Date.now().toString(36).toUpperCase()}`;
    try {
      const key = `leads:${lead.projectId}`;
      const stored = JSON.parse(localStorage.getItem(key) ?? "[]") as unknown[];
      localStorage.setItem(key, JSON.stringify([...stored, { ...lead, reference, at: new Date().toISOString() }]));
    } catch {
      // Storage may be unavailable (private mode); the lead is still acknowledged as simulated.
    }
    return { ok: true, simulated: true, reference };
  }
}

export class MemoryAnalytics implements AnalyticsAdapter {
  readonly events: Array<AnalyticsEvent & { at: number }> = [];

  track(event: AnalyticsEvent): void {
    this.events.push({ ...event, at: performance.now() });
    if (this.events.length > 500) this.events.shift();
  }
}
