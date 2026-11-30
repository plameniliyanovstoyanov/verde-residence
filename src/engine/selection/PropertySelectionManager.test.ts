import { describe, expect, it } from "vitest";
import type { ApartmentType, Unit } from "../config/schema";
import { PropertySelectionManager } from "./PropertySelectionManager";

const types = new Map<string, ApartmentType>([
  [
    "type-a",
    {
      id: "type-a",
      name: { en: "A" },
      layout: "type-a",
      plan: "a-plan",
      entryRoom: "living",
      bedrooms: 1,
      rooms: { living: "a-living", balcony: "a-terrace" },
      disclosure: { en: "demo" },
    },
  ],
  [
    "type-d",
    {
      id: "type-d",
      name: { en: "Studio" },
      layout: "type-d",
      plan: "d-plan",
      entryRoom: "living",
      bedrooms: 0,
      rooms: { living: "d-living" },
      disclosure: { en: "demo" },
    },
  ],
]);

const units = new Map<string, Unit>([
  [
    "A101",
    {
      id: "A101",
      floorId: "F01",
      floor: 1,
      apartmentType: "type-d",
      status: "available",
      areaSqm: 46,
      rooms: 1,
      price: 148000,
      terraceAreaSqm: 0,
      demo: true,
    },
  ],
  [
    "A201",
    {
      id: "A201",
      floorId: "F02",
      floor: 2,
      apartmentType: "type-a",
      status: "sold",
      areaSqm: 79,
      rooms: 2,
      price: 209000,
      terraceAreaSqm: 7,
      demo: true,
    },
  ],
  [
    "A301",
    {
      id: "A301",
      floorId: "F03",
      floor: 3,
      apartmentType: "type-a",
      status: "available",
      areaSqm: 79,
      rooms: 2,
      price: 223000,
      terraceAreaSqm: 7,
      demo: true,
    },
  ],
]);

describe("PropertySelectionManager", () => {
  it("filters by type, terrace and favorites and dims non-matches", () => {
    const selection = new PropertySelectionManager(units, types, "test");
    selection.setFilters({ apartmentType: "type-a", hasTerrace: true, status: "available" });
    expect(selection.matchesFilters("A301")).toBe(true);
    expect(selection.matchesFilters("A101")).toBe(false);
    expect(selection.isDimmed("A201")).toBe(true);
    selection.toggleFavorite("A101");
    selection.clearFilters();
    selection.setFilters({ favoritesOnly: true });
    expect(selection.orderedUnits(true).map((unit) => unit.id)).toEqual(["A101"]);
  });

  it("compares at most three apartments", () => {
    const selection = new PropertySelectionManager(units, types, "test-compare");
    selection.toggleCompare("A101");
    selection.toggleCompare("A201");
    selection.toggleCompare("A301");
    selection.toggleCompare("A101");
    expect(selection.compareUnits().map((unit) => unit.id)).toEqual(["A201", "A301"]);
    selection.toggleCompare("A101");
    expect(selection.compareUnits()).toHaveLength(3);
  });
});
