import { expect, it } from "vitest";
import { atHeading, improve } from "../src/reach/improve";
import { refine } from "../src/reach/refine";
import { apply, fresh } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { replay } from "./reach/reference";
import point from "../examples/improve.json";
import tight from "../examples/narrow.json";
const s = apply(fresh(), { type: "place", change: { trap: 0 } });
const xs = point.commands[1].target!;
const t = targetFrom(xs);
it("improves the best minimum while retaining every fit, bound and unresolved interval", () => {
  const r = refine(s, t, 0.25);
  const previous = r.choices.slice();
  const result = improve(s, t, r);
  const best = result.choices[0];
  expect(r.choices).toEqual(previous);
  expect(result.refinement).toEqual(r.refinement);
  expect(result.local.previous).toBeCloseTo(1.881356, 5);
  expect(result.local.evaluations).toBeLessThanOrEqual(2048);
  expect(result.choices).toEqual(expect.arrayContaining(previous));
  expect(best.margin).toBeGreaterThan(1.9127);
  const yaw = (best.pose.trap! * Math.PI) / 180;
  const end = replay({ ...best.pose, gap: best.connectorCut - 1.5 });
  const v = [Math.cos(yaw), Math.sin(yaw), 0];
  for (let j = 0; j < 6; j++) {
    const n =
      j >= 3
        ? end[j]
        : end[j] +
          v[j] * (best.leadCut! - 1.5 - 1) +
          (best.tailCut - 0.75) * end[j + 3];
    expect(n).toBeCloseTo(xs[j], 8);
  }
});
it("handles a precise manual heading and respects lock constraints", () => {
  const target = targetFrom(tight.commands[1].target!);
  const before = JSON.stringify(s);
  expect(atHeading(s, target, 45, 13.125)).toMatchObject({
    pose: { trap: 13.125 },
    margin: expect.closeTo(0.01, 7),
  });
  for (const yaw of [13, 13.25, NaN, -181])
    expect(atHeading(s, target, 45, yaw)).toHaveProperty("reason");
  expect(JSON.stringify(s)).toBe(before);
  for (const part of ["trap", "first", "tail"] as const) {
    const fit = atHeading(s, t, 45, 0);
    if ("reason" in fit) throw Error(fit.reason);
    const pin = apply(apply(s, { type: "place", change: fit.pose }), {
      type: "lock",
      part,
      state: "installed",
    });
    expect(atHeading(pin, t, 45, 1)).toHaveProperty("reason");
    expect(improve(pin, t, refine(pin, t)).local.evaluations).toBe(0);
  }
});
it("returns the budget status untouched when no range was resolved", () => {
  const r = improve(s, t, refine(s, t, 1, 0));
  expect(r.refinement.status).toBe("budget_exhausted");
  expect(r.local.evaluations).toBe(0);
  expect(r.local.previous).toBe(r.local.best);
});
