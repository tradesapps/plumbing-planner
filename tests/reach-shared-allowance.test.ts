import { it, expect } from "vitest";
import sample from "../examples/shared-allowance.json";
import { sharedAllowance } from "../src/reach/shared-allowance";
import { sharedWalk } from "../src/reach/shared-walk";
import { read } from "../src/reach/session";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { replay } from "./reach/reference";

const s = read(JSON.stringify(sample.start)),
  r = sample.commands[0],
  e = r.errors;
it.each([22.5, 45] as const)(
  "brackets exhaustive stock enumeration independently at %s",
  (angle) => {
    const job = { ...s, pose: { ...s.pose, angle } };
    const at = (c: number, l: number, t: number) => {
      const a = replay({ ...job.pose, gap: c - 1.5, turn: t });
      return {
        point: a.slice(0, 3).map((v, i) => v + (l - 0.75) * a[i + 3]),
        axis: a.slice(3),
      };
    };
    const bounds = {
      ...r,
      minCut: 5.67,
      maxCut: 5.9,
      minConnector: 4.41,
      maxConnector: 4.7,
      tolerance: 0.055,
    };
    const nominal = [45, 71],
      ends = [at(4.551, 5.79, 45), at(4.57, 5.76, 71)];
    // For a target directly on this turn plane, distance at any stock
    // corner is minimal at the planted roll and even in angular offset.
    // Its squared value interpolates linearly in cos(offset) from 0 to π.
    const limit = (c: number, l: number) => {
      let max = 180;
      for (const [i, t] of nominal.entries())
        for (const dc of [-0.01, 0.01])
          for (const dl of [-0.01, 0.01]) {
            const square = (a: number) =>
              at(c + dc, l + dl, a).point.reduce(
                (sum, v, j) => sum + (v - ends[i].point[j]) ** 2,
                0,
              );
            const min = square(t),
              maxSq = square(t + 180);
            if (min > bounds.tolerance ** 2) return -1;
            max = Math.min(
              max,
              (Math.acos(
                1 - (2 * (bounds.tolerance ** 2 - min)) / (maxSq - min),
              ) *
                180) /
                Math.PI,
            );
          }
      return max;
    };
    for (const n of [16, 32, 64, 128]) {
      let best = -1;
      for (let c = Math.ceil(4.42 * n); c <= 4.69 * n; c++)
        for (let l = Math.ceil(5.68 * n); l <= 5.89 * n; l++)
          best = Math.max(best, limit(c / n, l / n));
      const ans = sharedAllowance(job, ends, bounds, e, n);
      expect(ans.status).toBe("bounded");
      expect(ans.calls).toBeLessThanOrEqual(27);
      expect(ans.covered!).toBeLessThanOrEqual(best + 1e-8);
      expect(ans.rejected!).toBeGreaterThan(best - 1e-8);
      expect(ans.rejected! - ans.covered!).toBeLessThan(0.00001);
      const plan = ans.plan!;
      expect(limit(plan.connector, plan.outlet)).toBeGreaterThanOrEqual(
        ans.covered! - 1e-8,
      );
      for (const [i, p] of plan.choices.entries())
        for (const dt of [-ans.covered!, ans.covered!]) {
          const a = at(plan.connector, plan.outlet, p.turn + dt).axis;
          expect(
            a.reduce((d, v, j) => d + v * ends[i].axis[j], 0),
          ).toBeGreaterThan(Math.cos(Math.PI / 180));
          expect(-a[2] * 12).toBeGreaterThan(0.25);
        }
      const out = plan.replay.commands.reduce(placeOutlet, job);
      expect(out.locks.pipe).toBe("pin");
      expect(out.locks.first).toBe("installed");
    }
  },
);
it("keeps installed connector lengths off the requested grid", () => {
  const job = {
    ...s,
    pose: { ...s.pose, gap: 4.5546875 - 1.5 },
    locks: { ...s.locks, pipe: "installed" as const },
  };
  const ans = sharedAllowance(job, r.ends, r, e, 16);
  expect(ans.status).toBe("bounded");
  expect(ans.plan!.connector).toBe(4.5546875);
  expect(ans.plan!.outlet).toBe(5.75);
  expect(ans.plan!.replay.commands.reduce(placeOutlet, job).locks.pipe).toBe(
    "installed",
  );
  expect(ans.covered).toBeCloseTo(0.58785, 4);
});
it("distinguishes continuous-only, failed minimum and unsupported tape", () => {
  const { ends } = sharedWalk(false, 0, "tight");
  expect(sharedAllowance(s, ends, r, e, 128)).toMatchObject({
    status: "minimum missed",
    plan: null,
    covered: null,
    rejected: 0.25,
  });
  const answer = sharedAllowance(s, ends, r, e, null);
  expect(answer.covered).toBeCloseTo(0.25613, 4);
  expect(
    sharedAllowance(s, ends, r, { ...e, turn: 0.26 }, null).plan,
  ).toBeNull();
  expect(() => sharedAllowance(s, ends, r, e, 15)).toThrow();
});
