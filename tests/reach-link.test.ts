import { expect, it } from "vitest";
import { fitEnds } from "../src/reach/ends";
import { apply, fresh, read } from "../src/reach/session";
import { solve, targetFrom } from "../src/reach/solve";
import { replay } from "./reach/reference";
import type { Pose } from "../src/reach/model";

// The reference walk uses one inch between faces. Translate the entire
// downstream path by the difference, then advance to the outlet cut.
function walk(p: Pose) {
  const xs = replay(p);
  const theta = (p.trap! * Math.PI) / 180;
  const dir = [Math.cos(theta), Math.sin(theta), 0];
  return xs.map((n, i) =>
    i < 3 ? n + dir[i] * (p.lead! - 1) + xs[i + 3] * p.tail! : n,
  );
}
const goal = targetFrom([21.34375, 4, 1.75, 1, 0, 0]);
function trap(trap: number) {
  return apply(fresh(), { type: "place", change: { trap } });
}
it("charges two socket insertions for the trap link and keeps the original default", () => {
  const s = trap(0);
  expect(s.pose.lead).toBe(1);
  const old = read(
    JSON.stringify({ ...s, version: 3, pose: { ...s.pose, lead: null } }),
  );
  expect(old).toEqual(s);
  const fit = fitEnds(s, goal, 45);
  if ("reason" in fit) throw Error(fit.reason);
  expect(fit.leadCut).toBeCloseTo(4.25, 8);
  expect(fit.tailCut).toBeCloseTo(3.5, 8);
  expect(fit.interval).toEqual([0.25, expect.closeTo(5.25, 8)]);
  expect(fit.pose.roll).toBeCloseTo(90, 8);
});
for (const yaw of [-169, 0, 37, 90])
  for (const turn of [-75, 0, 180]) {
    it("walks a trap at " + yaw + " with turn " + turn, () => {
      const p: Pose = {
        trap: yaw,
        roll: 38,
        turn,
        gap: 1.25,
        angle: turn < 0 ? 22.5 : 45,
        lead: 3.25,
        tail: 4.625,
      };
      const xs = walk(p);
      const fixed = apply(trap(yaw), {
        type: "lock",
        part: "trap",
        state: "installed",
      });
      const fit = fitEnds(fixed, targetFrom(xs), p.angle, p.lead!);
      if ("reason" in fit) throw Error(fit.reason);
      expect(fit.pose.trap).toBe(yaw);
      expect(fit.leadCut).toBeCloseTo(4.75, 7);
      const actual = walk({
        ...fit.pose,
        lead: fit.leadCut! - 1.5,
        gap: fit.connectorCut - 1.5,
        tail: fit.tailCut - 0.75,
      });
      actual.forEach((n, i) => expect(n).toBeCloseTo(xs[i], 7));
      expect(() =>
        apply(fixed, { type: "place", change: fit.pose }),
      ).not.toThrow();
      expect(
        solve({ ...p, trap: 0 }, fresh().locks, targetFrom(xs)).status,
      ).toBe("fit");
    });
  }
it("preserves link station locks across reload", () => {
  for (const part of ["lead", "first"] as const) {
    const fit = fitEnds(trap(0), goal, 45, 1.25);
    if ("reason" in fit) throw Error(fit.reason);
    const pin = read(
      JSON.stringify(
        apply(apply(trap(0), { type: "place", change: fit.pose }), {
          type: "lock",
          part,
          state: "pin",
        }),
      ),
    );
    expect(fitEnds(pin, goal, 45, 2)).toHaveProperty("reason");
    expect(fitEnds(pin, goal, 45)).toMatchObject({ interval: [1.25, 1.25] });
    expect(() => apply(pin, { type: "place", change: { trap: 1 } })).toThrow();
  }
});
