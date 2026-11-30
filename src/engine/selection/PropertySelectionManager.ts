import type { Unit } from "../config/schema";

export interface SelectionSnapshot {
  hoveredUnitId: string | null;
  /** Filter applied to facade highlighting; null shows every unit. */
  statusFilter: Unit["status"] | null;
}

type Listener = (snapshot: SelectionSnapshot) => void;

/** Hover / filter state for property selection. Navigation stays in ExperienceController. */
export class PropertySelectionManager {
  private snapshot: SelectionSnapshot = { hoveredUnitId: null, statusFilter: null };
  private readonly listeners = new Set<Listener>();

  constructor(private readonly units: ReadonlyMap<string, Unit>) {}

  getSnapshot = (): SelectionSnapshot => this.snapshot;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  hover(unitId: string | null): void {
    if (unitId !== null && !this.units.has(unitId)) return;
    if (this.snapshot.hoveredUnitId === unitId) return;
    this.set({ hoveredUnitId: unitId });
  }

  setStatusFilter(status: Unit["status"] | null): void {
    if (this.snapshot.statusFilter === status) return;
    this.set({ statusFilter: status });
  }

  unit(unitId: string | null): Unit | null {
    return unitId ? (this.units.get(unitId) ?? null) : null;
  }

  isDimmed(unitId: string): boolean {
    const filter = this.snapshot.statusFilter;
    return filter !== null && this.units.get(unitId)?.status !== filter;
  }

  /** Units ordered top floor first, then by id, for the accessible list. */
  orderedUnits(): Unit[] {
    return [...this.units.values()].sort((a, b) => b.floor - a.floor || a.id.localeCompare(b.id));
  }

  counts(): Record<Unit["status"], number> {
    const counts = { available: 0, reserved: 0, sold: 0 };
    for (const unit of this.units.values()) counts[unit.status] += 1;
    return counts;
  }

  private set(patch: Partial<SelectionSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const listener of this.listeners) listener(this.snapshot);
  }
}
