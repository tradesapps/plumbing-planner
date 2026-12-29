import { it, expect } from "vitest";
import {
  connectorBlock,
  planConnector,
  keepConnector,
  previewConnector,
} from "../src/reach/lab-connector";
import {
  gridExample,
  exampleLimits,
  measuredFirst,
} from "../src/reach/grid-example";
import { fresh, apply, read, remember, forget } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
const r = {
  limits: exampleLimits.limits,
  error: 0.5,
  minimum: 0.25,
  saw: 1 / 32,
  maxCut: 4.5,
};
it("preserves 18° installed while recovering the outlet on a different cut", () => {
  const s = measuredFirst(gridExample(), 18),
    plan = planConnector(s, r);
  expect(plan.reuse).toBeUndefined();
  expect(plan.resize?.turn).toBeCloseTo(-39.6445967, 5);
  const trial = previewConnector(s, plan, "new", -39);
  expect(trial.checks).toHaveLength(2);
  expect(trial.range?.ticks).toEqual([4.1875, 4.25]);
  const next = read(JSON.stringify(keepConnector(s, plan, "new", -39, true)));
  expect(next.locks).toEqual({ ...s.locks, pipe: "pin" });
  expect(next.pose).toEqual({ ...s.pose, gap: trial.pose.gap, turn: -39 });
  expect(next.outlet).toEqual(s.outlet);
  expect(() => keepConnector(next, plan, "new", -39)).toThrow();
  expect(() => keepConnector(forget(s), plan, "new", -39)).toThrow();
  expect(() => keepConnector(s, plan, "existing", -39)).toThrow();
  expect(() => keepConnector(s, plan, "new", -46)).toThrow();
  expect(s.pose.gap).toBe(3);
});
for (const angle of [22.5, 45] as const)
  it(
    "keeps the measured cut and outlet pipe with a held connector " + angle,
    () => {
      const x = fresh();
      x.pose = {
        ...x.pose,
        angle,
        trap: 62,
        lead: 1,
        roll: 10,
        tail: 4,
        gap: 4.25,
        turn: -75,
      };
      x.locks.pipe = "installed";
      const t = replay(x.pose);
      const s = apply(remember(x, targetAt(x.pose)), {
        type: "place",
        change: { turn: -30 },
      });
      const plan = planConnector(s, r);
      expect(plan.held).toBe(true);
      expect(plan.replacement).toBeUndefined();
      expect(plan.reuse).toBeDefined();
      const next = keepConnector(s, plan, "existing", -75);
      expect(next.pose).toEqual(x.pose);
      expect(next.locks.pipe).toBe("installed");
      expect(() => keepConnector(s, plan, "existing", -75, true)).toThrow();
      expect(() => keepConnector(s, plan, "new", -75)).toThrow();
      for (const d of [-0.5, 0, 0.5]) {
        const a = replay({ ...next.pose, turn: next.pose.turn + d });
        const miss = Math.hypot(
          ...[0, 1, 2].map((i) => a[i] - t[i] + 4 * (a[i + 3] - t[i + 3])),
        );
        expect(miss).toBeLessThan(1.2);
        expect((-12 * a[5]) / Math.hypot(a[3], a[4])).toBeGreaterThan(0.25);
      }
    },
  );
it("gates missing end and locks and reports grade, stock and error failures", () => {
  expect(connectorBlock(fresh())).toContain("Remember");
  expect(connectorBlock(gridExample())).toContain("Pin");
  const s = measuredFirst(gridExample(), 100);
  expect(planConnector(s, r).replacement?.status).toBe("grade");
  expect(planConnector(s, { ...r, maxCut: 1.51 }).replacement?.status).toBe(
    "stock",
  );
  expect(() =>
    planConnector(apply(s, { type: "lock", part: "tail", state: "pin" }), r),
  ).toThrow();
  expect(() =>
    planConnector(
      apply(s, { type: "lock", part: "last", state: "installed" }),
      r,
    ),
  ).toThrow();
  expect(() => planConnector(s, { ...r, error: -1 })).toThrow();
});
