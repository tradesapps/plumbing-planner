import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { exploreLayouts } from "../src/alternatives";
import { BASE_WEIGHTS, scaleWeights } from "../src/cost";
import { buildDwvGraph, buildTree, pipeCycles, type DwvGraph, type DwvTree } from "../src/dwv/graph";
import { catalogLegs, orientBranch, pitchEntry } from "../src/dwv/orient";
import { wallVariants } from "../src/dwv/variants";
import { RULE_CATALOG, evaluateDwv } from "../src/dwv/rules";
import { v } from "../src/geom";
import { buildJobProject, type JobInput } from "../src/job";
import { pointAlong } from "../src/route";
import { evaluateRules } from "../src/rules";

function job(router: "lane" | "classic"): JobInput {
  const save = JSON.parse(readFileSync(new URL("./fixtures/thomas-bathroom-2026-12-08.json", import.meta.url), "utf8")) as {
    job: JobInput;
  };
  const next = structuredClone(save.job);
  next.router = router;
  return next;
}

function routed(router: "lane" | "classic") {
  const built = buildJobProject(job(router));
  if (!built.ok) throw new Error(built.errors.map((error) => error.message).join(" "));
  const analysis = analyze(built.project);
  return { project: built.project, analysis, report: evaluateDwv(built.project, analysis) };
}

describe("DWV graph", () => {
  it("keeps the water closet in the main's bay on every variant", () => {
    const variants = wallVariants(job("lane"));
    expect(variants).toHaveLength(20);
    for (const variant of variants) {
      const closet = variant.job.fixtures.find((fixture) => fixture.kind === "water-closet");
      expect(variant.job.drainX).toBe(closet?.x);
    }
  });

  it("expands a root one node at a time and does not cycle", () => {
    const graph: DwvGraph = {
      nodes: [
        { id: "stack", kind: "stack", role: "vent", name: "Stack" },
        { id: "pipe-vent", kind: "pipe", role: "vent", name: "lavatory vent", runId: "fixture-1-vent" },
        { id: "fix:lav", kind: "fixture", role: "drain", name: "lavatory", fixtureId: "lav", runId: "fixture-1-drain" },
      ],
      edges: [
        { id: "e1", from: "pipe-vent", to: "stack", role: "vent" },
        { id: "e2", from: "fix:lav", to: "pipe-vent", role: "vent" },
      ],
    };
    const tree = buildTree(graph, () => "pass", "stack");
    expect(tree?.id).toBe("stack");
    expect(tree?.children.map((child) => child.id)).toEqual(["pipe-vent"]);
    expect(tree?.children[0].children.map((child) => child.id)).toEqual(["fix:lav"]);
    expect(tree?.children.some((child) => child.id === "stack")).toBe(false);
  });

  it("builds fixture, pipe, main, stack, and terminal nodes from either router", () => {
    for (const router of ["lane", "classic"] as const) {
      const { project, analysis } = routed(router);
      const graph = buildDwvGraph(project, analysis);
      expect(graph.nodes.filter((node) => node.kind === "fixture")).toHaveLength(project.fixtures.length);
      expect(graph.nodes.some((node) => node.kind === "main")).toBe(true);
      expect(graph.nodes.some((node) => node.kind === "stack")).toBe(true);
      expect(graph.nodes.some((node) => node.kind === "terminal")).toBe(true);
      expect(graph.nodes.some((node) => node.kind === "pipe")).toBe(true);
      expect(graph.edges.length).toBeGreaterThan(graph.nodes.filter((node) => node.kind === "pipe").length);
    }
  });

  it("covers every classic UPC rule id", () => {
    const classic = new Set([
      "dwv.slope",
      "dwv.wc-tie",
      "dwv.obstacle",
      "dwv.horizontal-dfu",
      "dwv.stack-dfu",
      "dwv.trap-arm",
      "dwv.fitting-direction",
      "dwv.framing",
      "dwv.vent-cavity",
      "dwv.vent-grade",
      "dwv.vent-rise",
      "dwv.vent-size",
      "structural.joist-bore",
      "structural.stud-bore",
      "structural.plate-bore",
    ]);
    for (const id of classic) {
      expect(RULE_CATALOG.some((rule) => rule.id === id && rule.classic)).toBe(true);
    }
    const { project, analysis, report } = routed("classic");
    for (const rule of evaluateRules(project, analysis)) {
      const status = rule.status === "fail" ? "red" : rule.status === "pass" ? "pass" : "amber";
      expect(report.hits.some((hit) => hit.classic && hit.ruleId === rule.ruleId && hit.status === status && hit.explanation === rule.explanation)).toBe(true);
    }
  });

  it("connects the lavatory vent at the trap arm and keeps the classic parallel drain visible", () => {
    const lane = routed("lane");
    const takeoff = lane.report.hits.filter((hit) => hit.ruleId === "dwv.vent-takeoff" && hit.status === "red");
    expect(takeoff.some((hit) => /lavatory/i.test(hit.explanation))).toBe(false);
    const path = lane.report.hits.find((hit) => hit.ruleId === "dwv.fixture-path" && /lavatory/i.test(hit.explanation));
    expect(path?.status).toBe("red");
    expect(path?.explanation).toMatch(/22\.5°|hole-4/);
    const classic = routed("classic");
    const floor = classic.report.hits.filter((hit) => hit.ruleId === "dwv.floor-only-main" && hit.status === "red");
    expect(floor.some((hit) => /Shared drain/.test(hit.explanation))).toBe(true);
  });

  it("nests the main out to every fixture and each fixture back to the main and the stack", () => {
    const { project, analysis, report } = routed("lane");
    const graph = buildDwvGraph(project, analysis);
    const status = (id: string) => report.hits.find((hit) => hit.nodeIds.includes(id) && hit.status === "red")?.status ?? "pass";
    const main = buildTree(graph, status, "main");
    const mainIds = flatIds(main);
    const refused = project.fixtures.filter((fixture) =>
      project.lane?.broken.some((line) => line.startsWith(`${fixture.name} has no valid route`)),
    );
    expect(refused.map((fixture) => fixture.kind).sort()).toEqual(["lavatory", "shower", "water-closet"]);
    for (const fixture of project.fixtures) {
      const id = `fix:${fixture.id}`;
      if (refused.includes(fixture)) expect(mainIds).not.toContain(id);
      else expect(mainIds).toContain(id);
    }
    expect(depthOf(main)).toBeGreaterThanOrEqual(4);
    for (const fixture of project.fixtures) {
      if (refused.includes(fixture)) continue;
      const tree = buildTree(graph, status, `fix:${fixture.id}`);
      const ids = flatIds(tree);
      expect(ids).toContain("main");
      expect(ids).toContain("stack");
      expect(tree?.children.map((child) => child.name)).toEqual(["Drain", "Vent"]);
      expect(depthOf(tree)).toBeGreaterThanOrEqual(4);
    }
    const showerFixture = refused.find((fixture) => fixture.kind === "shower");
    const shower = report.hits.find((hit) => hit.ruleId === "dwv.fixture-path" && hit.nodeIds.includes(`fix:${showerFixture?.id}`));
    expect(shower?.status).toBe("red");
    expect(shower?.explanation).toMatch(/no valid route[\s\S]*hole-2/);
    const closet = report.hits.find((hit) => hit.ruleId === "dwv.fixture-path" && /water closet/i.test(hit.explanation));
    expect(closet?.explanation).toMatch(/22\.5°/);
    const vent = report.hits.find((hit) => hit.ruleId === "dwv.vent-downstream" && /shower/.test(hit.explanation));
    expect(vent?.status).toBe("pass");
    expect(report.hits.filter((hit) => hit.status === "red").map((hit) => hit.ruleId).sort()).toEqual([
      "dwv.fixture-path",
      "dwv.fixture-path",
      "dwv.fixture-path",
      "dwv.floor-only-main",
    ]);
  });

  it("turns structural.no-new-joist-bore red only for a joist the pipe does not already have a hole in", () => {
    const lane = routed("lane");
    const clean = lane.report.hits.filter((hit) => hit.ruleId === "structural.no-new-joist-bore");
    expect(clean.length).toBeGreaterThan(0);
    expect(clean.every((hit) => hit.status === "pass")).toBe(true);

    const bored = structuredClone(lane.project);
    bored.runs.push({
      id: "probe-drain",
      name: "probe drain",
      service: "drain",
      size: 2,
      points: [
        { x: 30, y: -5.25, z: 10 },
        { x: 50, y: -5.25, z: 10 },
      ],
    });
    const boredHits = evaluateDwv(bored, analyze(bored)).hits.filter((hit) => hit.ruleId === "structural.no-new-joist-bore" && hit.status === "red");
    expect(boredHits.some((hit) => /joist 3/.test(hit.explanation) && /new .* bore/.test(hit.explanation))).toBe(true);

    const through = structuredClone(lane.project);
    through.runs.push({
      id: "probe-hole",
      name: "probe hole",
      service: "drain",
      size: 2,
      points: [
        { x: 67, y: -5.25, z: 30 },
        { x: 83, y: -5.25, z: 30 },
      ],
    });
    const throughReds = evaluateDwv(through, analyze(through)).hits.filter(
      (hit) => hit.ruleId === "structural.no-new-joist-bore" && hit.status === "red" && /joist 5/.test(hit.explanation),
    );
    expect(throughReds).toEqual([]);
  });

  it("puts the washer vent downstream of a real P-trap and names the fittings", () => {
    const { project, analysis, report } = routed("lane");
    const washer = project.runs.find((run) => run.id === "fixture-3-drain");
    const vent = project.runs.find((run) => run.id === "fixture-3-vent");
    expect(washer).toBeTruthy();
    expect(vent).toBeTruthy();
    const top = washer!.points[0].y;
    const weir = washer!.armFrom?.y ?? 0;
    expect(top - weir).toBeGreaterThanOrEqual(18);
    expect(top - weir).toBeLessThanOrEqual(30);
    const trap = analysis.built.find((run) => run.spec.id === "fixture-3-drain")?.fittings.find((item) => item.kind === "p-trap");
    expect(trap).toBeTruthy();
    const takeoff = vent!.points[0];
    expect(takeoff.y).toBeLessThan(weir);
    expect(pointAlong(washer!.points, takeoff)).toBeGreaterThan(pointAlong(washer!.points, washer!.armFrom!));
    const order = report.hits.find((hit) => hit.ruleId === "dwv.vent-downstream" && /washer/i.test(hit.explanation));
    expect(order?.status).toBe("pass");
    const names = analysis.built
      .filter((run) => run.spec.service === "drain" && run.spec.id !== "main-drain")
      .flatMap((run) => run.fittings.map((fitting) => fitting.catalogId));
    expect(names).not.toContain("vent-ell");
    const graph = buildDwvGraph(project, analysis);
    const labels = graph.nodes.filter((node) => node.kind === "fitting").map((node) => node.fitting);
    expect(labels).toContain("P-trap");
    expect(labels.some((label) => label === "long-sweep 90" || label === "san-tee" || label === "1/8 bend" || label === "combo")).toBe(true);
    expect(labels).not.toContain("90");
    expect(labels).not.toContain("45");
  });

  it("turns dwv.no-cycle red and names the nodes when two pipes rejoin", () => {
    const cycle = pipeCycles({
      nodes: [
        { id: "elbow", kind: "pipe", role: "drain", name: "elbow leg" },
        { id: "wye", kind: "fitting", role: "drain", name: "wye" },
        { id: "diag", kind: "pipe", role: "drain", name: "45 leg" },
      ],
      edges: [
        { id: "e1", from: "elbow", to: "wye", role: "drain" },
        { id: "e2", from: "wye", to: "diag", role: "drain" },
        { id: "e3", from: "diag", to: "elbow", role: "drain" },
      ],
    });
    expect(cycle).toHaveLength(1);
    expect(cycle[0].map((node) => node.name).sort()).toEqual(["45 leg", "elbow leg", "wye"]);
    const parallel = pipeCycles({
      nodes: [
        { id: "a", kind: "pipe", role: "drain", name: "elbow leg" },
        { id: "b", kind: "pipe", role: "drain", name: "wye leg" },
      ],
      edges: [
        { id: "e1", from: "a", to: "b", role: "drain" },
        { id: "e2", from: "a", to: "b", role: "drain" },
      ],
    });
    expect(parallel).toHaveLength(1);
    expect(parallel[0].map((node) => node.name).sort()).toEqual(["elbow leg", "wye leg"]);

    const lane = routed("lane");
    const looped = structuredClone(lane.project);
    looped.runs.push(
      { id: "loop-a", name: "loop drain", service: "drain", size: 2, points: [{ x: 8, y: -5, z: 8 }, { x: 20, y: -5.2, z: 8 }] },
      { id: "loop-b", name: "loop drain", service: "drain", size: 2, points: [{ x: 20, y: -5.2, z: 8 }, { x: 14, y: -5.4, z: 18 }] },
      { id: "loop-c", name: "loop drain", service: "drain", size: 2, points: [{ x: 14, y: -5.4, z: 18 }, { x: 14, y: -5.5, z: 8 }] },
    );
    const reds = evaluateDwv(looped, analyze(looped)).hits.filter((hit) => hit.ruleId === "dwv.no-cycle" && hit.status === "red");
    expect(reds.length).toBeGreaterThan(0);
    expect(reds[0].explanation).toMatch(/loop drain/);
    expect(reds[0].nodeIds.length).toBeGreaterThanOrEqual(3);

    const jobs = (["lane", "classic"] as const).flatMap((router) => [job(router), ...wallVariants(job(router)).map((variant) => variant.job)]);
    for (const input of jobs) {
      const built = buildJobProject(input);
      expect(built.ok).toBe(true);
      if (!built.ok) continue;
      const report = evaluateDwv(built.project, analyze(built.project));
      const hit = report.hits.find((item) => item.ruleId === "dwv.no-cycle" && item.status === "red");
      expect(hit, input.router).toBeUndefined();
    }
  });

  it("refuses a 22.5° entry that would flatten a counted run", () => {
    const flat = [v(0, -4, 0), v(0, -5, 40), v(0, -5.2, 80)];
    expect(pitchEntry(flat, 0, [], 22.5)).toBeUndefined();
    const roomy = [v(0, -2, 0), v(0, -4, 0), v(0, -5.2, 40)];
    const pitched = pitchEntry(roomy, 0, [], 45);
    expect(pitched?.rollDeg).toBe(45);
    const approach = roomy[roomy.length - 3];
    const start = roomy[roomy.length - 2];
    const plan = Math.hypot(start.x - approach.x, start.z - approach.z);
    if (plan >= 12) {
      expect(((approach.y - start.y) / plan) * 12).toBeGreaterThanOrEqual(0.24 - 1e-6);
    }
  });

  it("rolls the washer wye 45° up and refuses a branch that enters from below", () => {
    const legs = catalogLegs("wye-reducing", "3x2", "ABS");
    expect(legs.branchDeg).toBe(45);
    expect(legs.branchIn).toBeGreaterThan(4);
    const up = orientBranch(v(0, 0, 1), v(0, Math.SQRT1_2, -Math.SQRT1_2), legs, "drain");
    expect(up?.rollDeg).toBe(45);
    const down = orientBranch(v(0, 0, 1), v(0, -Math.SQRT1_2, -Math.SQRT1_2), legs, "drain");
    expect(down?.rollDeg).toBe(-45);

    const lane = routed("lane");
    const graph = buildDwvGraph(lane.project, lane.analysis);
    const wye = graph.nodes.find((node) => node.id === "fixture-3-drain-branch");
    expect(wye?.roll?.rollDeg).toBe(45);
    expect(wye?.roll?.branchIn).toBeGreaterThan(4);
    expect(Math.abs(wye?.roll?.hostAxis.z ?? 0)).toBeGreaterThan(0.9);
    expect(wye?.roll?.branchDir.y).toBeGreaterThan(0.5);
    const tree = buildTree(graph, () => "pass", "main");
    expect(JSON.stringify(tree)).toMatch(/rolled 45°/);
    expect(lane.project.lane?.wyes.some((item) => item.branch.includes("washer") && item.rollDeg === 45)).toBe(true);
    expect(lane.report.hits.filter((hit) => hit.ruleId === "dwv.branch-roll" && hit.status === "red")).toEqual([]);
    expect(lane.report.hits.find((hit) => hit.ruleId === "dwv.branch-roll")?.status).toBe("pass");
    expect(lane.report.hits.find((hit) => hit.ruleId === "dwv.vent-roll")?.status).toBe("pass");

    const amber = structuredClone(lane.project);
    const amberWasher = amber.runs.find((run) => run.id === "fixture-3-drain")!;
    const amberEnd = amberWasher.points[amberWasher.points.length - 1];
    const amberPrev = amberWasher.points[amberWasher.points.length - 2];
    const amberPlan = Math.hypot(amberEnd.x - amberPrev.x, amberEnd.z - amberPrev.z);
    amberPrev.y = amberEnd.y + amberPlan * Math.tan((22.5 * Math.PI) / 180);
    amberWasher.entryLimit = "A 45° roll does not fit in this bay, so the branch is rolled 22.5°.";
    const amberHits = evaluateDwv(amber, analyze(amber)).hits.filter((hit) => hit.ruleId === "dwv.branch-roll" && hit.status === "amber");
    expect(amberHits.length).toBeGreaterThan(0);
    expect(amberHits[0].explanation).toMatch(/45° is the preferred roll/);
    expect(amberHits[0].explanation).toMatch(/does not fit/);

    const dropped = structuredClone(lane.project);
    const washer = dropped.runs.find((run) => run.id === "fixture-3-drain");
    const before = washer!.points[washer!.points.length - 2];
    before.y = washer!.points[washer!.points.length - 1].y - 2;
    const reds = evaluateDwv(dropped, analyze(dropped)).hits.filter((hit) => hit.ruleId === "dwv.branch-roll" && hit.status === "red");
    expect(reds.length).toBeGreaterThan(0);
    expect(reds[0].explanation).toMatch(/rolled down/);
  });

  it("keeps the joist-bore ban when the bore cost is scaled", () => {
    const before = { ...BASE_WEIGHTS };
    const scaled = scaleWeights(3, 0.5);
    expect(BASE_WEIGHTS).toEqual(before);
    for (const key of Object.keys(BASE_WEIGHTS) as (keyof typeof BASE_WEIGHTS)[]) {
      const factor = scaled[key] / BASE_WEIGHTS[key];
      expect(factor).toBeGreaterThanOrEqual(0.5 - 1e-9);
      expect(factor).toBeLessThanOrEqual(1.5 + 1e-9);
    }
    const input = job("lane");
    input.costWeights = scaled;
    const built = buildJobProject(input);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    const report = evaluateDwv(built.project, analyze(built.project));
    expect(report.hits.filter((hit) => hit.status === "red").map((hit) => hit.ruleId).sort()).toEqual([
      "dwv.fixture-path",
      "dwv.fixture-path",
      "dwv.fixture-path",
      "dwv.floor-only-main",
    ]);
    expect(report.hits.filter((hit) => hit.ruleId === "structural.no-new-joist-bore").every((hit) => hit.status === "pass")).toBe(true);
    expect(report.hits.some((hit) => hit.ruleId === "dwv.branch-roll" && hit.status === "red")).toBe(false);
  });

  it("offers three legal lane alternatives with different ties", () => {
    const layouts = exploreLayouts(job("lane"));
    const signatures = new Set(layouts.map((layout) => layout.signature));
    expect(layouts.length).toBeGreaterThanOrEqual(3);
    expect(signatures.size).toBe(layouts.length);
    expect(layouts.every((layout) => layout.red > 0)).toBe(true);
  });
});

function flatIds(tree: DwvTree | undefined, out: string[] = []): string[] {
  if (!tree) return out;
  out.push(tree.id);
  for (const child of tree.children) flatIds(child, out);
  return out;
}

function depthOf(tree: DwvTree | undefined): number {
  if (!tree) return 0;
  if (!tree.children.length) return 1;
  return 1 + Math.max(...tree.children.map((child) => depthOf(child)));
}
