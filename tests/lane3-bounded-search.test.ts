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

  it("round-robins the coarse budget so a broad first topology cannot starve the next one", () => {
    const result = searchBoundedRanges([
      { id: "broad-first", dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 0, max: 4 }] }] },
      { id: "later", dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 0, max: 1 }] }] },
    ], { coarseStepIn: 1, finalStepIn: 0.25, maxBoxes: 2 }, {
      proveImpossible: () => undefined,
      materialize: (_box, topology) => topology.id === "later" ? { id: topology.id } : null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("feasible");
    if (result.status === "feasible") expect(result.topologyId).toBe("later");
    expect(result.stats.boxesExamined).toBe(2);
  });

  it("reserves budget to refine surviving coarse boxes before reporting a cap", () => {
    const result = searchBoundedRanges([{
      id: "broad",
      dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 0, max: 10 }] }],
    }], { coarseStepIn: 1, finalStepIn: 0.25, maxBoxes: 4 }, {
      proveImpossible: () => undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("budget_exhausted");
    expect(result.stats.coarseBoxes).toBe(2);
    expect(result.stats.refinedBoxes).toBe(2);
    if (result.status === "budget_exhausted") expect(result.unresolvedBoxes).toBeGreaterThan(0);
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
    // Independently list exact hundredths; do not duplicate the searcher's lattice algorithm.
    const xHundredths = [0, 25, 50, 75, 80, 120, 145];
    const zHundredths = [200, 225, 250, 275, 280, 300, 325, 330];
    const expected = xHundredths
      .flatMap((x) => zHundredths.map((z) => `${x},${z}`))
      .sort();
    expect(expected).toHaveLength(56);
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
                visited.push(`${Math.round(box["backbone.x"].min * 100)},${Math.round(box["branch.z"].min * 100)}`);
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

  it("sweeps a measured hole-center candidate point even when it is off the quarter-inch grid", () => {
    const result = searchBoundedRanges([{
      id: "hole-guided",
      dimensions: [{ id: "station", phase: "backbone", ranges: [{ min: 0, max: 1 }], candidatePoints: [0.37] }],
    }], plan, {
      proveImpossible: () => undefined,
      materialize: (box) => box.station.min === 0.37 ? { station: 0.37 } : null,
      verify: () => ({ accepted: true }),
    });
    expect(result.status).toBe("feasible");
    if (result.status === "feasible") expect(result.route.station).toBe(0.37);
  });

  it("checks ordered materialization alternatives at one geometry point", () => {
    const result = searchBoundedRanges([{
      id: "mod-variants",
      dimensions: [{ id: "station", phase: "backbone", ranges: [{ min: 0, max: 0 }] }],
    }], { coarseStepIn: 1, finalStepIn: 0.25, maxBoxes: 10 }, {
      proveImpossible: () => undefined,
      materialize: () => null,
      materializeAlternatives: () => [{ change: "rejected" }, { change: "accepted" }],
      verify: (route) => ({ accepted: route.change === "accepted", reasons: [route.change] }),
    });
    expect(result.status).toBe("feasible");
    if (result.status === "feasible") expect(result.route.change).toBe("accepted");
    expect(result.stats.candidateRoutes).toBe(2);
    expect(result.stats.checkerRejected).toBe(1);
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
      expect(result.unresolvedBoxes).toBe(24);
    }
  });

  it("does not materialize a zero-width coarse cell twice", () => {
    let calls = 0;
    const result = searchBoundedRanges([{
      id: "singleton",
      dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 0.5, max: 0.5 }] }],
    }], { coarseStepIn: 1, finalStepIn: 0.25, maxBoxes: 1 }, {
      proveImpossible: () => undefined,
      materialize: () => { calls++; return null; },
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("infeasible");
    expect(calls).toBe(1);
    expect(result.stats.boxesExamined).toBe(1);
    expect(result.stats.refinedBoxes).toBe(0);
  });

  it("does not let a pruned coarse cell pre-seed dedupe for a neighboring point", () => {
    const originalDimensions = [
      { id: "x", phase: "backbone" as const, ranges: [{ min: 0, max: 1 }, { min: 2, max: 2.5 }] },
      { id: "y", phase: "branch" as const, ranges: [{ min: 0, max: 0.25 }, { min: 0.75, max: 1 }, { min: 2, max: 2.5 }] },
    ];
    const expected = [75, 100, 200, 225, 250].flatMap((x) =>
      [0, 25, 75, 100, 200, 225, 250].map((y) => `${x},${y}`)).sort();

    for (const dimensionOrder of permutations(originalDimensions)) {
      const rangeOrders = dimensionOrder.map((dimension) => permutations(dimension.ranges));
      for (const xRanges of rangeOrders[dimensionOrder.findIndex((dimension) => dimension.id === "x")]) {
        for (const yRanges of rangeOrders[dimensionOrder.findIndex((dimension) => dimension.id === "y")]) {
          const dimensions = dimensionOrder.map((dimension) => ({
            ...dimension,
            ranges: dimension.id === "x" ? xRanges : yRanges,
          }));
          const visited: string[] = [];
          const result = searchBoundedRanges([{
            id: "prune-neighbor",
            dimensions,
          }], { coarseStepIn: 0.5, finalStepIn: 0.25, maxBoxes: 200 }, {
            proveImpossible: (box) => box.x.max <= 0.5 ? "left half is impossible" : undefined,
            materialize: (box) => {
              if (Object.values(box).every((range) => range.min === range.max)) {
                visited.push(`${Math.round(box.x.min * 100)},${Math.round(box.y.min * 100)}`);
              }
              return null;
            },
            verify: () => ({ accepted: true }),
          });

          expect(result.status).toBe("infeasible");
          expect(visited.sort()).toEqual(expected);
          expect(new Set(visited).size).toBe(35);
        }
      }
    }
  });

  it("keeps point dedupe scoped to each topology even when dimension IDs match", () => {
    const seenByTopology: Record<string, number[]> = { first: [], second: [] };
    const sameDimensions = [{ id: "x", phase: "backbone" as const, ranges: [{ min: 0, max: 0.5 }] }];
    const result = searchBoundedRanges([
      { id: "first", dimensions: sameDimensions },
      { id: "second", dimensions: sameDimensions },
    ], { coarseStepIn: 1, finalStepIn: 0.25, maxBoxes: 30 }, {
      proveImpossible: () => undefined,
      materialize: (box, topology) => {
        if (box.x.min === box.x.max) seenByTopology[topology.id].push(box.x.min);
        return topology.id === "second" && box.x.min === 0.25 && box.x.max === 0.25 ? { id: "second" } : null;
      },
      verify: () => ({ accepted: true }),
    });

    expect(result.status).toBe("feasible");
    if (result.status === "feasible") expect(result.topologyId).toBe("second");
    expect(seenByTopology.first).toEqual([0, 0.25, 0.5]);
    expect(seenByTopology.second).toEqual([0, 0.25]);
  });

  it("proves the main drain slope boundary at exactly 1/4 inch per foot", () => {
    const topology = (downstream: number): SearchTopology => ({
      id: "main-slope",
      dimensions: [
        { id: "run", phase: "backbone", ranges: [{ min: 48, max: 48 }] },
        { id: "downstream", phase: "backbone", ranges: [{ min: downstream, max: downstream }] },
      ],
      mainSlopeConstraints: [{
        id: "main",
        horizontalRunDimensionId: "run",
        downstreamElevationDimensionId: "downstream",
        upstreamElevationIn: 10,
        minimumSlopeInPerIn: 0.25 / 12,
      }],
    });
    const oracle = {
      proveImpossible: () => undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    };

    const atBoundary = searchBoundedRanges([topology(9)], { coarseStepIn: 1, finalStepIn: 0.25, maxBoxes: 4 }, oracle);
    const justBelow = searchBoundedRanges([topology(9.001)], { coarseStepIn: 1, finalStepIn: 0.25, maxBoxes: 4 }, oracle);
    expect(atBoundary.status).toBe("infeasible");
    expect(atBoundary.stats.rangesPruned).toBe(0);
    expect(justBelow.status).toBe("infeasible");
    expect(justBelow.stats.rangesPruned).toBe(1);
  });

  it("throws when a main slope rule references a missing dimension", () => {
    expect(() => searchBoundedRanges([{
      id: "broken-slope",
      dimensions: [{ id: "run", phase: "backbone", ranges: [{ min: 48, max: 48 }] }],
      mainSlopeConstraints: [{
        id: "main",
        horizontalRunDimensionId: "missing-run",
        downstreamElevationDimensionId: "missing-elevation",
        upstreamElevationIn: 10,
        minimumSlopeInPerIn: 0.25 / 12,
      }],
    }], plan, {
      proveImpossible: () => undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    })).toThrow("references missing dimension missing-run");
  });

  it("assigns a shared boundary to exactly one cell, including a cutoff on that point", () => {
    const visitFinalPoints = (maxBoxes: number) => {
      const points: number[] = [];
      const result = searchBoundedRanges([{
        id: "boundary-owner",
        dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 0, max: 1 }] }],
      }], { coarseStepIn: 0.5, finalStepIn: 0.5, maxBoxes }, {
        proveImpossible: () => undefined,
        materialize: (box) => {
          if (box.x.min === box.x.max) points.push(box.x.min);
          return null;
        },
        verify: () => ({ accepted: true }),
      });
      return { result, points };
    };

    const cutoff = visitFinalPoints(4);
    expect(cutoff.result.status).toBe("budget_exhausted");
    expect(cutoff.points).toEqual([0, 0.5]);
    if (cutoff.result.status === "budget_exhausted") expect(cutoff.result.unresolvedBoxes).toBe(1);

    const complete = visitFinalPoints(5);
    expect(complete.result.status).toBe("infeasible");
    expect(complete.points).toEqual([0, 0.5, 1]);
    expect(complete.points.filter((value) => value === 0.5)).toHaveLength(1);
  });

  it("pins shared-boundary ownership to the right cell, not the left", () => {
    const runWithPrunedCell = (prune: "left" | "right") => {
      const points: number[] = [];
      const result = searchBoundedRanges([{
        id: `ownership-${prune}`,
        dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 0, max: 1 }] }],
      }], { coarseStepIn: 0.5, finalStepIn: 0.5, maxBoxes: 10 }, {
        proveImpossible: (box) => {
          if (box.x.max - box.x.min > 0 && prune === "left" && box.x.max === 0.5) return "left cell pruned";
          if (box.x.max - box.x.min > 0 && prune === "right" && box.x.min === 0.5) return "right cell pruned";
          return undefined;
        },
        materialize: (box) => {
          if (box.x.min === box.x.max) points.push(box.x.min);
          return null;
        },
        verify: () => ({ accepted: true }),
      });
      expect(result.status).toBe("infeasible");
      return points;
    };
    expect(runWithPrunedCell("left")).toEqual([0.5, 1]);
    expect(runWithPrunedCell("right")).toEqual([0]);
  });

  it("normalizes overlapping allowed intervals before the point sweep", () => {
    const points: number[] = [];
    const result = searchBoundedRanges([{
      id: "overlapping-ranges",
      dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 0, max: 0.5 }, { min: 0.5, max: 1 }] }],
    }], { coarseStepIn: 1, finalStepIn: 0.5, maxBoxes: 10 }, {
      proveImpossible: () => undefined,
      materialize: (box) => {
        if (box.x.min === box.x.max) points.push(box.x.min);
        return null;
      },
      verify: () => ({ accepted: true }),
    });
    expect(result.status).toBe("infeasible");
    expect(points).toEqual([0, 0.5, 1]);
    expect(result.stats.refinedBoxes).toBe(3);
  });

  it("emits each shared coarse-cell boundary once without a dedupe backstop", () => {
    const points: number[] = [];
    const result = searchBoundedRanges([{
      id: "shared-cell-boundary",
      dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 0, max: 1 }] }],
    }], { coarseStepIn: 0.5, finalStepIn: 0.5, maxBoxes: 20 }, {
      proveImpossible: () => undefined,
      materialize: (box) => {
        if (box.x.min === box.x.max) points.push(box.x.min);
        return null;
      },
      verify: () => ({ accepted: true }),
    });
    expect(result.status).toBe("infeasible");
    expect(points).toEqual([0, 0.5, 1]);
    expect(points.filter((value) => value === 0.5)).toHaveLength(1);
  });

  it("matches seeded randomized brute force for non-grid, disjoint quarter-inch domains", () => {
    let seed = 0x51a7e;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x1_0000_0000;
    };
    // The reference enumerator uses integer hundredths and a literal 25-step
    // lattice, independently of the searcher's interval partition helpers.
    const pointsFor = (ranges: Array<{ min: number; max: number }>) => ranges.flatMap(({ min, max }) => {
      const lo = Math.round(min * 100);
      const hi = Math.round(max * 100);
      const values: number[] = [];
      for (let point = lo; point < hi; point += 25) values.push(point);
      if (!values.length || values.at(-1) !== hi) values.push(hi);
      return values;
    });

    for (let caseIndex = 0; caseIndex < 2000; caseIndex++) {
      const makeRanges = () => {
        const firstMin = 1 + Math.floor(random() * 35);
        const firstMax = firstMin + 1 + Math.floor(random() * 80);
        const secondMin = firstMax + 1 + Math.floor(random() * 20);
        const secondMax = secondMin + Math.floor(random() * 50);
        return [
          { min: firstMin / 100, max: firstMax / 100 },
          { min: secondMin / 100, max: secondMax / 100 },
        ];
      };
      const xRanges = makeRanges();
      const yRanges = makeRanges();
      const xValues = pointsFor(xRanges);
      const yValues = pointsFor(yRanges);
      const bruteRoutes = new Set<string>();
      for (const x100 of xValues) for (const y100 of yValues) {
        if ((x100 * 31 + y100 * 17 + caseIndex * 13) % 11 === 0) bruteRoutes.add(`${x100},${y100}`);
      }
      const visited: string[] = [];
      const result = searchBoundedRanges([{
        id: `randomized-fuzz-${caseIndex}`,
        dimensions: [
          { id: "x", phase: "backbone", ranges: xRanges },
          { id: "y", phase: "branch", ranges: yRanges },
        ],
      }], { coarseStepIn: 0.5, finalStepIn: 0.25, maxBoxes: 1000 }, {
        proveImpossible: () => undefined,
        materialize: (box) => {
          if (box.x.min !== box.x.max || box.y.min !== box.y.max) return null;
          const key = `${Math.round(box.x.min * 100)},${Math.round(box.y.min * 100)}`;
          visited.push(key);
          return bruteRoutes.has(key) ? { key } : null;
        },
        verify: () => ({ accepted: true }),
      });

      const expected = xValues.flatMap((x) => yValues.map((y) => `${x},${y}`)).sort();
      if (bruteRoutes.size === 0) expect(visited.sort(), `exhaustive lattice in case ${caseIndex}`).toEqual(expected);
      else expect(visited.every((point) => expected.includes(point)), `out-of-domain point in case ${caseIndex}`).toBe(true);
      expect(new Set(visited).size, `duplicate point in case ${caseIndex}`).toBe(visited.length);
      expect(result.status === "feasible", `feasibility mismatch in case ${caseIndex}`).toBe(bruteRoutes.size > 0);
      if (result.status === "feasible") expect(bruteRoutes.has(result.route.key)).toBe(true);
    }
  });

  it("validates every main-slope run-source and scalar branch", () => {
    const makeTopology = (constraint: NonNullable<SearchTopology["mainSlopeConstraints"]>[number]): SearchTopology => ({
      id: "slope-validation",
      dimensions: [
        { id: "run", phase: "backbone", ranges: [{ min: 48, max: 48 }] },
        { id: "downstream", phase: "backbone", ranges: [{ min: 9, max: 9 }] },
      ],
      mainSlopeConstraints: [constraint],
    });
    const base: NonNullable<SearchTopology["mainSlopeConstraints"]>[number] = {
      id: "main",
      horizontalRunDimensionId: "run",
      downstreamElevationDimensionId: "downstream",
      upstreamElevationIn: 10,
      minimumSlopeInPerIn: 0.25 / 12,
    };
    const runBoth = { ...base, horizontalRunIn: 48 };
    const runNeither = { ...base, horizontalRunDimensionId: undefined };
    const missingDownstream = { ...base, downstreamElevationDimensionId: "missing-downstream" };
    const nonFiniteElevation = { ...base, upstreamElevationIn: Number.NaN };
    const nonFiniteFixedRun = { ...base, horizontalRunDimensionId: undefined, horizontalRunIn: Number.NaN };
    const nonFiniteSlope = { ...base, minimumSlopeInPerIn: Number.POSITIVE_INFINITY };
    const nonPositiveSlopes = [0, -0.01].map((minimumSlopeInPerIn) => ({ ...base, minimumSlopeInPerIn }));
    const oracle = {
      proveImpossible: () => undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    };
    const assertInvalid = (constraint: NonNullable<SearchTopology["mainSlopeConstraints"]>[number], message: string) => {
      expect(() => searchBoundedRanges([makeTopology(constraint)], plan, oracle)).toThrow(message);
    };

    assertInvalid(runBoth, "exactly one horizontal run source");
    assertInvalid(runNeither, "exactly one horizontal run source");
    assertInvalid(missingDownstream, "references missing dimension missing-downstream");
    assertInvalid(nonFiniteElevation, "finite elevations");
    assertInvalid(nonFiniteFixedRun, "finite horizontal run");
    assertInvalid(nonFiniteSlope, "finite elevations and a positive minimum slope");
    for (const nonPositiveSlope of nonPositiveSlopes) assertInvalid(nonPositiveSlope, "positive minimum slope");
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

  it("returns the lowest-cost accepted route when a cost is supplied", () => {
    const priced: SearchTopology[] = [
      { id: "expensive", dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 0, max: 0 }] }] },
      { id: "cheap", dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 1, max: 1 }] }] },
    ];
    const oracle = {
      proveImpossible: () => undefined,
      materialize: (_box: { [id: string]: { min: number; max: number } }, topology: SearchTopology) => ({ id: topology.id }),
      verify: () => ({ accepted: true }),
    };
    const first = searchBoundedRanges(priced, plan, oracle);
    expect(first.status).toBe("feasible");
    if (first.status === "feasible") expect(first.route.id).toBe("expensive");
    const ranked = searchBoundedRanges(priced, plan, { ...oracle, cost: (route) => route.id === "cheap" ? 3 : 9 });
    expect(ranked.status).toBe("feasible");
    if (ranked.status === "feasible") {
      expect(ranked.route.id).toBe("cheap");
      expect(ranked.optimizationComplete).toBe(true);
    }
    expect(ranked.stats.boxesExamined).toBe(2);
  });

  it("keeps a feasible incumbent when the box budget cuts off a cheaper route", () => {
    const priced: SearchTopology[] = [
      { id: "expensive", dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 0, max: 0 }] }] },
      { id: "cheap", dimensions: [{ id: "x", phase: "backbone", ranges: [{ min: 1, max: 1 }] }] },
    ];
    const result = searchBoundedRanges(priced, { ...plan, maxBoxes: 1 }, {
      proveImpossible: () => undefined,
      materialize: (_box, topology) => ({ id: topology.id }),
      verify: () => ({ accepted: true }),
      cost: (route) => route.id === "cheap" ? 1 : 20,
    });
    expect(result.status).toBe("feasible");
    if (result.status !== "feasible") return;
    expect(result.route.id).toBe("expensive");
    expect(result.optimizationComplete).toBe(false);
    expect(result.unresolvedBoxes).toBeGreaterThan(0);
    expect(result.stats.boxesExamined).toBe(1);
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

  it("coarse-first sweep returns incumbents but never promotes coarse misses to infeasible", () => {
    const accepted = searchBoundedRanges(topologies, { ...plan, coarseOnly: true }, {
      proveImpossible: () => undefined,
      materialize: (box) => ({ y: box["backbone.mainY"] }),
      verify: () => ({ accepted: true }),
      cost: () => 1,
    });
    expect(accepted.status).toBe("feasible");
    if (accepted.status === "feasible") {
      expect(accepted.optimizationComplete).toBe(false);
      expect(accepted.unresolvedBoxes).toBeGreaterThan(0);
    }
    const noCoarseHit = searchBoundedRanges(topologies, { ...plan, coarseOnly: true }, {
      proveImpossible: (box) => Object.values(box).every((range) => range.max - range.min <= 0.25)
        ? "quarter-inch obstruction" : undefined,
      materialize: () => null,
      verify: () => ({ accepted: true }),
    });
    expect(noCoarseHit.status).toBe("unresolved");
    if (noCoarseHit.status === "unresolved") expect(noCoarseHit.unresolvedBoxes).toBeGreaterThan(0);
  });
});
