import { it, expect } from "vitest";
import { atRoll, rollRanges } from "../src/reach/rolls";
import { fresh, apply } from "../src/reach/session";
import { replay, witnesses } from "./reach/reference";

for (const [j, w] of witnesses.entries())
  it("contains planted first roll " + j, () => {
    const s = fresh();
    s.pose = {
      ...s.pose,
      angle: w.angle as 22.5 | 45,
      trap: w.trap,
      lead: w.trap === null ? null : 1,
    };
    const p = replay(w),
      xyz = p.slice(0, 3).map((x, i) => x + 3 * p[i + 3]);
    const r = rollRanges(s, xyz);
    expect(r.unresolved).toBe(false);
    expect(r.spans.some(([a, b]) => a <= w.roll && b >= w.roll)).toBe(true);
    for (const [a, b] of r.spans) {
      for (const roll of [a, b, (a + b) / 2]) {
        const fit = atRoll(s, xyz, roll).fit!;
        const out = replay(fit.pose);
        for (let k = 0; k < 3; k++)
          expect(out[k] + out[k + 3] * fit.pose.tail!).toBeCloseTo(xyz[k], 7);
      }
    }
    for (let roll = -180; roll <= 180; roll += 3) {
      expect(r.spans.some(([a, b]) => a <= roll && roll <= b)).toBe(
        !!atRoll(s, xyz, roll).fit,
      );
    }
  });
it("splits at the seam and narrows to a single installed roll", () => {
  const s = fresh(),
    p = [-7, 4, -13];
  const spans = rollRanges(s, p).spans;
  expect(spans.length).toBe(2);
  expect(spans[0][0]).toBe(-180);
  expect(spans[1][1]).toBe(180);
  expect(atRoll(s, p, 15).reason).toBeTruthy();
  const next = apply(s, { type: "place", change: atRoll(s, p, 120).fit!.pose });
  next.locks.first = "installed";
  expect(rollRanges(next, p).spans).toEqual([[120, 120]]);
  expect(() => atRoll(next, p, 119)).toThrow();
  next.locks.pipe = "pin";
  expect(rollRanges(next, [-7, 4.1, -13]).spans).toEqual([]);
});
it("supports separated intervals and refuses a point on the inlet ray", () => {
  const s = fresh();
  expect(rollRanges(s, [0, 0, -20]).spans).toEqual([]);
  expect(rollRanges(s, [7, 0, -9.25]).spans.length).toBe(2);
  expect(() => rollRanges(s, [0, 0, NaN])).toThrow();
});
