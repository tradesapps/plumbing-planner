import { expect, it } from "vitest";
import { benchChange, changeSchema } from "../src/reach/bench-change";
import { compareBench } from "../src/reach/bench";
import sample from "../examples/bench.json";
import { replay } from "./reach/reference";
function pair(first: unknown, second: unknown) {
  return benchChange({ schema: changeSchema, first, second });
}
function reading(angle: number, gap: number, shift = 0) {
  const [x, , z] = replay({ angle, roll: 0, turn: 0, trap: null, gap });
  return {
    ...sample,
    model: angle === 45 ? "321" : "324",
    gap,
    cut: gap + 0.875,
    offset: x + shift,
    advance: -z + shift,
    error: 0,
  };
}
it.each([22.5, 45])(
  "cancels a fixed bias at %s° and preserves sign",
  (angle) => {
    const a = reading(angle, 1, 0.25),
      b = reading(angle, 5, 0.25);
    expect(compareBench(a).outcome).toBe("geometry-mismatch");
    expect(compareBench(b).outcome).toBe("geometry-mismatch");
    for (const [first, second] of [
      [a, b],
      [b, a],
    ]) {
      const r = pair(first, second);
      expect(r.outcome).toBe("compatible");
      expect(r.observed.gap).toBe(second.gap - first.gap);
      expect(r.residual.advance).toBeCloseTo(0, 10);
      expect(r.residual.offset).toBeCloseTo(0, 10);
      expect(r.intervals.common?.[0]).toBeCloseTo(r.observed.gap, 10);
    }
  },
);
it("does not use cut or insertion as a substitute for measured movement", () => {
  const a = reading(45, 2),
    b = reading(45, 3);
  const r = pair(a, { ...b, seatA: 0.1, cut: 4 });
  expect(r.intervals).toEqual(pair(a, b).intervals);
  expect(r.predicted.offset).toBeCloseTo(Math.SQRT1_2, 13);
});
it("combines different reading bounds and calls out an indistinct baseline", () => {
  const a = { ...reading(45, 2), error: 0.025 },
    b = { ...reading(45, 2.125), error: 0.1 };
  expect(pair(a, b).outcome).toBe("indistinct");
  expect(pair(b, a).outcome).toBe("indistinct");
  expect(pair(a, { ...b, error: 0.099 }).outcome).toBe("compatible");
  expect(pair(a, { ...b, offset: b.offset + 1 }).outcome).toBe("inconsistent");
});
it("requires one gap change for both projections", () => {
  const a = reading(45, 2),
    b = reading(45, 5);
  const r = pair(a, {
    ...b,
    error: 0.1,
    advance: b.advance - 0.15,
    offset: b.offset + 0.15,
  });
  expect(r.intervals.fromOffset[0]).toBeLessThan(r.intervals.gap[1]);
  expect(r.intervals.fromAdvance[1]).toBeGreaterThan(r.intervals.gap[0]);
  expect(r.intervals.common).toBeNull();
  expect(r.outcome).toBe("inconsistent");
});
it("rejects mixed sources and families", () => {
  expect(() => pair(sample, { ...sample, model: "324" })).toThrow(/same elbow/);
  expect(() => pair(sample, { ...sample, source: "observation" })).toThrow(
    /simulated/,
  );
  expect(() => pair(sample, null)).toThrow();
});
