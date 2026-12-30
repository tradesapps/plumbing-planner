import { expect, it } from "vitest";
import { demo } from "../../src/pass/receiver";
import { initial } from "../../src/pass/plumb";
import { exampleWall } from "../../src/pass/vent";
import {
  defaultLow,
  lowReturn,
  levelReturn,
  depthTrade,
  lowPacket,
} from "../../src/pass/low";

const r = demo(),
  q = defaultLow(r, exampleWall),
  printing = { ...initial, source: "print" as const };
it("finds a narrow exception missed on a 0.01 per foot grid", () => {
  const { trial: b, window: w } = levelReturn(r, printing, q);
  expect(b.status).toBe("exception");
  expect(b.trap).toBeCloseTo(0.01223206, 7);
  expect(b.hub).toBeCloseTo(b.trap, 10);
  expect(w!.lo).toBeCloseTo(0.42474611, 7);
  expect(w!.hi).toBeCloseTo(0.42955723, 7);
  expect(levelReturn(r, printing, q, 1 / 32).window).toBeNull();
  expect(lowPacket(b).cuts[2]).toBe(1.5);
  for (const pitch of [0.42, 0.43, 0.5])
    expect(lowReturn(r, { ...printing, pitch }, q).status).not.toBe(
      "exception",
    );
  for (const pitch of [
    w!.lo - 1e-6,
    w!.lo + 1e-6,
    w!.hi - 1e-6,
    w!.hi + 1e-6,
  ]) {
    const fits = lowReturn(r, { ...printing, pitch }, q).status === "exception";
    expect(fits).toBe(pitch >= w!.lo && pitch <= w!.hi);
  }
});
it("preserves the distinction between an envelope miss and a possible molded trap", () => {
  const { trial: b, window } = levelReturn(r, initial, q);
  expect(window).toBeNull();
  expect(b.trap).toBeCloseTo(-0.05499112, 7);
  expect(depthTrade(b).favorable).toBeGreaterThan(0);
  expect(() => lowPacket(b)).toThrow();
});
it("conserves the two margins for every tap, hand, wye station and downstream roll", () => {
  for (const side of [-1, 1] as const)
    for (const source of ["print", "table"] as const)
      for (const cut of [1.5, 3, 5]) {
        const candidate = { ...initial, side, source };
        const d = depthTrade(lowReturn(r, candidate, { ...q, cut }));
        for (const pitch of [0.25, 0.378, 0.45, 0.61])
          for (const fraction of [0, 0.52, 1])
            for (const arm of [8, 23, 49]) {
              const b = lowReturn(
                r,
                { ...candidate, pitch, fraction },
                { ...q, arm, cut },
              );
              expect(b.trap * d.scale + b.hub).toBeCloseTo(d.reserve, 10);
              expect(b.a.base.body.upper * d.scale + b.hub).toBeCloseTo(
                d.favorable,
                10,
              );
              expect(b.residual).toBeLessThan(1e-8);
              expect(b.side.dot(b.back)).toBeCloseTo(Math.SQRT1_2, 12);
              expect(b.side.dot(b.up)).toBeGreaterThan(0);
            }
      }
});
it("does not export an obstructed turn or missing socket lengths", () => {
  const { trial: b } = levelReturn(r, printing, q);
  const clash = { ...q, bay: { ...q.bay, studs: [b.tip.x] } };
  for (const [v, why] of [
    [clash, "frame"],
    [{ ...q, cut: 1.1 }, "cuts"],
    [{ ...q, hole: 1.9 }, "opening"],
    [{ ...q, arm: 60 }, "arm"],
    [{ ...q, z: 0.25 }, "frame"],
  ] as const) {
    const bad = lowReturn(r, b.a.settings, v);
    expect(bad.status).toBe(why);
    expect(() => lowPacket(bad)).toThrow();
  }
  expect(lowReturn(r, b.a.settings, { ...q, hole: 2 }).status).toBe(
    "allowance",
  );
});
it("tracks the actual directional plate clearance and two square 45s", () => {
  const b = levelReturn(r, printing, q).trial;
  expect(b.bore.radialGap).toBeCloseTo(
    (2.125 - 1.9 * Math.hypot(1, 1 / 48) - 2.25 / 48) / 2,
    9,
  );
  expect(b.tip.y).toBeCloseTo(12.75, 10);
  expect(b.elbow.distanceTo(b.stop)).toBeCloseTo(1.75, 10);
  expect(b.back.dot(b.up)).toBeCloseTo(0, 10);
});
