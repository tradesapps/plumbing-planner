import { expect, it } from "vitest";
import { connectorTurn, tryConnectorTurn } from "../src/reach/connector-turn";
import {
  gridExample,
  measuredFirst,
  exampleLimits,
} from "../src/reach/grid-example";
import { adopt, apply, fresh, remember } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import type { Pose } from "../src/reach/model";
import { replay } from "./reach/reference";
const opts = {
  limits: exampleLimits.limits,
  saw: 1 / 32,
  error: 0.5,
  maxCut: 4.5,
};
function direct(p: Pose) {
  const [x, y, z, u, v, w] = replay(p),
    d = p.tail ?? 0;
  return [x + d * u, y + d * v, z + d * w, u, v, w];
}
function distance(a: number[], b: number[]) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
it("rescues the empty 18 degree case and checks all error combinations on a fine sample", () => {
  const s = measuredFirst(gridExample(), 18);
  const r = connectorTurn(s, opts);
  if (r.status !== "verified") throw Error(r.status);
  expect(r.currentIntervals).toHaveLength(0);
  expect(r.cut).toBeCloseTo(4.225158363077188, 10);
  expect(r.gap).toBeCloseTo(r.cut - 1.5, 10);
  const choice = r.choices[0];
  expect(choice.checks.map((c) => c.status)).toEqual(["covered", "covered"]);
  const t = direct(gridExample().pose);
  for (let i = -10; i <= 10; i++)
    for (let k = -50; k <= 50; k++) {
      const [x, y, z, u, v, w] = direct({
        ...choice.pose,
        gap: r.gap + i / 320,
        turn: choice.turn + k / 100,
      });
      expect(distance([x, y, z], t)).toBeLessThanOrEqual(1.2);
      expect(u * t[3] + v * t[4] + w * t[5]).toBeGreaterThanOrEqual(
        Math.cos(Math.PI / 9),
      );
      expect((-12 * w) / Math.hypot(u, v)).toBeGreaterThanOrEqual(0.25);
    }
  const next = adopt(s, tryConnectorTurn(s, opts, choice.turn));
  expect(next.locks.first).toBe("installed");
  expect(next.pose.roll).toBe(18);
  expect(next.outlet).toEqual(s.outlet);
  expect(() => tryConnectorTurn(s, opts, -36)).toThrow();
  expect(tryConnectorTurn(s, { ...opts, cut: 4.25 }, -39).gap).toBe(2.75);
});
for (const angle of [22.5, 45] as const)
  for (const bounded of [true, false])
    it(
      "one axial optimum dominates sampled lengths at every turn " +
        [angle, bounded],
      () => {
        const a = fresh();
        a.pose = {
          ...a.pose,
          angle,
          trap: 37,
          lead: 1,
          turn: -64,
          gap: 4.125,
          tail: 3.5,
          roll: 10,
        };
        const target = direct(a.pose);
        const s = measuredFirst(
          remember({ ...a, pose: { ...a.pose, gap: 2 } }, targetAt(a.pose)),
          10,
        );
        const o = { ...opts, maxCut: bounded ? 5.25 : 10 };
        const r = connectorTurn(s, o);
        if (r.status !== "verified") throw Error(r.status);
        expect(r.cut).toBeCloseTo(bounded ? 5.25 - 1 / 32 : 5.625, 10);
        const miss = (gap: number, turn: number) =>
          Math.max(
            ...[-1, 1].map((sign) =>
              distance(
                target,
                direct({ ...s.pose, gap: gap + sign / 32, turn }),
              ),
            ),
          );
        let worst = 0;
        for (let t = -180; t < 180; t += 3) {
          const best = miss(r.gap, t);
          for (let g = 1 / 32; g <= o.maxCut - 1.5 - 1 / 32; g += 1 / 32)
            worst = Math.max(worst, best - miss(g, t));
        }
        expect(worst).toBeLessThan(1e-10);
      },
    );
it("distinguishes stock, grade and empty arc and blocks stale locks", () => {
  const s = measuredFirst(gridExample(), 18);
  expect(connectorTurn(s, { ...opts, minCut: 4.48 }).status).toBe("stock");
  expect(connectorTurn(measuredFirst(gridExample(), 100), opts).status).toBe(
    "grade",
  );
  expect(connectorTurn(s, { ...opts, maxCut: 2 }).status).toBe("no arc");
  expect(
    connectorTurn(s, { ...opts, saw: 0, error: 0 }).choices[0]?.checks,
  ).toHaveLength(1);
  for (const part of ["pipe", "last"] as const) {
    const held = apply(s, { type: "lock", part, state: "pin" });
    expect(() => tryConnectorTurn(held, opts, -39)).toThrow();
  }
  for (const cut of [NaN, 1, 4.5])
    expect(() => connectorTurn(s, { ...opts, cut })).toThrow();
});
