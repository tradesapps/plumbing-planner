import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import { describe, expect, it } from "vitest";
import { weightSets } from "../src/cost";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { checkPortNetwork } from "../src/lane3/port-network-checker";
import { searchPortNetworks } from "../src/lane3/port-network-search";

describe("lane3 Phase 5 measured bathroom", () => {
  it("finds a checker-accepted route for every weight set without new joist bores", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, {
      maxTopologies: 10000,
      maxBoxes: 100000,
      coarseStepIn: 12,
    });
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const results = weightSets().map(({ name, weights }) => {
      const started = performance.now();
      const result = searchPortNetworks({ ...adapted.input, costWeights: weights });
      const elapsedMs = performance.now() - started;
      const checked = result.status === "feasible" ? checkPortNetwork(result.route, adapted.site) : undefined;
      console.info("Phase 5 measured bathroom", JSON.stringify({
        weightSet: name,
        elapsedMs: Number(elapsedMs.toFixed(1)),
        status: result.status,
        checker: checked?.status ?? null,
        searchTier: result.searchTier,
        boxesExamined: result.stats.boxesExamined,
        candidateRoutes: result.stats.candidateRoutes,
        enumeratedTopologies: result.enumeratedTopologies,
        estimatedCost: result.status === "feasible" ? result.estimatedCost : undefined,
        modifications: result.status === "feasible"
          ? result.route.modifications?.map((modification) => ({
            kind: modification.kind, memberId: modification.memberId, amountIn: modification.amountIn,
          }))
          : [],
        penetrations: result.status === "feasible"
          ? result.route.pipes.flatMap((pipe) => (pipe.penetrations ?? []).map((use) => ({
            pipeId: pipe.id, openingId: use.openingId, memberId: use.memberId,
          })))
          : [],
        tierSearchStats: result.tierSearchStats?.map(({ tier, stage, status, stats }) => ({ tier, stage, status, stats })),
      }));
      expect(result.status, name).toBe("feasible");
      expect(result.topologyEnumerationStatus).toBe("complete");
      expect(elapsedMs).toBeLessThan(5000);
      const boxesExamined = result.tierSearchStats?.reduce((sum, entry) => sum + entry.stats.boxesExamined, 0)
        ?? result.stats.boxesExamined;
      expect(boxesExamined).toBeLessThan(500);
      if (result.status !== "feasible" || !checked) return result;
      expect(checked.violations, name).toEqual([]);
      expect(checked.unsupportedRules, name).toEqual([]);
      expect(checked.needsReview.filter((finding) => finding.rule === "wet-vent air path"), name).toEqual([]);
      expect(checked.status === "screened" || checked.status === "needs_review").toBe(true);
      expect(result.route.modifications?.some((modification) => modification.kind === "joist-bore")).toBe(false);
      expect(result.route.proposedOpenings?.some((opening) => opening.memberKind === "joist")).toBe(false);
      expect(result.searchTier).toBe(1);
      return result;
    });
    expect(results).toHaveLength(5);
    const costs = results.map((result) => result.status === "feasible" ? result.estimatedCost : undefined);
    expect(costs.every((cost) => typeof cost === "number")).toBe(true);
  });
});
