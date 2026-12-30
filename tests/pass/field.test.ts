import { it, expect } from "vitest";
import { station, field } from "../../src/pass/field";
import { demo, exact, receiver } from "../../src/pass/receiver";
const r = demo();
it("keeps the actual main at its entered grade while varying the station", () => {
  const n = field(r, 2, 0);
  expect(n.at.mainDepth).toBe(5.25);
  expect(n.at.meanGrade).toBeCloseTo(0.229814, 5);
  expect(n.at.gap).toBeGreaterThan(n.limit.gap);
  expect(n.limit.through).toBeCloseTo(0.09399173, 7);
  expect(n.limit.faceRun).toBeCloseTo(1.5 + Math.hypot(5.25, 185.9375), 9);
  expect(n.multi.center.center.shortfall).toBeCloseTo(13 / 24, 9);
  expect(() => field(r, 2, 145)).toThrow();
});
it("can change one verdict without changing the multi-bore result", () => {
  const a = field(r, 2, 144, { ...exact, mainError: 0.125 });
  expect(a.limit.through).toBeLessThan(0);
  expect(a.entered.gap).toBeGreaterThan(0.0625);
  expect(a.multi.center.center.shortfall).toBeCloseTo(13 / 24, 9);
  const b = field(r, 2, 144, {
    ...exact,
    centerError: 0.125,
    mainError: 0.125,
  });
  expect(b.rows.every((h) => h.through! < 0)).toBe(true);
  expect(b.multi.center.center.shortfall).toBeCloseTo(7 / 24, 9);
  expect(b.limit.mainDepth).toBe(a.limit.mainDepth);
  expect(field(r, 2, 144, { ...exact, extra: 0.25 }).limit.tooSmall).toBe(true);
});
it("preserves the tip bound and does not miss an earlier station, either way along the bay", () => {
  for (const sign of [1, -1] as const) {
    const s = { ...r, main: { ...r.main, sign } };
    const tip = receiver(s);
    for (let i = 0; i < 3; i++) {
      const end = station(s, i, 144);
      expect(end.gap).toBeCloseTo(tip.rows[i].hole.low, 10);
      for (let k = 0; k <= 144; k++) {
        const v = station(s, i, k);
        expect(v.through!).toBeGreaterThanOrEqual(end.through! - 1e-9);
        expect(v.gap).toBeGreaterThanOrEqual(end.gap - 1e-9);
      }
    }
  }
});
it("retains constructed routes out of a full horizontal member at either hand", () => {
  for (let k = 0; k < 128; k++) {
    const run = k + 1,
      dz = (k % 16) - 8,
      dir = k % 2 ? 1 : -1;
    const grade = [0.25, 0.375, 0.5][k % 3];
    const gate = r.section.gates[0];
    // Keep the bore at center depth at its midplane, then turn at a point
    // past the timber. Supply enough fall for this piecewise straight line.
    const section = { ...r.section, grade };
    const x = dir * (run + 2),
      z = r.boresZ + dz;
    const depth = gate.depth + (grade * (2 + Math.hypot(run, dz))) / 12;
    const site = { ...r, section, main: { ...r.main, x, z, depth } };
    expect(station(site, 0, 0).through).toBeLessThan(0);
    expect(station(site, 0, 144).through).toBeLessThan(0);
  }
});
