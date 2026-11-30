import { describe, expect, it } from "vitest";
import { ExteriorSequenceViewer } from "./ExteriorSequenceViewer";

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
});
