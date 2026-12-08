import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { classifySegment } from "../src/envelope";
import { buildJobProject, defaultJob, type JobInput } from "../src/job";
import { searchMoves } from "../src/moves";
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
    const moves = built.project.routeMoves?.map((move) => move.id) ?? [];
    expect(moves.some((id) => id === "join-riser" || id === "cross-over")).toBe(true);
    const analysis = analyze(built.project);
    for (const crossing of analysis.crossings) expect(crossing.surfaceClearanceIn).toBeGreaterThanOrEqual(0);
    expect(built.project.bumpOuts ?? []).toHaveLength(0);
    expect(built.project.deviations?.some((problem) => problem.id.startsWith("deviation:cabinet:"))).toBe(false);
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
    expect(named.some((problem) => /would rise/.test(problem.message))).toBe(true);
    expect(built.project.routeMoves?.map((move) => move.id)).toContain("gather-above-plate");
    const main = built.project.runs.find((run) => run.id === "main-drain")!;
    const shared = built.project.runs.find((run) => run.name === "Shared drain")!;
    const end = shared.points[shared.points.length - 1];
    expect(Math.abs(end.x - main.points[0].x)).toBeLessThan(1.5);
    expect(analysis.holes.filter((hole) => hole.runId === shared.id && hole.memberKind === "joist")).toHaveLength(0);
  });

  it("shifts a drain inside one joist bay and reaches the main without a bore", () => {
    const job = defaultJob();
    job.drainOrientation = "horizontal";
    job.drainSize = 3;
    job.drainX = "5.5";
    job.drainY = "6";
    job.drainZ = '-6"';
    job.drainDir = "+Y";
    job.drainLength = "8";
    job.joistRun = "perpendicular";
    job.joistOffset = '-5"';
    job.constraints = { ...job.constraints, allowJoistPenetrations: false };
    job.fixtures = [
      { id: "fixture-1", kind: "water-closet", outlet: "floor", joistPenetrations: "deny", x: "5'10\"", y: "16\"", z: "0" },
    ];
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.project.routeMoves?.map((move) => move.id)).toContain("roll-in-bay");
    const wc = built.project.runs.find((run) => run.id === "fixture-1-drain")!;
    const main = built.project.runs.find((run) => run.id === "main-drain")!;
    const end = wc.points[wc.points.length - 1];
    expect(Math.abs(end.x - main.points[0].x)).toBeLessThan(1.5);
    const analysis = analyze(built.project);
    expect(analysis.holes.filter((hole) => hole.runId === wc.id && hole.memberKind === "joist")).toHaveLength(0);
    const rolled = built.project.routeMoves?.find((move) => move.id === "roll-in-bay");
    const offset = wc.points.some((point, index) => index > 0 && classifySegment(wc.points[index - 1], point) === "offset45");
    if (/two 45s/.test(rolled?.why ?? "")) expect(offset).toBe(true);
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
    const upgraded = amber.filter((problem) => strictProblems.some((item) => item.message === problem.message));
    expect(upgraded.length).toBeGreaterThan(0);
    for (const problem of upgraded) {
      const match = strictProblems.find((item) => item.message === problem.message);
      expect(match?.severity, problem.message).toBe("fail");
    }
    expect(strictProblems.some((problem) => problem.severity === "deviation")).toBe(false);
  });

  it("reframes a stud when the bore does not fit, and draws a header plus two cripples", () => {
    const built = buildJobProject(pair());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    built.project.runs.push({
      id: "fat-vent",
      name: "Fat vent",
      service: "vent",
      size: 3,
      points: [
        { x: 40, y: 50, z: 1.75 },
        { x: 88, y: 50, z: 1.75 },
      ],
    });
    const problems = searchMoves(built.project, built.problems);
    expect(built.project.reframes?.length).toBeGreaterThan(0);
    expect(problems.some((problem) => /Reframe stud at x=\d+: header plus 2 cripples/.test(problem.message))).toBe(true);
    const analysis = analyze(built.project);
    expect(analysis.members.some((member) => member.label.startsWith("Header"))).toBe(true);
    expect(analysis.members.filter((member) => member.label.startsWith("Cripple")).length).toBeGreaterThanOrEqual(2);
    const reframed = new Set((built.project.reframes ?? []).map((item) => Math.round(item.at)));
    const stillFailing = analysis.holes.filter(
      (hole) => hole.runId === "fat-vent" && hole.memberKind === "stud" && hole.status === "fail" && reframed.has(Math.round(hole.center.x)),
    );
    expect(stillFailing).toHaveLength(0);
  });
});
