import { it, expect } from "vitest";
import { cutWindow } from "../src/reach/cut-window";
import {
  gridExample,
  measuredFirst,
  exampleLimits,
} from "../src/reach/grid-example";
import { replay } from "./reach/reference";
import { fresh, remember, apply } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
const r = {
  limits: exampleLimits.limits,
  error: 0.5,
  saw: 1 / 32,
  maxCut: 4.5,
};
for (const [angle, turn, ticks] of [
  [18, -39, [4.1875, 4.25]],
  [18.25, -40.68258879992144, []],
] as const)
  it(
    "checks both endpoints and just outside the cut window at " + angle,
    () => {
      const s = measuredFirst(gridExample(), angle),
        t = replay(gridExample().pose);
      const x = cutWindow(s, r, turn);
      expect(x.ticks).toEqual(ticks);
      const [lo, hi] = x.interval!;
      function miss(cut: number, a: number) {
        const p = replay({ ...s.pose, gap: cut - 1.5, turn: a });
        return Math.hypot(p[0] - t[0], p[1] - t[1], p[2] - t[2]);
      }
      for (const [cut, sign] of [
        [lo, -1],
        [hi, 1],
      ]) {
        expect(miss(cut + sign * r.saw, x.distanceTurn)).toBeCloseTo(1.2, 10);
        expect(
          miss(cut + sign * (r.saw + 0.00001), x.distanceTurn),
        ).toBeGreaterThan(1.2);
        for (let k = -50; k <= 50; k++)
          expect(miss(cut + sign * r.saw, turn + k / 100)).toBeLessThan(
            1.2000000001,
          );
      }
      expect(() =>
        cutWindow(
          apply(s, { type: "lock", part: "pipe", state: "installed" }),
          r,
          turn,
        ),
      ).toThrow();
    },
  );
for (const angle of [22.5, 45] as const)
  it("handles a full error circle and an exact tail for " + angle, () => {
    const s = fresh();
    s.pose = { ...s.pose, angle, tail: 2, turn: -60, roll: 10 };
    s.locks.first = "pin";
    const p = remember(s, targetAt(s.pose));
    const full = cutWindow(
      p,
      {
        saw: 0,
        error: 180,
        limits: { position: 20, direction: 180 },
        minimum: 0,
      },
      -60,
    );
    expect(full.distanceTurn).toBeCloseTo(120, 8);
    expect(full.interval).toEqual([1.5, 13.5]);
    expect(
      cutWindow(
        p,
        { saw: 0, error: 0, limits: { position: 0.5, direction: 1 } },
        -60,
      ).interval,
    ).toEqual([4, 5]);
  });

it("separates the limiting constraints and compares a pair of actual stock marks", () => {
  const s = measuredFirst(gridExample(), 18);
  expect(cutWindow(s, { ...r, cut: 4.25 }, -39).margin).toBeCloseTo(
    0.0564167976,
    9,
  );
  expect(cutWindow(s, { ...r, maxCut: 3 }, -39).reason).toBe("stock");
  expect(cutWindow(s, { ...r, saw: 0.2 }, -39).reason).toBe("saw");
  expect(
    cutWindow(s, { ...r, limits: { position: 0.5, direction: 20 } }, -39)
      .reason,
  ).toBe("lateral");
  expect(cutWindow(s, r, -42).reason).toBe("direction");
  expect(cutWindow(measuredFirst(gridExample(), 100), r, -39).reason).toBe(
    "grade",
  );
  expect(() => cutWindow(s, { ...r, cut: NaN }, -39)).toThrow();
});
