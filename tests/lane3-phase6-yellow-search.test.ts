import { describe, expect, it } from "vitest";
import bathroom from "./fixtures/thomas-bathroom-2026-12-08.json";
import type { JobInput } from "../src/job";
import { adaptJobToLane3 } from "../src/lane3/job-input-adapter";
import { searchPortNetworks } from "../src/lane3/port-network-search";

describe("lane3 Phase 6 yellow coarse fallbacks", () => {
  it("runs yellow stages when Tier 0 is blocked or capped instead of waiting for Tier 2 infeasibility", () => {
    const adapted = adaptJobToLane3(bathroom.job as unknown as JobInput, {
      maxTopologies: 1, maxBoxes: 50, coarseStepIn: 12,
    });
    expect(adapted.status).toBe("ready");
    if (adapted.status !== "ready") throw new Error(adapted.missingInputs.join(", "));
    const result = searchPortNetworks({ ...adapted.input, maxTopologies: 1, maxBoxes: 50,
      fixtures: adapted.input.fixtures.map((fixture) => ({ ...fixture, flexIn: undefined })) });
    expect(result.tierSearchStats?.map((entry) => entry.stage)).toEqual(expect.arrayContaining([
      "yellow-vent-coarse", "yellow-bump-out-coarse", "yellow-bracketed-hole-coarse",
    ]));
    const yellowStages = result.tierSearchStats?.filter((entry) => entry.stage?.startsWith("yellow")) ?? [];
    expect(yellowStages.every((entry) => entry.stats.boxesExamined === entry.stats.rangesPruned &&
      entry.stats.candidateRoutes === 0)).toBe(true);
    expect(yellowStages.some((entry) => entry.blockingReasons.some((reason) =>
      reason.includes("Main order fixture-2 to fixture-3 cannot advance downstream")))).toBe(true);
    expect(result.status).not.toBe("infeasible");
  });
});
