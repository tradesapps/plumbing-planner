import { describe, expect, it } from "vitest";
import { searchBoundedRanges, type RangeBox } from "../src/lane3/bounded-search";
import { stationDimensions, stationWindows } from "../src/lane3/main-stations";

const start = { x: 0, y: 0, z: 0 };
const end = { x: 6, y: 0, z: 0 };
// Deliberately reverse alphabetical order. Physical order is z then a.
const legs = ["z", "a"].map(id => ({ id, runUp: 0.5, runDown: 0.5 }));
const windows = (box?: RangeBox) => stationWindows(start, end, legs, [0.5, 1.5], box);
const dimensions = stationDimensions(windows()!, start.x);

describe("ordered station interval pruning", () => {
  it("rejects an entire overlapping interval and retains an exact off-midpoint fit", () => {
    const seen = new Set<string>();
    const result = searchBoundedRanges([{ id: "pair", dimensions }],
      { coarseStepIn: 1, finalStepIn: 0.25, maxBoxes: 500 }, {
        proveImpossible: box => windows(box) ? undefined : "overlapping hubs",
        materialize(box) {
          const u = box["station.z.x"], v = box["station.a.x"];
          if (u.min !== u.max || v.min !== v.max) return null;
          const key = [u.min, v.min].join(",");
          expect(seen.has(key)).toBe(false);
          seen.add(key);
          return key;
        },
        verify: key => ({ accepted: key === "1.25,2.25", status: "needs_review" }),
        cost: () => 1,
      });
    const expected = new Set<string>();
    for (let u = 0.5; u <= 4.5; u += 0.25)
      for (let v = u + 1; v <= 5.5; v += 0.25) expected.add([u, v].join(","));
    expect(seen).toEqual(expected);
    expect(result).toMatchObject({ status: "feasible", route: "1.25,2.25", optimizationComplete: true });
    expect(result.stats.coarseRangesPruned).toBeGreaterThan(0);
    expect(result.stats.rangesPruned).toBe(result.stats.coarseRangesPruned);
    expect(result.stats.stationIntervalsPruned).toBeGreaterThan(0);
    expect(result.stats.stationPointsPruned).toBeGreaterThan(0);
    expect(result.stats.refinedBoxes).toBe(expected.size);
  });

  it("counts the exact remaining three-wye product with off-grid hints and independent drops", () => {
    const ids = ["z", "a", "m"];
    const slots = ids.map((id, index) => ({ id, preferred: 0.6 + index, min: 0.1 + index,
      max: 1.1 + index, separation: 1 }));
    const dims = [...stationDimensions(slots, 0),
      { id: "drop", phase: "branch" as const, ranges: [{ min: 0, max: 0.25 }] }];
    const values = [0.1, 0.25, 0.5, 0.6, 0.75, 1, 1.1];
    const expected = new Set<string>();
    for (const a of values) for (const b of values) for (const c of values) for (const drop of [0, 0.25])
      if (b >= a && c >= b) expected.add([a, b + 1, c + 2, drop].join(","));
    const run = (maxBoxes: number) => {
      const seen = new Set<string>();
      const result = searchBoundedRanges([{ id: "chain", dimensions: dims }],
        { coarseStepIn: 2, finalStepIn: 0.25, maxBoxes }, {
          proveImpossible: () => undefined,
          materialize(box) {
            if (box.drop.min === box.drop.max)
              seen.add([...ids.map(id => box[`station.${id}.x`].min), box.drop.min].join(","));
            return null;
          },
          verify: () => ({ accepted: false }),
        });
      expect(result.stats.stationPointsPruned).toBe(2 * values.length ** 3 - expected.size);
      expect(result.stats.refinedBoxes).toBe(seen.size);
      return { result, seen };
    };
    expect(run(12).result).toMatchObject({ status: "budget_exhausted", unresolvedBoxes: expected.size - 11 });
    expect(run(500).seen).toEqual(expected);
  });

  it("spends the savings on a distant coupled winner and keeps unvisited points pending", () => {
    const opened: RangeBox[] = [];
    const run = (maxBoxes: number) => searchBoundedRanges([{ id: "pair", dimensions }],
      { coarseStepIn: 1, finalStepIn: 0.25, maxBoxes, refineWitnessAfter: 1 }, {
        proveImpossible: box => windows(box) ? undefined : "overlapping hubs",
        materialize(box) {
          const u = box["station.z.x"], v = box["station.a.x"];
          if (u.min !== u.max || v.min !== v.max) opened.push(box);
          return [u.min, v.min];
        },
        verify: () => ({ accepted: true }),
        cost: ([a, b]) => a === 2.75 && b === 3.75 ? 1 : 10,
      });
    // Unopened cells count once. Opened cells contribute their exact
    // surviving point count, with shared edges owned by the cell on the right.
    const short = run(25);
    const owns = (x: number, { min, max }: { min: number; max: number }, end: number) =>
      x >= min && (x < max || x === end && max === end);
    let points = 0;
    for (let u = 0.5; u <= 4.5; u += 0.25)
      for (let v = u + 1; v <= 5.5; v += 0.25)
        if (opened.some(b => owns(u, b["station.z.x"], 4.5) && owns(v, b["station.a.x"], 5.5))) points++;
    expect(short.stats.coarseBoxes).toBeLessThan(16);
    expect(short).toMatchObject({ status: "feasible", optimizationComplete: false,
      unresolvedBoxes: 16 - short.stats.coarseBoxes + points - short.stats.refinedBoxes });

    const result = run(500);
    expect(result.stats.coarseBoxes).toBe(16);
    expect(result.stats.stationCellsCompleted).toBeGreaterThan(2);
    expect(result).toMatchObject({ status: "feasible", route: [2.75, 3.75], optimizationComplete: false,
      unresolvedBoxes: 17 * 18 / 2 - result.stats.refinedBoxes });
  });
});
