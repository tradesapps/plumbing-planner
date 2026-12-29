import { it, expect } from "vitest";
import { headingWindow, placeHeading } from "../src/reach/heading-window";
import { fresh, remember } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
const r = {
  firstError: 0.4,
  minimum: 0.25,
  maxCut: 4.5,
  limits: { position: 0.0625, direction: 1 },
  saw: 1 / 32,
  error: 0.5,
};
function job(trap = 13.125) {
  const s = fresh();
  s.pose = { ...s.pose, trap, lead: 1, gap: 2.75, roll: 23.456, turn: -75 };
  const x = remember(s, targetAt(s.pose));
  x.pose.trap = -20;
  return x;
}
it("recovers an off-grid trap heading and checks full drift on the endpoints", () => {
  const s = job(),
    goal = replay({ ...s.pose, trap: 13.125 });
  const x = headingWindow(s, r, "new", 0.005);
  expect(x.intervals).toHaveLength(1);
  const [a, b] = x.intervals[0];
  expect(a).toBeLessThan(13.125);
  expect(b).toBeGreaterThan(13.125);
  expect(x.pending).toHaveLength(2);
  for (const mid of [a, x.best!, b]) {
    const next = placeHeading(s, r, "new", 0.005, mid, true);
    expect(next.locks.trap).toBe("pin");
    expect(next.pose).toEqual({ ...s.pose, trap: mid });
    for (const yaw of [-0.005, -0.003, 0, 0.005])
      for (const roll of [-0.4, 0, 0.25, 0.4])
        for (const turn of [-0.5, 0, 0.5])
          for (const saw of [-1 / 32, 0, 1 / 32]) {
            const end = replay({
              ...next.pose,
              trap: mid + yaw,
              roll: next.pose.roll + roll,
              turn: next.pose.turn + turn,
              gap: next.pose.gap + saw,
            });
            const dist = (j: number) =>
              Math.hypot(...[j, j + 1, j + 2].map((i) => end[i] - goal[i]));
            expect(dist(0)).toBeLessThanOrEqual(1 / 16);
            expect(
              (360 * Math.asin(dist(3) / 2)) / Math.PI,
            ).toBeLessThanOrEqual(1);
            expect(-12 * end[5]).toBeGreaterThanOrEqual(
              0.25 * Math.hypot(end[3], end[4]),
            );
          }
  }
  expect(s.pose.trap).toBe(-20);
  expect(headingWindow(s, r, "new", 0.05).status).toBe("excluded");
  expect(() => placeHeading(s, r, "new", 0.005, -20)).toThrow();
});
it("keeps seam coverage and distinguishes a held placement from a held miss", () => {
  const s = job(179.999);
  const x = headingWindow(s, r, "existing", 0.005, 128);
  expect(x.intervals[0][0]).toBe(-180);
  expect(x.intervals.at(-1)![1]).toBe(180);
  const y = placeHeading(s, r, "existing", 0.005, 179.999, true);
  const held = headingWindow(y, r, "existing", 0.1);
  expect(held.intervals).toEqual([[179.999, 179.999]]);
  expect(held.error).toBe(0);
  expect(() => placeHeading(y, r, "existing", 0.005, -180)).toThrow();
  s.locks.first = "installed";
  expect(headingWindow(s, r, "new", 0).status).toBe("excluded");
});
it("retains a midpoint on cutoff and leaves untested angles open", () => {
  const s = job();
  const limited = headingWindow(s, r, "new", 0.005, 1);
  expect(limited.best).toBeCloseTo(13.125, 3);
  expect(limited.pending.length).toBeGreaterThan(0);
  const zero = headingWindow(s, r, "new", 0.005, 0);
  expect(zero.pending).toEqual(zero.possible);
  expect(zero.status).toBe("budget_exhausted");
  const grade = headingWindow(s, { ...r, minimum: 25 }, "new", 0.005);
  expect(grade.gradeMiss).toBe(true);
  expect(grade.status).toBe("excluded");
  expect(() => headingWindow(s, r, "existing", 0, -1)).toThrow();
});
