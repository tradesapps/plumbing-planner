import { describe, expect, it } from "vitest";
import { v } from "../src/geom";
import { buildCandidates, buildOne } from "../src/route";
import { createSampleProject } from "../src/sample";
import { applyRecommended } from "../src/job";
import type { Nominal, RunSpec } from "../src/types";
import { conditionalDrainPath } from "../src/grade";

function trial(width = 8, size: Nominal = 2) {
  const p = createSampleProject();
  const from = v(10, 20, 0),
    target = v(10 + width, 20, 0);
  const spec: RunSpec = {
    id: "test",
    name: "Trial",
    size,
    service: "vent",
    points: [from, target],
    search: {
      from,
      target,
      mode: "vent-to-stack",
      joinY: target.y,
      fromAxis: v(0, 2, 0),
      targetAxis: v(0, -1, 0),
    },
  };
  p.runs = [spec];
  return { p, spec, options: () => buildCandidates(p, spec, []) };
}

describe("Physical pipe ends", () => {
  it("retains both vertical legs and both targets, with the descending vent for inspection only", () => {
    const { spec, p, options } = trial();
    const rows = options();
    expect(rows.find((o) => o.manual)?.score.fitStop).toContain("inlet");
    const alt = rows.find((o) => o.id.endsWith("in-wall"))!;
    expect(alt.points).toEqual([
      spec.points[0],
      v(10, 36, 0),
      v(18, 36, 0),
      spec.points[1],
    ]);
    expect(alt.score.hardFails).toBe(0);
    expect(alt.score.caution).toContain("vent");
    expect(
      buildOne(p, { ...spec, points: alt.points }).fittings.map(
        (f) => f.angleDeg,
      ),
    ).toEqual([90, 90]);
    expect(rows.some((o) => o.bestScore || o.recommended)).toBe(false);
    const before = spec.points;
    applyRecommended(p);
    expect(spec.points).toBe(before);
  });
  it("can rise above a pair that already starts above the default rim", () => {
    const { spec, options } = trial();
    spec.points[0].y = 57;
    spec.points[1].y = 60;
    const option = options().find((o) => o.id.endsWith("in-wall"))!;
    expect(option.points[1].y).toBe(63);
    expect(option.points[3]).toEqual(spec.points[1]);
    expect(option.score.hardFails).toBe(0);
  });
  it("tests the connector against two printed setbacks and seats", () => {
    for (const [gap, fail] of [
      [5.999, 1],
      [6, 0],
      [6.125, 0],
    ]) {
      const score = trial(gap)
        .options()
        .find((o) => o.id.endsWith("in-wall"))!.score;
      expect(score.hardFails).toBe(fail);
      if (fail) expect(score.fitStop).toContain("hub space");
    }
  });
  it("blocks a wrong end heading, wrong position, or degenerate heading", () => {
    const { spec, options } = trial();
    delete spec.search!.fromAxis;
    expect(options()[0].score.fitStop).toContain("outlet");
    spec.search!.targetAxis = v(0, 0, 0);
    expect(options()[0].score.fitStop).toContain("outlet");
    spec.points[1] = v(18, 36, 0);
    expect(options()[0].score.fitStop).toContain("pipe end");
  });
  it("does not label a retrace as an elbow or recommend it", () => {
    const { spec, p, options } = trial();
    delete spec.search!.fromAxis;
    delete spec.search!.targetAxis;
    spec.points.splice(1, 0, v(22, 20, 0));
    expect(buildOne(p, spec).fittings).toHaveLength(0);
    expect(options()[0].score.fitStop).toContain("quarter bend");
    expect(options()[0].recommended).toBe(false);
  });
  it("does not treat a nominal bucket as a match on a held run", () => {
    const { spec, options } = trial();
    delete spec.search!.targetAxis;
    spec.points[1].y = 34;
    spec.points.splice(1, 0, v(10, 30, 0));
    expect(options()[0].score.fitStop).toContain("rigid bend");
  });
  it("keeps a straight between collinear held ends", () => {
    const { spec, options } = trial();
    spec.search!.fromAxis = v(3, 0, 0);
    spec.search!.targetAxis = v(2, 0, 0);
    expect(options()[0].recommended).toBe(true);
  });
});

describe("Conditional grade", () => {
  function pipe(drop: number, size: Nominal = 4) {
    const { p, spec, options } = trial(96, size);
    spec.service = "drain";
    spec.search!.mode = "drain-to-stack";
    spec.points[1].y -= drop;
    spec.search!.fromAxis = spec.search!.targetAxis = v(96, -drop, 0);
    p.slopeInPerFt = 0.125;
    return { p, spec, options };
  }
  it("shows a 4 inch option but never applies it", () => {
    const { p, spec, options } = pipe(1);
    expect(options()[0].score.caution).toContain("approval");
    expect(options().some((o) => o.recommended || o.bestScore)).toBe(false);
    const before = spec.points;
    applyRecommended(p);
    expect(spec.points).toBe(before);
    expect(pipe(2).options()[0].recommended).toBe(true);
  });
  it("preserves the limits for smaller, flatter and stricter pipes", () => {
    for (const x of [pipe(1, 2), pipe(1, 3), pipe(0.9999)]) {
      expect(x.options()[0].score.gradeStop).toBeDefined();
      expect(x.options()[0].score.caution).toBeUndefined();
    }
    const x = pipe(1);
    x.p.slopeInPerFt = 0.375;
    expect(x.options()[0].score.gradeStop).toBeDefined();
  });
  it("propagates grade over the actual straights, even in the yellow trial", () => {
    const points = [v(0, 2, 0), v(0, 0, 0), v(12, 0.01, 0), v(36, -2, 0)];
    expect(conditionalDrainPath(points, 0.25, 4, "upc-wa")).toMatchObject({
      ok: false,
      section: 2,
    });
    const shifted = conditionalDrainPath(points, 0.25, 4, "upc-wa", true);
    if (!shifted?.ok) throw Error("Expected placement");
    // Both interior bends are free. Either one can move to supply the fall.
    const [start, first, second, last] = shifted.points;
    expect(start).toEqual(points[0]);
    expect(last).toEqual(points[3]);
    expect(first.y - second.y).toBeGreaterThanOrEqual(0.125);
    expect(second.y - last.y).toBeGreaterThanOrEqual(0.25);
    expect(start.y).toBeGreaterThanOrEqual(first.y);
  });
});
