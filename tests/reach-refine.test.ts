import { it, expect } from "vitest";
import { fresh, apply } from "../src/reach/session";
import { headings } from "../src/reach/headings";
import { boundHeading } from "../src/reach/heading-bounds";
import { refine } from "../src/reach/refine";
import { fitEnds } from "../src/reach/ends";
import { targetFrom } from "../src/reach/solve";
import { replay } from "./reach/reference";
import type { Pose } from "../src/reach/model";
import narrow from "../examples/narrow.json";
import rolled from "../examples/headings.json";
const s = apply(fresh(), { type: "place", change: { trap: 0 } });
const t = targetFrom(narrow.commands[1].target!);
function independent(p: Pose) {
  const yaw = (p.trap! * Math.PI) / 180;
  const dir = [Math.cos(yaw), Math.sin(yaw), 0];
  const x = replay(p);
  return x.map((n, i) =>
    i < 3 ? n + dir[i] * (p.lead! - 1) + p.tail! * x[i + 3] : n,
  );
}
it("recovers a gap between all quarter-degree samples and replays every cut", () => {
  const known = independent({
    trap: 13.125,
    angle: 45,
    lead: 0.26,
    tail: 0.26,
    roll: 10,
    turn: 45,
    gap: 0.01,
  });
  known.forEach((x, i) =>
    expect(x).toBeCloseTo(narrow.commands[1].target![i], 10),
  );
  expect(headings(s, t, 0.25).choices).toHaveLength(0);
  const r = refine(s, t, 0.25);
  expect(r.choices.length).toBeGreaterThan(0);
  expect(r.refinement.openDegrees).toBeLessThan(0.02);
  expect(
    r.refinement.bands.some(
      (b) =>
        b.angle === 45 &&
        b.lo < 13.125 &&
        b.hi > 13.125 &&
        b.state === "interior",
    ),
  ).toBe(true);
  for (const c of r.choices) {
    const p = {
      ...c.pose,
      lead: c.leadCut! - 1.5,
      gap: c.connectorCut - 1.5,
      tail: c.tailCut - 0.75,
    };
    independent(p).forEach((x, i) => expect(x).toBeCloseTo(known[i], 7));
  }
});
it("retains the unswept remainder of both families even when the budget is zero", () => {
  for (const budget of [0, 128, 8192]) {
    const r = refine(s, t, 0.25, budget).refinement;
    expect(r.examined).toBeLessThanOrEqual(budget);
    expect(r.status).toBe(budget < 8192 ? "budget_exhausted" : "unresolved");
    for (const angle of [22.5, 45]) {
      let a = -180;
      for (const b of r.bands.filter((row) => row.angle === angle)) {
        expect(b.lo).toBe(a);
        expect(b.hi).toBeGreaterThan(a);
        a = b.hi;
      }
      expect(a).toBe(180);
    }
    if (!budget) expect(r.openDegrees).toBe(720);
  }
});
it("never excludes independent witnesses over all quadrants or at the seam", () => {
  for (const angle of [45, 22.5] as const)
    for (const turn of [0, -142, 35, 180])
      for (let i = 0; i < 36; i++) {
        const trap =
          i === 0 ? -179.9999 : i === 35 ? 179.9999 : i * 10 - 180 + 0.03125;
        const p = {
          angle,
          turn,
          trap,
          lead: 1 + (i % 10),
          tail: 2 + (i % 9),
          gap: i % 12,
          roll: trap / 2,
        };
        const goal = targetFrom(independent(p));
        for (const width of [5, 0.25, 0.0003]) {
          expect(
            boundHeading(goal, {
              angle,
              lo: trap - width * 0.7,
              hi: trap + width * 0.3,
            }),
          ).not.toBe("outside");
        }
      }
});
it("checks interior ranges against dense independent spot selections and preserves locks", () => {
  const target = targetFrom(rolled.commands[1].target!);
  const r = refine(s, target);
  for (const arc of r.refinement.bands) {
    if (arc.state === "open") continue;
    for (let n = 0; n <= 20; n++) {
      const trap = arc.lo + ((arc.hi - arc.lo) * n) / 20;
      const option = fitEnds(
        { ...s, pose: { ...s.pose, trap } },
        target,
        arc.angle,
      );
      expect("pose" in option).toBe(arc.state === "interior");
      if ("pose" in option)
        independent(option.pose).forEach((x, i) =>
          expect(x).toBeCloseTo(rolled.commands[1].target![i], 7),
        );
    }
  }
  const locked = apply(s, { type: "lock", part: "trap", state: "installed" });
  const fixed = refine(locked, target);
  expect(fixed.refinement.status).toBe("locked");
  expect(fixed.choices.every((c) => c.pose.trap === 0)).toBe(true);
});
