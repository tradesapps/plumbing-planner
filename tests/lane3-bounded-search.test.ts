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

function permutations<T>(items: T[]): T[][] {
  if (items.length < 2) return [items];
  return items.flatMap((item, index) => permutations(items.filter((_value, at) => at !== index).map((value) => value))
    .map((rest) => [item, ...rest]));
}

function lattice(range: { min: number; max: number }, step: number): number[] {
  const points = [range.min];
  for (let index = 1; ; index++) {
    const value = range.min + index * step;
    if (value >= range.max - 1e-9) break;
    points.push(Number(value.toFixed(9)));
  }
  if (range.max > range.min + 1e-9) points.push(range.max);
  return points;
}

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

  it("covers the full disjoint-range lattice exactly once across dimension and range permutations", () => {
    const originalDimensions = [
      { id: "backbone.x", phase: "backbone" as const, ranges: [{ min: 0, max: 0.8 }, { min: 1.2, max: 1.45 }] },
      { id: "branch.z", phase: "branch" as const, ranges: [{ min: 2, max: 2.8 }, { min: 3, max: 3.3 }] },
    ];
    const expected = lattice(originalDimensions[0].ranges[0], 0.25)
      .concat(lattice(originalDimensions[0].ranges[1], 0.25))
      .flatMap((x) => lattice(originalDimensions[1].ranges[0], 0.25)
        .concat(lattice(originalDimensions[1].ranges[1], 0.25))
        .map((z) => `${x.toFixed(3)},${z.toFixed(3)}`))
      .sort();
    const rangeOrders = originalDimensions.map((dimension) => permutations(dimension.ranges));

    for (const dimensionOrder of permutations(originalDimensions)) {
      for (const firstRanges of rangeOrders[0]) {
        for (const secondRanges of rangeOrders[1]) {
          const dimensions = dimensionOrder.map((dimension) => ({
            ...dimension,
            ranges: dimension.id === "backbone.x" ? firstRanges : secondRanges,
          }));
          const visited: string[] = [];
          const result = searchBoundedRanges([{
            id: "permutation-case",
            dimensions,
          }], { coarseStepIn: 0.5, finalStepIn: 0.25, maxBoxes: 1000 }, {
            proveImpossible: () => undefined,
            materialize: (box) => {
              if (Object.values(box).every((range) => range.min === range.max)) {
                visited.push(`${box["backbone.x"].min.toFixed(3)},${box["branch.z"].min.toFixed(3)}`);
              }
              return null;
            },
            verify: () => ({ accepted: true }),
          });

          expect(result.status).toBe("infeasible");
          expect(visited.sort()).toEqual(expected);
          expect(new Set(visited).size).toBe(expected.length);
          if (result.status === "infeasible") expect(result.stats.refinedBoxes).toBe(expected.length);
        }
      }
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
