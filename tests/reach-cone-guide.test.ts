import { expect, it } from "vitest";
import { fresh } from "../src/reach/session";
import { acceptOutlet, coneGuide } from "../src/reach/cone-guide";
import { replay } from "./reach/reference";
const s = fresh();
s.pose = { ...s.pose, trap: 0, roll: 0, lead: 1, tail: 2 };
s.locks.pipe = "pin";
const point = [22, 2, -4],
  r = { minCut: 2, maxCut: 10, minimumFall: 0.25 };
it("draws only the clipped cone between stock limits", () => {
  const guide = coneGuide(s, r);
  const d = 7.5 / Math.sqrt(2);
  for (const path of guide.curves)
    for (const v of path) {
      const [x, y, z] = [v.x - 10.59375 - d, v.y, v.z - 1.75 + d];
      const l = Math.hypot(x, y, z);
      expect((x - z) / l).toBeCloseTo(1, 10);
      expect((-12 * z) / Math.hypot(x, y)).toBeGreaterThanOrEqual(0.25 - 1e-10);
      expect(l - 1.5).toBeCloseTo(l < 6 ? 2 : 10, 10);
    }
  expect(guide.curves.length).toBeGreaterThan(10);
  expect(coneGuide(s, { ...r, maxCut: 2 }).curves).toHaveLength(2);
});
it("gates the miss before pinning and reduces the surface to a line and then a point", () => {
  for (const t of [0, 0.1128, -1, NaN])
    expect(() => acceptOutlet(s, point, r, t)).toThrow();
  const x = acceptOutlet(s, point, r, 0.125, "last");
  const u = replay(x.pose);
  expect(
    Math.hypot(...point.map((v, i) => u[i] + u[i + 3] * x.pose.tail! - v)),
  ).toBeCloseTo(0.1128167066, 9);
  expect(coneGuide(x, r).curves).toHaveLength(1);
  const y = acceptOutlet(x, point, r, 0.125, "tail");
  expect(y.pose.turn).toBe(x.pose.turn);
  expect(coneGuide(y, r).caption).toBe("Fixed end");
  expect(coneGuide(y, { ...r, maxCut: 3 }).caption).toBe("No allowed end");
  expect(s.locks.last).toBe("free");
});
