import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { catalogHubOutsideDiameter, catalogTrap } from "../src/data/fittings";
import { buildJobProject, defaultJob, type JobInput } from "../src/job";
import { jobFormHtml } from "../src/job-form";
import { collectProblems } from "../src/problems";

function realJob(): JobInput {
  return JSON.parse(readFileSync(new URL("./fixtures/thomas-job-real.json", import.meta.url), "utf8")) as JobInput;
}

function load(inches: number, drainZ: string, catalog: boolean) {
  const job = realJob();
  job.subfloorLayers = 1;
  job.subfloorLayerIn = inches;
  job.drainZ = drainZ;
  job.catalogFittings = catalog;
  const built = buildJobProject(job);
  if (!built.ok) throw new Error("job did not build");
  const analysis = analyze(built.project);
  const problems = collectProblems(built.project, analysis, built.problems);
  const joists = analysis.holes.filter((hole) => hole.memberKind === "joist" && hole.runId === "fixture-4-drain");
  const joist = (label: string) => joists.find((hole) => hole.memberLabel.includes(label));
  const closest = analysis.crossings.reduce((best, crossing) => Math.min(best, crossing.surfaceClearanceIn), Infinity);
  const tub = analysis.budgets.find((budget) => budget.runId === "fixture-4-drain");
  return {
    red: problems.filter((problem) => problem.severity === "fail"),
    margin: built.project.trapMargins?.find((item) => item.runId === "fixture-4-drain"),
    joist5: joist("joist 5"),
    joist6: joist("joist 6"),
    closest,
    clashes: analysis.crossings.filter((crossing) => crossing.status === "fail"),
    slope: tub?.slopeInPerFt ?? 0,
    slopeRule: analysis.rules.find((rule) => rule.ruleId === "dwv.slope" && rule.subjectId === "fixture-4-drain"),
    size: built.project.runs.find((run) => run.id === "fixture-4-drain")?.size,
  };
}

describe("catalog fittings", () => {
  it("cites the Charlotte 2 inch and 3 inch rows and stays off by default", () => {
    expect(catalogHubOutsideDiameter(2, "ABS")).toBeCloseTo(2.37 + 2 * 0.156, 5);
    expect(catalogHubOutsideDiameter(3, "ABS")).toBeCloseTo(3.495 + 2 * 0.218, 5);
    expect(catalogHubOutsideDiameter(4, "ABS")).toBeCloseTo(4.495 + 2 * 0.25, 5);
    expect(catalogTrap(2, "ABS")).toMatchObject({ inletToOutletFace: 6 + 19 / 32, inletToBottom: 4.75, outletToBottom: 2.25 });
    expect(catalogTrap(3, "ABS")).toMatchObject({
      inletToOutletFace: 8 + 15 / 16,
      inletToBottom: 6 + 27 / 32,
      outletToBottom: 3 + 1 / 16,
    });
    expect(defaultJob().catalogFittings).toBeUndefined();
    const form = jobFormHtml(defaultJob());
    expect(form).toContain("Catalog fittings");
    expect(form).toContain("Charlotte Pipe");
  });

  it("keeps the generic trap passing, and does not fail the catalog trap at one sheet", () => {
    const generic = load(0.75, '-6"', false);
    const thin = load(0.75, '-6"', true);
    const thick = load(1.5, '-6"', true);
    expect(generic.red).toHaveLength(0);
    expect(generic.margin?.status).toBe("pass");
    expect(thin.size).toBe(2);
    expect(thin.margin?.status).toBe("pass");
    expect(thin.margin?.bottomMarginIn).toBeCloseTo(4.56, 1);
    expect(thick.margin?.status).toBe("pass");
    expect(thick.margin?.bottomMarginIn).toBeCloseTo(5.31, 1);
    expect(thin.margin!.bottomMarginIn).toBeGreaterThan(generic.margin!.bottomMarginIn);
    // The tub's drainage pieces are at 1/4 in/ft. The level trap bottom is not graded.
    expect(thin.red.filter((problem) => /minimum slope|0\.24 in\/ft/.test(problem.message))).toHaveLength(0);
    expect(thick.red.filter((problem) => /minimum slope|0\.24 in\/ft/.test(problem.message))).toHaveLength(0);
    expect(thin.slopeRule?.status).not.toBe("fail");
    expect(thin.joist5?.diameterIn).toBeCloseTo(2.5, 2);
    expect(thin.joist5?.status).toBe("warn");
    expect(thin.joist6?.diameterIn).toBeCloseTo(3, 2);
    expect(thin.joist6?.status).toBe("deviation");
    expect(thick.joist5?.status).toBe("deviation");
    expect(thick.joist6?.status).toBe("deviation");
    expect(generic.closest).toBeGreaterThan(0.5);
    const wcTub = (row: ReturnType<typeof load>) =>
      row.clashes.find(
        (crossing) =>
          (crossing.aRunId === "fixture-2-drain" && crossing.bRunId === "fixture-4-drain") ||
          (crossing.bRunId === "fixture-2-drain" && crossing.aRunId === "fixture-4-drain"),
      );
    expect(wcTub(thin)?.surfaceClearanceIn).toBeLessThan(0);
    expect(wcTub(thick)?.surfaceClearanceIn).toBeLessThan(0);
  });

  it("shows which check a half inch of drain elevation flips", () => {
    const thinLow = load(0.75, '-6.5"', true);
    const thinHigh = load(0.75, '-5.75"', true);
    const thickLow = load(1.5, '-6.5"', true);
    const thickHigh = load(1.5, '-5.5"', true);
    // The trap bottom stays clear across the whole half inch, at either thickness.
    for (const row of [thinLow, thinHigh, thickLow, thickHigh]) expect(row.margin?.status).toBe("pass");
    // A quarter inch higher puts joist 5 inside the 2 inch line at one sheet.
    expect(thinHigh.joist5?.status).toBe("deviation");
    // The catalog closet sits at the bend outlet, below the tub arm, so the half inch does not overlap them.
    expect(thinLow.clashes).toHaveLength(0);
    // At the double subfloor, half an inch lower stays clear. Half an inch higher lifts the tub arm into the closet outlet.
    expect(thickLow.clashes).toHaveLength(0);
    expect(
      thickHigh.clashes.some(
        (crossing) =>
          (crossing.aRunId === "fixture-2-drain" && crossing.bRunId === "fixture-4-drain") ||
          (crossing.bRunId === "fixture-2-drain" && crossing.aRunId === "fixture-4-drain"),
      ),
    ).toBe(true);
    expect(thickLow.red.some((problem) => /0\.24 in\/ft/.test(problem.message))).toBe(false);
    expect(thickHigh.red.some((problem) => /0\.24 in\/ft/.test(problem.message))).toBe(false);
  });
});
