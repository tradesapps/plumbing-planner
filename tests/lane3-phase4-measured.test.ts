import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import { describe, expect, it } from "vitest";
import { weightSets } from "../src/cost";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { searchPortNetworks } from "../src/lane3/port-network-search";
import { enumerateSharedSegmentTopologies } from "../src/lane3/shared-segment-topologies";

describe("lane3 Phase 5 measured job probe", () => {
  it("records the measured bathroom infeasibility under the declared no-new-joist-hole constraint", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, {
      maxTopologies: 10000,
      maxBoxes: 100000,
      coarseStepIn: 12,
    });
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    console.info("Phase 5 adapted geometry", JSON.stringify({
      fixtures: adapted.input.fixtures.map(({ id, outlet, drainOutlet }) => ({ id, outlet, drainOutlet })),
      mainDrainTerminal: adapted.input.mainDrainTerminal,
      ventStackTerminal: adapted.input.ventStackTerminal,
      limitingMembers: adapted.site.members.filter((member) => ["joist-2", "stud-2", "plate-bottom", "subfloor"].includes(member.id)),
      existingOpenings: adapted.site.openings.map(({ id, memberId, center, diameterIn, axis }) =>
        ({ id, memberId, center, diameterIn, axis })),
      topologyCount: enumerateSharedSegmentTopologies(adapted.input.fixtures, 10000).topologies.length,
    }));
    const results = weightSets().map(({ name, weights }) => {
      const started = performance.now();
      const result = searchPortNetworks({ ...adapted.input, costWeights: weights });
      const elapsedMs = performance.now() - started;
      console.info("Phase 5 measured bathroom run", JSON.stringify({
        weightSet: name,
        elapsedMs: Number(elapsedMs.toFixed(2)),
        status: result.status,
        estimatedCost: result.status === "feasible" ? result.estimatedCost : null,
        modifications: [],
        stats: result.stats,
        searchTier: result.searchTier,
        tierSearchStats: result.tierSearchStats?.map(({ tier, stage, status, stats, blockingReasons }) =>
          ({ tier, stage, status, stats, blockingReasons: blockingReasons?.slice(0, 10) })),
        enumeratedTopologies: result.enumeratedTopologies,
        topologyEnumerationStatus: result.topologyEnumerationStatus,
        checkerReasons: result.status === "budget_exhausted" ? result.checkerReasons.slice(0, 10) : [],
      }, null, 2));
      expect(result.status).toBe("infeasible");
      expect(result.stats.candidateRoutes).toBe(0);
      if (result.status !== "infeasible") throw new Error(`Unexpected status: ${result.status}`);
      expect(result.searchTier).toBe(2);
      expect(result.tierSearchStats).toHaveLength(4);
      expect(result.tierSearchStats?.map(({ tier, stage, status }) => ({ tier, stage, status }))).toEqual([
        { tier: 0, stage: undefined, status: "infeasible" },
        { tier: 1, stage: "single-change", status: "infeasible" },
        { tier: 1, stage: "two-change", status: "infeasible" },
        { tier: 2, stage: "joist-bore", status: "infeasible" },
      ]);
      expect(result.tierSearchStats?.every((entry) => entry.stats.boxesExamined < adapted.input.maxBoxes)).toBe(true);
      expect(result.blockingReasons).toContain("fixture-3 branch crosses joist joist-2 outside every existing opening.");
      expect(result.topologyEnumerationStatus).toBe("complete");
      return result;
    });
    expect(results).toHaveLength(5);
  });
});
