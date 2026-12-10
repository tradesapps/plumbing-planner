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

  it("refuses the tub when the branch cannot roll 22.5° into the main", () => {
    for (const row of [load(0.75, '-6"', false), load(0.75, '-6"', true), load(1.5, '-6"', true)]) {
      expect(row.red.some((problem) => /bathtub has no valid route[\s\S]*22\.5°/.test(problem.message))).toBe(true);
      expect(row.size).toBeUndefined();
      expect(row.red.some((problem) => /minimum slope|0\.24 in\/ft/.test(problem.message))).toBe(false);
      expect(row.joist5).toBeUndefined();
      expect(row.joist6).toBeUndefined();
    }
  });

  it("refuses the tub at every half inch of drain elevation", () => {
    const rows = [load(0.75, '-6.5"', true), load(0.75, '-5.75"', true), load(1.5, '-6.5"', true), load(1.5, '-5.5"', true)];
    for (const row of rows) {
      expect(row.red.some((problem) => /bathtub has no valid route[\s\S]*22\.5°/.test(problem.message))).toBe(true);
      expect(row.joist5).toBeUndefined();
      expect(row.red.some((problem) => /0\.24 in\/ft/.test(problem.message))).toBe(false);
    }
  });
});
