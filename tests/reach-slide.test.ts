import { it, expect } from "vitest";
import { slide } from "../src/reach/compare";
import { apply, fresh, read } from "../src/reach/session";
import { targetFrom } from "../src/reach/solve";
import { replay } from "./reach/reference";
const goal = targetFrom([4, 0, -14, 0, 0, -1]);
for (const angle of [45, 22.5] as const)
  it("walks the entire interval for " + angle, () => {
    const a = slide(fresh(), goal, angle);
    if ("reason" in a) throw Error(a.reason);
    const [min, max] = a.interval!;
    expect(min).toBe(0.25);
    expect(max).toBeCloseTo(angle === 45 ? 5.25 : 1.59314575, 7);
    expect(a.pose.lead).toBeCloseTo(a.pose.tail!, 8);
    for (const x of [min, 0.740021, max]) {
      const t = slide(fresh(), goal, angle, x);
      if ("reason" in t) throw Error(t.reason);
      expect(t.connectorCut).toBeCloseTo(a.connectorCut, 8);
      const end = replay(t.pose);
      const walked = end.map((n, i) =>
        i < 3
          ? n +
            (t.tailCut - 0.75) * end[i + 3] -
            (i === 2 ? t.leadCut! - 0.75 : 0)
          : n,
      );
      walked.forEach((n, i) =>
        expect(n).toBeCloseTo([4, 0, -14, 0, 0, -1][i], 8),
      );
    }
    expect(slide(fresh(), goal, angle, max + 0.01)).toHaveProperty("reason");
  });
it("retains tiny and single-point intervals and reports unsupported inputs", () => {
  const find = (z: number) =>
    slide(fresh(), targetFrom([4, 0, -z, 0, 0, -1]), 45);
  expect(find(9.0001)).toMatchObject({
    interval: [0.25, expect.closeTo(0.2501, 7)],
  });
  expect(find(9)).toMatchObject({ interval: [0.25, expect.closeTo(0.25, 7)] });
  expect(find(8.999)).toHaveProperty("reason");
  expect(find(80.5)).toMatchObject({ interval: [36, 36] });
  expect(slide(fresh(), targetFrom([4, 0, -14, 1, 0, -1]), 45)).toHaveProperty(
    "reason",
  );
});
it("locks the first station across reload and solves the outlet", () => {
  const a = slide(fresh(), goal, 45, 0.71875);
  if ("reason" in a) throw Error(a.reason);
  const saved = read(
    JSON.stringify(
      apply(apply(fresh(), { type: "place", change: a.pose }), {
        type: "lock",
        part: "first",
        state: "installed",
      }),
    ),
  );
  expect(slide(saved, goal, 45, 1)).toHaveProperty("reason");
  expect(slide(saved, targetFrom([4, 0, -15, 0, 0, -1]), 45)).toMatchObject({
    interval: [0.71875, 0.71875],
    pose: { lead: 0.71875, tail: expect.closeTo(5.78125, 7) },
  });
  expect(() => apply(saved, { type: "place", change: { lead: 1 } })).toThrow(
    /fixed/,
  );
});
it("preserves a version 2 pinned inlet face without introducing an inlet cut", () => {
  const s = read(
    JSON.stringify({
      version: 2,
      pose: { trap: null, angle: 45, roll: 0, turn: 0, gap: 3, tail: 4 },
      locks: {
        first: "pin",
        last: "free",
        trap: "free",
        tail: "free",
        pipe: "free",
      },
    }),
  );
  expect(s.pose.lead).toBeNull();
  expect(slide(s, goal, 45)).toHaveProperty("reason");
  expect(s.pose.tail).toBe(4);
});
