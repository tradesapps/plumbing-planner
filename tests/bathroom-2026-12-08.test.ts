import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { buildJobProject, type JobInput } from "../src/job";
import { problemHeader } from "../src/job-form";
import { holeLimitProblems, segmentUsesExistingHole } from "../src/openings";
import { collectProblems } from "../src/problems";
import { coerceSave } from "../src/storage";
import type { Vec3 } from "../src/types";

function bath(layers = 1): JobInput {
  const save = JSON.parse(readFileSync(new URL("./fixtures/thomas-bathroom-2026-12-08.json", import.meta.url), "utf8")) as {
    job: JobInput;
  };
  const job = structuredClone(save.job);
  job.subfloorLayers = layers;
  return job;
}

function built(layers = 1) {
  const result = buildJobProject(bath(layers));
  if (!result.ok) throw new Error(result.errors.map((error) => error.message).join(" "));
  return result;
}

describe("Thomas bathroom 2026-12-08", () => {
  it("ties the vents into the existing stack, including a horizontal stack", () => {
    const project = built().project;
    const stack = project.runs.find((run) => run.id === "air-stack");
    expect(stack?.existing).toBe(true);
    const low = Math.min(...(stack?.points.map((point) => point.y) ?? [0]));
    const high = Math.max(...(stack?.points.map((point) => point.y) ?? [0]));
    const ties = project.runs.filter((run) => {
      if (run.service !== "vent" || run.id === "air-stack") return false;
      const end = run.points[run.points.length - 1];
      return Math.hypot(end.x - (stack?.points[0].x ?? 0), end.z - (stack?.points[0].z ?? 0)) < 1.2;
    });
    expect(ties.length).toBeGreaterThan(0);
    for (const tie of ties) {
      const end = tie.points[tie.points.length - 1];
      expect(end.y).toBeGreaterThanOrEqual(low - 0.1);
      expect(end.y).toBeLessThanOrEqual(high + 0.1);
    }

    const flat = bath();
    flat.ventOrientation = "horizontal";
    flat.ventLength = "4";
    flat.ventDir = "+X";
    const horizontal = buildJobProject(flat);
    expect(horizontal.ok).toBe(true);
    if (!horizontal.ok) return;
    const air = horizontal.project.runs.find((run) => run.id === "air-stack");
    expect(air?.existing).toBe(true);
    expect(Math.abs((air?.points[0].y ?? 0) - (air?.points[1].y ?? 1))).toBeLessThan(0.1);
    expect(Math.abs((air?.points[1].x ?? 0) - (air?.points[0].x ?? 0))).toBeGreaterThan(12);
  });

  it("reads the drilled joist holes from the joist top and names a hole the pipe does not fit", () => {
    const project = built().project;
    const holes = project.existingHoles ?? [];
    const hole = (id: string) => holes.find((item) => item.id === id);
    expect(hole("hole-1")).toMatchObject({ index: 7, diameterIn: 2.25 });
    expect(hole("hole-2")).toMatchObject({ index: 6, diameterIn: 2.5 });
    expect(hole("hole-3")).toMatchObject({ index: 5, diameterIn: 2.5 });
    expect(hole("hole-4")).toMatchObject({ index: 4, diameterIn: 2.5 });
    expect(hole("hole-4")?.center.x).toBeCloseTo(59, 3);
    expect(hole("hole-4")?.center.z).toBeCloseTo(hole("hole-3")!.center.z, 3);
    expect(hole("hole-4")?.center.y).toBeCloseTo(hole("hole-3")!.center.y, 2);
    expect(hole("hole-4")?.center.z).toBeCloseTo(30, 3);
    expect(hole("hole-4")?.diameterIn).toBe(hole("hole-3")?.diameterIn);
    expect(hole("hole-1")?.center.z).toBeCloseTo(30, 3);
    expect(hole("hole-1")?.center.y).toBeCloseTo(project.floor.topIn - 4.5, 2);
    const fit = hole("hole-2")!.center;
    const through: [Vec3, Vec3] = [
      { x: fit.x - 8, y: fit.y, z: fit.z },
      { x: fit.x + 8, y: fit.y, z: fit.z },
    ];
    expect(segmentUsesExistingHole(project, through[0], through[1], 2)).toBe(true);

    const probe = structuredClone(project);
    const tight = hole("hole-1")!.center;
    probe.runs.push({
      id: "probe",
      name: "probe",
      service: "drain",
      size: 2,
      points: [
        { x: tight.x, y: tight.y, z: tight.z - 8 },
        { x: tight.x, y: tight.y, z: tight.z + 8 },
      ],
    });
    const problems = collectProblems(probe, analyze(probe), []);
    expect(problems.some((problem) => problem.severity === "fail" && /hole-1/.test(problem.message))).toBe(true);
  });

  it("runs the clash check on the job-form route, including a within-fixture pair", () => {
    const project = built().project;
    const analysis = analyze(project);
    expect(analysis.crossings.length).toBeGreaterThan(0);
    const closest = Math.min(...analysis.crossings.map((crossing) => crossing.surfaceClearanceIn));
    expect(Number.isFinite(closest)).toBe(true);

    const looped = structuredClone(project);
    const lav = looped.runs.find((run) => run.id === "fixture-1-drain");
    expect(lav).toBeTruthy();
    if (!lav) return;
    lav.points = [
      { x: 0, y: 10, z: 0 },
      { x: 30, y: 10, z: 0 },
      { x: 30, y: 10, z: 20 },
      { x: 10, y: 9.6, z: 20 },
      { x: 10, y: 9.6, z: -4 },
    ];
    const hits = analyze(looped).crossings.filter(
      (crossing) => crossing.aRunId === "fixture-1-drain" && crossing.bRunId === "fixture-1-drain" && crossing.status === "fail",
    );
    expect(hits.length).toBeGreaterThan(0);
  });

  it("emits a cleanout only where the code asks, and says why", () => {
    const project = built().project;
    expect(project.runs.some((run) => run.id === "cleanout-riser")).toBe(false);
    const reasons = project.routeChoices?.cleanouts ?? [];
    expect(reasons.length).toBeGreaterThan(0);
    expect(reasons.every((reason) => reason.why.length > 8 && reason.riser === false)).toBe(true);

    const quiet = bath();
    quiet.cleanoutByRun = Object.fromEntries(project.runs.filter((run) => run.service === "drain").map((run) => [run.id, "none" as const]));
    const again = buildJobProject(quiet);
    expect(again.ok).toBe(true);
    if (!again.ok) return;
    expect(again.project.routeChoices?.cleanouts ?? []).toEqual([]);
    expect(again.project.runs.some((run) => run.id.includes("cleanout"))).toBe(false);
  });

  it("freezes a done run into the job and keeps it while the rest is routed", () => {
    const first = built().project;
    const closet = first.runs.find((run) => run.id === "fixture-2-drain");
    expect(closet).toBeTruthy();
    if (!closet) return;
    const job = bath();
    job.frozenRuns = [
      {
        id: closet.id,
        name: closet.name,
        service: "drain",
        size: closet.size,
        points: closet.points.map((point) => ({ ...point })),
      },
    ];
    const second = buildJobProject(job);
    expect(second.ok).toBe(true);
    if (!second.ok) return;
    const frozen = second.project.runs.find((run) => run.id === "fixture-2-drain");
    expect(frozen?.existing).toBe(true);
    expect(frozen?.points.map((point) => [point.x, point.y, point.z])).toEqual(closet.points.map((point) => [point.x, point.y, point.z]));
    expect(second.project.runs.some((run) => run.id === "fixture-1-drain" && run.existing !== true)).toBe(true);
    const frozenProblems = collectProblems(second.project, analyze(second.project), second.problems);
    expect(frozenProblems.filter((problem) => problem.severity === "fail").map((problem) => problem.message)).toEqual([
      expect.stringMatching(/shower has no valid route[\s\S]*22\.5°/),
    ]);
    expect(problemHeader(frozenProblems)).toBe(`1 problem · ${problemHeader(frozenProblems.filter((problem) => problem.severity === "deviation"))}`);

    const save = coerceSave(JSON.parse(readFileSync(new URL("./fixtures/thomas-bathroom-2026-12-08.json", import.meta.url), "utf8")));
    expect(save.version).toBe(3);
    expect(save.job.frozenRuns).toEqual([]);
  });

  it("uses the drilled joist holes and scores the panel from that same list", () => {
    const result = built();
    const problems = collectProblems(result.project, analyze(result.project), result.problems);
    const fails = problems.filter((problem) => problem.severity === "fail");
    const deviations = problems.filter((problem) => problem.severity === "deviation");
    expect(fails.map((problem) => problem.message)).toEqual([expect.stringMatching(/shower has no valid route[\s\S]*22\.5°/)]);
    expect(problemHeader(problems)).toContain("1 problem");
    expect(problemHeader(deviations)).not.toContain("problem");
    expect(problemHeader([...problems, { id: "note", severity: "info", message: "existing, 1.97\" from the top, outside new-work rules" }])).toBe(
      problemHeader(problems),
    );
    const used = analyze(result.project).holes.filter(
      (hole) => hole.runId === "fixture-4-drain" && hole.notes.some((note) => note.startsWith("Existing")),
    );
    expect(used).toEqual([]);

    const edged = structuredClone(result.project);
    edged.existingHoles = [
      ...(edged.existingHoles ?? []),
      { id: "near-top", member: "joist", index: 4, diameterIn: 2.5, center: { x: 59, y: result.project.floor.topIn - 1.2, z: 30 } },
    ];
    const notes = holeLimitProblems(edged);
    expect(notes.some((note) => note.severity === "fail")).toBe(false);
    expect(notes.some((note) => note.severity === "info" && /existing, .* from the top, outside new-work rules/.test(note.message))).toBe(true);
  });
});
