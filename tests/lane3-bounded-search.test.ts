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

  it("reports infeasible only when every final range has a pruning proof", () => {
    const result = searchBoundedRanges(topologies, plan, {
      proveImpossible: (box) => box["backbone.mainY"].max - box["backbone.mainY"].min <= 0.25 ? "insufficient available fall" : undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("infeasible");
    if (result.status === "infeasible") expect(result.blockingReasons).toContain("insufficient available fall");
    expect(result.status === "infeasible" && result.stats.refinedBoxes).toBeGreaterThan(0);
  });

  it("does not spend the fine-resolution budget refining a proved-impossible coarse range", () => {
    const result = searchBoundedRanges(topologies, { ...plan, maxBoxes: 1 }, {
      proveImpossible: () => "the whole backbone range violates minimum grade",
      materialize: () => null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("infeasible");
    expect(result.stats.coarseBoxes).toBe(1);
    expect(result.stats.refinedBoxes).toBe(0);
    expect(result.stats.boxesExamined).toBe(1);
  });

  it("keeps unpruned quarter-inch ranges unresolved when no route is produced", () => {
    const result = searchBoundedRanges(topologies, plan, {
      proveImpossible: () => undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("unresolved");
    if (result.status === "unresolved") expect(result.unresolvedBoxes).toBe(16);
  });

  it("keeps a checker-rejected candidate unresolved without a range proof", () => {
    const result = searchBoundedRanges(topologies, plan, {
      proveImpossible: () => undefined,
      materialize: () => ({ id: "candidate" }),
      verify: () => ({ accepted: false, reasons: ["minimum drain grade"] }),
    });

    expect(result.status).toBe("unresolved");
    if (result.status === "unresolved") expect(result.checkerReasons).toContain("minimum drain grade");
    expect(result.stats.checkerRejected).toBe(17); // one coarse box plus sixteen refined boxes
  });

  it("reports budget exhaustion rather than infeasible", () => {
    const result = searchBoundedRanges(topologies, { ...plan, maxBoxes: 2 }, {
      proveImpossible: () => undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("budget_exhausted");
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
