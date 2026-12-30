import { expect, it } from "vitest";
import frozen from "./coverage.json";
import { headroom } from "../../src/triple/headroom";

it("checks the outward bounds against every angle string from 2 through 9 bends", () => {
  for (const source of ["print", "revit324"] as const) {
    const audit = headroom(32, 5, source);
    const f = source === "print" ? 1.25 : 1.44;
    const catalog = [
      [22.5, f],
      [45, 2.25],
      [60, 2],
    ];
    let minimum = Infinity,
      count = 0;
    // Idealize every connecting leg separately at its shallowest possible
    // inclination. Ignore both the sideways offset and the next roll.
    function extend(turn: number, prev: number, cost: number, n: number) {
      if (n >= 2) {
        minimum = Math.min(minimum, cost);
        count++;
      }
      if (n === 9) return;
      for (const [angle, lip] of catalog) {
        const tilt = Math.min(Math.atan(48), (turn * Math.PI) / 180);
        const excess = Math.cos(tilt) - Math.sin(tilt) / 48;
        extend(turn + angle, lip, cost + (prev + lip) * excess, n + 1);
      }
    }
    // Below 88.806° add the first compulsory following socket if needed.
    for (const [a, fa] of catalog)
      for (const [b, fb] of catalog) {
        const t = (a * Math.PI) / 180;
        const d =
          3 / 4 + 32 / 48 + fa + (fa + fb) * (Math.cos(t) - Math.sin(t) / 48);
        const u = ((a + b) * Math.PI) / 180;
        const required =
          d + Math.max(0, Math.cos(u) - Math.sin(u) / 48) * (fb + f);
        const proof = audit.all.find((k) => k.a === a && k.b === b)!;
        expect(proof.depth).toBeLessThanOrEqual(required);
        expect(proof.depth).toBeCloseTo(required, 9);
        if (a + b < 88) {
          for (const [angle, lip] of catalog)
            extend(
              a + b + angle,
              lip,
              d + (fb + lip) * (Math.cos(u) - Math.sin(u) / 48),
              3,
            );
        } else extend(a + b, fb, d, 2);
      }
    expect(count).toBe(29520 - 5);
    expect(audit.minimum).toBeLessThanOrEqual(minimum);
    expect(audit.minimum).toBeCloseTo(minimum, 9);
    expect(audit.limiting).toEqual([60, source === "print" ? 22.5 : 60]);
    expect(audit.excluded).toBe(true);
  }
});
it("does not exclude any of the independently generated forward controls", () => {
  for (const { terminal: t } of frozen) {
    expect(t.grade).toBeGreaterThanOrEqual(0.25);
    expect(headroom(t.z, -t.y).excluded).toBe(false);
  }
});
it("does not round the threshold up or convert extra room into a success", () => {
  expect(headroom(32, 5.2577).excluded).toBe(true);
  expect(headroom(32, 5.258).excluded).toBe(false);
  expect(headroom(32, 5.3, "revit324").excluded).toBe(true);
  expect(headroom(32, 5.345, "revit324").excluded).toBe(false);
  expect(() => headroom(NaN, 5)).toThrow();
  expect(() => headroom(32, -5)).toThrow();
});
