import { it, expect } from "vitest";
import { Vector3 as V } from "three";
import { fresh, remember, recall } from "../src/reach/session";
import { fallCoverage, coveredPair } from "../src/reach/fall-coverage";
import { replay } from "./reach/reference";
import type { Pose } from "../src/reach/model";

function independent(p: Pose) {
  const ref = replay(p);
  const axis = new V(...ref.slice(3));
  const point = new V(...ref.slice(0, 3)).addScaledVector(axis, p.tail ?? 0);
  const z =
    (axis.z + replay({ ...p, turn: p.turn + 180 })[5]) /
    (2 * Math.cos((p.angle * Math.PI) / 180));
  return { axis, point, z };
}
const exact = { position: 0, direction: 0 },
  limits = { position: 0.4, direction: 5 };
function planted(
  trap: number | null = 65,
  angle: Pose["angle"] = 45,
  tail: number | null = null,
  roll = 23.456,
  turn = -115.5,
) {
  const b = fresh();
  b.pose = {
    ...b.pose,
    trap,
    lead: trap === null ? null : 1,
    angle,
    tail,
    roll: 10.15,
    turn: 0,
  };
  return remember(b, independent({ ...b.pose, roll, turn }));
}
for (const angle of [22.5, 45] as const)
  for (const trap of [null, 65])
    for (const tail of [null, 3.25])
      it(
        "preserves known solutions and replays covered spans " +
          [angle, trap, tail],
        () => {
          const s = planted(trap, angle, tail);
          const goal = recall(s);
          for (const [minimum, position, direction] of [
            [0.25, 0.4, 5],
            [3, 2, 24],
            [4, 100, 180],
          ]) {
            const r = fallCoverage(s, minimum, { position, direction });
            const { cells, widths } = r;
            expect(
              widths.covered + widths.excluded + widths.unresolved,
            ).toBeCloseTo(r.range![1] - r.range![0], 8);
            let edge = r.range![0];
            const ok = (roll: number, turn: number) => {
              const { axis, point, z } = independent({ ...s.pose, roll, turn });
              return (
                Math.max(z, axis.z) <=
                  -minimum / Math.hypot(12, minimum) + 1e-10 &&
                point.distanceTo(goal.point) <= position + 1e-9 &&
                (axis.angleTo(goal.axis) * 180) / Math.PI <= direction + 1e-8
              );
            };
            for (const c of cells) {
              const [a, b] = c.span;
              expect(a).toBe(edge);
              expect(b).toBeGreaterThanOrEqual(a);
              edge = b;
              if (c.state !== "covered") continue;
              for (const x of [a, (a + b) / 2, b]) {
                expect(ok(x, c.turn)).toBe(true);
                expect(coveredPair(s, r, x).pose.roll).toBe(x);
              }
            }
            expect(edge).toBe(r.range![1]);
            const errors = [];
            for (let i = -90; i <= 90; i++)
              for (let j = -30; j <= 30; j++) {
                const roll = i * 2,
                  turn = j * 6;
                if (
                  ok(roll, turn) &&
                  !cells.some(
                    (c) =>
                      c.state !== "excluded" &&
                      c.span[0] - 1e-8 <= roll &&
                      roll <= c.span[1] + 1e-8,
                  )
                )
                  errors.push({ roll, turn });
              }
            expect(errors).toEqual([]);
          }
        },
      );
it("retains an exact witness separately from widths including budget stops", () => {
  const s = planted();
  for (const budget of [0, 1, 512]) {
    const r = fallCoverage(s, 0.25, exact, budget);
    expect(r.example!.pose.roll).toBeCloseTo(23.456, 8);
    expect(r.widths.covered).toBe(0);
    expect(r.widths.unresolved).toBeGreaterThan(0);
    expect(r.tested).toBeLessThanOrEqual(budget);
    expect(() => coveredPair(s, r, 23.456)).toThrow();
  }
  const r = fallCoverage(s, 0.25, limits);
  expect(r.widths.covered).toBeGreaterThan(7.85);
  expect(r.widths.unresolved).toBeLessThan(0.002);
  expect(coveredPair(s, r, 19.5).pose.roll).toBe(19.5);
  expect(() => fallCoverage(s, 0.25, limits, -1)).toThrow();
  expect(() => fallCoverage(s, 0.25, limits, 1, 0)).toThrow();
});
it("respects both seam readings, pins and degenerate connector limits", () => {
  const s = planted(null, 45, null, 180, -75);
  const r = fallCoverage(s, 0.25, limits);
  for (const x of [-180, 180]) expect(coveredPair(s, r, x).pose.roll).toBe(x);
  s.pose.roll = 180;
  s.pose.turn = -75;
  s.locks.last = "installed";
  const held = fallCoverage(s, 0.25, exact, 0);
  expect(held.single).toBe(true);
  expect(coveredPair(s, held, 180).pose).toEqual(s.pose);
  expect(fallCoverage(s, 13, limits).range).toBeNull();
  const trap = planted(65, 45, null, 0, 180);
  expect(fallCoverage(trap, 12, limits).single).toBe(true);
  expect(fallCoverage(trap, 13, limits).cells).toEqual([]);
});
