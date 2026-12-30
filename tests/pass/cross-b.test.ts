import { it, expect } from "vitest";
import {
  bridge,
  bridgePacket,
  crossingBay,
  lowerStop,
} from "../../src/pass/cross-b";
import { dropB } from "../../src/pass/drop-b";
import { tandem } from "../../src/pass/tandem";
const q = tandem({ a: 128, b: 100 });
const d = dropB(q, undefined, true, "print", lowerStop);
it("even a path that changes bay X cannot cross in the original depth", () => {
  const b = crossingBay(q);
  expect(b.back).toBeCloseTo(1.25263142785, 10);
  expect(b.front).toBeCloseTo(1.648957660147, 10);
  for (let i = 0; i <= 64; i++) {
    const z = b.at(12 + 1.1875 + ((14.5 - 2.375) * i) / 64).z;
    expect(1.1875 - b.back + 2.1375).toBeGreaterThanOrEqual(z - 1e-12);
    expect(3.5 + b.front - 1.1875 - 2.1375).toBeLessThanOrEqual(z + 1e-12);
  }
});
it("separates a pipe conflict from a wall-envelope miss and prevents both exports", () => {
  for (const k of ["straight", "short", "inside", "thin"]) {
    const x = bridge(q, d, k);
    expect(x.pass).toBe(false);
    if (k === "straight" || k === "short") expect(x.clearance).toBeLessThan(0);
    else {
      expect(x.wall).toBeLessThan(0);
      expect(x.clearance).toBeGreaterThan(0);
    }
    expect(() => bridgePacket(q, undefined, true, k)).toThrow();
  }
});
it("compares two offsets while all prior cuts, upper stops and the vent remain pinned", () => {
  const one = bridgePacket(q, undefined, true, "tight");
  const two = bridgePacket(q, undefined, true, "chase");
  expect(one.wallB).toEqual(two.wallB);
  expect(one.crossingB.upper).toEqual(two.crossingB.upper);
  expect(one.crossingB.vent).toEqual(two.crossingB.vent);
  expect(one.crossingB.clearance).toBeCloseTo(0.023882, 6);
  expect(two.crossingB.clearance).toBeCloseTo(0.14885578, 7);
  expect(two.crossingB.wall).toBe(0.25);
  for (const key of ["tight", "chase"]) {
    const t = bridge(q, d, key);
    expect(t.pairs.separate).toBe(true);
    expect(t.otherGap).toBeGreaterThan(2);
    expect(t.start.y - d.inlet.y).toBe(0.125);
    expect(t.axes).toHaveLength(5);
    expect(t.margin).toBeGreaterThan(2);
    expect(t.start.x).toBe(t.end.x);
    expect(t.start.z).toBe(t.end.z);
  }
});
it("a small change of bearing rescues a route at fixed wall depth", () => {
  const flat = bridge(q, d, "flat"),
    rolled = bridge(q, d, "rolled");
  expect(flat.extra).toBe(rolled.extra);
  expect(flat.pass).toBe(false);
  expect(flat.limit!.minimum).toBeCloseTo(1.601113, 6);
  expect(rolled.limit!.minimum).toBeCloseTo(1.571982, 6);
  expect(rolled.pass).toBe(true);
  expect(rolled.side).toBeCloseTo(1.411103, 6);
  expect(rolled.start).toEqual(flat.start);
  expect(rolled.end).toEqual(flat.end);
  expect(rolled.wall).toBeCloseTo(0.01077236, 8);
  expect(rolled.edge).toBeCloseTo(rolled.wall, 10);
  expect(rolled.clearance).toBeCloseTo(rolled.wall, 10);
  expect(bridge(q, d, "shallow").limit!.room).toBeLessThan(-0.009);
  expect(bridge(q, d, "roomy").clearance).toBeGreaterThan(1 / 16);
  expect(() => bridgePacket(q, undefined, true, "flat")).toThrow();
});
