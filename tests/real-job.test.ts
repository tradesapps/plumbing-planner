import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { exploreLayouts } from "../src/alternatives";
import { analyze } from "../src/analyze";
import { buildJobProject, type JobInput } from "../src/job";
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
    const runs = new Set(holes.map((hole) => hole.runId));
    expect(runs).toEqual(new Set(["fixture-4-drain"]));
    expect(holes.map((hole) => hole.memberLabel)).toEqual(expect.arrayContaining([expect.stringMatching(/joist 5/), expect.stringMatching(/joist 6/)]));
    const margin = built.project.trapMargins?.find((item) => item.runId === "fixture-4-drain");
    expect(margin?.status).toBe("pass");
    expect(margin?.bottomMarginIn).toBeGreaterThan(0);
    expect(built.project.routeChoices?.tubHeading).toBeTruthy();
    const cleanout = built.project.runs.find((run) => run.id === "cleanout-riser");
    expect(cleanout?.points.at(-1)?.y).toBeGreaterThan(30);
    const vent = built.project.runs.find((run) => run.id === "fixture-4-vent");
    const horizontal = vent?.points.filter((point) => point.y > 36) ?? [];
    expect(horizontal.length).toBeGreaterThan(0);
    expect(Math.max(...horizontal.map((point) => point.y))).toBeLessThan(60);
    const problems = collectProblems(built.project, loaded.analysis, built.problems);
    expect(problems.filter((problem) => problem.severity === "fail")).toHaveLength(0);
  });

  it("keeps the trap above the joists at drainZ -5.5 as well", () => {
    const job = realJob();
    job.drainZ = '-5.5"';
    const loaded = joistHoles(job);
    if (!loaded) return;
    const margin = loaded.built.project.trapMargins?.find((item) => item.runId === "fixture-4-drain");
    expect(margin?.bottomMarginIn).toBeGreaterThan(0);
    expect(loaded.holes.every((hole) => hole.runId === "fixture-4-drain")).toBe(true);
  });

  it("only bores joists from the tub when the outlet is 30 inches out", () => {
    const loaded = joistHoles(realJob("thomas-job-real-30.json"));
    if (!loaded) return;
    expect(loaded.holes.every((hole) => hole.runId === "fixture-4-drain")).toBe(true);
    expect(loaded.built.project.trapMargins?.every((margin) => margin.bottomMarginIn > 0)).toBe(true);
  });

  it("returns structurally different alternatives", () => {
    const layouts = exploreLayouts(realJob());
    expect(layouts.length).toBeGreaterThan(1);
    const signatures = new Set(layouts.map((layout) => layout.signature));
    expect(signatures.size).toBe(layouts.length);
    expect(layouts[0].red).toBe(0);
    expect(layouts[0].summary.length).toBeGreaterThan(20);
  });
});
