import { it, expect } from "vitest";
import { fitEnds } from "../src/reach/ends";
import { apply, fresh, read } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { replay } from "./reach/reference";
import example from "../examples/rolled.json";
import type { Pose } from "../src/reach/model";

function walk(p: Pose) {
  const end = replay(p);
  return end.map((x, j) =>
    j < 3 ? x + end[j + 3] * p.tail! - (j === 2 ? p.lead! : 0) : x,
  );
}
const base = {
  angle: 45,
  trap: null,
  lead: 6,
  tail: 5,
  roll: 30,
  turn: 45,
  gap: 0.75,
} as const;
const t = targetFrom(example.commands[0].target);
for (const angle of [45, 22.5] as const) {
  for (const turn of [-113, -45, 45, 113]) {
    it("recovers an independent " + angle + "° pair at turn " + turn, () => {
      const p = { ...base, angle, turn };
      const xs = walk(p);
      const fit = fitEnds(fresh(), targetFrom(xs), angle);
      if ("reason" in fit) throw Error(fit.reason);
      for (const key of ["roll", "turn", "gap", "lead", "tail"] as const)
        expect(fit.pose[key]).toBeCloseTo(p[key], 7);
      walk(fit.pose).forEach((x, i) => expect(x).toBeCloseTo(xs[i], 8));
    });
  }
  it(
    "independently validates both cuts and rolls of the " +
      angle +
      "° alternative",
    () => {
      const fit = fitEnds(fresh(), t, angle);
      if ("reason" in fit) throw Error(fit.reason);
      const pose = {
        ...fit.pose,
        lead: fit.leadCut! - 0.75,
        tail: fit.tailCut - 0.75,
        gap: fit.connectorCut - 1.5,
      };
      walk(pose).forEach((x, i) => expect(x).toBeCloseTo(walk(base)[i], 8));
    },
  );
}
it("keeps a pinned elbow stationary and rejects an incompatible station or roll", () => {
  const placed = apply(fresh(), { type: "place", change: base });
  const pin = read(
    JSON.stringify(
      apply(placed, { type: "lock", part: "first", state: "pin" }),
    ),
  );
  expect(fitEnds(pin, t, 22.5)).toHaveProperty("reason");
  expect(fitEnds(pin, t, 45, 5)).toHaveProperty("reason");
  expect(
    fitEnds(pin, targetFrom(walk({ ...base, roll: -30 })), 45),
  ).toHaveProperty("reason");
  const extended = targetFrom(walk({ ...base, tail: 6 }));
  expect(fitEnds(pin, extended, 45)).toMatchObject({
    pose: { lead: 6, roll: 30, tail: expect.closeTo(6, 7) },
  });
  const fixed = apply(pin, { type: "lock", part: "tail", state: "installed" });
  expect(fitEnds(fixed, extended, 45)).toHaveProperty("reason");
});
it("distinguishes limits, wrong lengths, unresolved directions and parallel travel", () => {
  expect(fitEnds(fresh(), targetFrom([4, 0, -14, 0, 0, -1]), 45)).toMatchObject(
    { interval: [0.25, expect.closeTo(5.25, 8)] },
  );
  expect(
    fitEnds(fresh(), targetFrom([4, 0, -14, 1e-8, 0, -1]), 45),
  ).toMatchObject({ reason: expect.stringContaining("unresolved") });
  expect(fitEnds(fresh(), targetFrom([4, 0, -14, 1, 0, 0]), 45)).toMatchObject({
    reason: expect.stringContaining("unresolved"),
  });
  expect(
    fitEnds(fresh(), targetFrom([4, 0, -14, 1, 0, 0]), 22.5),
  ).toMatchObject({ reason: expect.stringContaining("limit") });
  expect(fitEnds(fresh(), targetFrom([4, 0, -14, 1, 0, -2]), 45)).toMatchObject(
    { reason: expect.stringContaining("gap") },
  );
  expect(
    fitEnds(fresh(), targetFrom(walk({ ...base, lead: 0.21 })), 45),
  ).toHaveProperty("reason");
});
