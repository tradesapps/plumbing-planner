import { it, expect } from "vitest";
import { keepDiameter } from "../../src/pass/extra-diameter";
import { locked, lockedPacket } from "../../src/pass/locked";
it("can keep most of the requested diameter at a smaller depth with the exact lower pipe held", () => {
  const base = locked({ depth: 1.625, between: true, locks: {} }).original!;
  const request = {
    depth: 1.57,
    between: true,
    locks: { drop: base.pins.drop },
  };
  const m = locked(request, true);
  expect(m.allowance!.low).toBeGreaterThan(0.097885);
  expect(m.allowance!.high).toBeLessThan(0.097893);
  expect(m.allowance!.state).toBe("bounded");
  expect(m.pick.status).toBe("allowance");
  expect(m.pick.cut).toBe(m.allowance!.cut);
  expect(m.pick.reserve).toBeGreaterThan(locked(request).pick.reserve);
  expect(m.pick.pins.drop).toEqual(base.pins.drop);
  expect(() => lockedPacket(request, m.pick.id)).toThrow();
}, 15000);
it("keeps unsupported, full, budget and physical exclusions separate", () => {
  expect(keepDiameter(1.571).state).toBe("full");
  expect(keepDiameter(1.567).state).toBe("excluded");
  expect(keepDiameter(1.57, 1).state).toBe("unfinished");
  expect(keepDiameter(1.57, 2048, 0)).toMatchObject({
    low: 0,
    high: 0.125,
    state: "unfinished",
  });
  expect(() => keepDiameter(1.1)).toThrow();
});
