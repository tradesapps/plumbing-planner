import { it, expect } from "vitest";
import {
  planConnector,
  keepConnector,
  previewConnector,
} from "../src/reach/lab-connector";
import { cutMap } from "../src/reach/cut-map";
import {
  gridExample,
  exampleLimits,
  measuredFirst,
} from "../src/reach/grid-example";
import { read, remember, fresh } from "../src/reach/session";
import { targetAt } from "../src/reach/solve";
import { replay } from "./reach/reference";
const r = {
  limits: exampleLimits.limits,
  error: 0.5,
  saw: 1 / 32,
  minimum: 0.25,
  maxCut: 4.5,
};
for (const first of [18, 18.25])
  it("rechecks exact points independently of the plot at " + first, () => {
    const s = measuredFirst(gridExample(), first),
      plan = planConnector(s, r);
    const m = cutMap(plan, plan.replacement!.intervals[0]);
    expect(m.rows.length).toBe(81);
    const { turn } = m.sample(0.517, 0.5);
    expect(m.rows.some((row) => row.turn === turn)).toBe(false);
    const [lo, hi] = m.evaluate(turn).interval!;
    const length = lo + (hi - lo) * 0.561;
    const t = m.ratios(turn, length);
    const cmd = m.sample(t.x, t.y);
    expect(cmd.turn).toBeCloseTo(turn, 11);
    expect(cmd.cut).toBeCloseTo(length, 11);
    const preview = previewConnector(s, plan, "new", cmd.turn, cmd.cut);
    const saved = read(
      JSON.stringify(keepConnector(s, plan, "new", turn, true, length)),
    );
    expect(saved.locks.first).toBe("installed");
    expect(saved.locks.pipe).toBe("pin");
    expect(saved.pose.gap).toBeCloseTo(length - 1.5, 11);
    expect(saved.pose.turn).toBeCloseTo(turn, 11);
    expect(() => previewConnector(s, plan, "new", turn, lo - 0.0001)).toThrow();
    expect(() => previewConnector(s, plan, "new", turn, hi + 0.0001)).toThrow();
    const target = replay(gridExample().pose);
    for (const d of [-1, 0, 1])
      for (let j = -50; j <= 50; j++) {
        const p = replay({
          ...preview.pose,
          gap: preview.pose.gap + d / 32,
          turn: turn + j / 100,
        });
        expect(
          Math.hypot(p[0] - target[0], p[1] - target[1], p[2] - target[2]),
        ).toBeLessThanOrEqual(1.2);
        expect(
          p[3] * target[3] + p[4] * target[4] + p[5] * target[5],
        ).toBeGreaterThanOrEqual(Math.cos(Math.PI / 9));
      }
  });
it("offers both exact ticks and never changes the measured piece by typing a length", () => {
  const s = measuredFirst(gridExample(), 18),
    plan = planConnector(s, r);
  const map = cutMap(plan, plan.replacement!.intervals[0]);
  expect(map.evaluate(-39).ticks).toEqual([4.1875, 4.25]);
  expect(keepConnector(s, plan, "new", -39, false, 4.25).pose.gap).toBe(2.75);
  expect(() => previewConnector(s, plan, "existing", -39, 4.25)).toThrow();
  expect(() => previewConnector(s, plan, "new", -39, NaN)).toThrow();
  expect(() => map.sample(2, 0.2)).toThrow();
});
for (const angle of [22.5, 45] as const)
  it("keeps the outlet cut on the " + angle + " family", () => {
    const s = fresh();
    s.pose = { ...s.pose, angle, tail: 2, turn: -60, gap: 2 };
    s.locks.first = "pin";
    const b = remember(s, targetAt(s.pose)),
      plan = planConnector(b, r);
    const map = cutMap(plan, plan.replacement!.intervals[0]);
    const { turn, cut } = map.sample(0.347, 0.5);
    const next = keepConnector(b, plan, "new", turn, false, cut);
    expect(next.pose.tail).toBe(2);
    expect(next.outlet).toEqual(b.outlet);
  });
