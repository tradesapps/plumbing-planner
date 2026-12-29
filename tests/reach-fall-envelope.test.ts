import { expect, it } from "vitest";
import { Vector3 as V } from "three";
import { fallEnvelope } from "../src/reach/fall-envelope";
import { fresh, remember, recall } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
const limits = { position: 0.4, direction: 5 };
for (const trap of [null, 65])
  for (const angle of [22.5, 45] as const)
    for (const turn of [-115.5, 179])
      it(
        "checks both cell claims with independent rotations " +
          [trap, angle, turn],
        () => {
          const b = fresh();
          b.pose = {
            ...b.pose,
            angle,
            trap,
            turn,
            roll: 12,
            lead: trap === null ? null : 1,
            tail: 2,
          };
          const s = remember(b, targetAt(b.pose));
          const t = recall(s);
          const r = fallEnvelope(s, 0.25, 0.3, 0.5, limits);
          const ok = (roll: number, turn: number) => {
            const m = replay({ ...s.pose, roll, turn });
            const axis = new V(...m.slice(3)),
              point = new V(...m.slice(0, 3)).addScaledVector(axis, 2);
            return (
              axis.z <= -0.25 / Math.hypot(12, 0.25) + 1e-10 &&
              point.distanceTo(t.point) <= limits.position + 1e-9 &&
              (axis.angleTo(t.axis) * 180) / Math.PI <= limits.direction + 1e-8
            );
          };
          const width = r.nominal.intervals.reduce((n, [a, b]) => n + b - a, 0);
          expect(
            r.widths.covered + r.widths.excluded + r.widths.unresolved,
          ).toBeCloseTo(width, 10);
          for (const c of r.cells) {
            const [a, b] = c.span;
            for (const v of [a, (a + b) / 2, b]) {
              if (c.state === "covered") {
                for (let i = -3; i <= 3; i++)
                  for (let j = -3; j <= 3; j++)
                    expect(
                      ok(s.pose.roll + (0.3 * i) / 3, v + (0.5 * j) / 3),
                    ).toBe(true);
              } else if (c.state === "excluded") {
                const delta =
                  ((c.failure.turn - (a + b) / 2 + 540) % 360) - 180;
                expect(Math.abs(delta)).toBeLessThanOrEqual(0.5000001);
                expect(
                  Math.abs(c.failure.roll - s.pose.roll),
                ).toBeLessThanOrEqual(0.3000001);
                expect(ok(c.failure.roll, v + delta)).toBe(false);
              }
            }
          }
        },
      );
it("narrows the nominal target range and leaves unknowns on cutoff", () => {
  const b = fresh();
  b.pose = { ...b.pose, trap: 0, roll: 0, turn: -17 };
  const s = remember(b, targetAt(b.pose));
  const r = fallEnvelope(s, 0.25, 0.5, 0.5, limits);
  expect(r.widths.covered).toBeCloseTo(5.73067, 4);
  expect(r.widths.excluded).toBeGreaterThan(0.52);
  expect(r.widths.unresolved).toBeLessThan(0.002);
  const stop = fallEnvelope(s, 0.25, 0.5, 0.5, limits, 0);
  expect(stop.pending).toBe(1);
  expect(stop.widths.covered + stop.widths.excluded).toBe(0);
  expect(stop.nominal.choices[0].end).toBe("covered");
  expect(() => fallEnvelope(s, 0.25, 1, 1, limits, 3000)).toThrow();
});
it("checks a first pin, then a held pair without adding uncertainty", () => {
  const b = fresh();
  b.pose.turn = -50;
  const s = remember(b, targetAt(b.pose));
  s.locks.first = "pin";
  expect(fallEnvelope(s, 0.25, 90, 0.2, limits).nominal.first).toBe(0);
  s.locks.last = "installed";
  expect(fallEnvelope(s, 0.25, 90, 90, limits).groups).toEqual([[-50, -50]]);
});
