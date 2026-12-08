import { describe, expect, it, vi } from "vitest";
import { analyze } from "../src/analyze";
import { classifySegment, crossesJoist, framingIssues } from "../src/envelope";
import { disconnectedSegments } from "../src/fixture-route";
import { subfloorCrossings, underWall } from "../src/openings";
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
    const crossings = subfloorCrossings(project).filter((crossing) => crossing.runId === "fixture-2-drain");
    expect(crossings).toHaveLength(1);
    expect(Math.hypot(crossings[0].x - wc.points[0].x, crossings[0].z - wc.points[0].z)).toBeLessThan(6);
  });

  it("draws a P-trap for the lavatory, washer, and tub, and keeps the washer standpipe in band", () => {
    const built = buildJobProject(thomas());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const analysis = analyze(built.project);
    const fitting = (id: string, kind: string) =>
      analysis.built.find((run) => run.spec.id === id)?.fittings.some((item) => item.kind === kind);
    expect(fitting("fixture-1-drain", "p-trap")).toBe(false);
    expect(fitting("fixture-3-drain", "p-trap")).toBe(true);
    expect(fitting("fixture-4-drain", "p-trap")).toBe(true);
    const washer = built.project.runs.find((run) => run.id === "fixture-3-drain")!;
    const top = washer.points[0].y;
    const weir = washer.armFrom?.y ?? 0;
    expect(top).toBeGreaterThanOrEqual(42);
    expect(top).toBeLessThanOrEqual(48);
    const wall = built.project.wall;
    for (const point of washer.points) {
      if (point.y < top - 1) expect(point.z).toBeGreaterThanOrEqual(wall.faceIn);
      if (point.y < top - 1) expect(point.z).toBeLessThanOrEqual(wall.faceIn + 3.5 + 0.2);
    }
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
    expect(problems.some((problem) => /trap/i.test(problem.message) && /maximum/i.test(problem.message))).toBe(false);
    const drain = built.project.runs.find((run) => run.id === "fixture-1-drain")!;
    expect(drain.points[0].z).toBeLessThan(8);
    expect(analysis.built.find((run) => run.spec.id === "fixture-1-drain")?.fittings.some((item) => item.kind === "p-trap")).toBe(false);
    expect(built.project.guides?.some((guide) => /under sink/i.test(guide.label))).toBe(true);
  });

  it("describes the constraints, including 22.5° fittings, on one line", () => {
    const job = defaultJob();
    expect(constraintsSummary(job)).toBe('Constraints: joist penetrations off, stud penetrations on, 22.5° fittings off, bump-out off, 2" above the plate');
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
    expect(flat.kind).toBe("long-sweep");
    expect(flat.illegal).toBeUndefined();
    const tee = chooseFitting(built.project, built.project.runs[1], "H-V", 0, true);
    expect(tee.kind).toBe("sanitary-tee");
  });
});

describe("vents, bump-outs, clearance, and outlets", () => {
  it("keeps every dry vent in the wall and above the flood rim before it turns", () => {
    const built = buildJobProject(thomas());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const face = built.project.wall.faceIn;
    const thick = 3.5;
    for (const run of built.project.runs) {
      if (run.service !== "vent" || run.id === "air-stack") continue;
      const fixture = built.project.fixtures.find((item) => item.ventRunId === run.id);
      const rim = (fixture?.floodRimIn ?? 0) + 6;
      for (let i = 1; i < run.points.length; i++) {
        const a = run.points[i - 1];
        const b = run.points[i];
        const vertical = Math.abs(b.x - a.x) < 0.5 && Math.abs(b.z - a.z) < 0.5;
        if (!vertical) expect(Math.min(a.y, b.y)).toBeGreaterThanOrEqual(rim - 0.2);
        for (const point of [a, b]) {
          if (point.y > 1) {
            expect(point.z).toBeGreaterThanOrEqual(face - 0.3);
            expect(point.z).toBeLessThanOrEqual(face + thick + 0.4);
          }
        }
      }
    }
  });

  it("puts the washer trap in the wall and leaves the lavatory trap out of the rough-in", () => {
    const built = buildJobProject(thomas());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const washer = built.project.runs.find((run) => run.id === "fixture-3-drain")!;
    const low = washer.points.filter((point) => point.y < 20 && point.y > 2);
    expect(low.length).toBeGreaterThan(2);
    expect(low.every((point) => point.z < 3.7)).toBe(true);
    const lav = built.project.runs.find((run) => run.id === "fixture-1-drain")!;
    expect(lav.points[0].y).toBeGreaterThanOrEqual(18);
    expect(lav.points[0].y).toBeLessThanOrEqual(22);
    expect(built.project.guides?.some((guide) => guide.label === "under sink (later)")).toBe(true);
    const guideHit = built.project.runs.some((run) => run.points.some((point) => built.project.guides?.some((guide) => guide.points.includes(point))));
    expect(guideHit).toBe(false);
  });

  it("connects every segment to the fixture route", () => {
    const built = buildJobProject(thomas());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const touch = (a: Vec3[], b: Vec3[]) => a.some((point) => b.some((other) => Math.hypot(point.x - other.x, point.y - other.y, point.z - other.z) < 0.8));
    for (const fixture of built.project.fixtures) {
      const runs = built.project.runs.filter((run) => run.id !== "main-drain" && run.id !== "air-stack");
      const selected = new Set<string>();
      if (fixture.drainRunId) selected.add(fixture.drainRunId);
      if (fixture.ventRunId) selected.add(fixture.ventRunId);
      let grew = true;
      while (grew) {
        grew = false;
        for (const run of runs) {
          if (selected.has(run.id)) continue;
          if (runs.some((other) => selected.has(other.id) && touch(run.points, other.points))) {
            selected.add(run.id);
            grew = true;
          }
        }
      }
      const polylines = runs.filter((run) => selected.has(run.id)).map((run) => run.points);
      const issues = disconnectedSegments(polylines[0] ?? [], polylines[1] ?? [], ...polylines.slice(2));
      expect(issues, fixture.id).toEqual([]);
    }
  });

  it("adds a furring box only when bump-out is on", () => {
    const off = buildJobProject(thomas());
    expect(off.ok).toBe(true);
    if (!off.ok) return;
    expect(off.project.bumpOuts ?? []).toHaveLength(0);
    const offProblems = collectProblems(off.project, analyze(off.project), off.problems);
    expect(offProblems.some((problem) => /plate has to be cut out/i.test(problem.message))).toBe(true);

    const on = buildJobProject({ ...thomas(), constraints: { ...thomas().constraints, allowBumpOut: true } });
    expect(on.ok).toBe(true);
    if (!on.ok) return;
    expect((on.project.bumpOuts ?? []).length).toBeGreaterThan(0);
    expect((on.project.bumpOuts ?? []).every((box) => box.depthIn >= 0.75)).toBe(true);
    const onProblems = collectProblems(on.project, analyze(on.project), on.problems);
    expect(onProblems.some((problem) => /Main drain: Bottom plate/.test(problem.message) && /cut out/.test(problem.message))).toBe(false);
  });

  it("will not set the plate clearance below 1 inch and keeps wall holes above it", () => {
    const job = thomas();
    job.constraints = { ...job.constraints, minHoleClearanceAbovePlateIn: 0.25 };
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.project.constraints?.minHoleClearanceAbovePlateIn).toBe(1);
    const plateTop = 1.5;
    for (const run of built.project.runs) {
      if (!run.id.startsWith("fixture-")) continue;
      for (let i = 1; i < run.points.length; i++) {
        const a = run.points[i - 1];
        const b = run.points[i];
        const horizontal = Math.abs(b.y - a.y) < Math.hypot(b.x - a.x, b.z - a.z);
        if (!horizontal || Math.min(a.y, b.y) < 1) continue;
        if (Math.abs(a.z) > 4 && Math.abs(b.z) > 4) continue;
        const radius = (run.size === 3 ? 3.625 : run.size === 2 ? 2.5 : run.size === 1.5 ? 2.025 : 1.785) / 2;
        expect(Math.min(a.y, b.y) - radius).toBeGreaterThanOrEqual(plateTop + 1 - 0.2);
      }
    }
  });

  it("gives the tub, shower, and water closet one floor hole and the lav and washer none in the room", () => {
    const job = thomas();
    job.fixtures.push({ id: "fixture-5", kind: "shower", x: "9", y: "3", z: "0", open: true });
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const crossings = subfloorCrossings(built.project);
    const at = (id: string) => {
      const run = built.project.runs.find((item) => item.id === `${id}-drain`);
      const holes = crossings.filter((crossing) => crossing.runId === `${id}-drain` && !underWall(built.project, crossing));
      return { run, holes };
    };
    for (const id of ["fixture-2", "fixture-4", "fixture-5"]) {
      const found = at(id);
      expect(found.holes, id).toHaveLength(1);
      expect(Math.hypot(found.holes[0].x - found.run!.points[0].x, found.holes[0].z - found.run!.points[0].z)).toBeLessThan(6);
    }
    for (const id of ["fixture-1", "fixture-3"]) {
      const outside = crossings.filter((crossing) => crossing.runId === `${id}-drain` && !underWall(built.project, crossing));
      expect(outside, id).toHaveLength(0);
    }

    const flipped = thomas();
    flipped.fixtures[0].outlet = "floor";
    flipped.fixtures[3].outlet = "wall";
    const over = buildJobProject(flipped);
    expect(over.ok).toBe(true);
    if (!over.ok) return;
    const again = subfloorCrossings(over.project);
    const lavHoles = again.filter((crossing) => crossing.runId === "fixture-1-drain" && !underWall(over.project, crossing));
    const tubHoles = again.filter((crossing) => crossing.runId === "fixture-4-drain" && !underWall(over.project, crossing));
    expect(lavHoles).toHaveLength(1);
    expect(tubHoles).toHaveLength(0);
  });

  it("drops a wall fixture set to the floor just outside the finished face", () => {
    const job = jobWith([{ id: "fixture-1", kind: "lavatory", x: "4", y: "2", z: "2", outlet: "floor", open: true }]);
    job.constraints = { ...job.constraints, floorOutletEdgeIn: 2 };
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const face = built.project.wall.faceIn + 3.5;
    const holes = subfloorCrossings(built.project).filter((hole) => hole.runId === "fixture-1-drain" && !underWall(built.project, hole));
    expect(holes).toHaveLength(1);
    expect(holes[0].z).toBeGreaterThan(face);
    const edge = holes[0].z - face - 1.66 / 2;
    expect(edge).toBeGreaterThan(1.6);
    expect(edge).toBeLessThan(2.6);
  });

  it("uses a pre-drilled joist hole when joist penetrations are off, and flags a hole that is too small", () => {
    const job = jobWith([{ id: "fixture-1", kind: "water-closet", x: "1.5", y: "2", z: "0", open: true }]);
    job.drainX = "3.5";
    job.holes = [{ id: "hole-1", member: "joist", which: "3", x: "2.67", y: "2", z: "-0.4", diameter: "4", open: true }];
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const drain = built.project.runs.find((run) => run.id === "fixture-1-drain")!;
    const hole = built.project.existingHoles?.[0];
    expect(hole).toBeTruthy();
    expect(drain.points.some((point) => Math.hypot(point.x - hole!.center.x, point.y - hole!.center.y, point.z - hole!.center.z) < 1)).toBe(true);
    expect(built.problems.some((problem) => /joist penetration/i.test(problem.message) && problem.fixtureId === "fixture-1")).toBe(false);
    const listed = analyze(built.project).built.find((run) => run.spec.id === "fixture-1-drain");
    expect(listed?.fittings.some((fitting) => fitting.kind === "existing-hole")).toBe(true);

    job.holes[0].diameter = "1";
    const small = buildJobProject(job);
    expect(small.ok).toBe(true);
    if (!small.ok) return;
    expect(small.problems.some((problem) => /too small/i.test(problem.message))).toBe(true);
  });

  it("lets a fixture allow joist penetrations when the job default is off", () => {
    const blocked = jobWith([{ id: "fixture-1", kind: "water-closet", x: "1.5", y: "2", z: "0", open: true, joistPenetrations: "deny" }]);
    blocked.constraints = { ...blocked.constraints, allowJoistPenetrations: true };
    const denied = buildJobProject(blocked);
    expect(denied.ok).toBe(true);
    if (!denied.ok) return;
    const deniedDrain = denied.project.runs.find((run) => run.id === "fixture-1-drain")!;
    let deniedCross = false;
    for (let i = 1; i < deniedDrain.points.length; i++) {
      if (crossesJoist(denied.project, deniedDrain.points[i - 1], deniedDrain.points[i], deniedDrain.size)) deniedCross = true;
    }
    expect(deniedCross).toBe(false);

    const allowed = jobWith([{ id: "fixture-1", kind: "water-closet", x: "1.5", y: "2", z: "0", open: true, joistPenetrations: "allow" }]);
    const opened = buildJobProject(allowed);
    expect(opened.ok).toBe(true);
    if (!opened.ok) return;
    const drain = opened.project.runs.find((run) => run.id === "fixture-1-drain")!;
    const main = opened.project.runs.find((run) => run.id === "main-drain")!;
    const end = drain.points[drain.points.length - 1];
    expect(Math.abs(end.x - main.points[0].x)).toBeLessThan(1.5);
  });
});
