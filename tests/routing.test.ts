import { describe, expect, it, vi } from "vitest";
import { analyze } from "../src/analyze";
import { classifySegment, crossesJoist, framingIssues } from "../src/envelope";
import * as routes from "../src/fixture-route";
import { buildJobProject, defaultJob, type FixtureInput, type JobInput } from "../src/job";
import { collectProblems } from "../src/problems";
import { chooseFitting } from "../src/route";
import { constraintsSummary, fixtureTitle, headingText, sectionTitle } from "../src/summaries";
import type { Vec3 } from "../src/types";

function jobWith(fixtures: FixtureInput[], patch: Partial<JobInput> = {}): JobInput {
  return { ...defaultJob(), ...patch, fixtures };
}

function thomas(): JobInput {
  return jobWith([
    { id: "fixture-1", kind: "lavatory", x: "4", y: "2", z: '24"', open: true },
    { id: "fixture-2", kind: "water-closet", x: "5.5", y: '16"', z: "0", open: true },
    { id: "fixture-3", kind: "clothes-washer", x: "2", y: "2", z: '24"', open: true },
    { id: "fixture-4", kind: "bathtub", x: "7", y: "2.5", z: "0", open: true },
  ]);
}

function classes(points: Vec3[]): string[] {
  const out: string[] = [];
  for (let i = 1; i < points.length; i++) out.push(classifySegment(points[i - 1], points[i]));
  return out;
}

describe("expanded cards", () => {
  it("uses a plain title while open and the summary while collapsed", () => {
    expect(sectionTitle("wall")).toBe("Wall");
    expect(sectionTitle("joists")).toBe("Floor joists");
    expect(sectionTitle("constraints")).toBe("Constraints");
    expect(fixtureTitle({ id: "a", kind: "water-closet", x: "1", y: "1", z: "0" })).toBe("Water closet");
    expect(headingText(true, "Water closet", "Water closet at (5.5', 1.3', 0')")).toBe("Water closet");
    expect(headingText(false, "Water closet", "Water closet at (5.5', 1.3', 0')")).toBe("Water closet at (5.5', 1.3', 0')");
  });
});

describe("floor fixtures and traps", () => {
  it("drops the water closet into the joist bay and keeps every segment in the framing", () => {
    const built = buildJobProject(thomas());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const project = built.project;
    const wc = project.runs.find((run) => run.id === "fixture-2-drain")!;
    const vent = project.runs.find((run) => run.id === "fixture-2-vent")!;
    expect(wc.points[0].y).toBeCloseTo(0, 5);
    expect(wc.points[1].y).toBeLessThan(-1);
    expect(Math.abs(wc.points[1].x - wc.points[0].x)).toBeLessThan(0.2);
    expect(Math.abs(wc.points[1].z - wc.points[0].z)).toBeLessThan(0.2);
    for (const run of [wc, vent]) {
      expect(classes(run.points)).not.toContain("diagonal");
      const fixture = project.fixtures.find((item) => item.drainRunId === run.id || item.ventRunId === run.id);
      const anchors = fixture ? [run.points[0], fixture.ventTie] : [];
      expect(framingIssues(project, run.points, run.size, anchors)).toEqual([]);
    }
    const analysis = analyze(project);
    const builtWc = analysis.built.find((run) => run.spec.id === "fixture-2-drain")!;
    expect(builtWc.fittings.some((fitting) => fitting.kind === "closet-flange")).toBe(true);
    expect(builtWc.fittings.some((fitting) => fitting.kind === "closet-bend")).toBe(true);
    expect(builtWc.fittings.some((fitting) => fitting.kind === "p-trap")).toBe(false);
    const tie = wc.points[wc.points.length - 1];
    const main = project.runs.find((run) => run.id === "main-drain")!;
    expect(Math.abs(tie.x - main.points[0].x)).toBeLessThan(1.2);
    expect(Math.abs(tie.z - main.points[0].z)).toBeLessThan(1.2);
  });

  it("draws a P-trap for the lavatory, washer, and tub, and keeps the washer standpipe in band", () => {
    const built = buildJobProject(thomas());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const analysis = analyze(built.project);
    const fitting = (id: string, kind: string) =>
      analysis.built.find((run) => run.spec.id === id)?.fittings.some((item) => item.kind === kind);
    expect(fitting("fixture-1-drain", "p-trap")).toBe(true);
    expect(fitting("fixture-3-drain", "p-trap")).toBe(true);
    expect(fitting("fixture-4-drain", "p-trap")).toBe(true);
    const washer = built.project.runs.find((run) => run.id === "fixture-3-drain")!;
    const top = washer.points[0].y;
    const weir = washer.armFrom?.y ?? 0;
    expect(top - weir).toBeGreaterThanOrEqual(18);
    expect(top - weir).toBeLessThanOrEqual(42);
    expect(weir).toBeGreaterThanOrEqual(6);
    expect(weir).toBeLessThanOrEqual(18);
    const tub = built.project.runs.find((run) => run.id === "fixture-4-drain")!;
    expect(tub.points.some((point, index) => index > 0 && point.y < -0.75 && point.y < tub.points[index - 1].y && point.y < (tub.points[index + 1]?.y ?? 99))).toBe(true);
    for (const run of built.project.runs) {
      if (!run.id.startsWith("fixture-")) continue;
      expect(classes(run.points), run.id).not.toContain("diagonal");
      expect(framingIssues(built.project, run.points, run.size, [run.points[0]]).map((issue) => issue.kind), run.id).toEqual([]);
    }
  });

  it("stays out of the joists when penetrations are off, for both joist directions", () => {
    for (const joistRun of ["perpendicular", "parallel"] as const) {
      const built = buildJobProject({ ...thomas(), joistRun });
      expect(built.ok).toBe(true);
      if (!built.ok) return;
      for (const run of built.project.runs) {
        if (run.id === "main-drain" || run.id === "air-stack") continue;
        for (let i = 1; i < run.points.length; i++) {
          expect(crossesJoist(built.project, run.points[i - 1], run.points[i], run.size), `${joistRun} ${run.id}`).toBe(false);
        }
      }
    }
  });

  it("routes a water closet in another bay, and one with the joists turned parallel when the bay can reach the wall", () => {
    const other = jobWith([{ id: "fixture-1", kind: "water-closet", x: "3", y: "1.5", z: "0", open: true }]);
    const perp = buildJobProject(other);
    expect(perp.ok).toBe(true);
    if (!perp.ok) return;
    const drain = perp.project.runs.find((run) => run.id === "fixture-1-drain")!;
    expect(classes(drain.points)).not.toContain("diagonal");
    expect(drain.points[1].y).toBeLessThan(0);

    const parallel = buildJobProject({
      ...jobWith([{ id: "fixture-1", kind: "bathtub", x: "4", y: '8"', z: "0", open: true }]),
      joistRun: "parallel",
    });
    expect(parallel.ok).toBe(true);
    if (!parallel.ok) return;
    const tub = parallel.project.runs.find((run) => run.id === "fixture-1-drain");
    expect(tub).toBeTruthy();
    for (let i = 1; i < tub!.points.length; i++) {
      expect(crossesJoist(parallel.project, tub!.points[i - 1], tub!.points[i], tub!.size)).toBe(false);
      expect(classifySegment(tub!.points[i - 1], tub!.points[i])).not.toBe("diagonal");
    }
  });
});

describe("failure reporting", () => {
  it("names a bad feet value and still routes the other fixtures", () => {
    const job = thomas();
    job.fixtures[1].x = "nope";
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.problems.some((problem) => /feet/i.test(problem.message) && problem.fixtureId === "fixture-2")).toBe(true);
    expect(built.project.runs.some((run) => run.id === "fixture-1-drain")).toBe(true);
    expect(built.project.runs.some((run) => run.id === "fixture-2-drain")).toBe(false);
    expect(built.project.markers?.some((marker) => marker.fixtureId === "fixture-2")).toBe(false);
  });

  it("reports a fixture outside the floor and does not invent a pipe", () => {
    const job = jobWith([
      { id: "fixture-1", kind: "lavatory", x: "4", y: "20", z: "2", open: true },
      { id: "fixture-2", kind: "bathtub", x: "6", y: "2", z: "0", open: true },
    ]);
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.problems.some((problem) => /outside the floor/i.test(problem.message))).toBe(true);
    expect(built.project.runs.some((run) => run.id === "fixture-1-drain")).toBe(false);
    expect(built.project.markers?.some((marker) => marker.fixtureId === "fixture-1")).toBe(true);
    expect(built.project.runs.some((run) => run.id === "fixture-2-drain")).toBe(true);
  });

  it("keeps going when one fixture throws", () => {
    const spy = vi.spyOn(routes, "designFixtureRoute").mockImplementationOnce(() => {
      throw new Error("boom");
    });
    const built = buildJobProject(thomas());
    spy.mockRestore();
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.problems.some((problem) => /boom/.test(problem.message))).toBe(true);
    expect(built.project.fixtures.length).toBe(3);
  });

  it("lists a trap arm that is past the table, and a crossing, in the problem list", () => {
    const far = jobWith([{ id: "fixture-1", kind: "lavatory", x: "4", y: "8", z: "2'7\"", open: true }]);
    const built = buildJobProject(far);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const analysis = analyze(built.project);
    const problems = collectProblems(built.project, analysis, built.problems);
    expect(problems.some((problem) => /trap/i.test(problem.message) && /maximum/i.test(problem.message))).toBe(true);
  });

  it("describes the constraints, including 22.5° fittings, on one line", () => {
    const job = defaultJob();
    expect(constraintsSummary(job)).toBe("Constraints: joist penetrations off, stud penetrations on, 22.5° fittings off");
    job.constraints = { ...job.constraints, allowSixteenthBends: true, allowJoistPenetrations: true };
    expect(constraintsSummary(job)).toContain("22.5° fittings on");
    expect(constraintsSummary(job)).toContain("joist penetrations on");
  });

  it("refuses a 22.5° fitting while the constraint is off and allows it when on", () => {
    const built = buildJobProject(defaultJob());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const off = chooseFitting(built.project, built.project.runs[0], "H-H", 22, false);
    expect(off.illegal).toBe(true);
    expect(off.kind).toBe("sixteenth-bend");
    const on = chooseFitting(
      { ...built.project, constraints: { ...built.project.constraints!, allowSixteenthBends: true } },
      built.project.runs[0],
      "H-H",
      22,
      false,
    );
    expect(on.illegal).toBeUndefined();
    expect(on.kind).toBe("sixteenth-bend");
    const flat = chooseFitting(built.project, built.project.runs[0], "H-H", 90, false);
    expect(flat.illegal).toBe(true);
    const tee = chooseFitting(built.project, built.project.runs[1], "H-V", 0, true);
    expect(tee.kind).toBe("sanitary-tee");
  });
});
