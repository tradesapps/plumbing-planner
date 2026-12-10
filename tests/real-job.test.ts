import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exploreLayouts } from "../src/alternatives";
import { analyze } from "../src/analyze";
import { buildJobProject, defaultJob, subfloorThickness, type JobInput } from "../src/job";
import { collectProblems } from "../src/problems";

function realJob(name = "thomas-job-real.json"): JobInput {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")) as JobInput;
}

function joistHoles(job: JobInput) {
  const built = buildJobProject(job);
  expect(built.ok).toBe(true);
  if (!built.ok) return;
  const analysis = analyze(built.project);
  return { built, analysis, holes: analysis.holes.filter((hole) => hole.memberKind === "joist") };
}

describe("Thomas real job", () => {
  it("lets only the tub bore joists, keeps the trap in the bay, and vents at the flood rim", () => {
    const loaded = joistHoles(realJob());
    if (!loaded) return;
    const { built, holes } = loaded;
    expect(holes).toEqual([]);
    expect(built.problems.some((problem) => /bathtub has no valid route[\s\S]*22\.5°/.test(problem.message))).toBe(true);
    expect(built.project.runs.some((run) => run.id === "fixture-4-drain")).toBe(false);
    const cleanouts = loaded.analysis.built.flatMap((run) => run.fittings.filter((fitting) => fitting.kind === "cleanout"));
    expect(cleanouts.length).toBeGreaterThan(0);
    expect(cleanouts.every((fitting) => /UPC 707/.test(fitting.note ?? ""))).toBe(true);
    expect(built.project.runs.some((run) => run.id === "cleanout-riser")).toBe(false);
    const problems = collectProblems(built.project, loaded.analysis, built.problems);
    expect(problems.some((problem) => problem.severity === "fail" && /bathtub has no valid route[\s\S]*22\.5°/.test(problem.message))).toBe(true);
    const clashes = loaded.analysis.crossings.filter((crossing) => crossing.status === "fail");
    expect(clashes).toEqual([]);
    const lav = built.project.runs.find((run) => run.id === "fixture-1-drain");
    const plateVent = built.project.runs.find((run) => run.id.endsWith("-vent-riser"));
    const drop = built.project.runs.find((run) => run.name === "Shared drain");
    expect(lav && plateVent && drop).toBeTruthy();
    const pairFails = (a: string, b: string) =>
      clashes.some(
        (crossing) =>
          (crossing.aRunId === a && crossing.bRunId === b) || (crossing.aRunId === b && crossing.bRunId === a),
      );
    expect(pairFails(lav!.id, plateVent!.id)).toBe(false);
    expect(pairFails(lav!.id, drop!.id)).toBe(false);
    expect(pairFails(lav!.id, lav!.id)).toBe(false);
    // The quarter bend's hub is in the stud at x=64 and does not clear the plate. The stud is cut there.
    const reframes = built.project.reframes ?? [];
    expect(reframes.map((item) => Math.round(item.at))).toEqual([64]);
    expect(reframes[0].y1 - reframes[0].y0).toBeLessThan(8);
    expect(built.project.routeChoices?.trapAim ?? "").toMatch(/Trap outlet/);
    const shifts = built.project.routeChoices?.shifts ?? [];
    expect(shifts.some((shift) => /lavatory/i.test(shift.name) && Math.abs(shift.inches) <= shift.flexIn && Math.abs(shift.inches) > 0.15)).toBe(true);
    expect(problems.some((problem) => /0\.14" from the face/.test(problem.message))).toBe(false);
    const ventStuds = loaded.analysis.holes.filter((hole) => hole.runId === "fixture-4-vent" && hole.memberKind === "stud");
    expect(ventStuds.every((hole) => hole.status !== "fail")).toBe(true);
  });

  it("keeps the trap above the joists at drainZ -5.5 as well", () => {
    const job = realJob();
    job.drainZ = '-5.5"';
    const loaded = joistHoles(job);
    if (!loaded) return;
    expect(loaded.built.problems.some((problem) => /bathtub has no valid route[\s\S]*22\.5°/.test(problem.message))).toBe(true);
    expect(loaded.holes).toEqual([]);
  });

  it("only bores joists from the tub when the outlet is 30 inches out", () => {
    const loaded = joistHoles(realJob("thomas-job-real-30.json"));
    if (!loaded) return;
    expect(loaded.built.problems.some((problem) => /bathtub has no valid route[\s\S]*22\.5°/.test(problem.message))).toBe(true);
    expect(loaded.holes).toEqual([]);
  });

  it("stays at 0 red with the 1.5 inch double subfloor", () => {
    const job = realJob();
    expect(subfloorThickness(job)).toBeCloseTo(1.5, 5);
    const built = buildJobProject(job);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.project.subfloorIn).toBeCloseTo(1.5, 5);
    expect(built.project.floor.topIn).toBeCloseTo(-1.5, 5);
    const problems = collectProblems(built.project, analyze(built.project), built.problems);
    expect(problems.filter((problem) => problem.severity === "fail").map((problem) => problem.message)).toEqual([
      expect.stringMatching(/bathtub has no valid route[\s\S]*22\.5°/),
    ]);
    const omitted = defaultJob();
    delete omitted.subfloorLayers;
    delete omitted.subfloorLayerIn;
    expect(subfloorThickness(omitted)).toBeCloseTo(0.75, 5);
  });

  it("returns structurally different alternatives", () => {
    const layouts = exploreLayouts(realJob());
    expect(layouts.length).toBeGreaterThanOrEqual(4);
    const signatures = new Set(layouts.map((layout) => layout.signature));
    expect(signatures.size).toBe(layouts.length);
    expect(layouts[0].red).toBeGreaterThan(0);
    expect(layouts[0].summary.length).toBeGreaterThan(20);
    expect(layouts.every((layout) => !/cleanout/i.test(layout.signature))).toBe(true);
    expect(layouts.every((layout) => !/vent risers at x/i.test(layout.signature))).toBe(true);
    const ideas = new Set(layouts.map((layout) => layout.summary.split("—")[0].trim()));
    expect(ideas.size).toBe(layouts.length);
    expect(layouts.every((layout) => layout.project.fixtures.some((fixture) => fixture.kind === "water-closet" && fixture.ventRunId))).toBe(true);
    expect(new Set(layouts.map((layout) => Math.round(layout.cost))).size).toBe(layouts.length);
    const gaps = loadedCrossings(realJob());
    expect(Math.min(...gaps)).toBeGreaterThan(0.25);
  });
});

function loadedCrossings(job: JobInput): number[] {
  const built = buildJobProject(job);
  if (!built.ok) return [];
  const analysis = analyze(built.project);
  const lav = "fixture-1-drain";
  const vent = built.project.runs.find((run) => run.id.endsWith("-vent-riser"))?.id;
  const drop = built.project.runs.find((run) => run.name === "Shared drain")?.id;
  return analysis.crossings
    .filter((hit) => {
      const ids = [hit.aRunId, hit.bRunId];
      return (ids.includes(lav) && ids.includes(vent ?? "")) || (ids.includes(drop ?? "") && ids.includes(vent ?? ""));
    })
    .map((hit) => hit.surfaceClearanceIn);
}
