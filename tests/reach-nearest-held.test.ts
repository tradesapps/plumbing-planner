import { expect, it } from "vitest";
import { Vector3 } from "three";
import { labPair } from "../src/reach/lab-pair";
import { projectBalls } from "../src/reach/ball-projection";
import { nearestHeld } from "../src/reach/nearest-held";
import { placeOutlet } from "../src/reach/outlet-proposal";
import sample from "../examples/lab-pair.json";
import { replay } from "./reach/reference";

const q = sample.commands[0],
  s = labPair(JSON.stringify(sample.start), q, 1).accepted;
const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
it("projects onto one, two, three and coincident active surfaces", () => {
  const origin = v(0, 0, 0),
    goal = v(0, 0, 7);
  expect(projectBalls(goal, [origin, origin], 3)).toEqual(v(0, 0, 3));
  expect(projectBalls(goal, [v(-3, 0, 0), v(3, 0, 0)], 5)).toEqual(v(0, 0, 4));
  expect(projectBalls(goal, [v(-3, 0, 0), v(3, 0, 0)], 3)).toEqual(origin);
  expect(projectBalls(goal, [v(-3, 0, 0), v(3, 0, 0)], 2)).toBeNull();
  const ring = [0, 1, 2].map((i) =>
    v(
      3 * Math.cos((i * 2 * Math.PI) / 3),
      3 * Math.sin((i * 2 * Math.PI) / 3),
      0,
    ),
  );
  expect(projectBalls(goal, ring, 5)!.distanceTo(v(0, 0, 4))).toBeLessThan(
    1e-11,
  );
  expect(projectBalls(goal, ring, 2.9)).toBeNull();
  expect(projectBalls(goal, [origin], 0)).toEqual(origin);
  expect(projectBalls(origin, ring, 4)).toEqual(origin);
});
it.each([22.5, 45] as const)(
  "matches an independent point and sphere at %s",
  (angle) => {
    const pose = { ...s.pose, angle },
      tip = replay({ ...pose, turn: -132 });
    const point = tip.slice(0, 3).map((x, i) => x + pose.tail! * tip[i + 3]);
    const job = { ...s, pose, outlet: [...point, ...tip.slice(3)] };
    for (const tolerance of [0, 0.05, 0.25, 0.5]) {
      const r = nearestHeld(
        job,
        {
          ...q,
          errors: { turn: 0, connector: 0, outlet: 0 },
          degrees: 0,
          minimumFall: undefined,
          tolerance,
        },
        [0.15, -0.2, 0],
      );
      expect(r.status).toBe("nearest");
      const b = r.best!;
      expect(b.distance).toBeCloseTo(Math.max(0, 0.25 - tolerance), 9);
      expect(b.adjust[0]).toBeCloseTo(-0.6 * b.distance, 9);
      expect(b.adjust[1]).toBeCloseTo(0.8 * b.distance, 9);
    }
  },
);
it("keeps A and independently covers every sampled tip around the corrected B", () => {
  for (const [shift, distance] of [
    [[0.25, 0, 0], 1.511995751793],
    [[-1.25, -0.33, 0.12], 0.0008245222265],
  ] as const) {
    const job = { ...s, locks: { ...s.locks, pipe: "installed" as const } };
    const b = nearestHeld(job, q, [...shift]).best!;
    expect(b.distance).toBeCloseTo(distance, 9);
    const end = b.plan.replay.commands.reduce(placeOutlet, job as typeof s);
    expect(end).toEqual(b.plan.state);
    expect(end.locks).toEqual(job.locks);
    expect(end.pose.gap).toBe(s.pose.gap);
    expect(end.pose.tail).toBe(s.pose.tail);
    for (const dc of [-0.01, 0, 0.01])
      for (const dl of [-0.01, 0, 0.01])
        for (let i = -25; i <= 25; i++) {
          const z = replay({
            ...end.pose,
            gap: s.pose.gap + dc,
            turn: end.pose.turn + i * 0.01,
          });
          const d = z
            .slice(0, 3)
            .map((x, k) => x + (s.pose.tail! + dl) * z[k + 3] - b.goal[k]);
          expect(Math.hypot(...d)).toBeLessThanOrEqual(q.tolerance + 1e-9);
        }
  }
});
it("separates unreachable stock and axis, incompatible error balls, and unsupported width", () => {
  const shift = [10, 1, 0];
  expect(nearestHeld(s, { ...q, minCut: 6 }, shift).status).toBe("blocked");
  expect(nearestHeld(s, { ...q, degrees: 0.0001 }, shift).status).toBe(
    "blocked",
  );
  expect(nearestHeld(s, { ...q, tolerance: 0.003 }, shift).status).toBe(
    "empty",
  );
  expect(nearestHeld(s, { ...q, tolerance: 3 }, shift).status).toBe(
    "unsupported",
  );
});
