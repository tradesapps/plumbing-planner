import { it, expect } from "vitest";
import { demo } from "../../src/pass/receiver";
import {
  probeReturn,
  assemble,
  recenter,
  axes,
} from "../../src/pass/bay-return";
import { fallBudget } from "../../src/pass/fall-budget";
const site = demo();
it("finds an overshoot when the near return crowds the joist", () => {
  const near = probeReturn(site, -1, "print");
  expect(near.mechanical).toBeNull();
  expect(near.why).toContain("First hub");
  const far = probeReturn(site, 1, "print");
  expect(far.window).toBeNull();
  expect(far.mechanical).toEqual({ lo: 1.5, hi: 12 });
  const proposal = assemble(site, far.k, 2, 24);
  expect(proposal.accepted).toBe(false);
  expect(proposal.rows[2].shift).toBeCloseTo(-0.4200346, 6);
  expect(proposal.rows[0].shift).toBeCloseTo(-1.08670135, 7);
  const updated = recenter(site, proposal);
  const choice = probeReturn(updated, 1, "print");
  expect(choice.plan).not.toBeNull();
  expect(choice.window!.lo).toBe(1.5);
  expect(choice.window!.hi).toBeCloseTo(4.1579318, 6);
  expect(
    assemble(updated, choice.k, choice.window!.hi + 0.001, 24).accepted,
  ).toBe(false);
  expect(probeReturn(updated, -1, "print").window).toBeNull();
  expect(fallBudget(updated, 0, 2, "print")!.withFittings).toBeLessThan(0);
  expect(site.section.gates[2].depth).toBe(4.5);
});
it("finds a direct near-side route with enough lateral room", () => {
  const r = { ...site, main: { ...site.main, x: 45 } };
  const u = axes(r, -1, "print");
  const s = recenter(r, assemble(r, u, 2, 20));
  const solution = probeReturn(s, -1, "print");
  expect(solution.plan!.first.x).toBeLessThan(r.main.x);
  expect(solution.plan!.hub).toBeGreaterThan(0);
  expect(probeReturn(s, 1, "print").plan).toBeNull();
});
it("can shift the tie-in without moving the first cut", () => {
  const k = axes(site, 1, "print");
  const r = recenter(site, assemble(site, k, 2, 24));
  const band = probeReturn(r, 1, "print", { lo: 2, hi: 2 });
  const range = band.stations(2);
  const a = assemble(r, k, 2, range.lo),
    b = assemble(r, k, 2, range.hi);
  expect(a.accepted && b.accepted).toBe(true);
  expect(
    a.pipes.feed.a.equals(b.pipes.feed.a) &&
      a.pipes.feed.b.equals(b.pipes.feed.b),
  ).toBe(true);
  expect(a.pipes.parallel.length).toBeLessThan(b.pipes.parallel.length);
  expect(a.pipes.upstream.length).toBeCloseTo(1.5, 9);
  expect(b.pipes.downstream.length).toBeCloseTo(1.5, 9);
  expect(
    probeReturn(r, 1, "print", { lo: 2, hi: 2 }, range.lo - 0.001).plan,
  ).toBeNull();
  expect(
    probeReturn(r, 1, "print", { lo: 2, hi: 2 }, range.lo).plan,
  ).not.toBeNull();
  expect(
    probeReturn(r, 1, "print", { lo: 2, hi: 2 }, range.hi + 0.001).plan,
  ).toBeNull();
});
it("replays equal pitches and exact angles on both hands, elevations and directions", () => {
  for (const sign of [1, -1] as const)
    for (const hand of [1, -1])
      for (const source of ["print", "table"] as const) {
        const s = {
          ...site,
          main: { ...site.main, x: 38 * hand, z: 30 + sign * 42, sign },
          section: {
            ...site.section,
            gates: site.section.gates.map((h) => ({ ...h, x: h.x * hand })),
          },
        };
        const a = assemble(s, axes(s, 1, source), 2, 20);
        const fixed = recenter(s, a);
        const k = probeReturn(fixed, 1, source);
        const b = k.plan!;
        expect(b.residual).toBeLessThan(1e-9);
        expect(b.axes.u.dot(b.axes.v)).toBeCloseTo(0, 13);
        expect(b.axes.v.dot(b.axes.b)).toBeCloseTo(Math.SQRT1_2, 13);
        expect(b.axes.u.z * sign).toBeLessThan(0);
        for (const vec of Object.values(b.axes))
          expect(-vec.y / Math.hypot(vec.x, vec.z)).toBeCloseTo(1 / 48, 12);
      }
});
it("does not mistake a shortfall in the user's extra diameter for physical overlap", () => {
  const k = axes(site, 1, "table");
  const r = recenter(site, assemble(site, k, 2, 24));
  const a = assemble(r, k, 2, 24);
  expect(a.rows.every((h) => h.margin > 0 && h.margin < 0.0625)).toBe(true);
  const p = {
    ...r,
    section: {
      ...r.section,
      gates: r.section.gates.map((h) => ({ ...h, diameter: 2.375 })),
    },
  };
  expect(probeReturn(p, 1, "table").plan).toBeNull();
  expect(probeReturn(r, 1, "table", { lo: 1.5, hi: 12 }, -1).plan).toBeNull();
});
