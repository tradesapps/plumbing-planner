import { it, expect } from "vitest";
import { bridge, bridgePacket, lowerStop } from "../../src/pass/cross-b";
import { dropB } from "../../src/pass/drop-b";
import { tandem } from "../../src/pass/tandem";
const q = tandem({ a: 128, b: 100 });
const d = dropB(q, undefined, true, "print", lowerStop);
it("compares the same 21 pairs of cuts under each roll policy", () => {
  const counts = [];
  for (const mark of ["middle", "halves", "degrees"] as const) {
    let count = 0;
    for (let ticks = 62; ticks <= 82; ticks++) {
      const t = bridge(q, d, "tape", { mark, ticks });
      const { open, min, max, angle } = t.tape!;
      expect(t.pipes[1].length).toBeCloseTo(ticks / 16, 10);
      expect(t.pipes[3].length).toBeCloseTo(ticks / 16, 10);
      expect(t.end.y).toBe(54.75);
      expect(t.pass).toBe(open && angle >= min && angle <= max);
      if (t.pass) count++;
    }
    counts.push(count);
  }
  expect(counts).toEqual([19, 17, 12]);
});
it("a half degree mark recovers a held pair where neither adjacent whole degree fits", () => {
  const s = { ticks: 76, mark: "degrees" as const };
  const t = bridge(q, d, "tape", s);
  expect(t.tape!.min).toBeCloseTo(33.0805, 4);
  expect(t.tape!.max).toBeCloseTo(33.92, 4);
  expect(() => bridgePacket(q, undefined, true, "tape", s)).toThrow();
  const good = bridgePacket(q, undefined, true, "tape", {
    ...s,
    mark: "halves",
  });
  expect(good.crossingB.tape!.angle).toBe(33.5);
  expect(good.crossingB.upper).toEqual(t.end);
  expect(good.wallB.wall).toEqual(d.inlet);
  expect(() => bridge(q, d, "tape", { ...s, ticks: 62.5 })).toThrow();
});
it("the two end cuts can miss every angle in the defined quadrant", () => {
  for (const ticks of [62, 82]) {
    const t = bridge(q, d, "tape", { ticks, mark: "middle" });
    expect(t.tape!.open).toBe(false);
    expect(t.pass).toBe(false);
  }
});
