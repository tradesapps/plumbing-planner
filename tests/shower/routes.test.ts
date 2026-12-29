import { expect, it } from "vitest";
import { Vector3 as V } from "three";
import { site, jobFor } from "../../src/shower/layout";
import { ventRoutes } from "../../src/shower/routes";
import { returnPlans } from "../../src/shower/offset";
import { witness, replay } from "../../src/shower/replay";

it("holds both hole centers and the main while returning to a plumb stack", () => {
  const first = ventRoutes(site()),
    next = ventRoutes(jobFor("wider"));
  expect(first.tests).toHaveLength(9);
  expect(first.routes).toHaveLength(14);
  expect(first.passing).toBe(0);
  expect(next.passing).toBe(14);
  for (const [i, r] of next.routes.entries()) {
    const l = r.layout;
    const a = first.routes[i].layout;
    expect(witness(l)).toEqual(witness(a));
    expect(a.findings.map((f) => f.label)).toEqual([
      "Drain opening",
      "Vent opening",
    ]);
    expect(l.openings[1].centerShift).toBeLessThan(1e-12);
    expect(l.openings[1].required).toBeCloseTo(2.041068, 6);
    expect(l.openings[0].required).toBeCloseTo(2.531792, 6);
    expect(l.space.pairs.length).toBe(45);
    expect(l.pipes.slice(0, 6)).toEqual(
      next.routes[0].layout.pipes.slice(0, 6),
    );
    expect(l.pipes[9].axis.distanceTo(new V(0, 1, 0))).toBeLessThan(1e-14);
    expect(l.pipes[9].z.toArray()).toEqual([22, 72, 22]);
    expect(l.pipes[6].cut).toBeCloseTo(r.plan.firstCut, 11);
    expect(l.pipes[8].cut).toBeCloseTo(2, 11);
    expect(replay(l.job, witness(l), true).failed).toEqual(["plumb shower"]);
  }
  expect(ventRoutes(jobFor("wider"), 0.25, false, true).passing).toBe(0);
});

it("finds two different rolled assemblies and checks their actual cut endpoints", () => {
  const { routes } = ventRoutes(jobFor("wider"));
  const [a, b] = routes;
  expect(a.plan.side).toBe(-b.plan.side);
  expect(a.plan.bends[1].distanceTo(b.plan.bends[1])).toBeGreaterThan(5);
  for (const { layout: l } of routes) {
    const r = [l.pipes[3], ...l.pipes.slice(6)];
    for (let i = 1; i < r.length; i++) {
      const p = r[i - 1],
        q = r[i];
      const s = p.z.clone().sub(p.a).normalize(),
        t = q.z.clone().sub(q.a).normalize();
      const inCenter = p.z.clone().addScaledVector(s, 9 / 8);
      const outCenter = q.a.clone().addScaledVector(t, -9 / 8);
      expect(inCenter.distanceTo(outCenter)).toBeLessThan(1e-10);
      expect(s.dot(t)).toBeCloseTo(Math.SQRT1_2, 11);
      expect(t.y).toBeGreaterThan(0);
    }
  }
});

it("checks every proposed return against all face distances and independent replay", () => {
  for (const grade of [0, 0.125, 0.25, 0.26, 0.3, 0.375, 0.5]) {
    for (const job of [site(), jobFor("wider")])
      for (const reverse of [true, false]) {
        const found = ventRoutes(job, grade, reverse);
        for (const { layout: l } of found.routes) {
          const data = JSON.parse(JSON.stringify(witness(l)));
          expect(replay(job, data).ok).toBe(!l.findings.length);
        }
      }
  }
  expect(ventRoutes(jobFor("wider"), 0.125).passing).toBe(0);
  expect(ventRoutes(jobFor("wider"), 0.5).passing).toBe(0);
});

it("detects corrupt vent endpoints, incomplete files and impossible spacings", () => {
  const { routes, first, q } = ventRoutes(jobFor("wider"));
  const l = routes[0].layout;
  for (const p of [3, 6, 7, 8, 9]) {
    const data = witness(l);
    data.pipes[p].end[0] += 0.001;
    expect(replay(l.job, data).ok).toBe(false);
  }
  const data = witness(l);
  data.pipes.pop();
  expect(() => replay(l.job, data)).toThrow();
  expect(returnPlans(first, q, l.f.stack, 1, 2)).toHaveLength(0);
  expect(returnPlans(first, new V(0, 1, 0), l.f.stack, 2, 2)).toHaveLength(0);
  expect(returnPlans(first, q, new V(22, 7, 22), 2.125, 2)).toHaveLength(0);
});
