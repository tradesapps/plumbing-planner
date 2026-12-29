import { it, expect } from "vitest";
import { fresh, adopt } from "../src/reach/session";
import { atRoll, rollRanges } from "../src/reach/rolls";
import { replay, witnesses } from "./reach/reference";
for (const [j, w] of witnesses.entries())
  it("reuses known cut " + j, () => {
    const s = fresh();
    s.pose = {
      ...s.pose,
      angle: w.angle as 45 | 22.5,
      trap: w.trap,
      lead: w.trap === null ? null : 1,
    };
    const end = replay(w),
      p = end.slice(0, 3).map((x, i) => x + end[i + 3] * 4.125);
    const cut = w.gap + 1.5;
    const r = rollRanges(s, p, cut);
    expect(r.spans.some(([x]) => Math.abs(x - w.roll) < 0.00001)).toBe(true);
    expect(r.limits![0]).toBeLessThanOrEqual(cut + 1e-8);
    expect(r.limits![1]).toBeGreaterThanOrEqual(cut - 1e-8);
    for (const [x] of r.spans) {
      const choice = atRoll(s, p, x, cut).fit!;
      expect(choice.connectorCut).toBe(cut);
      const xyz = replay({ ...choice.pose, gap: cut - 1.5 });
      p.forEach((v, i) =>
        expect(xyz[i] + xyz[i + 3] * (choice.tailCut - 0.75)).toBeCloseTo(v, 7),
      );
    }
  });
it("a loose length gives two distinct axes and never creates a pin", () => {
  const s = fresh(),
    p = [7, 4, -13];
  const { spans, limits } = rollRanges(s, p, 5);
  expect(spans.length).toBe(2);
  expect(limits![0]).toBeCloseTo(1.5, 7);
  for (const cut of limits!)
    expect(rollRanges(s, p, cut).spans.length).toBeGreaterThan(0);
  const [first, other] = spans.map(([x]) => atRoll(s, p, x, 5));
  expect(first.axis).not.toEqual(other.axis);
  const next = adopt(s, first.fit!.pose);
  expect(next.locks.pipe).toBe("free");
  next.locks.pipe = "installed";
  expect(rollRanges(next, p, 5).spans).toEqual([spans[0]]);
  expect(rollRanges(next, p, 5.125).spans).toHaveLength(0);
  expect(() => atRoll(next, p, spans[1][0], 5)).toThrow();
});
it("gives one contact at an aligned maximum and flags short cuts", () => {
  const s = fresh(),
    point = [4, 0, -14];
  const range = rollRanges(s, point).limits!;
  expect(rollRanges(s, point, range[1]).spans.length).toBe(1);
  expect(rollRanges(s, point, 1.49).spans.length).toBe(0);
});
