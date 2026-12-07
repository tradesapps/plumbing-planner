import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { joistCenters, studCenters } from "../src/framing";
import { buildJobProject, defaultJob } from "../src/job";
import { createSampleProject } from "../src/sample";
import { importJson } from "../src/storage";
import { classifySegment, framingIssues } from "../src/envelope";
import { formatSlope } from "../src/geom";
import { fixtureSummary, wallSummary } from "../src/summaries";
import { coerceSave } from "../src/storage";
import { cadToInternal, internalToCad, parseFeet, subfloorTopIn } from "../src/units";
import { v } from "../src/geom";

describe("feet and inch text", () => {
  it("reads decimal feet and feet-inches", () => {
    expect(parseFeet("3.5")).toBeCloseTo(3.5, 5);
    expect(parseFeet("12")).toBe(12);
    expect(parseFeet("3'6\"")).toBeCloseTo(3.5, 5);
    expect(parseFeet("3' 6\"")).toBeCloseTo(3.5, 5);
    expect(parseFeet("3'6")).toBeCloseTo(3.5, 5);
    expect(parseFeet("6\"")).toBeCloseTo(0.5, 5);
    expect(parseFeet("3'")).toBe(3);
    expect(parseFeet("-2'3\"")).toBeCloseTo(-2.25, 5);
    expect(parseFeet("1.75\"")).toBeCloseTo(1.75 / 12, 5);
    expect(parseFeet("nope")).toBeNull();
  });
});

describe("Z-up feet to the internal inch model", () => {
  it("maps CAD X to X, CAD Y to Z, and CAD Z to height above the subfloor", () => {
    expect(cadToInternal({ xFt: 1, yFt: 2, zFt: 3 })).toEqual({ x: 12, y: 36, z: 24 });
    expect(internalToCad({ x: 12, y: 36, z: 24 })).toEqual({ xFt: 1, yFt: 2, zFt: 3 });
    expect(cadToInternal({ xFt: 0, yFt: 0, zFt: 0 }, -0.25).y).toBeCloseTo(-0.25, 5);
    const back = internalToCad(cadToInternal({ xFt: -1, yFt: 4.5, zFt: 0.25 }, 2), 2);
    expect(back.xFt).toBeCloseTo(-1, 5);
    expect(back.yFt).toBeCloseTo(4.5, 5);
    expect(back.zFt).toBeCloseTo(0.25, 5);
  });

  it("puts a form-built job's subfloor top at the origin", () => {
    const built = buildJobProject(defaultJob());
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(subfloorTopIn(built.project)).toBeCloseTo(0, 5);
    expect(built.project.wall.along).toBe("x");
    expect(built.project.wall.startIn).toBe(0);
    expect(built.project.wall.faceIn).toBe(0);
    expect(built.project.wall.lengthIn).toBeCloseTo(144, 5);
    expect(built.project.floor.runAxis).toBe("z");
  });
});

describe("a job entered on the form", () => {
  it("routes one fixture to the main drain and the air stack", () => {
    const job = defaultJob();
    job.fixtures[0].kind = "lavatory";
    job.fixtures[0].x = "4";
    job.fixtures[0].y = "2";
    job.fixtures[0].z = "2'7\"";
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const project = built.project;
    expect(project.fixtures).toHaveLength(1);
    expect(project.fixtures[0].floodRimIn).toBe(31);
    const drain = project.runs.find((run) => run.id === "fixture-1-drain");
    const vent = project.runs.find((run) => run.id === "fixture-1-vent");
    expect(drain?.search?.mode).toBe("drain-to-stack");
    expect(vent?.search?.mode).toBe("vent-to-stack");
    expect(drain!.points.length).toBeGreaterThan(1);
    expect(vent!.points.length).toBeGreaterThan(1);

    const analysis = analyze(project);
    expect(analysis.built.length).toBe(project.runs.length);
    expect(analysis.holes.length).toBeGreaterThan(0);
    expect(Array.isArray(analysis.crossings)).toBe(true);
    const drainScore = analysis.comparisons.find((item) => item.runId === "fixture-1-drain");
    const ventScore = analysis.comparisons.find((item) => item.runId === "fixture-1-vent");
    expect(drainScore?.options.some((option) => option.recommended)).toBe(true);
    expect(ventScore?.options.some((option) => option.recommended)).toBe(true);
    const tie = drain!.points[drain!.points.length - 1];
    const main = project.runs.find((run) => run.id === "main-drain")!;
    const onStack = Math.abs(tie.x - main.points[0].x) < 1 && Math.abs(tie.z - main.points[0].z) < 1;
    expect(onStack).toBe(true);
    expect(tie.y).toBeLessThan(drain!.points[0].y);
  });

  it("builds a horizontal drain along +X for the length entered", () => {
    const job = defaultJob();
    job.drainOrientation = "horizontal";
    job.drainX = "1";
    job.drainY = "0";
    job.drainZ = "-1";
    job.drainDir = "+X";
    job.drainLength = "10";
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const main = built.project.runs.find((run) => run.id === "main-drain")!;
    expect(main.points[1].x - main.points[0].x).toBeCloseTo(120, 5);
    expect(main.points[0].y - main.points[1].y).toBeCloseTo(2.5, 5);
    expect(main.points[1].y).toBeGreaterThan(-10);
    expect(built.project.floor.runAxis).toBe("z");
    job.joistRun = "parallel";
    const parallel = buildJobProject(job);
    expect(parallel.ok).toBe(true);
    if (!parallel.ok) return;
    expect(parallel.project.floor.runAxis).toBe("x");
  });

  it("names 1/4 in/ft as about 2.08 percent and 1/8 in/ft as about 1.04 percent", () => {
    expect(formatSlope(0.25)).toBe("1/4 in/ft (2.08%)");
    expect(formatSlope(0.125)).toBe("1/8 in/ft (1.04%)");
  });

  it("drops a 10 ft main running +Y by 2.5 in at 1/4 in/ft and ties the fixture onto that slope", () => {
    const job = defaultJob();
    job.drainOrientation = "horizontal";
    job.drainX = "2";
    job.drainY = "1";
    job.drainZ = "-1";
    job.drainDir = "+Y";
    job.drainLength = "10";
    job.slopeInPerFt = 0.25;
    job.fixtures[0].x = "2";
    job.fixtures[0].y = "6";
    job.fixtures[0].z = "2'7\"";
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const main = built.project.runs.find((run) => run.id === "main-drain")!;
    expect(main.points[1].z - main.points[0].z).toBeCloseTo(120, 5);
    expect(main.points[0].x).toBeCloseTo(main.points[1].x, 5);
    expect(main.points[0].y - main.points[1].y).toBeCloseTo(2.5, 5);

    const analysis = analyze(built.project);
    const budget = analysis.budgets.find((item) => item.runId === "main-drain");
    expect(budget).toBeTruthy();
    expect(budget!.actualFallIn).toBeCloseTo(2.5, 5);
    expect(budget!.requiredFallIn).toBeCloseTo(2.5, 5);
    expect(budget!.slopeInPerFt).toBeCloseTo(0.25, 5);
    const rule = analysis.rules.find((item) => item.ruleId === "dwv.slope" && item.subjectId === "main-drain");
    expect(rule?.status).toBe("pass");

    const branch = built.project.runs.find((run) => run.id === "fixture-1-drain")!;
    const tie = branch.points[branch.points.length - 1];
    const span = main.points[1].z - main.points[0].z;
    const t = (tie.z - main.points[0].z) / span;
    const onSlope = main.points[0].y + (main.points[1].y - main.points[0].y) * t;
    expect(tie.x).toBeCloseTo(main.points[0].x, 3);
    expect(t).toBeGreaterThan(0.2);
    expect(t).toBeLessThan(0.8);
    expect(tie.y).toBeCloseTo(onSlope, 3);
  });

  it("lines the stud and joist centers up when the offsets match, and a 4 inch offset shifts them by 4 inches", () => {
    const job = defaultJob();
    job.joistRun = "perpendicular";
    job.studSpacingIn = 16;
    job.joistSpacingIn = 16;
    job.wallLength = "12";
    job.studOffset = "0";
    job.joistOffset = "0";
    const aligned = buildJobProject(job);
    expect(aligned.ok).toBe(true);
    if (!aligned.ok) return;
    const studs = studCenters(aligned.project.wall);
    const joists = joistCenters(aligned.project.floor);
    expect(studs.length).toBeGreaterThan(2);
    expect(joists).toEqual(studs);
    expect(studs[0]).toBeCloseTo(0, 5);

    job.studOffset = "1'4\"";
    job.joistOffset = '16"';
    const same = buildJobProject(job);
    expect(same.ok).toBe(true);
    if (!same.ok) return;
    expect(joistCenters(same.project.floor)).toEqual(studCenters(same.project.wall));
    expect(studCenters(same.project.wall)[0]).toBeCloseTo(16, 5);

    job.studOffset = "0";
    job.joistOffset = '4"';
    const shifted = buildJobProject(job);
    expect(shifted.ok).toBe(true);
    if (!shifted.ok) return;
    const base = studCenters(shifted.project.wall);
    const moved = joistCenters(shifted.project.floor);
    expect(moved.length).toBeGreaterThan(2);
    for (let i = 0; i < moved.length; i++) expect(moved[i] - base[i]).toBeCloseTo(4, 5);
  });

  it("summarizes a collapsed wall and a fixture on one line", () => {
    const job = defaultJob();
    expect(wallSummary(job)).toBe('Wall: 12 ft along +X, 2x4 @ 16", offset 0, 8 ft, non-bearing');
    expect(fixtureSummary(job.fixtures[0])).toBe("Lavatory at (4', 2', 2.6')");
  });

  it("routes and analyzes two fixtures", () => {
    const job = defaultJob();
    job.fixtures.push({ id: "fixture-2", kind: "kitchen-sink", x: "9", y: "3", z: "3'", open: true });
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.project.fixtures).toHaveLength(2);
    const drains = built.project.runs.filter((run) => run.id.endsWith("-drain") && run.id !== "main-drain");
    const vents = built.project.runs.filter((run) => run.id.endsWith("-vent") && run.id !== "air-stack");
    expect(drains).toHaveLength(2);
    expect(vents).toHaveLength(2);
    for (const drain of drains) expect(drain.points.length).toBeGreaterThan(2);
    const analysis = analyze(built.project);
    expect(analysis.built.length).toBe(built.project.runs.length);
    expect(analysis.holes.length).toBeGreaterThan(0);
    expect(analysis.rules.some((rule) => rule.ruleId === "dwv.framing" && rule.status === "fail")).toBe(false);
  });

  it("migrates a single-fixture save into the fixture list", () => {
    const legacy = defaultJob() as unknown as Record<string, unknown>;
    delete legacy.fixtures;
    legacy.fixtureKind = "bathtub";
    legacy.fixtureX = "3";
    legacy.fixtureY = "1";
    legacy.fixtureZ = "1'2\"";
    const loaded = coerceSave({
      version: 2,
      mode: "job",
      autosaveSeconds: 30,
      job: legacy,
      project: createSampleProject(),
    });
    expect(loaded.job.fixtures).toHaveLength(1);
    expect(loaded.job.fixtures[0].kind).toBe("bathtub");
    expect(loaded.job.fixtures[0].x).toBe("3");
  });

  it("keeps pipes in the framing and rejects a diagonal or a pipe below the joists", () => {
    const project = createSampleProject();
    const below = framingIssues(project, [v(20, -20, 1.75), v(60, -20, 1.75)], 2, []);
    expect(below.some((issue) => issue.kind === "outside")).toBe(true);
    const diagonal = framingIssues(project, [v(20, 10, 1.75), v(40, 30, 12)], 1.5, []);
    expect(diagonal.some((issue) => issue.kind === "diagonal")).toBe(true);
    expect(classifySegment(v(0, 0, 0), v(10, 0.2, 0))).toBe("horizontal");
    expect(classifySegment(v(0, 0, 0), v(0, 12, 0))).toBe("vertical");
    expect(classifySegment(v(0, 0, 0), v(10, 0, 10))).toBe("offset45");
    const analysis = analyze(project);
    expect(analysis.rules.some((rule) => rule.ruleId === "dwv.framing" && rule.status === "fail")).toBe(false);
    const bad = createSampleProject();
    bad.runs = [
      {
        id: "hung",
        name: "Hung drain",
        service: "drain",
        size: 2,
        points: [v(20, -20, 1.75), v(80, -22, 1.75)],
      },
    ];
    bad.fixtures = [];
    const flagged = analyze(bad).rules.find((rule) => rule.ruleId === "dwv.framing" && rule.subjectId === "hung");
    expect(flagged?.status).toBe("fail");
    expect(flagged?.explanation).toContain("leaves the framing");
  });

  it("still accepts a saved sample project from before the form existed", () => {
    const sample = createSampleProject();
    const loaded = importJson(JSON.stringify(sample));
    expect(loaded.mode).toBe("imported");
    expect(loaded.project.name).toBe(sample.name);
    expect(loaded.project.runs).toHaveLength(sample.runs.length);
    const analysis = analyze(loaded.project);
    expect(analysis.budgets.some((budget) => budget.runId === "washer-drain")).toBe(true);
  });
});
