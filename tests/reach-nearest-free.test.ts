import { expect, it } from "vitest";
import { Vector3 as V } from "three";
import { floorPoint, support } from "../src/reach/cut-support";
import { nearestFree } from "../src/reach/nearest-free";
import { nearestMark } from "../src/reach/nearest-mark";
import { labPair } from "../src/reach/lab-pair";
import { placeOutlet } from "../src/reach/outlet-proposal";
import sample from "../examples/lab-pair.json";
import { replay } from "./reach/reference";
const q = sample.commands[0],
  s = labPair(JSON.stringify(sample.start), q, 1).accepted;
const miss = [0.25, 0, 0];
it("bounds the minimum of supporting lines at a crossing and stock edge", () => {
  const lines = [
    { offset: 4, slope: -1 },
    { offset: -2, slope: 2 },
  ];
  expect(floorPoint(lines, 0, 8).lower).toBeCloseTo(2, 8);
  expect(floorPoint(lines, 3, 8).lower).toBeCloseTo(4, 8);
  expect(floorPoint(lines, 0, 1).lower).toBeCloseTo(3, 8);
});
it("combines three contact normals and stays below every translated witness", () => {
  const axis = new V(0, 0, 1);
  const balls = [0, 1, 2].map((i) => ({
    axis,
    point: new V(
      3 * Math.cos((i * 2 * Math.PI) / 3),
      3 * Math.sin((i * 2 * Math.PI) / 3),
      0,
    ),
  }));
  const t = support(new V(0, 0, 8), new V(0, 0, 4), balls, 0, 5);
  expect(t.offset).toBeCloseTo(4, 8);
  for (let i = -100; i <= 100; i++) {
    const cut = i / 20;
    expect(t.offset + t.slope * cut).toBeLessThanOrEqual(Math.abs(4 - cut));
  }
});
it.each([22.5, 45] as const)(
  "brackets both a stock edge and an off-grid foot at %s",
  (angle) => {
    const pose = { ...s.pose, angle };
    const tip = replay({ ...pose, turn: 57 });
    const point = tip.slice(0, 3).map((x, i) => x + 5.12345 * tip[i + 3]);
    const job = { ...s, pose, outlet: [...point, ...tip.slice(3)] };
    const axis = new V(...tip.slice(3));
    const delta = axis
      .clone()
      .cross(new V(0, 0, 1))
      .setLength(0.2);
    const limits = {
      ...q,
      minimumFall: undefined,
      degrees: 0,
      tolerance: 0.035,
      errors: { turn: 0, connector: 0, outlet: 0 },
    };
    for (const maxCut of [5.5, 7]) {
      const ans = nearestFree(job, { ...limits, maxCut }, delta.toArray());
      const expected = Math.hypot(0.2, Math.max(0, 5.87345 - maxCut)) - 0.035;
      expect(ans.status).toBe("bounded");
      expect(ans.best!.plan.outlet).toBeCloseTo(Math.min(5.87345, maxCut), 8);
      expect(ans.lower).toBeLessThanOrEqual(expected + 1e-10);
      expect(ans.best!.distance).toBeCloseTo(expected, 9);
      // At a fixed axis, the target region for each cut is a single ball.
      for (let i = 0; i <= 400; i++) {
        const cut = limits.minCut + (i * (maxCut - limits.minCut)) / 400;
        expect(ans.lower).toBeLessThanOrEqual(
          Math.hypot(0.2, 5.87345 - cut) - 0.035 + 1e-10,
        );
      }
    }
  },
);
it("beats the best tape choice, brackets every denser stop and replays", () => {
  const r = nearestFree(s, q, miss);
  expect(r.status).toBe("bounded");
  expect(r.uncertainty!).toBeLessThanOrEqual(1e-6);
  const b = r.best!;
  expect(b.distance).toBeLessThan(0.012651);
  expect(r.lower).toBeGreaterThan(0.012649);
  for (const d of [16, 32, 64, 128])
    expect(b.distance).toBeLessThan(nearestMark(s, q, miss, d).best!.distance);
  const end = b.plan.replay.commands.reduce(placeOutlet, s);
  expect(end).toEqual(b.plan.state);
  expect(end.pose.gap).toBe(s.pose.gap);
  for (const dc of [-0.01, 0.01])
    for (const dl of [-0.01, 0.01])
      for (let i = -50; i <= 50; i++) {
        const v = replay({
          ...end.pose,
          gap: end.pose.gap + dc,
          turn: end.pose.turn + i * 0.005,
        });
        expect(
          Math.hypot(
            ...v
              .slice(0, 3)
              .map((x, j) => x + (end.pose.tail! + dl) * v[j + 3] - b.goal[j]),
          ),
        ).toBeLessThanOrEqual(q.tolerance + 1e-9);
      }
});
it("retains an upper bound at cutoff, distinguishes existing, empty and blocked", () => {
  const t = nearestFree(s, q, miss, 1e-6, 1);
  expect(t.status).toBe("budget exhausted");
  expect(t.best!.distance).toBeGreaterThanOrEqual(0.01265);
  expect(t.lower).toBeLessThanOrEqual(0.012651);
  expect(nearestFree(s, q, [0, 0, 0])).toMatchObject({
    trials: 0,
    best: { distance: 0 },
  });
  expect(nearestFree(s, { ...q, tolerance: 0.002 }, miss).status).toBe("empty");
  expect(nearestFree(s, { ...q, degrees: 0.001 }, miss).status).toBe("blocked");
  expect(() => nearestFree(s, q, miss, 0, 12)).toThrow();
});
