import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { buildJobProject, type JobInput } from "../src/job";
import { scoreProject, searchMoves } from "../src/moves";
import { subfloorCrossings } from "../src/openings";
import { collectProblems } from "../src/problems";
import {
  activeObstacles,
  barrelRadius,
  fromJoistIn,
  inchesField,
  liftOverObstacles,
  lowestCenterY,
  lowestOutsideY,
  lowestPast,
  obstaclePassages,
  segmentsPast,
} from "../src/obstacles";
import { gradeQuarterSlope } from "../src/route";

function load(name: string): JobInput {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as JobInput;
}

/** Keep the file's main fixed to the joists, then set the finished-floor thickness. */
function atThickness(name: string, inches: number, catalog = true): JobInput {
  const job = load(name);
  if (!job.drainFromJoist?.trim()) job.drainFromJoist = inchesField(fromJoistIn(undefined, job.drainZ, 1.5));
  job.subfloorLayers = 1;
  job.subfloorLayerIn = inches;
  job.catalogFittings = catalog;
  return job;
}

function built(job: JobInput) {
  const result = buildJobProject(job);
  if (!result.ok) throw new Error(result.errors.map((error) => error.message).join(" "));
  const analysis = analyze(result.project);
  return { project: result.project, analysis, problems: result.problems };
}

function tie(project: ReturnType<typeof built>["project"]) {
  const rule = analyze(project).rules.find((item) => item.ruleId === "dwv.wc-tie");
  const stack = analyze(project).wcStack;
  return { status: rule?.status, margin: stack?.marginIn ?? 0, shortfall: stack?.shortfallIn ?? 0, stack };
}

describe("joist datum and mid-span blocking", () => {
  it("reads an old finished-floor drainZ at the job's subfloor, and stores the joist measurement", () => {
    const job = load("thomas-job-real.json");
    expect(job.drainFromJoist).toBeUndefined();
    expect(fromJoistIn(undefined, job.drainZ, 1.5)).toBeCloseTo(-4.5, 5);
    const thick = built(atThickness("thomas-job-real.json", 1.5));
    const thin = built(atThickness("thomas-job-real.json", 0.75));
    expect(thick.project.runs.find((run) => run.id === "main-drain")?.points[0].y).toBeCloseTo(-6, 2);
    expect(thin.project.runs.find((run) => run.id === "main-drain")?.points[0].y).toBeCloseTo(-5.25, 2);
    expect(tie(thick.project).margin).toBeCloseTo(-0.75, 1);
    expect(tie(thin.project).margin).toBeCloseTo(-1.5, 1);
  });

  it("gives the lower main zero margin at 1.5 inch and a 0.75 inch miss at one sheet", () => {
    const thick = built(atThickness("thomas-job-real-main-lower.json", 1.5));
    const thin = built(atThickness("thomas-job-real-main-lower.json", 0.75));
    expect(fromJoistIn("-5.25\"", "-6\"", 1.5)).toBeCloseTo(-5.25, 5);
    expect(tie(thick.project).margin).toBeCloseTo(0, 1);
    expect(tie(thin.project).margin).toBeCloseTo(-0.75, 1);
    expect(tie(thick.project).status).not.toBe("fail");
    expect(tie(thin.project).status).toBe("fail");
  });

  it("keeps the pipe above the blocking, and removal does not recover a shortfall the main still owns", () => {
    const job = atThickness("thomas-job-real.json", 1.5);
    const kept = built(job);
    const obstacle = activeObstacles(kept.project)[0];
    expect(obstacle).toBeTruthy();
    expect(obstacle.alongIn).toBeCloseTo(72, 5);
    expect(obstacle.removable).toBe(true);
    const outside = lowestOutsideY(kept.project, obstacle);
    const center = lowestCenterY(kept.project, obstacle, barrelRadius(3));
    // 9.25" joist, 1.5" piece, 0.25" clearance. The 3" centerline is another 1.75" up.
    expect(outside - (kept.project.floor.topIn - 9.25)).toBeCloseTo(1.75, 2);
    expect(center - outside).toBeCloseTo(1.75, 2);

    const raised = structuredClone(kept.project);
    liftOverObstacles(raised);
    const removed = structuredClone(kept.project);
    for (const item of removed.obstacles ?? []) item.removed = true;

    const report = (project: typeof kept.project) => {
      const analysis = analyze(project);
      const wc = project.runs.find((run) => run.id === "fixture-2-drain");
      const axis = project.floor.runAxis;
      const station = obstacle.alongIn + obstacle.thicknessIn / 2;
      const pieces = wc ? segmentsPast(project, wc.points, wc.id, station) : [];
      const low = wc ? lowestPast(wc.points, axis, obstacle.alongIn - obstacle.thicknessIn / 2) : undefined;
      const passages = obstaclePassages(project, analysis.built, (run) => barrelRadius(run.spec.size));
      const wcPass = passages.find((item) => item.runId === "fixture-2-drain");
      return {
        low,
        pieces: pieces.map((piece) => ({
          plan: Number(piece.planIn.toFixed(1)),
          slope: Number(piece.slopeInPerFt.toFixed(3)),
          grade: gradeQuarterSlope(piece.slopeInPerFt),
        })),
        margin: analysis.wcStack?.marginIn,
        wcClearance: wcPass?.marginIn,
        clashes: passages.filter((item) => item.marginIn < -0.05).map((item) => item.runId),
      };
    };

    const keptReport = report(raised);
    const removedReport = report(removed);
    expect(keptReport.wcClearance ?? 0).toBeGreaterThan(-0.05);
    expect(removedReport.margin).toBeCloseTo(keptReport.margin ?? 0, 2);
    // The stated main is still 0.75" above a true 2% arrival. Taking the blocking out does not close that.
    expect(removedReport.margin ?? 0).toBeLessThan(-0.5);
    expect(keptReport.pieces.every((piece) => piece.grade !== "fail" || piece.plan < 12)).toBe(true);

    const extras = kept.problems;
    const keptScore = scoreProject(structuredClone(raised), extras);
    const removedProject = structuredClone(removed);
    removedProject.deviations = [
      ...(removedProject.deviations ?? []),
      {
        id: "deviation:obstacle:removed",
        severity: "deviation",
        message: "Structural change: blocking removed or relocated.",
        sectionId: "joists",
      },
    ];
    const removedScore = scoreProject(removedProject, extras);
    expect(keptScore).toBeLessThanOrEqual(removedScore);

    const searched = structuredClone(kept.project);
    searchMoves(searched, kept.problems);
    expect(searched.deviations?.some((problem) => /blocking removed/.test(problem.message))).toBe(false);
    expect(searched.obstacles?.some((item) => item.removed)).toBe(false);
  });

  it("removes the blocking at one sheet only when holding 2% would otherwise hit it", () => {
    const locked = atThickness("thomas-job-real.json", 0.75);
    for (const item of locked.obstacles ?? []) item.removable = false;
    const kept = built(locked);
    const obstacle = activeObstacles(kept.project)[0];
    const analysis = analyze(kept.project);
    const passages = obstaclePassages(kept.project, analysis.built, (run) => barrelRadius(run.spec.size));
    const wcClearance = passages.find((item) => item.runId === "fixture-2-drain")?.marginIn ?? 0;
    const mainClearance = passages.find((item) => item.runId === "main-drain")?.marginIn ?? 0;
    // The 2% closet line is through the piece. The main itself still clears it.
    expect(wcClearance).toBeLessThan(-0.05);
    expect(mainClearance).toBeGreaterThan(0.5);

    const raised = structuredClone(kept.project);
    expect(liftOverObstacles(raised)).toBe(true);
    const wc = raised.runs.find((run) => run.id === "fixture-2-drain");
    let approach = 1;
    for (let i = 1; i < (wc?.points.length ?? 0); i++) {
      const a = wc!.points[i - 1];
      const b = wc!.points[i];
      if (a.z < obstacle.alongIn && b.z >= obstacle.alongIn - 2) {
        approach = ((a.y - b.y) / Math.hypot(b.x - a.x, b.z - a.z)) * 12;
      }
    }
    // Lifting the crossing to the wood flattens the closet bend's run below the amber band.
    expect(approach).toBeLessThan(0.24);

    const thin = built(atThickness("thomas-job-real.json", 0.75));
    expect(thin.project.routeMoves?.some((move) => move.id === "remove-blocking")).toBe(true);
    expect(thin.project.obstacles?.every((item) => item.removed)).toBe(true);
    expect(thin.project.deviations?.some((problem) => /blocking removed/.test(problem.message))).toBe(true);
    // The tie shortfall is the main, and it is the same number with the piece gone.
    expect(tie(thin.project).margin).toBeCloseTo(tie(kept.project).margin, 2);
    expect(tie(thin.project).margin).toBeLessThan(-1);

    const station = obstacle.alongIn + obstacle.thicknessIn / 2;
    const axis = thin.project.floor.runAxis;
    for (const runId of ["fixture-2-drain", "main-drain"]) {
      const run = thin.project.runs.find((item) => item.id === runId);
      const pieces = run ? segmentsPast(thin.project, run.points, run.id, station) : [];
      expect(pieces.length).toBeGreaterThan(0);
      for (const piece of pieces) expect(piece.slopeInPerFt).toBeGreaterThanOrEqual(0.24);
    }
    const wcRun = thin.project.runs.find((item) => item.id === "fixture-2-drain");
    const low = wcRun ? lowestPast(wcRun.points, axis, obstacle.alongIn - obstacle.thicknessIn / 2) : undefined;
    expect(low).toBeCloseTo(tie(thin.project).stack?.requiredCenterY ?? 0, 2);

    const keptScore = scoreProject(structuredClone(kept.project), []);
    const raisedScore = scoreProject(raised, []);
    const removedScore = scoreProject(structuredClone(thin.project), []);
    expect(removedScore).toBeLessThan(keptScore);
    expect(removedScore).toBeLessThan(raisedScore);

    const lower = built(atThickness("thomas-job-real-main-lower.json", 1.5));
    expect(lower.project.obstacles?.some((item) => item.removed)).toBe(false);
    expect(tie(lower.project).margin).toBeCloseTo(0, 1);
  });

  it("counts the catalog hub face inside the subfloor as one closet hole", () => {
    const lower = built(atThickness("thomas-job-real-main-lower.json", 1.5));
    const problems = collectProblems(lower.project, lower.analysis, lower.problems);
    const red = problems.filter((problem) => problem.severity === "fail");
    expect(red.map((problem) => problem.message)).toEqual([]);
    const crossings = subfloorCrossings(lower.project).filter((crossing) => crossing.runId === "fixture-2-drain");
    expect(crossings).toHaveLength(1);
    const sheet = lower.analysis.holes.filter((hole) => hole.memberKind === "subfloor" && hole.runId === "fixture-2-drain");
    expect(sheet).toHaveLength(1);
  });
});
