import { describe, expect, it } from "vitest";
import { ExteriorSequenceViewer, frameAzimuthDeg, isFacadeVisibleAt } from "./ExteriorSequenceViewer";

describe("ExteriorSequenceViewer", () => {
  it("wraps frames on a ring and builds a preload order from the current index", () => {
    const viewer = new ExteriorSequenceViewer({ frameCount: 12, primaryFrame: 0 }, { day: "exterior-day", evening: "exterior-evening" });
    viewer.seek(11);
    viewer.step(1);
    expect(viewer.currentFrame).toBe(0);
    expect(viewer.preloadOrder()[0]).toBe(0);
    expect(viewer.preloadWindow(1)).toEqual([11, 0, 1]);
  });

  it("only marks frames near selection keys as selectable", () => {
    const viewer = new ExteriorSequenceViewer({ frameCount: 12, primaryFrame: 0, selectionRadius: 2 }, { day: "exterior-day", evening: "exterior-evening" });
    expect(viewer.isSelectableFrame(0, [0, 11])).toBe(true);
    expect(viewer.isSelectableFrame(2, [0, 11])).toBe(true);
    expect(viewer.isSelectableFrame(5, [0, 11])).toBe(false);
    expect(viewer.isSelectableFrame(10, [0, 11])).toBe(true);
  });

  it("reports partial completeness until a production frame set ships", () => {
    const partial = new ExteriorSequenceViewer(
      { frameCount: 12, completeness: "partial", targetFrameCount: 180 },
      { day: "exterior-day", evening: "exterior-evening" },
    );
    expect(partial.isProductionComplete).toBe(false);
    const complete = new ExteriorSequenceViewer(
      { frameCount: 180, completeness: "complete", targetFrameCount: 180 },
      { day: "exterior-day", evening: "exterior-evening" },
    );
    expect(complete.isProductionComplete).toBe(true);
  });

  it("culls opposite facades by azimuth", () => {
    expect(frameAzimuthDeg(0, 12, 180)).toBe(180);
    expect(isFacadeVisibleAt("SW", 180, 95)).toBe(true);
    expect(isFacadeVisibleAt("SE", 180, 95)).toBe(true);
    expect(isFacadeVisibleAt("N", 180, 95)).toBe(false);
    const viewer = new ExteriorSequenceViewer(
      { frameCount: 12, startAzimuthDeg: 180, facadeHalfAngleDeg: 95 },
      { day: "exterior-day", evening: "exterior-evening" },
    );
    expect(viewer.isFacadeVisible("SW", 0)).toBe(true);
    expect(viewer.isFacadeVisible("N", 0)).toBe(false);
  });
});
