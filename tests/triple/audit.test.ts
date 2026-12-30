import { it, expect } from "vitest";
import { Vector3 as V } from "three";
import { audit45, possible } from "../../src/triple/audit";
import { fixed } from "../../src/landing/model";
it("eliminates both length variables without losing point intersections", () => {
  const x: [bigint, bigint, bigint][] = [
    [-1n, 0n, -4n],
    [0n, -1n, -3n],
    [4n, 3n, 25n],
  ];
  expect(possible(x)).toBe(true);
  expect(possible([...x, [4n, 3n, 24n]])).toBe(false);
  expect(possible([[0n, 0n, -1n]])).toBe(false);
});
it("separates exhausted, open, and fully excluded roll coverage", () => {
  expect(audit45(fixed, 36, 36, 2).status).toBe("budget");
  expect(audit45(fixed, 36, 36, 100, 0).status).toBe("open");
  expect(audit45(fixed, 35.875, 36.125).status).toBe("excluded");
  expect(audit45({ ...fixed, y: -9.5 }, 36).status).toBe("open");
});
it("retains independently constructed rigid triple paths at both signs of roll", () => {
  const deg = Math.PI / 180;
  const Y = new V(0, 1, 0);
  let count = 0;
  for (let a = -180; a < 180; a += 9) {
    const u = new V(0, -1, 1).normalize();
    const normal = new V(-1, 0, 0).applyAxisAngle(u, a * deg);
    const v = u.clone().applyAxisAngle(normal, Math.PI / 4);
    if (-v.y < 1 / Math.sqrt(2305)) continue;
    for (let b = -180; b < 180; b += 2) {
      const n = normal.clone().applyAxisAngle(v, b * deg);
      const w = v.clone().applyAxisAngle(n, Math.PI / 4);
      const grade = (-12 * w.y) / Math.hypot(w.x, w.z);
      if (grade < 0.25 || grade > 1) continue;
      // Align the receiving tangent to +Z by rotating the entire assembly.
      const dest = new V(0, -3, 0)
        .addScaledVector(u, 4.5)
        .addScaledVector(v, 4.5)
        .addScaledVector(w, 17)
        .applyAxisAngle(Y, -Math.atan2(w.x, w.z));
      for (const sign of [-1, 1]) {
        const q = audit45(
          { x: 36 + sign * dest.x, y: dest.y, z: dest.z, grade },
          36,
        );
        expect(q.status).not.toBe("excluded");
        count++;
      }
    }
  }
  expect(count).toBeGreaterThan(50);
  console.log("Planted roll and length controls retained", count);
});
