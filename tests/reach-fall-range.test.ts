import { expect, it } from "vitest";
import { fallError } from "../src/reach/fall-error";
import { fallRange } from "../src/reach/fall-range";
import { fresh, remember } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
const limits = { position: 0.4, direction: 5 };
it("repairs the 17 degree example while keeping the end within limits", () => {
  const b = fresh();
  b.pose = { ...b.pose, trap: 0, roll: 0, turn: -17 };
  const s = remember(b, targetAt(b.pose));
  const r = fallRange(s, 0.25, 0.5, 0.5, limits);
  expect(r.intervals).toHaveLength(1);
  expect(r.intervals[0][1]).toBeCloseTo(-17.818068667, 8);
  const x = replay({ ...s.pose, roll: -0.5, turn: r.intervals[0][1] + 0.5 });
  expect((-12 * x[5]) / Math.hypot(x[3], x[4])).toBeCloseTo(0.25, 10);
  expect(r.choices[0].exit.rate).toBeCloseTo(0.352249, 5);
  expect(r.choices[0].end).toBe("covered");
  expect(s.pose.turn).toBe(-17);
});
for (const trap of [null, 0, 93])
  for (const angle of [22.5, 45] as const)
    it("matches full-box grade checks " + [angle, trap], () => {
      const s = fresh();
      for (const [roll, minimum, first, second] of [
        [0, 0, 0, 0],
        [0, 0, 0, 180],
        [30, 0, 60, 8],
        [-40, 0.25, 5, 10],
        [0, 0.25, 2, 15],
        [84, 1, 7, 1],
        [2, 3, 4, 0],
        [50, 7, 20, 180],
        [-5, 4, 3, 35],
        [180, 0.25, 0.1, 0.1],
      ]) {
        s.pose = { ...s.pose, trap, angle, roll };
        const r = fallRange(s, minimum, first, second);
        const errors = [];
        for (const turn of [
          ...r.intervals.flat(),
          ...Array.from({ length: 361 }, (_, i) => i - 180),
        ]) {
          const x = fallError(
            { ...s, pose: { ...s.pose, turn } },
            minimum,
            first,
            second,
          );
          if (
            (x.connector.meets && x.exit.meets) !==
            r.intervals.some(([a, b]) => a - 1e-10 <= turn && turn <= b + 1e-10)
          )
            errors.push(turn);
        }
        expect(errors, [roll, minimum, first, second].join("/")).toEqual([]);
      }
    });
it("keeps both sides of an arc straddling 180, and honors installed locks", () => {
  const s = fresh();
  s.pose = { ...s.pose, trap: 0, roll: 0, turn: 180 };
  const r = fallRange(s, 0.25, 2, 5);
  expect(r.intervals[0][0]).toBe(-180);
  expect(r.intervals.at(-1)![1]).toBe(180);
  s.locks.first = "installed";
  expect(fallRange(s, 0.25, 100, 4).first).toBe(0);
  s.locks.last = "installed";
  expect(fallRange(s, 0.25, 100, 100).intervals).toEqual([[180, 180]]);
});
it("keeps the endpoint risk separate", () => {
  const s = fresh();
  const r = fallRange(remember(s, targetAt(s.pose)), 0.25, 5, 5, {
    position: 0,
    direction: 0,
  });
  expect(r.intervals.length).toBeGreaterThan(0);
  expect(r.choices[0].end).toBe("miss");
});
