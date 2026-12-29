import { expect, it } from "vitest";
import { Vector3 as V } from "three";
import prior from "./prior.json";
import { site, trial } from "../../src/shower/layout";
import { outerRadius } from "../../src/shower/opening";
it("locates the old centers without consulting the solution", () => {
  const l = trial("original");
  expect(l.job.site).toEqual(prior.siteOverride);
  for (const [id, p] of Object.entries({
    source: l.f.start,
    sink: l.f.end,
    stack: l.f.stack,
    "shower.outlet": l.f.shower,
    "trap.in": l.f.trap,
    "tap.drain-in": l.f.tap,
    "join.branch-in": l.f.join,
  })) {
    const prev = prior.network.ports.find((k) => k.id === id)!.point;
    expect(new V().copy(prev).distanceTo(p)).toBeLessThan(1e-10);
  }
  expect(l.f.inlet.distanceTo(l.f.trap)).toBeCloseTo(1.75, 12);
  const arm = l.pipes.find((p) => p.id === "arm")!;
  expect(arm.first.distanceTo(l.f.trap)).toBeCloseTo(7.34375, 12);
  expect(arm.gap).toBeCloseTo(
    8 * Math.SQRT2 * Math.hypot(1, 1 / 48) - 7.34375 - 1.8125,
    12,
  );
  expect(l.openings[0].diameterMargin).toBeCloseTo(0, 12);
  expect(l.openings[1].radialGap).toBeCloseTo(0.05, 12);
  expect(l.openings[1].diameterMargin).toBeCloseTo(-0.025, 12);
  expect(l.findings.map((f) => f.label)).toEqual([
    "Vent opening",
    "Trap outlet",
    "Vent takeoff",
    "Main wye",
  ]);
  expect(l.findings[1].residual).toBeCloseTo(
    (Math.atan(1 / 48) * 180) / Math.PI,
    12,
  );
});
it("separates hole fit from axis fit and fall", () => {
  expect(trial("larger").findings.map((f) => f.label)).toEqual([
    "Trap outlet",
    "Vent takeoff",
    "Main wye",
  ]);
  expect(trial("rigid").findings.map((f) => f.label)).toEqual([
    "Drain opening",
    "Vent opening",
  ]);
  expect(trial("rigid").openings[1].centerShift).toBeCloseTo(1.50781, 5);
  expect(trial("larger", 0).findings.map((f) => f.label)).toContain("arm fall");
  expect(trial("control", 0.5).findings.map((f) => f.label)).toContain(
    "arm hub overlap",
  );
  expect(trial("control", 0.25, true).findings.map((f) => f.label)).toContain(
    "arm hub overlap",
  );
  expect(trial("control").findings).toEqual([]);
  expect(trial("control", 0.4).job.site.openings).toEqual(
    trial("control").job.site.openings,
  );
  expect(trial("original").job).toEqual(site());
});
it("preserves the four anchors and closes all socket segments", () => {
  for (const grade of [0.25, 0.27, 0.34, 0.375]) {
    const { f, pipes } = trial("rigid", grade);
    expect(f.b.dot(f.m)).toBeCloseTo(Math.SQRT1_2, 12);
    expect(f.k.dot(f.b)).toBeCloseTo(0, 12);
    expect(f.q.dot(f.b)).toBeCloseTo(0, 12);
    for (const p of pipes) {
      expect(
        p.a.clone().addScaledVector(p.axis, p.cut).distanceTo(p.z),
      ).toBeLessThan(1e-10);
      expect(
        p.first.clone().addScaledVector(p.axis, p.gap).distanceTo(p.last),
      ).toBeLessThan(1e-10);
    }
  }
});
it("checks the extreme ellipse against a dense independent circle sweep", () => {
  for (const [x, z] of [
    [0, 0],
    [0, 0.1],
    [-0.04, 0.2],
    [0.007, -0.007],
    [0, 3],
    [1.8, 0],
  ]) {
    let best = 0;
    for (let i = 0; i < 65536; i++) {
      const a = (i * Math.PI) / 32768;
      best = Math.max(best, Math.hypot(x + 1.8 * Math.cos(a), z + Math.sin(a)));
    }
    const result = outerRadius(x, z, 1.8, 1);
    expect(result - best).toBeGreaterThanOrEqual(-1e-12);
    expect(result - best).toBeLessThan(1e-8);
  }
});
