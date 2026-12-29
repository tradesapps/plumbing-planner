import { expect, it } from "vitest";
import { nearestMark } from "../src/reach/nearest-mark";
import { nearestHeld } from "../src/reach/nearest-held";
import { placeOutlet } from "../src/reach/outlet-proposal";
import { labPair } from "../src/reach/lab-pair";
import sample from "../examples/lab-pair.json";
import { replay } from "./reach/reference";
const q = sample.commands[0],
  s = labPair(JSON.stringify(sample.start), q, 1).accepted;
const miss = [0.25, 0, 0];
it.each([22.5, 45] as const)(
  "projects to the nearest mark with a fixed axis at %s",
  (angle) => {
    const pose = { ...s.pose, angle };
    const tip = replay({ ...pose, turn: 75 });
    const point = tip.slice(0, 3).map((x, i) => x + 5.02 * tip[i + 3]);
    const job = { ...s, pose, outlet: [...point, ...tip.slice(3)] };
    const limits = {
      ...q,
      minimumFall: undefined,
      degrees: 0,
      tolerance: 0.003,
      errors: { turn: 0, connector: 0, outlet: 0 },
    };
    for (const [d, tail] of [
      [16, 5],
      [32, 5.03125],
      [64, 5.015625],
    ]) {
      const r = nearestMark(job, limits, [0, 0, 0], d);
      expect(r.status).toBe("nearest");
      expect(r.best!.plan.state.pose.tail).toBe(tail);
      expect(r.best!.distance).toBeCloseTo(Math.abs(5.02 - tail) - 0.003, 9);
    }
  },
);
it("matches every unpruned sixteenth and replays from A", () => {
  const job = { ...s, locks: { ...s.locks, pipe: "installed" as const } };
  const r = nearestMark(job, q, miss, 16);
  const distances = [];
  for (let i = 14; i <= 139; i++) {
    const test = nearestHeld(
      { ...job, pose: { ...job.pose, tail: i / 16 - 0.75 } },
      q,
      miss,
    );
    expect(test.status).toBe("nearest");
    distances.push(test.best!.distance);
  }
  expect(r.total).toBe(distances.length);
  expect(r.examined + r.skipped).toBe(r.total);
  expect(r.examined).toBeLessThan(10);
  expect(r.best!.distance).toBeCloseTo(Math.min(...distances), 10);
  expect(r.best!.plan.outlet).toBe(7.25);
  expect(r.best!.plan.keep).toBe(false);
  expect(r.same.best!.distance).toBeGreaterThan(1.51);
  const { start, commands } = r.best!.plan.replay;
  expect(start).toEqual(job);
  const end = commands.reduce(placeOutlet, start);
  expect(end).toEqual(r.best!.plan.state);
  expect(end.locks.pipe).toBe("installed");
  expect(end.pose.gap).toBe(job.pose.gap);
  expect(r.best!.plan.measurement.position!.miss).toBeLessThanOrEqual(
    q.tolerance + 1e-9,
  );
});
it("compares zero movement, cut reuse and finer grids", () => {
  const shift = [-1.25, -0.33, 0.12];
  expect(nearestMark(s, q, shift, 16).best!.plan.keep).toBe(true);
  expect(nearestMark(s, q, shift, 64).best!.distance).toBe(0);
  for (const d of [32, 64, 128]) {
    const r = nearestMark(s, q, miss, d);
    expect(r.best!.distance).toBeCloseTo(0.012712082527, 9);
    expect(r.best!.plan.outlet).toBe(7.28125);
  }
});
it("distinguishes exhausted stock, blocked, unresolved and incompatible tips", () => {
  expect(() => nearestMark(s, q, miss, 10)).toThrow();
  expect(
    nearestMark(s, { ...q, minCut: 5.75, maxCut: 5.78 }, miss, 16),
  ).toMatchObject({ status: "empty", total: 0 });
  expect(nearestMark(s, { ...q, degrees: 0.001 }, miss, 16).status).toBe(
    "blocked",
  );
  expect(
    nearestMark(
      s,
      { ...q, minCut: 5.73, maxCut: 5.78, tolerance: 3 },
      [11, 0, 0],
      16,
    ),
  ).toMatchObject({ status: "incomplete", unknown: 1, best: null });
  expect(
    nearestMark(
      s,
      { ...q, minCut: 5.73, maxCut: 5.78, tolerance: 0.002 },
      miss,
      16,
    ).status,
  ).toBe("empty");
});
