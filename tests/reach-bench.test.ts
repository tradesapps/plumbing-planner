import { expect, it } from "vitest";
import {
  compareBench,
  inches,
  pairGeometry,
  readBench,
} from "../src/reach/bench";
import { build, initial } from "../src/reach/model";
import { replay } from "./reach/reference";
import example from "../examples/bench.json";

it("distinguishes incomplete seating from a change in the elbow legs", () => {
  const r = compareBench(example);
  expect(r.outcome).toBe("seating-compatible");
  expect(r.insertionSum).toBe(0.875);
  expect(r.nominal?.offset).toBeCloseTo(7.5 / Math.SQRT2, 12);
  expect(r.nominal?.advance).toBeCloseTo(4.5 + 7.5 / Math.SQRT2, 12);
  expect(r.fromNominal?.advance).toBeCloseTo(0.4466991411, 9);
  expect(r.fromObservedGap.offset).toBeCloseTo(0.00475740286, 9);
  expect(r.intervals.seatGap![0]).toBeCloseTo(3.59375, 12);
  expect(r.intervals.seatGap![1]).toBe(3.65625);
  expect(r.record).not.toHaveProperty("seatA");
  expect(r.record).not.toHaveProperty("seatB");
});
it("checks the 324 ABS row against exact half-angle identities", () => {
  const offset = (5.5 * Math.sqrt(2 - Math.SQRT2)) / 2;
  const advance = 2.5 + (5.5 * Math.sqrt(2 + Math.SQRT2)) / 2;
  const r = compareBench({
    ...example,
    model: "324",
    gap: 3,
    offset,
    advance,
    error: 0,
  });
  expect(r.outcome).toBe("full-compatible");
  expect(r.nominal!.offset).toBeCloseTo(offset, 12);
  expect(r.nominal!.advance).toBeCloseTo(advance, 12);
});
it.each(["321", "324"] as const)(
  "matches the independent walk and production model for %s",
  (model) => {
    const { angle } = pairGeometry(model);
    for (const roll of [0, 32.75, -90, 180])
      for (const gap of [0, 0.0625, 1, 3, 6.375, 12]) {
        const p = { ...initial, roll, angle, gap };
        const m = build(p);
        const [x, y, z] = replay(p);
        const offset = Math.hypot(x, y),
          advance = -z;
        const r = compareBench({
          ...example,
          model,
          cut: m.cut,
          gap,
          offset,
          advance,
          error: 0,
        });
        expect(r.outcome).toBe("full-compatible");
        expect(r.nominal!.offset).toBeCloseTo(
          Math.hypot(m.point.x, m.point.y),
          12,
        );
        expect(r.nominal!.advance).toBeCloseTo(-m.point.z, 12);
      }
  },
);
it("rejects individually plausible outlet readings that require two different gaps", () => {
  const t = pairGeometry("321").predict(3);
  const r = compareBench({
    ...example,
    gap: 3,
    offset: t.offset + 0.05,
    advance: t.advance - 0.05,
  });
  expect(r.intervals.fromOffset[0]).toBeLessThan(r.intervals.gap[1]);
  expect(r.intervals.fromAdvance[1]).toBeGreaterThan(r.intervals.gap[0]);
  expect(r.intervals.fromEnds).toBeNull();
  expect(r.outcome).toBe("geometry-mismatch");
});
it("keeps the same gap for the outlet, the cut and the two seats", () => {
  const t = pairGeometry("321").predict(3.25);
  expect(
    compareBench({ ...example, ...t, seatA: 0.5, seatB: 0.75, error: 0 })
      .outcome,
  ).toBe("seating-compatible");
  expect(compareBench({ ...example, ...t, seatB: 0.5, error: 0 }).outcome).toBe(
    "seating-compatible",
  );
  expect(compareBench({ ...example, ...t, seatB: 0.4, error: 0 }).outcome).toBe(
    "depth-mismatch",
  );
  expect(
    compareBench({ ...example, ...t, seatA: 0.5, seatB: 0.5, error: 0 })
      .outcome,
  ).toBe("readings-conflict");
  expect(compareBench({ ...example, ...t, cut: 5, error: 0 }).outcome).toBe(
    "depth-mismatch",
  );
  expect(compareBench({ ...example, ...t, cut: 3, error: 0 }).outcome).toBe(
    "readings-conflict",
  );
});
it("separates an impossible nominal cut from a possible observation", () => {
  const r = compareBench({
    ...example,
    ...pairGeometry("324").predict(0.125),
    cut: 1.25,
    model: "324",
    error: 0,
  });
  expect(r.nominal).toBeNull();
  expect(r.nominalGap).toBe(-0.25);
  expect(r.outcome).toBe("seating-compatible");
});
it("avoids treating rounded input as an exact contradiction", () => {
  const r = { ...example, gap: 3, offset: 5.3125, advance: 9.8125 };
  expect(compareBench(r).outcome).toBe("full-compatible");
  expect(compareBench({ ...r, error: 0 }).outcome).toBe("geometry-mismatch");
});
it("accepts decimal and tape readings without guessing a unit", () => {
  for (const v of ["4 1/2", "4-1/2", "9/2", "4.5″", '4.5"'])
    expect(inches(v)).toBe(4.5);
  expect(inches(".03125")).toBe(1 / 32);
  for (const v of [
    "",
    "1/0",
    "4 2/2",
    "-1/2",
    "4 1/",
    "4 in",
    "4mm",
    "1e2",
    "NaN",
  ])
    expect(() => inches(v)).toThrow();
});
it("requires input data with a declared origin, a model and consistent units", () => {
  for (const bad of [
    null,
    [],
    { source: undefined },
    { units: "cm" },
    { model: 321 },
    { condition: "?" },
    { error: -1 },
    { offset: null },
    { advance: "10" },
    { gap: Infinity },
    { seatA: NaN },
    { cut: 0 },
    { note: 3 },
  ]) {
    expect(() =>
      readBench(!bad || Array.isArray(bad) ? bad : { ...example, ...bad }),
    ).toThrow();
  }
});

it("separates dry insertion from contact at the stop", () => {
  expect(compareBench(example).conditionCompatible).toBe(true);
  expect(
    compareBench({ ...example, condition: "assembled" }).conditionCompatible,
  ).toBe(false);
  const full = { ...example, ...pairGeometry("321").predict(3), error: 0 };
  expect(compareBench(full).conditionCompatible).toBe(false);
  expect(
    compareBench({ ...full, condition: "assembled" }).conditionCompatible,
  ).toBe(true);
  const deep = compareBench({
    ...example,
    gap: 3.25,
    offset: 5.5,
    advance: 10,
  });
  expect(deep.outcome).toBe("seating-compatible");
  expect(deep.intervals.dryGap).toBeNull();
  expect(deep.conditionCompatible).toBe(false);
});
it("checks each dry mark even when the total looks right", () => {
  const r = { ...example, ...pairGeometry("321").predict(3.625), error: 0 };
  const pass = compareBench({ ...r, seatA: 0.375, seatB: 0.5 });
  expect(pass.intervals.dryGap).toEqual([3.625, 3.625]);
  const fail = compareBench({ ...r, seatA: 0.25, seatB: 0.625 });
  expect(fail.insertionSum).toBe(pass.insertionSum);
  expect(fail.conditionCompatible).toBe(false);
  expect(fail.intervals.seatGap).not.toBeNull();
});
