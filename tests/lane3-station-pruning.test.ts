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
    // Three of the 16 pairs cannot fit anywhere. The other 13 include
    // three exact boundary fits. The oracle should never see a bad pair.
    expect(result.stats.coarseStationOrderPruned).toBe(3);
    expect(result.stats.coarseBoxes).toBe(13);
    expect(result.stats.rangesPruned).toBe(0);
    expect(result.stats.stationIntervalsPruned).toBeGreaterThan(0);
    expect(result.stats.stationPointsPruned).toBeGreaterThan(0);
    expect(result.stats.refinedBoxes).toBe(expected.size);
  });

  it("propagates a forced middle position before multiplying independent wall drops", () => {
    // Both adjacent pairs fit separately when z=1 and m=2.5, but a
    // would have to be both >=2 and <=1.5. With m=3 it fits exactly.
    const slots = [
      { id: "z", min: 1, max: 1, preferred: 1, separation: 0 },
      { id: "a", min: 1, max: 2, preferred: 1.25, separation: 1 },
      { id: "m", min: 2.5, max: 3, preferred: 2.5, separation: 1 },
    ];
    const dims = stationDimensions(slots, 0);
    dims[2].ranges = [2.5, 3].map(x => ({ min: x, max: x }));
    dims.push({ id: "drop", phase: "branch", ranges: [{ min: 0, max: 4 }] });
    const run = (maxBoxes: number) => searchBoundedRanges([{ id: "middle", dimensions: dims }],
      { coarseStepIn: 1, finalStepIn: 0.25, maxBoxes }, {
        proveImpossible: () => undefined,
        materialize(box) {
          expect(box["station.m.x"].min).toBe(3);
          expect(box["station.a.x"].max).toBe(2);
          return null;
        },
        verify: () => ({ accepted: false }),
      });
    // The first drop cell owns four points. The other three are unopened.
    expect(run(1)).toMatchObject({ status: "budget_exhausted", unresolvedBoxes: 7,
      stats: { coarseStationOrderPruned: 4, coarseBoxes: 1 } });
    expect(run(100)).toMatchObject({ status: "infeasible",
      stats: { coarseStationOrderPruned: 4, coarseBoxes: 4, refinedBoxes: 17 } });
  });

  it("checks the reachable suffix against the floor without clipping the fitter's interval", () => {
    const dims = stationDimensions([
      { id: "z", min: 1, max: 2, preferred: 2, separation: 0 },
      { id: "a", min: 1, max: 4, preferred: 3, separation: 1 },
    ], 0);
    dims[0].ranges = [1, 2].map(x => ({ min: x, max: x }));
    dims[1].station!.exclude = cell => cell.min > 2 ? "framedFloor" : undefined;
    const seen: number[] = [];
    const result = searchBoundedRanges([{ id: "floor", dimensions: dims }],
      { coarseStepIn: 3, finalStepIn: 0.25, maxBoxes: 100 }, {
        proveImpossible: () => undefined,
        materialize(box) {
          const down = box["station.a.x"];
          expect(box["station.z.x"].min).toBe(1);
          if (down.min === down.max) seen.push(down.min);
          else expect(down).toEqual({ min: 1, max: 4 });
          return null;
        },
        verify: () => ({ accepted: false }),
      });
    // The high seed forces a downstream station >=3. The low seed
    // leaves a single exact fit at 2, on the floor edge.
    expect(seen).toEqual([2]);
    expect(result.stats.coarseExcluded?.framedFloor).toBe(1);
    expect(result.stats.coarseStationOrderPruned ?? 0).toBe(0);
    expect(result.stats.coarseBoxes).toBe(1);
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
    expect(short.stats.coarseStationOrderPruned).toBe(3);
    expect(short.stats.coarseBoxes).toBeLessThan(13);
    expect(short).toMatchObject({ status: "feasible", optimizationComplete: false,
      unresolvedBoxes: 13 - short.stats.coarseBoxes + points - short.stats.refinedBoxes });

    const result = run(500);
    expect(result.stats.coarseBoxes).toBe(13);
    expect(result.stats.stationCellsCompleted).toBeGreaterThan(2);
    expect(result).toMatchObject({ status: "feasible", route: [2.75, 3.75], optimizationComplete: false,
      unresolvedBoxes: 17 * 18 / 2 - result.stats.refinedBoxes });
  });
});
