import { it, expect } from "vitest";
import { seatB, stagePose } from "../../src/pass/seat-b";
import { bridge, bridgePacket, lowerStop } from "../../src/pass/cross-b";
import { dropB } from "../../src/pass/drop-b";
import { tandem } from "../../src/pass/tandem";
const q = tandem({ a: 128, b: 100 }),
  d = dropB(q, undefined, true, "print", lowerStop),
  x = bridge(q, d, "seat");
it("distinguishes the last stroke from the final geometry", () => {
  expect(x.pass).toBe(true);
  const a = seatB(x, 13 / 16, "whole"),
    b = seatB(x, 13 / 16, "staged");
  expect(a.margin).toBe(-1 / 32);
  expect(b.margin).toBe(1 / 16);
  expect(a.pass).toBe(false);
  expect(b.pass).toBe(true);
  expect(seatB(x, 0.75, "staged").pass).toBe(true);
  expect(seatB(x, 0.74, "staged").pass).toBe(false);
  expect(seatB(x, 27 / 32, "whole").pass).toBe(true);
  expect(() =>
    bridgePacket(q, undefined, true, "seat", undefined, {
      plan: "whole",
      headroom: 13 / 16,
    }),
  ).toThrow();
});
it("checks group translations and leaves the connector and vent unchanged", () => {
  for (const plan of ["whole", "staged"] as const) {
    const s = seatB(x, 1, plan);
    expect(s.ventBound).toBeGreaterThan(0.14);
    for (let i = 0; i <= 100; i++) {
      const p = stagePose(s, i / 100);
      expect(p.group + s.firstTop).toBeLessThanOrEqual(s.maxHeight);
      if (p.top !== null)
        expect(x.end.y + p.top).toBeLessThanOrEqual(s.maxHeight);
      expect(x.pipes[2].a.y + p.group).toBeLessThan(x.ventPoint.y - 3);
      expect(x.pipes[2].b.y + p.group).toBeGreaterThan(x.ventPoint.y + 3);
    }
    expect(stagePose(s, 0).group).toBe(27 / 32);
    expect(stagePose(s, 1).top).toBe(0);
    expect(stagePose(s, 1).group).toBe(0);
  }
});
it("does not give a staged result for a conflicted assembly", () => {
  expect(() => seatB(bridge(q, d, "inside"), 1, "whole")).toThrow();
  expect(() => seatB(x, NaN, "whole")).toThrow();
  expect(() => stagePose(seatB(x, 1, "whole"), 1.5)).toThrow();
});
