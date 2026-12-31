import { describe, expect, it } from "vitest";
import { analyze } from "../src/analyze";
import { v } from "../src/geom";
import { carryElevation, drainPath } from "../src/grade";
import { applyRecommended } from "../src/job";
import { buildCandidates } from "../src/route";
import { createSampleProject } from "../src/sample";
import type { RunSpec, Vec3 } from "../src/types";

function setup(points: Vec3[]) {
  const project = createSampleProject();
  const target = points[points.length - 1];
  const spec: RunSpec = {
    id: "sink", name: "Sink", service: "drain", size: 1.5, points,
    search: { mode: "drain-to-stack", from: points[0], target, joinY: target.y },
  };
  project.fixtures = [];
  project.runs = [spec];
  return { project, spec };
}

describe("drain elevation handoff", () => {
  it("intersects the available range at each bend and permits extra fall", () => {
    const bend = carryElevation({ low: 9, high: 10 }, { low: 7, high: 11 }, 0.25);
    expect(bend).toEqual({ ok: true, low: 7, high: 9.75 });
    if (!bend.ok) throw Error("Expected a nonempty range");
    expect(carryElevation(bend, { low: 9.5, high: 10 }, 0.25))
      .toEqual({ ok: true, low: 9.5, high: 9.5 });
    expect(carryElevation(bend, { low: 9.625, high: 10 }, 0.25))
      .toEqual({ ok: false, maxEndY: 9.5, shortfallIn: 0.125 });
  });

  it("stops at the rising middle leg even with generous fall on both sides", () => {
    const points = [v(0, 2, 0), v(12, 0, 0), v(12, 0.5, 12), v(24, -1, 12)];
    const { project } = setup(points);
    const { budgets, rules, comparisons } = analyze(project);
    expect(budgets[0]).toMatchObject({
      slopeSurplusIn: 2.25, status: "fail", slopeInPerFt: -0.5,
      gradeStop: { section: 2, maxEndY: -0.25, shortfallIn: 0.75 },
    });
    expect(rules.find((r) => r.ruleId === "dwv.slope")?.status).toBe("fail");
    const manual = comparisons[0].options.find((o) => o.manual)!;
    expect(manual.recommended).toBe(false);
    expect(manual.score.gradeStop).toEqual(budgets[0].gradeStop);
    expect(manual.points).toEqual(points);
  });

  it("rejects the entry-only #234 example despite a ¾ inch total surplus", () => {
    const { project } = setup([v(0, -0.5, 12), v(0, -3, 0), v(-24, -2, 0)]);
    const [budget] = analyze(project).budgets;
    expect(budget).toMatchObject({
      status: "fail", actualFallIn: 1.5, requiredFallIn: 0.75,
      gradeStop: { section: 2, maxEndY: -3.5, shortfallIn: 1.5 },
    });
  });

  it("uses horizontal projection, includes short legs and rejects a small positive undergrade", () => {
    const points = [v(0, 0, 0), v(9, -0.3125, 12), v(9.375, -0.3203125, 12)];
    expect(drainPath(points, 0.25).ok).toBe(true);
    points[2].y += 0.00001;
    expect(drainPath(points, 0.25)).toMatchObject({ ok: false, section: 2 });
    const { project } = setup(points.slice(1));
    expect(analyze(project).budgets[0].status).toBe("fail");
  });

  it("never banks a plumb drop against a later flat section or climbs a plumb jog", () => {
    const p = [v(0, 10, 0), v(0, 0, 0), v(12, 0, 0)];
    expect(drainPath(p, 0.25)).toMatchObject({ ok: false, section: 2 });
    p[1].y = 11;
    expect(drainPath(p, 0.25)).toMatchObject({ ok: false, section: 1 });
  });

  it("uses at least ¼ inch per foot for routing and honors a steeper target", () => {
    const p = [v(0, 0, 0), v(12, -0.125, 0)];
    expect(drainPath(p, 0.125)).toMatchObject({ ok: false, shortfallIn: 0.125 });
    p[1].y = -0.25;
    expect(drainPath(p, 0.25).ok).toBe(true);
    expect(drainPath(p, 0.375)).toMatchObject({ ok: false, shortfallIn: 0.125 });
  });

  it("retains a near-identical feasible bend when the pinned one misses", () => {
    const { spec, project } = setup([v(0, 1, 0), v(12, 0.751, 0), v(12, 0.5, 12)]);
    const options = buildCandidates(project, spec, []);
    expect(options.find((o) => o.manual)?.score.gradeStop?.section).toBe(1);
    expect(options.find((o) => o.id === "sink:in-wall")?.points[1]).toEqual(v(12, 0.75, 0));
  });

  it("places free bends between fixed endpoints before ranking", () => {
    const from = v(0, 5, 0), join = v(24, 1, 12);
    const { project, spec } = setup([from, join]);
    const routes = buildCandidates(project, spec, []).filter((o) => !o.manual);
    expect(routes.map((o) => o.id)).toContain("sink:under-joists");
    for (const { points } of routes) {
      expect(points[0]).toEqual(from);
      expect(points[points.length - 1]).toEqual(join);
      for (let j = 1; j < points.length; j++) {
        const a = points[j - 1], b = points[j];
        expect(48 * (a.y - b.y) + 1e-10).toBeGreaterThanOrEqual(Math.hypot(b.x - a.x, b.z - a.z));
      }
    }
    expect(spec.points).toEqual([v(0, 5, 0), v(24, 1, 12)]);
  });

  it("keeps the terminal fixed and does not recommend an impossible fallback", () => {
    const { project, spec } = setup([v(0, 1, 0), v(24, 0.501, 0)]);
    const options = buildCandidates(project, spec, []);
    expect(options).toHaveLength(1);
    expect(options[0]).toMatchObject({ manual: true, recommended: false, bestScore: false });
    const original = spec.points;
    applyRecommended(project);
    expect(spec.points).toBe(original);
  });
});
