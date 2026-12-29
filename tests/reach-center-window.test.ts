import { expect, it } from "vitest";
import { Vector3 as V } from "three";
import { centerWindow, recoverCenter } from "../src/reach/center-window";
import { fresh, remember } from "../src/reach/session";
import { replay } from "./reach/reference";
import { targetAt } from "../src/reach/solve";
import type { Pose } from "../src/reach/model";
const exact = { position: 0, direction: 0 };
function independent(p: Pose) {
  const data = replay(p);
  const axis = new V(...data.slice(3));
  return {
    point: new V(...data.slice(0, 3)).addScaledVector(axis, p.tail ?? 0),
    axis,
  };
}
for (const trap of [null, 65])
  for (const angle of [22.5, 45] as const)
    for (const tail of [null, 4.125])
      it(
        "recovers the unknown first roll " + [trap, angle, tail].join(" / "),
        () => {
          const initial = fresh();
          initial.pose = {
            ...initial.pose,
            trap,
            lead: trap === null ? null : 1,
            tail,
            angle,
            roll: 10.15,
          };
          const planted = { ...initial.pose, roll: 23.456, turn: -115.5 };
          const s = remember(initial, independent(planted));
          const r = recoverCenter(s, 0.25, exact);
          expect(r.best!.pose.roll).toBeCloseTo(23.456, 8);
          expect(r.best!.pose.turn).toBeCloseTo(-115.5, 8);
          expect(r.best!.distance).toBeLessThan(1e-9);
          expect(r.best!.degrees).toBeLessThan(1e-8);
          expect(s.pose.roll).toBe(10.15);
          expect(s.locks.first).toBe("free");
        },
      );
it("keeps known tilted and shifted matches inside the padded arcs", () => {
  let checked = 0;
  for (const trap of [null, 35])
    for (const angle of [45, 22.5] as const)
      for (const tail of [null, 2, 36]) {
        for (let roll = -180; roll <= 180; roll += 3) {
          const s = fresh();
          s.pose = {
            ...s.pose,
            angle,
            tail,
            trap,
            lead: trap === null ? null : 1,
            roll,
            turn: -100,
          };
          const t = independent(s.pose);
          const other = independent({ ...s.pose, turn: 80 });
          if (t.axis.z > -0.03 || t.axis.z + other.axis.z > -0.06) continue;
          t.point.x += 0.125;
          t.axis.applyAxisAngle(new V(0, 1, 0), 0.05);
          const r = centerWindow(remember(s, t), 0.25, {
            position: 0.125,
            direction: (0.05 * 180) / Math.PI,
          });
          expect(r.spans.some(([a, b]) => a <= roll && roll <= b)).toBe(true);
          checked++;
        }
      }
  expect(checked).toBeGreaterThan(500);
});
it("handles a seam, a held pair, and an axial target without inventing a fit", () => {
  const s = fresh();
  s.pose.roll = 180;
  s.pose.turn = -48;
  const t = targetAt(s.pose);
  const saved = remember(s, t);
  expect(centerWindow(saved, 0.25, exact).spans).toHaveLength(2);
  saved.locks.last = "installed";
  expect(recoverCenter(saved, 0.25, exact).best!.pose).toEqual(saved.pose);
  const axis = new V(0, 0, -1);
  const other = remember(fresh(), { point: new V(0, 0, -10), axis });
  expect(recoverCenter(other, 0.25, exact).best).toBeUndefined();
  expect(
    centerWindow(other, 0.25, { position: 20, direction: 180 }).spans,
  ).toEqual([[-180, 180]]);
});
it("does not turn an outer position bound into a fit", () => {
  const s = fresh();
  s.pose.trap = 0;
  s.pose.roll = 0;
  const r = recoverCenter(remember(s, targetAt(s.pose)), 0.25, {
    position: 0.4,
    direction: 13,
  });
  expect(r.spans.length).toBeGreaterThan(0);
  expect(r.best).toBeUndefined();
});
