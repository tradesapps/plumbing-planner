import { describe, it, expect } from "vitest";
import { Vector3 as V } from "three";
import {
  initial,
  options,
  input,
  preserve,
  evaluate,
  type Pipe,
} from "../src/wall/model";

describe("wall fixture to joist crossing", () => {
  it("retains both #26 originals while a proposed cut moves", () => {
    const a = input(initial),
      b = input({ ...initial, trial: "shallow" }),
      c = input({ ...initial, trial: "layout", station: 20 });
    expect(a.site.openings.map((o) => [o.center.x, o.diameterIn])).toEqual([
      [24, 2.5],
      [24, 2.5],
      [8, 3.75],
    ]);
    expect(b.site.members[4].depthIn).toBe(9.25);
    expect(b.site.openings[2].diameterIn).toBe(2.5);
    expect(c.site.openings.map((o) => o.center.x)).toEqual([20, 20, 8]);
    expect(c.site.openings[2]).toEqual(a.site.openings[2]);
    expect(input(initial)).toEqual(a);
  });
  it("independently reassembles every nominal joint from the cut ends", () => {
    const dir = (p: Pipe) => p.z.clone().sub(p.a).normalize();
    const leg = (p: Pipe, stop: number) =>
      (stop > 0 ? p.z : p.a).clone().addScaledVector(dir(p), stop);
    const close = (a: V, b: V) => expect(a.distanceTo(b)).toBeLessThan(1e-10);
    for (const m of options("layout")) {
      const { stub, arm, vent, wall, drop, branch, lead, tail } = m.pipe;
      close(leg(stub, 2.3125), leg(arm, -2.3125));
      close(leg(arm, 1.09375), leg(vent, -2.1875));
      close(leg(arm, 1.09375), leg(wall, -1.9375));
      close(leg(wall, 2.3125), leg(drop, -2.3125));
      close(leg(drop, 3.25), leg(branch, -3.25));
      close(leg(branch, 4.625), leg(lead, 4.125));
      close(leg(branch, 4.625), leg(tail, -0.875));
      close(arm.a, new V(10, 24, 14));
      close(vent.z, new V(16, 72, 14));
      close(lead.a, new V(0, -5, 30));
      close(tail.z, new V(52, -5 - 52 / 48, 30));
      for (const [p, q] of [
        [stub, arm],
        [arm, vent],
        [wall, drop],
        [drop, branch],
      ])
        expect(dir(p).dot(dir(q))).toBeCloseTo(0, 11);
      expect(dir(branch).dot(dir(lead))).toBeCloseTo(Math.SQRT1_2, 11);
      for (const p of m.parts)
        expect(p.cut).toBeCloseTo(p.a.distanceTo(p.z), 11);
    }
  });
  it("measures the far rim at both board faces with and without reserve", () => {
    const m = evaluate(initial),
      g = 1 / 32;
    for (const o of m.bores.slice(0, 2)) {
      expect(o.physical).toBeCloseTo(2.375 * Math.hypot(1, g) + 2.25 * g, 11);
      expect(o.required).toBeCloseTo(2.5 * Math.hypot(1, g) + 2.25 * g, 11);
      expect(o.radialGap).toBeGreaterThan(0);
      expect(o.ok).toBe(false);
    }
    expect(m.bores[2].required).toBeCloseTo(
      3.625 * Math.hypot(1, 1 / 48) + 1.5 / 48,
      11,
    );
    expect(m.bores[2].ok).toBe(true);
    expect(
      evaluate({ ...initial, trial: "shallow" }).bores[2].radialGap,
    ).toBeLessThan(-0.5);
    expect(m.bores[0].span).toBeGreaterThan(0.54);
  });
  it("keeps hypothetical fits separate, with a real low-grade and socket failure", () => {
    expect(options("original").filter((c) => c.ok)).toHaveLength(0);
    expect(options("shallow").filter((c) => c.ok)).toHaveLength(0);
    const rows = options("layout");
    expect(rows.filter((c) => c.ok)).toHaveLength(12);
    expect(rows[0].pipe.wall.gap).toBeLessThan(0);
    expect(rows[0].pipe.branch.fall).toBeLessThan(0.18);
    for (const c of rows.filter((c) => c.ok)) {
      expect(c.pairs).toHaveLength(28);
      expect(c.pairs[0].lower).toBeGreaterThan(0.25);
      expect(c.timber).toHaveLength(37);
      expect(c.timber[0].gap).toBeGreaterThan(0);
    }
  });
  it("pins both physical ends, leaving four options for an arm and one for the drop", () => {
    const { arm, drop } = evaluate(initial).pipe;
    expect(options("layout", [preserve(arm)]).filter((c) => c.ok)).toHaveLength(
      4,
    );
    expect(
      options("layout", [preserve(drop)]).filter((c) => c.ok),
    ).toHaveLength(1);
  });
});
