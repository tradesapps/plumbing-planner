import { describe, expect, it } from "vitest";
import { searchBoundedRanges, type RangeBox } from "../src/lane3/bounded-search";
import { fitDifficulty, wyeOrientation } from "../src/lane3/fitting-space";
import { fitStations, mainPoint, stationDimensions, stationWindows } from "../src/lane3/main-stations";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { searchPortNetworks } from "../src/lane3/port-network-search";
import type { JobInput } from "../src/job";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";

const start = { x: 0, y: -6, z: 0 };
const end = { x: 144, y: -9, z: 0 };
const legs = [{ id: "a", runUp: 6.625, runDown: 1.625 }, { id: "b", runUp: 5, runDown: 0.8125 }];

describe("fixed main station domains", () => {
  it("projects both end legs, propagates neighbor constraints both ways and lets the branch choose", () => {
    const slots = stationWindows(start, end, legs, [7, 19])!;
    const scale = 144 / Math.hypot(144, 3);
    expect(slots[0].min).toBeCloseTo(6.625 * scale);
    expect(slots[0].max).toBeCloseTo(144 - (1.625 + 5 + 0.8125) * scale);
    expect(slots[1].max).toBeCloseTo(144 - 0.8125 * scale);
    const selected = fitStations(slots, slot => {
      if (slot.id === "a") return 85.25;
      expect(slot.min).toBeCloseTo(85.25 + 6.625 * scale);
      return slot.min + 0.375;
    })!;
    expect(mainPoint(start, end, selected.get("a")!).y).toBeCloseTo(-6 - 85.25 / 48);
    const box = { "station.a.x": { min: 42, max: 54 }, "station.b.x": { min: 43, max: 50 } };
    expect(stationWindows(start, end, legs, [7, 19], box)![0].max).toBeCloseTo(50 - 6.625 * scale);
    expect(stationWindows(start, end, legs, [7, 19], { ...box,
      "station.b.x": { min: 43, max: 48 } })).toBeUndefined();
  });

  it("finds a quarter-inch-only fit beyond the old 24-inch window after coarse rejection and retains cutoffs", () => {
    const slots = stationWindows(start, end, legs.slice(0, 1), [6.875])!;
    const run = (maxBoxes: number) => searchBoundedRanges([{ id: "one", dimensions: stationDimensions(slots, 0) }],
      { coarseStepIn: 12, finalStepIn: 0.25, maxBoxes, refineWitnessAfter: 1 }, {
        proveImpossible: () => undefined,
        materialize: box => box["station.a.x"].min,
        verify: x => ({ accepted: x === 97.25 }),
        cost: x => x,
      });
    const cap = run(18);
    expect(cap.status).toBe("budget_exhausted");
    expect(cap.stats.refinedBoxes).toBeGreaterThan(0);
    if (cap.status === "budget_exhausted") expect(cap.unresolvedBoxes).toBeGreaterThan(0);
    expect(run(1000)).toMatchObject({ status: "feasible", route: 97.25 });
  });

  it("retains every coupled tuple and exact off-grid endpoints once after the axis sweeps", () => {
    const seen = new Set<string>();
    const dimensions = ["a", "b"].map(id => ({ id, phase: "backbone" as const,
      ranges: [{ min: 0.1, max: 1.1 }], gridOrigin: 0, candidatePoints: [0.6] }));
    const result = searchBoundedRanges([{ id: "both", dimensions }],
      { coarseStepIn: 0.5, finalStepIn: 0.25, maxBoxes: 1000 }, {
        proveImpossible: () => undefined,
        materialize: (box: RangeBox) => {
          if (box.a.min === box.a.max && box.b.min === box.b.max) {
            const key = [box.a.min, box.b.min].join(",");
            expect(seen.has(key)).toBe(false);
            seen.add(key);
          }
          return null;
        },
        verify: () => ({ accepted: false }),
      });
    expect(result.status).toBe("infeasible");
    const values = [0.1, 0.25, 0.5, 0.6, 0.75, 1, 1.1];
    expect(seen).toEqual(new Set(values.flatMap(x => values.map(y => [x, y].join(",")))));
  });

  it("reports signed geometric roll and flags small hub gaps", () => {
    const horizontal = { x: 1, y: 0, z: 0 };
    expect(wyeOrientation(horizontal, { x: -1, y: 1, z: 1 })).toEqual({ side: "right", rollDegrees: 45 });
    expect(wyeOrientation(horizontal, { x: -1, y: -1, z: -1 })).toEqual({ side: "left", rollDegrees: -45 });
    expect([null, -0.01, 0.001, 0.179, 0.251, 0.5].map(fitDifficulty))
      .toEqual(["unknown", "overlap", "near contact", "tight", "close", "more room"]);
  });

  it("actually moves both measured collector wyes, including downstream, without changing grade", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, { maxBoxes: 150 });
    if (adapted.status !== "ready") throw new Error("missing fixture");
    const wc = new Set<number>(), washer = new Set<number>();
    const result = searchPortNetworks({ ...adapted.input,
      fixtures: adapted.input.fixtures.map(f => ({ ...f, flexIn: undefined })),
      onCandidateEvaluated(network, checked, context) {
        if (context?.candidateFamily !== "bathroom-collector" || checked.violations.length) return;
        for (const [id, seen] of [["fixture-2", wc], ["fixture-3", washer]] as const) {
          const p = network.ports.find(p => p.id === `wye.${id}.run-in`)!.point;
          expect(p.x).toBe(54);
          expect(p.y).toBeCloseTo(-6 - (p.z - 72) / 48, 7);
          seen.add(p.z);
        }
      },
    });
    expect(result.status).toBe("feasible");
    expect(result.stats.refinedBoxes).toBeGreaterThan(0);
    expect(Math.max(...wc)).toBeGreaterThan(78.875);
    expect(Math.max(...washer)).toBeGreaterThan(110);
    expect(washer.has(91.25)).toBe(true);
    expect(result.mainStations?.map(s => s.id)).toEqual(["wye.fixture-2", "wye.fixture-3"]);
    expect(result.mainStations![0].mainRangeIn!.max).toBeGreaterThan(120);
    expect(result.mainStations![1].rollDegrees).toBeCloseTo(0.49431);
    expect(result).toMatchObject({ optimizationComplete: false, stationSweepStatus: "unresolved" });
  }, 120000);
});
