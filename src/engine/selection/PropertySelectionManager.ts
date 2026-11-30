import type { Unit } from "../config/schema";
import type { ApartmentType } from "../config/schema";

export interface UnitExplorerFilters {
  status: Unit["status"] | null;
  apartmentType: string | null;
  floorMin: number | null;
  floorMax: number | null;
  bedroomsMin: number | null;
  bedroomsMax: number | null;
  priceMin: number | null;
  priceMax: number | null;
  areaMin: number | null;
  areaMax: number | null;
  hasTerrace: boolean | null;
  favoritesOnly: boolean;
}

export interface SelectionSnapshot {
  hoveredUnitId: string | null;
  /** Filter applied to facade highlighting; null shows every unit. */
  statusFilter: Unit["status"] | null;
  filters: UnitExplorerFilters;
  favorites: string[];
  compare: string[];
}

type Listener = (snapshot: SelectionSnapshot) => void;

const emptyFilters = (): UnitExplorerFilters => ({
  status: null,
  apartmentType: null,
  floorMin: null,
  floorMax: null,
  bedroomsMin: null,
  bedroomsMax: null,
  priceMin: null,
  priceMax: null,
  areaMin: null,
  areaMax: null,
  hasTerrace: null,
  favoritesOnly: false,
});

const COMPARE_LIMIT = 3;

/** Hover / filter / favorites / compare state. Navigation stays in ExperienceController. */
export class PropertySelectionManager {
  private snapshot: SelectionSnapshot;
  private readonly listeners = new Set<Listener>();
  private readonly storageKey: string;

  constructor(
    private readonly units: ReadonlyMap<string, Unit>,
    private readonly types: ReadonlyMap<string, ApartmentType> = new Map(),
    projectId = "project",
  ) {
    this.storageKey = `verde:selection:${projectId}`;
    const persisted = this.readPersisted();
    this.snapshot = {
      hoveredUnitId: null,
      statusFilter: null,
      filters: emptyFilters(),
      favorites: persisted.favorites,
      compare: persisted.compare,
    };
  }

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
    if (this.snapshot.statusFilter === status && this.snapshot.filters.status === status) return;
    this.set({
      statusFilter: status,
      filters: { ...this.snapshot.filters, status },
    });
  }

  setFilters(patch: Partial<UnitExplorerFilters>): void {
    const filters = { ...this.snapshot.filters, ...patch };
    this.set({
      filters,
      statusFilter: filters.status,
    });
  }

  clearFilters(): void {
    this.set({ filters: emptyFilters(), statusFilter: null });
  }

  toggleFavorite(unitId: string): void {
    if (!this.units.has(unitId)) return;
    const favorites = this.snapshot.favorites.includes(unitId)
      ? this.snapshot.favorites.filter((id) => id !== unitId)
      : [...this.snapshot.favorites, unitId];
    this.set({ favorites });
    this.persist();
  }

  isFavorite(unitId: string): boolean {
    return this.snapshot.favorites.includes(unitId);
  }

  toggleCompare(unitId: string): void {
    if (!this.units.has(unitId)) return;
    let compare = this.snapshot.compare;
    if (compare.includes(unitId)) {
      compare = compare.filter((id) => id !== unitId);
    } else if (compare.length < COMPARE_LIMIT) {
      compare = [...compare, unitId];
    } else {
      return;
    }
    this.set({ compare });
    this.persist();
  }

  clearCompare(): void {
    this.set({ compare: [] });
    this.persist();
  }

  isCompared(unitId: string): boolean {
    return this.snapshot.compare.includes(unitId);
  }

  unit(unitId: string | null): Unit | null {
    return unitId ? (this.units.get(unitId) ?? null) : null;
  }

  bedroomsFor(unit: Unit): number {
    const type = this.types.get(unit.apartmentType);
    if (type?.bedrooms !== undefined) return type.bedrooms;
    return Math.max(0, unit.rooms - 1);
  }

  hasTerrace(unit: Unit): boolean {
    if (unit.terraceAreaSqm !== undefined) return unit.terraceAreaSqm > 0;
    const type = this.types.get(unit.apartmentType);
    if (!type) return false;
    // Heuristic: outdoor room in layout is resolved at UI via layout; inventory terraceArea preferred.
    return Boolean(type.rooms.balcony || type.rooms.terrace);
  }

  matchesFilters(unitId: string, filters = this.snapshot.filters): boolean {
    const unit = this.units.get(unitId);
    if (!unit) return false;
    if (filters.status && unit.status !== filters.status) return false;
    if (filters.apartmentType && unit.apartmentType !== filters.apartmentType) return false;
    if (filters.floorMin !== null && unit.floor < filters.floorMin) return false;
    if (filters.floorMax !== null && unit.floor > filters.floorMax) return false;
    if (filters.priceMin !== null && unit.price < filters.priceMin) return false;
    if (filters.priceMax !== null && unit.price > filters.priceMax) return false;
    if (filters.areaMin !== null && unit.areaSqm < filters.areaMin) return false;
    if (filters.areaMax !== null && unit.areaSqm > filters.areaMax) return false;
    const beds = this.bedroomsFor(unit);
    if (filters.bedroomsMin !== null && beds < filters.bedroomsMin) return false;
    if (filters.bedroomsMax !== null && beds > filters.bedroomsMax) return false;
    if (filters.hasTerrace !== null && this.hasTerrace(unit) !== filters.hasTerrace) return false;
    if (filters.favoritesOnly && !this.snapshot.favorites.includes(unitId)) return false;
    return true;
  }

  isDimmed(unitId: string): boolean {
    return !this.matchesFilters(unitId);
  }

  /** Units ordered top floor first, then by id, for the accessible list. */
  orderedUnits(filtered = false): Unit[] {
    const list = [...this.units.values()].sort((a, b) => b.floor - a.floor || a.id.localeCompare(b.id));
    return filtered ? list.filter((unit) => this.matchesFilters(unit.id)) : list;
  }

  compareUnits(): Unit[] {
    return this.snapshot.compare.map((id) => this.units.get(id)).filter((unit): unit is Unit => Boolean(unit));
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

  private persist(): void {
    try {
      localStorage.setItem(
        this.storageKey,
        JSON.stringify({ favorites: this.snapshot.favorites, compare: this.snapshot.compare }),
      );
    } catch {
      /* private mode */
    }
  }

  private readPersisted(): { favorites: string[]; compare: string[] } {
    try {
      const raw = localStorage.getItem(this.storageKey);
      if (!raw) return { favorites: [], compare: [] };
      const parsed = JSON.parse(raw) as { favorites?: string[]; compare?: string[] };
      const favorites = (parsed.favorites ?? []).filter((id) => this.units.has(id));
      const compare = (parsed.compare ?? []).filter((id) => this.units.has(id)).slice(0, COMPARE_LIMIT);
      return { favorites, compare };
    } catch {
      return { favorites: [], compare: [] };
    }
  }
}
