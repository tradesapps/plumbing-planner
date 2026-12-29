import { expect, it } from "vitest";
import { outletShortfall } from "../src/reach/outlet-shortfall";
import { replay } from "./reach/reference";
import { read } from "../src/reach/session";
import doc from "../examples/outlet-shortfall.json";
const s = read(JSON.stringify(doc.start));
const q = doc.commands[0];
const dir = (turn: number) => replay({ ...s.pose, turn }).slice(3);
const norm = (p: number[]) => Math.hypot(...p);
const dot = (a: number[], b: number[]) =>
  a.reduce((v, x, i) => v + x * b[i], 0);
function end(p: Parameters<typeof replay>[0], tail: number) {
  const x = replay(p);
  return x.slice(0, 3).map((v, i) => v + tail * x[i + 3]);
}
it("keeps the original job intact and reports both concessions in their own units", () => {
  const before = structuredClone(s);
  const x = outletShortfall(s, q.point, q);
  expect(x.compatible).toBe(false);
  expect(x.keepAxis!.extraDistance).toBeCloseTo(2.132583038, 8);
  expect(x.keepAxis!.degrees).toBeCloseTo(1, 9);
  expect(x.keepPoint!.miss).toBeCloseTo(0.125, 9);
  expect(x.keepPoint!.extraDegrees).toBeCloseTo(20.04430634, 7);
  expect(s).toEqual(before);
});
it("matches an independent dense scan with an independently projected cut", () => {
  for (const angle of [22.5, 45] as const) {
    const state = { ...s, pose: { ...s.pose, angle } };
    const point = end({ ...state.pose, turn: 60 }, 5);
    const result = outletShortfall(state, point, q);
    let minDist = Infinity,
      minAngle = Infinity;
    for (let j = -18000; j <= 18000; j++) {
      const x = replay({ ...state.pose, turn: j / 100 });
      const axis = x.slice(3);
      const degrees = (Math.acos(Math.min(1, axis[0])) * 180) / Math.PI;
      const goal = point.map((v, i) => v - x[i]);
      const length = Math.max(
        q.minCut - 0.75,
        Math.min(q.maxCut - 0.75, dot(axis, goal)),
      );
      const miss = norm(goal.map((v, i) => v - length * axis[i]));
      if (degrees <= q.degrees) minDist = Math.min(minDist, miss);
      if (miss <= q.tolerance) minAngle = Math.min(minAngle, degrees);
    }
    expect(result.keepAxis!.miss).toBeLessThanOrEqual(minDist + 1e-9);
    expect(result.keepAxis!.miss).toBeGreaterThan(minDist - 0.002);
    expect(result.keepPoint!.degrees).toBeLessThanOrEqual(minAngle + 1e-9);
    expect(result.keepPoint!.degrees).toBeGreaterThan(minAngle - 0.01);
    for (const x of [result.keepPoint!, result.keepAxis!]) {
      const tip = end(x.pose, x.cut - 0.75);
      expect(norm(tip.map((v, i) => v - point[i]))).toBeCloseTo(x.miss, 9);
    }
  }
});
it("retains isolated solutions and finds the least angle in a tie", () => {
  const a = outletShortfall(s, q.point, { ...q, tolerance: 0, degrees: 0 });
  expect(a.keepPoint!.pose.turn).toBeCloseTo(60, 9);
  expect(a.keepAxis!.pose.turn).toBeCloseTo(0, 9);
  const b = outletShortfall(s, q.point, {
    ...q,
    axis: dir(60),
    degrees: 0,
    tolerance: 0,
  });
  expect(b.compatible).toBe(true);
  const c = outletShortfall(s, q.point, {
    ...q,
    axis: [Math.cos(Math.PI / 8), 0, -Math.sin(Math.PI / 8)],
  });
  expect(c.keepPoint!.degrees).toBeCloseTo(22.5, 9);
  expect(c.keepPoint!.miss).toBeLessThan(1e-9);
  expect(c.keepAxis).toBeNull();
});
it("keeps holds, grade and stock even when the alternatives disappear", () => {
  const x = outletShortfall(s, [100, 0, 0], q);
  expect(x.pointBlock).toBe("position");
  expect(x.keepPoint).toBeNull();
  const fixed = structuredClone(s);
  fixed.locks.last = "installed";
  const a = outletShortfall(fixed, q.point, q);
  expect(a.keepPoint).toBeNull();
  expect(a.keepAxis!.pose.turn).toBe(0);
  const b = outletShortfall(fixed, q.point, { ...q, minimumFall: 0.25 });
  expect(b.keepAxis).toBeNull();
  expect(b.keepPoint).toBeNull();
  fixed.locks.tail = "installed";
  expect(
    outletShortfall(fixed, q.point, { ...q, minCut: 4 }).axisBlock,
  ).toMatch(/held cut/);
});
