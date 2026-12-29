import { expect, it } from "vitest";
import { Vector3 } from "three";
import { fresh, remember } from "../src/reach/session";
import { fallBand } from "../src/reach/fall-band";
import { matchedPair } from "../src/reach/fall-scan";
import type { Pose } from "../src/reach/model";
import { replay } from "./reach/reference";

function witness(p: Pose) {
  const v = replay(p);
  const axis = new Vector3(...v.slice(3));
  return {
    point: new Vector3(...v.slice(0, 3)).addScaledVector(axis, p.tail ?? 0),
    axis,
  };
}
const limits = { position: 0.4, direction: 5 };
const exact = { position: 0, direction: 0 };
for (const trap of [null, 65])
  for (const angle of [22.5, 45] as const)
    for (const tail of [null, 2.5]) {
      it(
        "intersects the four constraints independently " + [trap, angle, tail],
        () => {
          const base = fresh();
          base.pose = {
            ...base.pose,
            trap,
            angle,
            tail,
            lead: trap === null ? null : 1,
          };
          const planted = { ...base.pose, roll: 23.456, turn: -115.5 };
          const target = witness(planted);
          const s = remember(base, target);
          const r = fallBand(s, 0.25, exact, planted.turn);
          expect(r.intervals).toHaveLength(1);
          expect(r.intervals[0][0]).toBeCloseTo(planted.roll, 8);
          expect(r.totalDegrees).toBeCloseTo(0, 8);
          for (const [minimum, position, direction, turn] of [
            [0.25, 0.4, 5, -115.5],
            [1, 3, 3, -116],
            [4, 100, 180, 119],
            [0, 100, 180, 0],
          ]) {
            const { intervals } = fallBand(
              s,
              minimum,
              { position, direction },
              turn,
            );
            const errors = [];
            for (let i = -720; i <= 720; i++) {
              const roll = i / 4;
              const p = { ...base.pose, roll, turn };
              const { point, axis } = witness(p);
              // A half turn places the exit on the opposite side of the connector.
              const z =
                (axis.z + witness({ ...p, turn: turn + 180 }).axis.z) /
                (2 * Math.cos((angle * Math.PI) / 180));
              const ok =
                Math.max(z, axis.z) <=
                  -minimum / Math.hypot(12, minimum) + 1e-12 &&
                point.distanceTo(target.point) <= position + 1e-9 &&
                (axis.angleTo(target.axis) * 180) / Math.PI <= direction + 1e-8;
              if (
                ok !==
                intervals.some(([a, b]) => a - 1e-9 <= roll && roll <= b + 1e-9)
              )
                errors.push(roll);
            }
            expect(errors).toEqual([]);
            for (const [a, b] of intervals)
              for (const roll of [a, (a + b) / 2, b]) {
                expect(
                  matchedPair(s, minimum, { position, direction }, roll, turn)
                    .pose.turn,
                ).toBe(turn);
              }
          }
        },
      );
    }
it("preserves both seam values and the actual installed value", () => {
  const b = fresh();
  b.pose.roll = 180;
  b.pose.turn = -75;
  const s = remember(b, witness(b.pose));
  expect(fallBand(s, 0.25, exact, -75).intervals).toEqual([
    [-180, -180],
    [180, 180],
  ]);
  s.locks.first = "pin";
  expect(fallBand(s, 0.25, exact, -75).intervals).toEqual([[180, 180]]);
  expect(fallBand(s, 0.25, exact, 30).intervals).toEqual([]);
  s.locks.last = "installed";
  expect(() => fallBand(s, 0.25, limits, 20)).toThrow(/held/);
  expect(fallBand(s, 0.25, limits, -75).intervals).toEqual([[180, 180]]);
});
it("rejects invalid settings", () => {
  const b = fresh();
  const s = remember(b, witness(b.pose));
  expect(() => fallBand(s, 0.25, limits, NaN)).toThrow();
  expect(() => fallBand(s, 0.25, { ...limits, position: -1 }, 0)).toThrow();
  expect(() => fallBand(s, -1, limits, 0)).toThrow();
});
