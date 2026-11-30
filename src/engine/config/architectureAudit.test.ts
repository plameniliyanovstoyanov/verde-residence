import { describe, expect, it } from "vitest";
import { loadProject } from "../../test/fixtures";
import { auditArchitecture } from "./architectureAudit";

describe("architectureAudit", () => {
  it("flags no duplicate Type C interior masters after the consistency rebuild", async () => {
    const loaded = await loadProject("verde");
    const findings = auditArchitecture(loaded.project, loaded.layouts, loaded.units);
    const typeC = findings.filter((finding) => finding.apartmentType === "type-c");
    expect(typeC.filter((finding) => finding.code === "duplicate-interior-source")).toEqual([]);
    expect(typeC.filter((finding) => finding.code === "missing-polygon")).toEqual([]);
    expect(typeC.filter((finding) => finding.severity === "error" && finding.code.startsWith("missing-"))).toEqual([]);
    expect(typeC.filter((finding) => finding.code === "disconnected-panorama")).toEqual([]);
    expect(typeC.filter((finding) => finding.code === "room-without-panorama")).toEqual([]);
    expect(typeC.filter((finding) => finding.code === "placeholder-panorama")).toEqual([]);
  });
});

