import { expect, it } from "vitest";
import { demo } from "../../src/pass/receiver";
import { initial, plumb } from "../../src/pass/plumb";
import {
  localVent,
  exampleWall,
  wallBound,
  holdVent,
  recoverVent,
} from "../../src/pass/vent";
import { inspectBore } from "../../src/shower/opening";
const trial = plumb(demo(), initial);
const wall = exampleWall;
const tap = { wall, arm: 24, hole: 2.125 };
it("bounds every takeoff on the straight parallel feed before the turn", () => {
  for (const side of [1, -1] as const)
    for (const source of ["print", "table"] as const) {
      const a = plumb(demo(), { ...initial, source, side });
      const b = wallBound(a, wall);
      expect(b.floor).toBeGreaterThan(29);
      expect(b.rim).toBeGreaterThan(17);
      expect(b.hubShort).toBeGreaterThan(0.65);
      const { shoulder, q, deck } = a.base.trial;
      for (let i = 0; i <= 200; i++) {
        const p = shoulder.clone().lerp(q.pipes.feed.b, i / 200);
        const rise = deck - p.y;
        expect(p.z - wall.face - rise).toBeGreaterThanOrEqual(b.floor - 1e-10);
        expect(
          Math.hypot(p.x - wall.stackX, p.z - wall.stackZ) - rise,
        ).toBeGreaterThanOrEqual(b.stack - 1e-10);
        expect(-p.y - (p.z - wall.face) / 48).toBeCloseTo(b.returnDepth, 9);
      }
    }
});
it("changes the conclusion for a wall adjacent to the shower", () => {
  const b = wallBound(trial, { ...wall, face: 36 });
  expect(b.floor).toBeLessThan(0);
  expect(b.stack).toBeGreaterThan(50);
  const reversed = demo();
  reversed.main.sign = -1;
  reversed.fixtureZ = 114;
  expect(() => wallBound(plumb(reversed, initial), wall)).toThrow();
});
it("cuts the arm at the tee, checks the lip and reaches above the rim", () => {
  const a = plumb(demo(), { ...initial, side: -1 });
  const v = localVent(a, tap),
    u = a.base.trial.q.u;
  expect(v.result).toBe("local");
  expect(v.up.dot(u)).toBeCloseTo(0, 12);
  expect(v.first).toBeCloseTo(4.365836, 5);
  expect(v.last).toBeCloseTo(53.19, 9);
  expect(v.end.y).toBeCloseTo(12.75, 9);
  expect(v.before.distanceTo(v.after)).toBeCloseTo(3, 9);
  expect(v.cuts[0] + 3 + v.cuts[1]).toBeCloseTo(a.base.trial.feed, 9);
  expect(v.root.distanceTo(v.end)).toBeCloseTo(v.cuts[2], 10);
  expect(localVent(a, { ...tap, arm: v.first - 0.001 }).result).toBe("deck");
  expect(localVent(a, { ...tap, arm: v.last + 0.001 }).result).toBe("arm");
  expect(localVent(a, { ...tap, hole: 2 }).result).toBe("allowance");
  expect(localVent(a, { ...tap, hole: 1.9 }).result).toBe("opening");
});
it("holds a vent bore separately from holding both installed pipe ends", () => {
  const v = localVent(trial, tap);
  const hole = holdVent(v),
    pin = holdVent(v, true);
  const q = recoverVent(trial, wall, pin);
  expect(q.err).toBeLessThan(1e-9);
  expect(q.trial.result).toBe("local");
  expect(q.physical!.lo).toBeLessThan(q.allowance!.lo);
  expect(q.physical!.hi).toBeGreaterThan(q.allowance!.hi);
  const mirror = plumb(demo(), { ...initial, side: -1 });
  expect(recoverVent(mirror, wall, hole).trial.result).toBe("opening");
  const change = plumb(demo(), { ...initial, pitch: 0.51 });
  expect(recoverVent(change, wall, hole).trial.result).toBe("local");
  const clash = recoverVent(change, wall, pin);
  expect(clash.err).toBeGreaterThan(0.04);
  expect(clash.trial.result).toBe("pin");
  expect(
    recoverVent(plumb(demo(), { ...initial, fraction: 1 }), wall, pin).trial
      .result,
  ).toBe("local");
});
it("matches independent compliance readings to both sides of a held hole", () => {
  const v = localVent(trial, tap);
  for (const dx of [0, 0.01, 0.04, 0.07, 0.125]) {
    const held = holdVent(v);
    held.hole.x += dx;
    held.hole.z += 0.25;
    const q = recoverVent(trial, wall, held);
    for (let i = -35; i <= 35; i++) {
      const arm = q.nominal + i * 0.005;
      const tip = localVent(trial, { ...tap, arm });
      const read = inspectBore(
        { id: "held", center: held.hole, diameterIn: tap.hole },
        0.75,
        tip.end,
        tip.up,
        1.9,
        0.125,
      );
      for (const [span, score] of [
        [q.physical, read.radialGap],
        [q.allowance, read.diameterMargin],
      ] as const)
        expect(!!span && arm >= span.lo && arm <= span.hi).toBe(score >= 0);
    }
  }
});
