import { describe, expect, it } from "vitest";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { searchPortNetworks } from "../src/lane3/port-network-search";
import { searchBoundedRanges, type SearchDimension } from "../src/lane3/bounded-search";
import { stationExclusion, type StationReach, type StationExclusion } from "../src/lane3/station-reach";

const start = { x: 0, y: 0, z: 0 };
const end = { x: 12, y: 0, z: 0 };
const range = { min: 0, max: 12 };
const floor = { min: 42, max: 43.25, worldRun: (p: typeof start) => 43.25 - p.x };
const reach = (reason: StationExclusion): StationReach => reason === "framedFloor"
  ? { start, end, floor }
  : { start, end, source: { x: { min: 0, max: 0 }, z: { min: 0, max: 0 },
    ceiling: 1.25 / 48, clearanceLimited: reason === "dropClearance" } };

describe("fixed main branch reach", () => {
  it.each(["framedFloor", "branchGrade", "dropClearance"] as const)(
    "%s eliminates whole products but keeps every coupled off-midpoint fit", reason => {
      const proof = reach(reason);
      const dimensions: SearchDimension[] = ["u", "v"].map((id, index) => ({
        id, gridOrigin: 0, phase: "backbone", ranges: [range],
        station: { index, minGap: 0.5, exclude: index ? undefined : cell => stationExclusion(proof, cell) },
      }));
      expect(stationExclusion(proof, { min: 0, max: 4 })).toBeUndefined();
      expect(stationExclusion(proof, { min: 2, max: 2 })).toBe(reason);
      const seen = new Set<string>();
      const result = searchBoundedRanges([{ id: "coupled", dimensions }],
        { coarseStepIn: 4, finalStepIn: 0.25, maxBoxes: 3000 }, {
          proveImpossible: () => undefined,
          materialize({ u, v }) {
            if (u.min !== u.max || v.min !== v.max) return null;
            const key = [u.min, v.min].join(",");
            expect(seen.has(key)).toBe(false);
            seen.add(key);
            return key;
          },
          verify: key => ({ accepted: key === "1.25,1.75", status: "needs_review" }),
          cost: () => 1,
        });
      const expected = new Set<string>();
      for (let u = 0; u <= 12; u += 0.25)
        for (let v = 0; v <= 12; v += 0.25)
          if (u <= 1.25 && v >= u + 0.5) expected.add([u, v].join(","));
      expect(seen).toEqual(expected);
      expect(result).toMatchObject({ status: "feasible", optimizationComplete: true, route: "1.25,1.75" });
      expect(result.stats.coarseExcluded?.[reason]).toBe(6);
      expect(result.stats.coarseBoxes).toBe(3);
      expect(result.stats.refinedExcluded?.[reason]).toBe(10 * 49);
      expect(result.stats.stationPointsPruned).toBe(16 * 49 - seen.size);
    });

  it("uses the full drop range and the lowest elevation, preserving exact grade at the far end", () => {
    const proof: StationReach = { start, end: { ...end, y: -0.25 },
      source: { x: { min: 4, max: 12 }, z: { min: 12, max: 14 }, ceiling: 0, clearanceLimited: true } };
    expect(stationExclusion(proof, { min: 0, max: 11.75 })).toBe("dropClearance");
    expect(stationExclusion(proof, range)).toBeUndefined();
    expect(stationExclusion(proof, { min: 12, max: 12 })).toBeUndefined();
  });

  it("leaves a movable or enclosed junction unconstrained by the floor", () => {
    const cell = { min: 4, max: 8 };
    expect(stationExclusion({ start, end, floor }, cell)).toBe("framedFloor");
    expect(stationExclusion({ start, end }, cell)).toBeUndefined();
  });

  it("counts overlapping exclusions once even when a short budget leaves coarse cells unopened", () => {
    const dimensions: SearchDimension[] = ["u", "v", "drop"].map((id, index) => ({
      id, phase: index === 2 ? "branch" : "backbone", ranges: [range],
      station: index === 2 ? undefined : { index, minGap: 0,
        exclude: cell => cell.min >= 8 ? (index ? "branchGrade" : "framedFloor") : undefined },
    }));
    const result = searchBoundedRanges([{ id: "cut", dimensions }],
      { coarseStepIn: 4, finalStepIn: 0.25, maxBoxes: 1 }, {
        proveImpossible: () => undefined, materialize: () => null, verify: () => ({ accepted: false }),
      });
    expect(result.stats.coarseExcluded).toEqual({ framedFloor: 9, branchGrade: 6, dropClearance: 0 });
    expect(result).toMatchObject({ status: "budget_exhausted", unresolvedBoxes: 11 + (16 * 17 / 2) * 16 });
  });
});

describe("station proofs in the measured search", () => {
  it("limits in-floor junctions and leaves yellow end runs open on the same frame", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput,
      { maxTopologies: 1, maxBoxes: 1, coarseStepIn: 12 });
    if (adapted.status !== "ready") throw new Error("missing measured input");
    const input = { ...adapted.input, fixtures: adapted.input.fixtures.map(f => ({ ...f, flexIn: undefined })) };
    const run = (job: typeof input) => {
      const result = searchPortNetworks(job);
      return (name: string) => result.tierSearchStats?.find(s => s.stage === name)?.stats.coarseExcluded;
    };
    const baseline = run(input);
    expect(baseline("single-change")?.framedFloor).toBeGreaterThan(0);
    expect(baseline("yellow-bump-out-coarse")?.framedFloor).toBe(0);

    const shortJoists = structuredClone(input);
    for (const member of shortJoists.site!.members)
      if (member.kind === "joist") member.box.max.z -= 16;
    const movable = run(shortJoists)("single-change")!;
    expect(movable.framedFloor).toBeLessThan(baseline("single-change")!.framedFloor);
    expect(movable.framedFloor).toBeGreaterThan(0); // wall connections still fixed

    // Neither a low outlet nor a deep subfloor can gain additional fall
    // from an end-run enclosure. Isolate these bounds from the floor test.
    const low = structuredClone(input);
    low.fixtures.find(f => f.outlet === "floor")!.drainOutlet.y = -9;
    expect(run(low)("yellow-bump-out-coarse")?.branchGrade).toBeGreaterThan(0);
    const deep = structuredClone(input);
    deep.site!.members.find(m => m.kind === "subfloor")!.box.min.y = -10;
    expect(run(deep)("yellow-bump-out-coarse")?.dropClearance).toBeGreaterThan(0);
  }, 60000);
});
