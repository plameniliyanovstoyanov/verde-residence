import { describe, expect, it } from "vitest";
import type { FacadeGrid, Layout } from "../config/schema";
import {
  coverFit,
  hotspotsForFrame,
  imageToViewport,
  layoutRectToImage,
  pointInPolygon,
  polygonArea,
  polygonCentroid,
  regionFit,
  resolveFacadeGrid,
  shapeAnchor,
  viewportToImage,
} from "./geometry";

const square = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
] as [number, number][];

describe("polygon helpers", () => {
  it("computes area, centroid and containment", () => {
    expect(Math.abs(polygonArea(square))).toBeCloseTo(1);
    expect(polygonCentroid(square)).toEqual([0.5, 0.5]);
    expect(pointInPolygon([0.5, 0.5], square)).toBe(true);
    expect(pointInPolygon([1.5, 0.5], square)).toBe(false);
  });

  it("anchors multi-part shapes on the largest part", () => {
    const small: [number, number][] = [
      [5, 5],
      [5.1, 5],
      [5.1, 5.1],
    ];
    expect(shapeAnchor([small, square])).toEqual([0.5, 0.5]);
  });
});

describe("resolveFacadeGrid", () => {
  const grid: FacadeGrid = {
    stations: [0.1, 0.5, 0.9],
    lines: [
      [0.1, 0.12, 0.14],
      [0.3, 0.32, 0.34],
      [0.5, 0.52, 0.54],
    ],
    cells: [
      { unitId: "A2", row: 0, spans: [[0, 2]] },
      { unitId: "A1", row: 1, spans: [[0, 1], [1, 2]] },
    ],
  };

  it("builds a perspective-following polygon per cell span", () => {
    const shapes = resolveFacadeGrid(grid);
    const a2 = shapes.find((shape) => shape.unitId === "A2");
    expect(a2?.polygons).toEqual([
      [
        [0.1, 0.1],
        [0.5, 0.12],
        [0.9, 0.14],
        [0.9, 0.34],
        [0.5, 0.32],
        [0.1, 0.3],
      ],
    ]);
    expect(shapes.find((shape) => shape.unitId === "A1")?.polygons).toHaveLength(2);
  });

  it("adjacent floors share their boundary exactly, so no gaps or overlaps exist", () => {
    const shapes = resolveFacadeGrid(grid);
    const upperBottom = shapes.find((shape) => shape.unitId === "A2")!.polygons[0]!.slice(3).reverse();
    const lowerTop = shapes.find((shape) => shape.unitId === "A1")!.polygons.flatMap((polygon) => polygon.slice(0, 2));
    for (const point of upperBottom) expect(lowerTop).toContainEqual(point);
  });

  it("rejects cells that reference missing lines or invalid spans", () => {
    expect(() => resolveFacadeGrid({ ...grid, cells: [{ unitId: "X", row: 5, spans: [[0, 1]] }] })).toThrow(/missing floor line/);
    expect(() => resolveFacadeGrid({ ...grid, cells: [{ unitId: "X", row: 0, spans: [[1, 1]] }] })).toThrow(/invalid span/);
  });
});

describe("hotspotsForFrame", () => {
  it("uses the exact frame or the nearest defined one", () => {
    const sets = { "0": { polygons: [] }, "10": { polygons: [{ unitId: "B", polygon: square }] } };
    expect(hotspotsForFrame(sets, 0)).toBe(sets["0"]);
    expect(hotspotsForFrame(sets, 8)).toBe(sets["10"]);
    expect(hotspotsForFrame(undefined, 3)).toBeUndefined();
  });
});

describe("image fitting", () => {
  it("cover-fits with a focal point and round-trips viewport coordinates", () => {
    const fit = coverFit(1280, 720, 390, 844, [0.52, 0.5]);
    expect(fit.height).toBeCloseTo(844);
    expect(fit.width).toBeGreaterThan(390);
    const point: [number, number] = [0.3, 0.7];
    const back = viewportToImage(imageToViewport(point, fit), fit);
    expect(back[0]).toBeCloseTo(0.3);
    expect(back[1]).toBeCloseTo(0.7);
  });

  it("fits a region of interest inside the space left by UI insets", () => {
    const region: [number, number, number, number] = [0.2, 0.1, 0.8, 0.9];
    const insets = { top: 60, right: 10, bottom: 200, left: 10 };
    const fit = regionFit(1280, 720, 390, 844, region, insets, 0);
    const [x0, y0] = imageToViewport([region[0], region[1]], fit);
    const [x1, y1] = imageToViewport([region[2], region[3]], fit);
    expect(x0).toBeGreaterThanOrEqual(insets.left - 1e-6);
    expect(x1).toBeLessThanOrEqual(390 - insets.right + 1e-6);
    expect(y0).toBeGreaterThanOrEqual(insets.top - 1e-6);
    expect(y1).toBeLessThanOrEqual(844 - insets.bottom + 1e-6);
    expect((x0 + x1) / 2).toBeCloseTo(195);
  });
});

describe("layoutRectToImage", () => {
  it("maps metric room rectangles into the plan frame", () => {
    const layout = { outline: { width: 10, depth: 5 } } as Layout;
    const polygon = layoutRectToImage(layout, [0, 0, 5, 5], [0.2, 0.1, 0.8, 0.9]);
    expect(polygon[0]).toEqual([0.2, 0.1]);
    expect(polygon[2]![0]).toBeCloseTo(0.5);
    expect(polygon[2]![1]).toBeCloseTo(0.9);
  });
});
