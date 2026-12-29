import { it, expect } from "vitest";
import { fallAim, tryFallAim } from "../src/reach/fall-aim";
import { fresh, remember } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
import { Vector3 as V } from "three";
const limits = { position: 0.5, direction: 13 };
it("trims a level hit to two off-axis falling windows", () => {
  const s = fresh();
  s.pose = { ...s.pose, trap: 0, lead: 1, roll: 0 };
  s.locks.pipe = "pin";
  const saved = remember(s, targetAt(s.pose));
  const r = fallAim(saved, 0.25, limits);
  expect(r.intervals).toHaveLength(2);
  const edge = (2 * Math.asin(0.5 / (4.5 * Math.SQRT1_2)) * 180) / Math.PI;
  expect(r.intervals[1][0]).toBeCloseTo(16.5960289474, 8);
  expect(r.intervals[1][1]).toBeCloseTo(edge, 9);
  expect(tryFallAim(saved, 0.25, limits, 17.1).distance).toBeLessThan(0.5);
  expect(() => tryFallAim(saved, 0.25, limits, 0)).toThrow(/fall/);
  expect(() => tryFallAim(saved, 0.25, limits, 19)).toThrow(/end/);
  const tight = fallAim(saved, 0.25, { ...limits, position: 0.4 });
  expect(tight.reason).toMatch(/End reachable/);
  expect(tight.intervals).toEqual([]);
});
for (const trap of [null, 45])
  for (const angle of [22.5, 45] as const)
    it("compares independent turns " + trap + " " + angle, () => {
      const s = fresh();
      s.pose = { ...s.pose, angle, trap, roll: 15, turn: 177 };
      if (trap !== null) s.pose.lead = 1;
      const t = targetAt(s.pose);
      const r = fallAim(remember(s, t), 0.25, limits);
      for (let i = -1800; i <= 1800; i++) {
        const turn = i / 10;
        const v = replay({ ...s.pose, turn });
        const dir = new V(...v.slice(3));
        const pass =
          new V(...v.slice(0, 3)).distanceTo(t.point) <= 0.5 &&
          dir.angleTo(t.axis) <= (13 * Math.PI) / 180 &&
          -12 * dir.z >= 0.25 * Math.hypot(dir.x, dir.y);
        if (pass !== r.intervals.some(([a, b]) => turn >= a && turn <= b))
          throw Error(String(turn));
      }
    });
it("keeps a held matching pose, a zero-width target and invalidates a changed goal", () => {
  const s = fresh();
  s.pose.turn = 33.4321;
  const exact = { position: 0, direction: 0 };
  const saved = remember(s, targetAt(s.pose));
  expect(tryFallAim(saved, 0.25, exact, s.pose.turn).distance).toBe(0);
  saved.locks.last = "installed";
  expect(fallAim(saved, 0.25, exact).intervals).toEqual([
    [s.pose.turn, s.pose.turn],
  ]);
  const changed = remember(saved, targetAt({ ...saved.pose, turn: 45 }));
  expect(fallAim(changed, 0.25, exact).intervals).toEqual([]);
  expect(() => tryFallAim(changed, 0.25, exact, s.pose.turn)).toThrow();
  expect(() => fallAim(s, 0.25, exact)).toThrow();
});
