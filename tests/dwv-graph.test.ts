import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { buildDwvGraph } from "../src/dwv/graph";
import { RULE_CATALOG, evaluateDwv } from "../src/dwv/rules";
import { buildJobProject, type JobInput } from "../src/job";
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
    const lav = lane.project.runs.find((run) => run.id === "fixture-1-vent");
    expect(lav?.points[0]?.y).toBeGreaterThan(20);
    const path = lane.report.hits.find((hit) => hit.ruleId === "dwv.fixture-path" && /lavatory/i.test(hit.explanation));
    expect(path?.status).toBe("pass");
    const classic = routed("classic");
    const floor = classic.report.hits.filter((hit) => hit.ruleId === "dwv.floor-only-main" && hit.status === "red");
    expect(floor.some((hit) => /Shared drain/.test(hit.explanation))).toBe(true);
  });
});
