import { it, expect } from "vitest";
import {
  applyConnectorPick,
  connectorBounds,
  searchConnector,
} from "../src/reach/connector-search";
import { apply, fresh, read, remember } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
import { gridExample, measuredFirst } from "../src/reach/grid-example";
import { build } from "../src/reach/model";
const r = {
  minimum: 0.25,
  limits: { position: 1 / 16, direction: 1 },
  saw: 1 / 32,
  error: 0.5,
  maxCut: 4.5,
};
function plant(
  angle: 22.5 | 45,
  trap: number | null,
  roll = 23.456,
  turn = -75,
) {
  const s = fresh();
  s.pose = {
    angle,
    trap,
    roll,
    turn,
    lead: trap === null ? null : 1,
    gap: 2.75,
    tail: null,
  };
  return remember(s, targetAt(s.pose));
}
for (const angle of [22.5, 45] as const)
  for (const trap of [null, 37]) {
    it(
      "recovers a new cut with one probe and independently walks both saw extremes " +
        angle +
        " " +
        trap,
      () => {
        const planted = plant(angle, trap),
          goal = replay(planted.pose);
        const x = apply(planted, {
          type: "place",
          change: { gap: 3.25, turn: 0, roll: -28 },
        });
        const report = searchConnector(x, r, 1);
        expect(report.bounds.measured).toEqual([]);
        expect(report.incomplete).toBe(true);
        expect(report.tested).toBe(1);
        const best = report.best!;
        expect(best.mode).toBe("new");
        expect(best.roll).toBeCloseTo(23.456, 9);
        expect(best.cut).toBeCloseTo(4.25, 9);
        const result = applyConnectorPick(x, r, best);
        expect(result.locks).toEqual(x.locks);
        const pinned = read(
          JSON.stringify(applyConnectorPick(x, r, best, "first")),
        );
        expect(pinned.locks.first).toBe("pin");
        expect(pinned.locks.pipe).toBe("free");
        expect(pinned.outlet).toEqual(x.outlet);
        for (const delta of [-r.saw, r.saw])
          for (let k = -5; k <= 5; k++) {
            const out = replay({
              ...result.pose,
              turn: result.pose.turn + k / 10,
              gap: result.pose.gap + delta,
            });
            const distance = (j: number) =>
              Math.hypot(...[j, j + 1, j + 2].map((i) => out[i] - goal[i]));
            expect(distance(0)).toBeLessThan(r.limits.position);
            expect((360 * Math.asin(distance(3) / 2)) / Math.PI).toBeLessThan(
              r.limits.direction,
            );
            expect(-12 * out[5]).toBeGreaterThan(
              r.minimum * Math.hypot(out[3], out[4]),
            );
          }
        expect(() => applyConnectorPick(x, r, { ...best, cut: 4.6 })).toThrow();
        expect(() => applyConnectorPick(x, r, { ...best, turn: 20 })).toThrow();
        expect(x.pose.roll).toBe(-28);
      },
    );
  }
it("keeps planted rolls in the center and axis bounds including the seam and long tails", () => {
  let count = 0;
  for (const angle of [22.5, 45] as const)
    for (const trap of [null, -44])
      for (const roll of [-180, -179.997, -71, 0, 34.566, 179.999, 180])
        for (const turn of [-103, 65, 154]) {
          const s = plant(angle, trap, roll, turn);
          s.pose.tail = 5.75;
          const goal = targetAt(s.pose);
          if (build(s.pose).v.z > 0 || goal.axis.z > 0) continue;
          const bounds = connectorBounds(remember(s, goal), {
            ...r,
            minimum: 0,
            limits: { position: 0, direction: 0 },
            error: 0,
            saw: 0,
          });
          for (const spans of [bounds.measured, bounds.replacement])
            expect(spans.some(([a, b]) => a <= roll && roll <= b)).toBe(true);
          count++;
        }
  expect(count).toBeGreaterThan(40);
});
it("prioritizes existing pipe, retains an installed prefix and checks cut and roll again", () => {
  const s = plant(45, 22);
  s.locks.lead = "installed";
  const a = searchConnector(s, r, 13);
  expect(a.rows.some((row) => row.choices.some((c) => c.mode === "new"))).toBe(
    true,
  );
  expect(a.best?.mode).toBe("existing");
  const accepted = applyConnectorPick(s, r, a.best!, "pipe");
  expect(accepted.locks.lead).toBe("installed");
  expect(accepted.locks.first).toBe("free");
  expect(() => applyConnectorPick(s, r, { ...a.best!, cut: 4.5 })).toThrow();
  const b = searchConnector(accepted, r);
  expect(b.rows).toHaveLength(1);
  expect(b.bounds.replacement).toEqual([]);
  expect(b.best?.mode).toBe("existing");
  expect(() =>
    applyConnectorPick(accepted, r, { ...b.best!, roll: -22 }),
  ).toThrow();
});
it("never infers infeasibility from a budget, stock or a missing fit", () => {
  const x = gridExample();
  const zero = searchConnector(x, r, 0);
  expect(zero.status).toBe("budget_exhausted");
  expect(zero.best).toBeUndefined();
  expect(
    searchConnector(plant(45, 0), { ...r, maxCut: 1.51 }, 5).best?.mode,
  ).toBe("existing");
  expect(() => searchConnector(x, r, -1)).toThrow();
  expect(() => searchConnector(x, { ...r, error: NaN }, 0)).toThrow();
  expect(() => searchConnector(fresh(), r)).toThrow();
  const s = measuredFirst(x, 18);
  const a = searchConnector(s, {
    ...r,
    limits: { position: 1.2, direction: 20 },
  });
  expect(a.best?.mode).toBe("new");
  expect(a.rows.map((q) => q.roll)).toEqual([18]);
  expect(a.incomplete).toBe(false);
  s.locks.last = "installed";
  expect(() => searchConnector(s, r)).toThrow();
});
