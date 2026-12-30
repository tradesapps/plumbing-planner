import { expect, it } from "vitest";
import { search } from "../../src/bay/search";
import { slide, travel, width } from "../../src/bay/slide";
import type { Job } from "../../src/bay/model";

const site = (z: number, diameter = 2.625): Job => ({
  grade: 0.375,
  end: { x: 32, z: 0 },
  holes: [{ x: 16, z, diameter }],
});
it("a 1/32 inch survey offset does not require four elbows", () => {
  const job = site(1 / 32),
    limit = { elbows: 2 };
  expect(search(job, limit).status).toBe("count-excluded");
  const res = slide(job, limit);
  expect(res.plans[0].turns).toEqual([]);
  expect(res.plans[0].offsets).toEqual([-1 / 32]);
  expect(res.plans[0].floor).toBeGreaterThan(0.022);
  expect(res.plans[0].cuts[0]).toBeCloseTo(Math.hypot(32, 1), 10);
});
it("an entire return can be hidden beyond the centered limit", () => {
  const job = site(9 + 1 / 32),
    limit = { elbows: 4 };
  expect(search(job, limit).plans.length).toBe(0);
  const res = slide(job, limit);
  expect(res.plans).toHaveLength(1);
  const p = res.plans[0];
  expect(p.turns).toEqual([45, -45, -45, 45]);
  expect(p.offsets[0]).toBeLessThan(-0.023);
  expect(p.floor).toBeGreaterThan(0);
  expect(p.trace.error).toBeLessThan(1e-10);
  expect(slide(site(9.25), limit).plans).toHaveLength(0);
});
it("withholds numerical tangency at the ellipse boundary", () => {
  const job = site(0.0577),
    h = job.holes[0];
  const lo = width(job.grade, h, 0.125),
    hi = width(job.grade, h, 0.125, true);
  h.z = (lo + hi) / 2;
  expect(slide(job, { elbows: 0 })).toMatchObject({ plans: [], unresolved: 1 });
});
it("shares a continuous lateral choice across two openings", () => {
  const job = site(0.04);
  job.holes.push({ x: 23, z: -0.04, diameter: 2.625 });
  expect(travel(job, [[], [], []])).toEqual([-0.04, 0.04]);
  job.holes[1].z = -0.07;
  expect(travel(job, [[], [], []])).toBeUndefined();
});
it("keeps allowance exceptions and stopped searches distinct", () => {
  const job = site(0.08);
  expect(slide(job, { elbows: 0 }).plans.length).toBe(0);
  expect(slide(job, { elbows: 0 }, 0).plans).toHaveLength(1);
  expect(slide(site(9 + 1 / 32), { elbows: 4, budget: 1 })).toMatchObject({
    complete: false,
    plans: [],
  });
});
it("recovers the independent LP's previously unresolved 0.0577-inch crossing", () => {
  const result = slide(site(0.0577), { elbows: 2 });
  expect(result.plans).toHaveLength(1);
  expect(result.plans[0].floor).toBeCloseTo(0.00013362716683, 10);
  expect(result.unresolved).toBe(0);
  expect(slide(site(0.058), { elbows: 2 }).plans).toHaveLength(0);
});
