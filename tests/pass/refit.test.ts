import { it, expect } from "vitest";
import { gaugeTrial, observation } from "../../src/pass/gauge-trial";
import { pointTap, refit, refitPacket } from "../../src/pass/refit";
import { centered } from "../../src/pass/gauge";
const t = gaugeTrial();
it("recovers a hidden target at irregular rolls with both sources", () => {
  for (const source of ["print", "table"] as const)
    for (const roll of [37.567, 38.21, 39.997, 40.113, -39.65]) {
      const a = gaugeTrial(undefined, roll, source);
      const h = pointTap(t, a.trial.h.bore, source)!;
      expect(h.choice.roll).toBeCloseTo(roll, 8);
      expect(h.arm).toBeCloseTo(a.trial.h.arm, 8);
      expect(h.tap.distanceTo(a.trial.h.tap)).toBeLessThan(1e-8);
    }
});
it("restores allowance without shifting the hole or either drain end", () => {
  const p = observation(0, -0.125, 0);
  for (const source of ["table", "print"] as const) {
    const s = refit(t, p, 1 / 32, source);
    expect(s.base.view.status).toBe("contact");
    expect(s.best!.margin).toBeGreaterThan(0.009);
    const q = refitPacket(s);
    const a = q.alternative!,
      b = q.original;
    for (const side of ["top", "bottom"] as const)
      expect(a.observed[side].distanceTo(b.observed[side])).toBeLessThan(1e-10);
    expect(a.route.r).toEqual(b.route.r);
    expect(a.route.station).toBeCloseTo(b.route.station, 7);
    expect(a.route.cuts[1] - b.route.cuts[1]).toBeCloseTo(
      source === "table" ? 0.1251 : 0.3413,
      4,
    );
    expect(a.route.choice.roll).not.toBe(b.route.choice.roll);
  }
});
it("recovers the off-center pass when the center requires excess depth", () => {
  const m = observation(0, -0.25, 0);
  const a = refit(t, m, 0, "table", 1);
  expect(a.center!.rear).toBeCloseTo(-0.005895345, 8);
  expect(a.partial).toBe(true);
  expect(a.best).toBe(null);
  const b = refit(t, m, 0);
  expect(b.tested).toBe(25);
  expect(b.best!.trial.trial.rear).toBeCloseTo(0.025368205, 8);
  expect(b.best!.margin).toBeCloseTo(0.01873495, 7);
  expect(refit(t, m, 1 / 32).clear).toBe(0);
});
it("keeps unresolved readings separate from omitted aims", () => {
  const a = refit(t, observation(0.21875, 0, 0), 0);
  expect(a.center!.hub).toBeLessThan(0);
  expect(a.best!.margin).toBeGreaterThan(0.008);
  expect(a.best!.trial.trial.h.ventTop).toBeLessThan(0.001);
  const b = refit(t, observation(0, 0, 0.25), 0);
  expect(b.clear).toBe(0);
  expect(b.partial).toBe(false);
  expect(b.best!.view.status).toBe("contact");
  const c = refit(t, centered, 0, "print", 0);
  expect(c.partial).toBe(true);
  expect(c.checked).toBe(0);
  expect(c.best).toBe(null);
});
