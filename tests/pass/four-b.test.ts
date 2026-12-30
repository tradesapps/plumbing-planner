import { it, expect } from "vitest";
import { throughFour } from "../../src/pass/four-bound";
import { dropB, dropWall, wallPacket } from "../../src/pass/drop-b";
import { tandem, port } from "../../src/pass/tandem";
const depth = 0.75 - port.y;
const site = tandem({ a: 128, b: 100 });
it("bounds every angle and cut on the one surviving table prefix", () => {
  const r = throughFour(depth, 0.375)!;
  expect(r.spare).toBeLessThan(0.0107);
  expect(r.three).toBeGreaterThan(0.5993);
  expect(r.four).toBeGreaterThan(0.6517);
  expect(r.sameSign).toBeGreaterThan(0.00422);
  expect(r.excluded).toBe(true);
  expect(throughFour(depth, -0.5)!.excluded).toBe(true);
  expect(throughFour(depth, 0.6)!.excluded).toBe(false);
  expect(throughFour(depth + 0.025, 0.375)).toBeNull();
  expect(throughFour(depth - 0.02, 0.375)).toBeNull();
});
it("seats both four-bend overshoots with the same held feed and all studs fixed", () => {
  for (const hand of ["left", "right"] as const) {
    const d = dropB(site, undefined, true, "print", hand);
    expect(d.pass).toBe(true);
    expect(d.parts).toEqual([319, 323, 324, 324]);
    expect(d.check.deckGap).toBeCloseTo(
      hand === "left" ? 0.01836445059 : 0.02147315742,
      9,
    );
    expect(d.check.pairs.margin).toBeCloseTo(0.28125, 10);
    expect(d.starts[0]).toEqual(dropWall);
    expect(d.feedCut).toBe(site.B.pipes.feed);
    expect(d.centers[1].x).toBeCloseTo(d.centers[2].x, 10);
    expect(
      hand === "left" ? d.centers[1].x < dropWall.x : d.centers[1].x > port.x,
    ).toBe(true);
    expect(d.plan.cuts[1]).toBeNull();
    expect(d.plan.cuts[2]).toBeCloseTo(2.03125, 10);
    expect(d.check.grade).toBe(true);
    expect(d.residual).toBeLessThan(1e-9);
    const table = dropB(site, undefined, true, "table", hand);
    expect(table.pass).toBe(false);
    expect(table.check.deckGap).toBeLessThan(-0.19);
    expect(() => wallPacket(site, undefined, true, "table", hand)).toThrow();
  }
});
it("extends the same stock assembly to a full pipe without a fictional splice", () => {
  for (const b of [90, 100, 115]) {
    const t = tandem({ a: 141, b });
    const p = wallPacket(t, undefined, false, "print", "left");
    if (!("shared" in p)) throw Error();
    expect(p.wallB.beforeBends).toHaveLength(4);
    expect(p.wallB.coupling).toBeNull();
    expect(p.shared.b.feed.a.z).toBeLessThan(48);
    expect(p.shared.b.feed.b).toEqual(t.B.pipes.feed.b);
  }
});

import { throughThree } from "../../src/pass/three-bound";
import { nearThree } from "../../src/pass/four-b";
it("separates a physical lip miss from a continuous exclusion of all shorter printed chains", () => {
  const d = dropB(site, undefined, true, "print", "near");
  expect(d.pass).toBe(false);
  expect(d.check.closes).toBe(true);
  expect(d.check.pairs.separate).toBe(true);
  expect(d.check.deckGap).toBeCloseTo(-0.009442655036, 10);
  const r = throughThree(depth, 0.375);
  expect(r.counts).toEqual([3, 27, 216]);
  expect(r.excluded).toBe(true);
  expect(throughThree(depth + 0.00944, -0.375).excluded).toBe(true);
  expect(throughThree(depth + 0.00945, 0.375).open).toEqual(["319/320R/324"]);
  expect(throughThree(depth, 0.375, 1).excluded).toBe(false);
  expect(() => wallPacket(site, undefined, true, "print", "near")).toThrow();
});
it("does not carry the exclusion into an independently replayable deeper section", () => {
  const q = nearThree(depth + 0.00945, {
    left: 29.125,
    right: 43.625,
    bottom: -10,
    z: 46.25,
  });
  expect(q.check.screened).toBe(true);
  expect(q.check.deckGap).toBeCloseTo(0.000007344964, 10);
  expect(q.check.error).toBeLessThan(1e-9);
});
