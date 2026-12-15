import { describe, expect, it } from "vitest";
import { searchBoundedRanges, type SearchTopology } from "../src/lane3/bounded-search";

const topologies: SearchTopology[] = [{
  id: "tree-a",
  dimensions: [
    { id: "branch.tie", phase: "branch", ranges: [{ min: 0, max: 1 }] },
    { id: "backbone.mainY", phase: "backbone", ranges: [{ min: 0, max: 1 }] },
  ],
}];

const plan = { coarseStepIn: 1, finalStepIn: 0.25, maxBoxes: 100 };

describe("lane3 bounded range search", () => {
  it("examines main-backbone dimensions before branch dimensions and accepts only checked witnesses", () => {
    const visited: string[] = [];
    const result = searchBoundedRanges(topologies, plan, {
      proveImpossible: () => undefined,
      materialize: (box) => {
        visited.push(Object.keys(box)[0]);
        return { mainY: box["backbone.mainY"], tie: box["branch.tie"] };
      },
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("feasible");
    if (result.status === "feasible") expect(result.topologyId).toBe("tree-a");
    expect(visited[0]).toBe("backbone.mainY");
  });

  it("reports infeasible only after every final lattice point is checked or pruned", () => {
    const result = searchBoundedRanges(topologies, plan, {
      proveImpossible: (box) => box["backbone.mainY"].max - box["backbone.mainY"].min <= 0.25 ? "insufficient available fall" : undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("infeasible");
    if (result.status === "infeasible") {
      expect(result.blockingReasons).toContain("insufficient available fall");
      expect(result.resolutionIn).toBe(0.25);
    }
    expect(result.status === "infeasible" && result.stats.refinedBoxes).toBeGreaterThan(0);
  });

  it("does not spend the fine-resolution budget refining a proved-impossible coarse range", () => {
    const result = searchBoundedRanges(topologies, { ...plan, maxBoxes: 1 }, {
      proveImpossible: () => "the whole backbone range violates minimum grade",
      materialize: () => null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("infeasible");
    if (result.status === "infeasible") expect(result.resolutionIn).toBe(0.25);
    expect(result.stats.coarseBoxes).toBe(1);
    expect(result.stats.refinedBoxes).toBe(0);
    expect(result.stats.boxesExamined).toBe(1);
  });

  it("returns infeasible after exhaustively checking every final point without a candidate", () => {
    const result = searchBoundedRanges(topologies, plan, {
      proveImpossible: () => undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("infeasible");
    if (result.status === "infeasible") {
      expect(result.resolutionIn).toBe(0.25);
      expect(result.blockingReasons.some((reason) => reason.includes("exhaustive 0.25-inch coordinate resolution"))).toBe(true);
      expect(result.stats.refinedBoxes).toBe(25);
    }
  });

  it("reports checker constraints when every final lattice candidate is rejected", () => {
    const result = searchBoundedRanges(topologies, plan, {
      proveImpossible: () => undefined,
      materialize: () => ({ id: "candidate" }),
      verify: () => ({ accepted: false, reasons: ["minimum drain grade"] }),
    });

    expect(result.status).toBe("infeasible");
    if (result.status === "infeasible") {
      expect(result.blockingReasons).toContain("minimum drain grade");
      expect(result.resolutionIn).toBe(0.25);
    }
    expect(result.stats.checkerRejected).toBe(26); // one coarse box plus 25 final lattice points
  });

  it("finds a witness that exists only on a quarter-inch lattice point", () => {
    const result = searchBoundedRanges(topologies, plan, {
      proveImpossible: () => undefined,
      materialize: (box) => box["branch.tie"].min === 0.25 && box["backbone.mainY"].min === 0.75
        ? { tie: 0.25, mainY: 0.75 }
        : null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("feasible");
    if (result.status === "feasible") {
      expect(result.route).toEqual({ tie: 0.25, mainY: 0.75 });
      expect(result.stats.refinedBoxes).toBeGreaterThan(0);
    }
  });

  it("returns budget_exhausted when the cap trips during the final point sweep", () => {
    const result = searchBoundedRanges(topologies, { ...plan, maxBoxes: 2 }, {
      proveImpossible: () => undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("budget_exhausted");
    if (result.status === "budget_exhausted") {
      expect(result.stats.coarseBoxes).toBe(1);
      expect(result.stats.refinedBoxes).toBe(1);
    }
  });

  it("keeps topology identity available to the candidate builder", () => {
    const result = searchBoundedRanges([
      ...topologies,
      { ...topologies[0], id: "tree-b" },
    ], plan, {
      proveImpossible: () => undefined,
      materialize: (_box, topology) => topology.id === "tree-b" ? { id: topology.id } : null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("feasible");
    if (result.status === "feasible") expect(result.topologyId).toBe("tree-b");
  });

  it("preserves checker warnings on an accepted candidate", () => {
    const result = searchBoundedRanges(topologies, plan, {
      proveImpossible: () => undefined,
      materialize: () => ({ id: "candidate" }),
      verify: () => ({ accepted: true, warnings: ["Uses proposed blocking trim 1/4 inch"] }),
    });

    expect(result.status).toBe("feasible");
    if (result.status === "feasible") {
      expect(result.verification.warnings).toContain("Uses proposed blocking trim 1/4 inch");
    }
  });

  it("rejects an empty search domain instead of calling it infeasible without evidence", () => {
    expect(() => searchBoundedRanges([{
      id: "empty",
      dimensions: [{ id: "main", phase: "backbone", ranges: [] }],
    }], plan, {
      proveImpossible: () => undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    })).toThrow("has no feasible range");
  });
});
