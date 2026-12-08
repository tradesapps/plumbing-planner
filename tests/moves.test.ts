import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { buildJobProject, defaultJob, type JobInput } from "../src/job";
import { collectProblems } from "../src/problems";
import { constraintsSummary } from "../src/summaries";

/** Two wall fixtures close enough to share a riser, on a 2x4 wall, with a horizontal main. */
function pair(): JobInput {
  const job = defaultJob();
  job.name = "shared pair";
  job.constraints = { ...job.constraints, allowJoistPenetrations: true, allowBumpOut: false };
  job.drainOrientation = "horizontal";
  job.drainSize = 3;
  job.drainX = "6";
  job.drainY = "4";
  job.drainZ = '-6"';
  job.drainDir = "+Y";
  job.drainLength = "8";
  job.ventX = "6.25";
  job.ventY = '1.75"';
  job.ventSize = 2;
  job.fixtures = [
    { id: "fixture-1", kind: "lavatory", x: "4", y: "1", z: '24"', outlet: "wall" },
    { id: "fixture-2", kind: "clothes-washer", x: "2", y: "2", z: '24"', outlet: "wall" },
  ];
  return job;
}

describe("router moves", () => {
  it("crosses the lav arm clear of the riser instead of overlapping it", () => {
    const built = buildJobProject(pair());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.project.routeMoves?.map((move) => move.id)).toContain("cross-over");
    const analysis = analyze(built.project);
    for (const crossing of analysis.crossings) expect(crossing.surfaceClearanceIn).toBeGreaterThanOrEqual(0);
    expect(built.project.bumpOuts ?? []).toHaveLength(0);
  });

  it("adds a smaller dry vent when a 2 inch horizontal would bore the studs", () => {
    const built = buildJobProject(pair());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.project.routeMoves?.map((move) => move.id)).toContain("dry-vent-above");
    const dry = built.project.runs.find((run) => run.id.startsWith("dry-vent-"));
    expect(dry?.size).toBe(1.5);
    expect(dry?.service).toBe("vent");
    expect(built.project.bumpOuts ?? []).toHaveLength(0);
  });

  it("names the joist when a branch cannot reach the main without a bore", () => {
    const job = JSON.parse(readFileSync(new URL("./fixtures/thomas-job.json", import.meta.url), "utf8")) as JobInput;
    job.constraints = { ...job.constraints, allowJoistPenetrations: false };
    for (const fixture of job.fixtures) fixture.joistPenetrations = "deny";
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const analysis = analyze(built.project);
    expect(analysis.holes.filter((hole) => hole.memberKind === "joist" && hole.status === "fail")).toHaveLength(0);
    const problems = collectProblems(built.project, analysis, built.problems);
    const named = problems.filter((problem) => /cannot reach the main/.test(problem.message) && /joist \d/.test(problem.message));
    expect(named.length).toBeGreaterThan(0);
    expect(built.project.routeMoves?.map((move) => move.id)).toContain("gather-above-plate");
  });

  it("keeps a UPC deviation amber until Strict UPC is on", () => {
    const job = defaultJob();
    expect(constraintsSummary(job)).toBe(
      'Constraints: joist penetrations off, stud penetrations on, 22.5° fittings off, bump-out off, 2" above the plate',
    );
    job.constraints.strictUpc = true;
    expect(constraintsSummary(job)).toBe(
      'Constraints: joist penetrations off, stud penetrations on, 22.5° fittings off, bump-out off, 2" above the plate',
    );

    const thomas = JSON.parse(readFileSync(new URL("./fixtures/thomas-job.json", import.meta.url), "utf8")) as JobInput;
    const loose = buildJobProject(thomas);
    expect(loose.ok).toBe(true);
    if (!loose.ok) return;
    const looseProblems = collectProblems(loose.project, analyze(loose.project), loose.problems);
    const amber = looseProblems.filter((problem) => problem.severity === "deviation");
    expect(amber.length).toBeGreaterThan(0);
    const strictJob = JSON.parse(readFileSync(new URL("./fixtures/thomas-job.json", import.meta.url), "utf8")) as JobInput;
    strictJob.constraints = { ...strictJob.constraints, strictUpc: true };
    const strict = buildJobProject(strictJob);
    expect(strict.ok).toBe(true);
    if (!strict.ok) return;
    const strictProblems = collectProblems(strict.project, analyze(strict.project), strict.problems);
    for (const problem of amber) {
      const match = strictProblems.find((item) => item.message === problem.message);
      expect(match?.severity, problem.message).toBe("fail");
    }
    expect(strictProblems.some((problem) => problem.severity === "deviation")).toBe(false);
  });
});
