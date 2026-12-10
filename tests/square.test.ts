import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { evaluateDwv } from "../src/dwv/rules";
import { boreLimitIn, crossings, elongatedHoleIn, openingFit, skewCost, skewFromAxis, SQUARE_TOLERANCE_DEG, squareRuns } from "../src/dwv/square";
import { PIPE_OD } from "../src/data/fittings";
import { buildMembers } from "../src/framing";
import { v } from "../src/geom";
import { buildJobProject, type JobInput } from "../src/job";

function project() {
  const save = JSON.parse(readFileSync(new URL("./fixtures/thomas-bathroom-2026-12-08.json", import.meta.url), "utf8")) as { job: JobInput };
  const job = structuredClone(save.job);
  job.router = "lane";
  const built = buildJobProject(job);
  if (!built.ok) throw new Error(built.errors.map((error) => error.message).join(" "));
  return built.project;
}

describe("square penetrations", () => {
  it("prices an angle and stretches the hole by 1/cos", () => {
    expect(skewCost(SQUARE_TOLERANCE_DEG)).toBe(0);
    expect(skewCost(45)).toBeGreaterThan(skewCost(8));
    expect(skewCost(8)).toBeGreaterThan(200);
    const od = PIPE_OD[2];
    const clearance = 0.125;
    expect(elongatedHoleIn(od, 0, clearance)).toBeCloseTo(od + clearance, 5);
    expect(elongatedHoleIn(od, 60, clearance)).toBeCloseTo(od / 0.5 + clearance, 2);
  });

  it("flags a diagonal through joist 4 and accepts the 1/4 in/ft grade", () => {
    const routed = project();
    const joist = buildMembers(routed).find((member) => member.id === "joist-4");
    if (!joist) throw new Error("joist 4 missing");
    const mid = (joist.box.min.x + joist.box.max.x) / 2;
    const y = -5.25;
    const diagonal = [v(mid - 12, y, 18), v(mid + 12, y - 0.5, 42)];
    const angled = crossings(routed, diagonal).filter((hit) => hit.member.id === "joist-4");
    expect(angled).toHaveLength(1);
    expect(angled[0].reason).toBe("angle");
    expect(angled[0].skewDeg).toBeGreaterThan(SQUARE_TOLERANCE_DEG);
    expect(skewFromAxis({ x: 12, y: -0.25, z: 0 }, "x")).toBeLessThan(SQUARE_TOLERANCE_DEG);

    const square = [v(mid - 12, y, 30), v(mid + 12, y - (24 / 12) * 0.25, 30)];
    expect(crossings(routed, square).filter((hit) => hit.member.id === "joist-4")).toEqual([]);

    const far = joist.box.max.x + 0.05;
    const bent = [v(mid - 12, y, 30), v(far, y - 0.2, 30), v(far, y - 0.2, 42)];
    const bend = crossings(routed, bent).find((hit) => hit.member.id === "joist-4");
    expect(bend?.reason).toBe("bend");
  });

  it("is red when the elongated hole does not fit, amber when it does, and pass on a square bathroom", () => {
    const routed = project();
    const pass = evaluateDwv(routed, analyze(routed)).hits.find((hit) => hit.ruleId === "structural.square-penetration");
    expect(pass?.status).toBe("pass");
    expect(pass?.explanation).toMatch(/1\/4 in\/ft/);
    expect(pass?.explanation).toMatch(/2°/);

    const joist = buildMembers(routed).find((member) => member.id === "joist-4");
    if (!joist) throw new Error("joist 4 missing");
    const mid = (joist.box.min.x + joist.box.max.x) / 2;
    const copy = structuredClone(routed);
    copy.runs.push({
      id: "diag",
      name: "lavatory drain",
      service: "drain",
      size: 2,
      points: [v(mid - 16, -5.25, 16), v(mid + 16, -5.9, 48)],
    });
    const red = evaluateDwv(copy, analyze(copy)).hits.find((hit) => hit.ruleId === "structural.square-penetration" && hit.status === "red");
    expect(red?.explanation).toMatch(/joist 4/);
    expect(red?.explanation).toMatch(/off square/);
    expect(red?.explanation).toMatch(/does not fit|exceeds|needs/);

    const mild = structuredClone(routed);
    const lean = 24 * Math.tan((4 * Math.PI) / 180);
    mild.runs.push({
      id: "mild",
      name: "tub drain",
      service: "drain",
      size: 2,
      points: [v(mid - 12, -5.25, 18), v(mid + 12, -5.4, 18 + lean)],
    });
    const crossing = crossings(mild, mild.runs.find((run) => run.id === "mild")?.points ?? []).find((hit) => hit.member.id === "joist-4");
    expect(crossing?.reason).toBe("angle");
    const fit = openingFit(mild, joist, crossing?.skewDeg ?? 0, 2, crossing?.at ?? v(mid, -5.25, 18));
    expect(fit.effectiveIn).toBeLessThan(boreLimitIn(joist));
    expect(fit.fits).toBe(true);
    const amber = evaluateDwv(mild, analyze(mild)).hits.find((hit) => hit.ruleId === "structural.square-penetration" && hit.nodeIds.includes("mild"));
    expect(amber?.status).toBe("amber");
    expect(amber?.explanation).toMatch(/off square/);
  });

  it("moves the bend into the bay when the bay can hold the elbow", () => {
    const routed = project();
    const joist = buildMembers(routed).find((member) => member.id === "joist-4");
    if (!joist) throw new Error("joist 4 missing");
    const mid = (joist.box.min.x + joist.box.max.x) / 2;
    const copy = structuredClone(routed);
    copy.runs.push({
      id: "wide",
      name: "shower drain",
      service: "drain",
      size: 2,
      points: [v(mid - 20, -5, 10), v(mid + 20, -5.8, 50)],
    });
    const notes = squareRuns(copy);
    const run = copy.runs.find((item) => item.id === "wide");
    expect(notes.some((note) => note.kind === "jog" && note.runId === "wide")).toBe(true);
    expect(crossings(copy, run?.points ?? []).some((hit) => hit.reason === "angle")).toBe(false);
  });
});
