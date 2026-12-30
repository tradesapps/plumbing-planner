import { it, expect } from "vitest";
import { dropB, wallPacket, dropWall } from "../../src/pass/drop-b";
import { port, tandem } from "../../src/pass/tandem";
import { shiftWindow } from "../../src/pass/shift-b";
import { throughFive } from "../../src/pass/five-bound";
import { throughThree } from "../../src/pass/three-bound";
const d = 0.75 - port.y,
  q = tandem({ a: 128, b: 100 });
it("never moves the hole, axis direction or either feed endpoint", () => {
  const pinned = q.B.pipes.feed;
  const before = JSON.stringify(pinned);
  for (const shift of [-0.057993, -3 / 64, -1 / 32, -0.028387]) {
    const v = { shift, bends: 3 as const };
    const x = dropB(q, undefined, true, "print", v);
    expect(x.pass).toBe(true);
    expect(x.feedCut).toBe(pinned);
    expect(x.plan.cuts.slice(1, 3)).toEqual([null, null]);
    expect(x.centers[1].x).toBeLessThan(x.starts[0].x);
    expect(x.starts[0].x).toBeCloseTo(23.625 + shift, 11);
    expect(x.starts[0].z).toBe(1.75);
    expect(x.check.grade).toBe(true);
    expect(x.residual).toBeLessThan(1e-10);
    const p = wallPacket(q, undefined, true, "print", v);
    expect(p.wallB.holeAxis).toEqual(dropWall);
    expect(p.wallB.wall.distanceTo(dropWall)).toBeCloseTo(-shift, 11);
    expect(p.wallB.allowanceGap).toBeCloseTo(0.0625 + shift, 12);
  }
  expect(JSON.stringify(pinned)).toBe(before);
  expect(dropWall.x).toBe(23.625);
});
it("independently brackets the range, never exports a miss", () => {
  const w = shiftWindow(d);
  expect(w.min).toBeCloseTo(-0.05799330472, 10);
  expect(w.max).toBeCloseTo(-0.02838627818, 10);
  for (const shift of [0, -0.028386, -1 / 64]) {
    const v = { shift, bends: 3 as const };
    const x = dropB(q, undefined, true, "print", v);
    expect(x.check.deckGap).toBeLessThan(0);
    expect(x.pass).toBe(false);
    expect(() => wallPacket(q, undefined, true, "print", v)).toThrow();
  }
  expect(throughThree(d, 0.375, 8192, true, 0.125).open).toEqual([
    "319/323R/326R",
  ]);
  expect(throughThree(d, 0.375, 8192, true, 0.028386).excluded).toBe(true);
  expect(throughThree(d, 0.466497, 8192, true, 0.033503).excluded).toBe(true);
  expect(() =>
    dropB(q, undefined, true, "print", { bends: 3, shift: -0.125 }),
  ).toThrow();
  expect(() =>
    dropB(q, undefined, true, "print", { bends: 3, shift: NaN }),
  ).toThrow();
  expect(() =>
    dropB(q, undefined, true, "table", { bends: 3, shift: 0 }),
  ).toThrow();
});
it("separates socket closure from the full corner envelope over all lateral travel", () => {
  const x = dropB(q, undefined, true, "table", { shift: 1 / 32, bends: 5 });
  expect(x.check.deckGap).toBeCloseTo(0.00002150896, 10);
  expect(x.check.cutMargin).toBeGreaterThan(0.03);
  expect(x.check.pairs.separate).toBe(false);
  expect(x.pass).toBe(false);
  expect(x.check.pairs.pair).toEqual(["Bend 3", "Bend 4"]);
  expect(throughFive(d, 0.375, 6000, true, 0.125)?.pending).toEqual([
    "321/326R",
  ]);
  expect(throughFive(d, 0.375, 6000, true, 0.125, true)?.excluded).toBe(true);
  expect(throughFive(d, 0.375, 1, true, 0.125, true)?.excluded).toBe(false);
  expect(() => throughFive(d, 0.375, 1, true, -1)).toThrow();
});
