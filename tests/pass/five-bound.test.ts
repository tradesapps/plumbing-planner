import { expect, it } from "vitest";
import { throughFive } from "../../src/pass/five-bound";
import { nearFive } from "../../src/pass/four-b";
import { dropB, wallPacket } from "../../src/pass/drop-b";
import { tandem, port } from "../../src/pass/tandem";

const depth = 0.75 - port.y;
it("checks all 45 continuations and both reflections", () => {
  const r = throughFive(depth, 0.375)!;
  expect(r.excluded).toBe(true);
  expect(r.orders).toBe(45);
  expect(r.cells).toBeGreaterThan(r.orders);
  expect(r.pending).toEqual([]);
  expect(throughFive(depth, -0.375)).toEqual(r);
  expect(throughFive(depth, 0.375, 1)!.excluded).toBe(false);
  expect(throughFive(depth + 0.04, 0.375)).toBeNull();
  expect(throughFive(depth, 0.8)).toBeNull();
});
it("does not turn an unresolved case into either a witness or a rejection", () => {
  expect(throughFive(depth + 0.00008, 0.375)!.excluded).toBe(true);
  expect(throughFive(depth + 0.00011, 0.375)!.pending).toContain("321/326R");
  const q = nearFive(depth + 0.00011, {
    left: 29.125,
    right: 43.625,
    bottom: -10,
    z: 46.25,
  });
  expect(q.check.screened).toBe(true);
  expect(q.check.deckGap).toBeCloseTo(0.000001977101, 10);
});
it("distinguishes sub-thousandth deck conflict from shell clearance", () => {
  const site = tandem({ a: 128, b: 100 });
  for (const hold of [true, false]) {
    const d = dropB(site, undefined, hold, "table", "five");
    expect(d.parts).toEqual([319, 326, 326, 321, 326]);
    expect(d.check.deckGap).toBeCloseTo(-0.000108022899, 10);
    expect(d.pass).toBe(false);
    expect(d.check.closes).toBe(true);
    expect(d.check.pairs.margin).toBeCloseTo(0.0549211412, 8);
    expect(() => wallPacket(site, undefined, hold, "table", "five")).toThrow();
    expect(dropB(site, undefined, hold, "table", -2).pass).toBe(true);
  }
});
