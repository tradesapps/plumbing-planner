import { describe, expect, it } from "vitest";
import { searchBoundedRanges, type SearchTopology } from "../src/lane3/bounded-search";
import { checkCandidate, type CandidateRoute, type CheckJob } from "../src/lane3/independent-checker";

const job: CheckJob = {
  terminals: { drain: "main", vent: "stack" },
  fixtures: [{ id: "lav", drainNode: "lav.drain", ventNode: "lav.vent" }],
  outsideDiameterIn: { "1.5": 1.9, "2": 2.375, "3": 3.5 },
  rules: { minimumPipeClearanceIn: 0.25 },
};

function makeTopology(mainY: { min: number; max: number }): SearchTopology[] {
  return [{
    id: "fixed-shared-drop",
    dimensions: [
      { id: "branch.tieX", phase: "branch", ranges: [{ min: 48, max: 60 }] },
      { id: "backbone.mainY", phase: "backbone", ranges: [mainY] },
    ],
    mainSlopeConstraints: [{
      id: "lav-to-main",
      horizontalRunDimensionId: "branch.tieX",
      downstreamElevationDimensionId: "backbone.mainY",
      upstreamElevationIn: 10,
      minimumSlopeInPerIn: 0.25 / 12,
      reason: "UPC 708.1 minimum slope",
    }],
  }];
}

function routeFromBox(box: Record<string, { min: number; max: number }>, useMidpoint: boolean): CandidateRoute {
  const coordinate = (id: string) => {
    const range = box[id];
    return useMidpoint ? (range.min + range.max) / 2 : range.min;
  };
  const x = coordinate("branch.tieX");
  const mainY = coordinate("backbone.mainY");
  return {
    nodes: [
      { id: "lav.drain", point: { x: 0, y: 10, z: 0 } },
      { id: "main", point: { x, y: mainY, z: 0 } },
      { id: "lav.vent", point: { x: 0, y: 40, z: 0 } },
      { id: "stack", point: { x, y: 40, z: 0 } },
    ],
    segments: [
      { id: "lav-to-main", from: "lav.drain", to: "main", size: 3, services: ["drain"], drainFlow: ["lav.drain", "main"] },
      { id: "lav-to-stack", from: "lav.vent", to: "stack", size: 1.5, services: ["vent"] },
    ],
  };
}

const plan = { coarseStepIn: 12, finalStepIn: 0.25, maxBoxes: 5000 };

describe("lane3 search and independent checker handoff", () => {
  it("finds and independently screens a concrete route from a main-first range", () => {
    const result = searchBoundedRanges(makeTopology({ min: 8.75, max: 9.5 }), plan, {
      proveImpossible: () => undefined,
      materialize: (box) => routeFromBox(box, false),
      verify: (route) => {
        const checked = checkCandidate(job, route);
        return { accepted: checked.status === "screened", reasons: checked.violations.map((finding) => finding.rule) };
      },
    });

    expect(result.status).toBe("feasible");
    if (result.status === "feasible") {
      expect(checkCandidate(job, result.route).violations).toEqual([]);
      expect(result.stats.coarseBoxes).toBe(1);
    }
  });

  it("proves this restricted slope domain infeasible when its whole ranges fail grade", () => {
    const result = searchBoundedRanges(makeTopology({ min: 9.2, max: 9.5 }), plan, {
      proveImpossible: () => undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("infeasible");
    if (result.status === "infeasible") {
      expect(result.blockingReasons).toContain("UPC 708.1 minimum slope");
      expect(result.resolutionIn).toBe(0.25);
    }
  });

  it("finds a route only at a quarter-inch point after the coarse candidate fails", () => {
    const result = searchBoundedRanges(makeTopology({ min: 8.9, max: 9.4 }), plan, {
      proveImpossible: () => undefined,
      materialize: (box) => routeFromBox(box, true),
      verify: (route) => {
        const checked = checkCandidate(job, route);
        return { accepted: checked.status === "screened", reasons: checked.violations.map((finding) => finding.rule) };
      },
    });

    expect(result.status).toBe("feasible");
    if (result.status === "feasible") {
      expect(result.stats.checkerRejected).toBeGreaterThan(0);
      expect(result.route.nodes.find((node) => node.id === "main")!.point.y).toBe(8.9);
      expect(result.route.nodes.find((node) => node.id === "main")!.point.x).toBe(48);
    }
  });
});
