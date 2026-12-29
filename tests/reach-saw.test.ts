import { it, expect } from "vitest";
import { fresh } from "../src/reach/session";
import { saw } from "../src/reach/saw";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
import type { Pose } from "../src/reach/model";
function setup() {
  const s = fresh();
  s.pose = {
    angle: 45,
    trap: 65,
    lead: 1,
    gap: 3.5,
    tail: 3.9375,
    roll: -20,
    turn: 31,
  };
  s.locks.trap = "pin";
  const t = targetAt({
    ...s.pose,
    roll: -19.49,
    turn: 30.51,
    tail: 3.923924923367718,
  });
  function miss(p: Pose) {
    const e = replay(p);
    return Math.hypot(
      ...[0, 1, 2].map(
        (j) =>
          e[j] +
          (p.lead! - 1) *
            [Math.cos((65 * Math.PI) / 180), Math.sin((65 * Math.PI) / 180), 0][
              j
            ] +
          e[j + 3] * p.tail! -
          t.point.getComponent(j),
      ),
    );
  }
  return { s, t, miss };
}
it("covers independent length and angle samples including interiors", () => {
  const { s, t, miss } = setup(),
    err = 1 / 128;
  const r = saw(s, t, err, false, 0.1, 1);
  expect(r.vertices).toBe(8);
  expect(r.status).toBe("covered");
  if (r.status !== "covered") throw Error(r.status);
  const sides = [-1, -0.27, 0, 1];
  for (const l of sides)
    for (const g of sides)
      for (const h of sides)
        for (const a of sides)
          for (const b of sides) {
            const d = miss({
              ...s.pose,
              lead: 1 + l * err,
              gap: 3.5 + g * err,
              tail: 3.9375 + h * err,
              roll: -20 + a * 0.1,
              turn: 31 + b * 0.1,
            });
            expect(d).toBeLessThanOrEqual(r.upper!.distance);
          }
  expect(s).toEqual(setup().s);
});
it("finds a combined miss when separate checks pass", () => {
  const { s, t, miss } = setup();
  const err = 0.012;
  expect(saw(s, t, 0).status).toBe("covered");
  expect(saw(s, t, err, false, 1 / 16, 1, 0, 0).status).toBe("covered");
  const r = saw(s, t, err);
  expect(r.status).toBe("miss");
  if (r.status !== "miss") throw Error(r.status);
  expect(miss(r.failure!.pose)).toBeGreaterThan(1 / 16);
  expect(miss(r.failure!.pose)).toBeCloseTo(r.failure!.distance, 8);
});
it("excludes held cuts and distinguishes contact from a short connector", () => {
  const s = fresh();
  s.pose.gap = 0;
  const t = targetAt(s.pose);
  expect(saw(s, t, 0.01)).toMatchObject({ boundary: { exposed: -0.01 } });
  expect(saw(s, t, 0.01, true).pieces).toEqual([]);
  expect(saw(s, t, 0).vertices).toBe(1);
  const e = setup();
  e.s.locks.pipe = "installed";
  expect(saw(e.s, e.t, 0.01).pieces).toEqual(["Outlet pipe"]);
  expect(saw(e.s, e.t, 0.01, false, 1, 1, 0.1, 0.1, 0)).toMatchObject({
    pending: 2,
  });
  e.s.pose.tail = 0.01;
  expect(saw(e.s, e.t, 0.01).status).toBe("length");
  expect(() => saw(s, t, -1)).toThrow();
});
