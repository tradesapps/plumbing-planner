import { describe, expect, it } from "vitest";
import { intersectIntervals, intervalUnion, partitionIntervals, propagateLowerBound } from "../src/lane3/ranges";

describe("lane3 range propagation", () => {
  it("preserves disjoint legal hole regions instead of bridging a forbidden gap", () => {
    const legal = intervalUnion([{ min: 2, max: 6 }, { min: 10, max: 14 }]);
    expect(legal).toEqual([{ min: 2, max: 6 }, { min: 10, max: 14 }]);
    expect(intersectIntervals(legal, [{ min: 5, max: 11 }])).toEqual([
      { min: 5, max: 6 },
      { min: 10, max: 11 },
    ]);
  });

  it("propagates the slope relation while retaining the coupling", () => {
    const slope = 0.25 / 12;
    const result = propagateLowerBound(
      [{ min: 48, max: 240 }],
      [{ min: 0, max: 3 }],
      slope,
    );
    expect(result.feasible).toBe(true);
    expect(result.left).toEqual([{ min: 48, max: 144 }]);
    expect(result.right).toEqual([{ min: 1, max: 3 }]);
    expect(result.relation.rightAtLeast).toEqual({ scale: slope, timesLeftPlus: 0 });
  });

  it("rules out a run range when even its shortest value needs more fall than available", () => {
    const result = propagateLowerBound([{ min: 240, max: 300 }], [{ min: 0, max: 3 }], 0.25 / 12);
    expect(result.feasible).toBe(false);
    expect(result.left).toEqual([]);
  });

  it("covers every position with quarter-inch cells and keeps forbidden gaps out", () => {
    const cells = partitionIntervals([{ min: 0.1, max: 0.73 }, { min: 2, max: 2.5 }], 0.25);
    expect(cells).toEqual([
      { min: 0.1, max: 0.35 },
      { min: 0.35, max: 0.6 },
      { min: 0.6, max: 0.73 },
      { min: 2, max: 2.25 },
      { min: 2.25, max: 2.5 },
    ]);
  });
});
