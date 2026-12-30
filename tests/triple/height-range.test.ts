import { it, expect } from "vitest";
import { heightRange, measure } from "../../src/triple/height-range";
import type { Challenge } from "../../src/triple/return-batch";
import a from "./returns/A-inputs.json";
import b from "./returns/B-inputs.json";
const cases = [...a, ...b] as Challenge[];
const sample = (id: string) => cases.find((t) => t.id === id)!;
it.each([
  ["A05", "retained"],
  ["A07", "repositioned"],
  ["B25", "reordered"],
  ["A35", "fourth"],
])("keeps both port frames on %s at either height and source", (id, status) => {
  const q = sample(id),
    start = structuredClone(q);
  const trial = heightRange(q);
  expect(trial.status).toBe(status);
  const p = trial.p!;
  for (const source of ["family", "print"] as const) {
    const high = measure(q, p, 0.0625, source),
      low = measure(q, p, -0.0625, source);
    expect(high.build.cuts[0] + 0.125).toBeCloseTo(low.build.cuts[0], 10);
    expect(high.build.cuts.slice(1)).toEqual(low.build.cuts.slice(1));
    expect(high.build.rolls).toEqual(low.build.rolls);
    for (const opt of [high, low, measure(q, p, 0.0375, source)]) {
      expect(opt.ok).toBe(true);
      expect(opt.exposed).toBeGreaterThanOrEqual(0.25);
      expect(opt.check.error).toBeLessThan(1e-8);
      expect(opt.check.direction).toBeLessThan(1e-9);
    }
  }
  expect(q).toEqual(start);
});
it("distinguishes an unsafe original pose from a scoped high-end depth deficit", () => {
  const q = sample("A35"),
    p = heightRange(q).nominal!;
  expect(measure(q, p, 0, "family").ok).toBe(true);
  expect(measure(q, p, 0.0625, "family").ok).toBe(false);
  expect(() => measure(q, p, 0.0626, "family")).toThrow();
  expect(heightRange(sample("B05"))).toMatchObject({
    status: "depth",
    p: null,
  });
});
