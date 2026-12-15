import { intervalUnion, partitionIntervals, type Interval } from "./ranges";
import { proveMainSlopeImpossible, type MainSlopeConstraint } from "./main-slope-proof";

export type SearchPhase = "backbone" | "branch";

export interface SearchDimension {
  id: string;
  phase: SearchPhase;
  ranges: Interval[];
}

export type RangeBox = Record<string, Interval>;

export interface SearchTopology {
  id: string;
  dimensions: SearchDimension[];
  /** Plumbing grade bounds applied automatically by the search kernel. */
  mainSlopeConstraints?: MainSlopeConstraint[];
  /** Topology-specific connection tree or other candidate data for the oracle. */
  data?: unknown;
}

export interface SearchPlan {
  /** Early pass that finds broad, easy layouts quickly. */
  coarseStepIn: number;
  /** User-selected final resolution; plumbing study currently uses 1/4 inch. */
  finalStepIn: number;
  maxBoxes: number;
}

export interface VerificationResult {
  accepted: boolean;
  reasons?: string[];
  warnings?: string[];
}

export interface BoundedSearchOracle<Route> {
  /** Return a reason only when the whole box is proven impossible. */
  proveImpossible(box: RangeBox, topology: SearchTopology): string | undefined;
  /**
   * Find a concrete candidate in the box. For a singleton final-grid box,
   * null means no route exists at that assignment in the declared candidate
   * model; for a coarse box, null means only that its midpoint yielded none.
   */
  materialize(box: RangeBox, topology: SearchTopology): Route | null;
  /** Run the independent checker on a concrete candidate. */
  verify(route: Route): VerificationResult;
}

export interface SearchStats {
  boxesExamined: number;
  rangesPruned: number;
  candidateRoutes: number;
  checkerRejected: number;
  coarseBoxes: number;
  refinedBoxes: number;
}

export type BoundedSearchResult<Route> =
  | { status: "feasible"; topologyId: string; route: Route; verification: VerificationResult; stats: SearchStats }
  /** No route in the declared candidate model at the stated point resolution. */
  | { status: "infeasible"; stats: SearchStats; resolutionIn: number; blockingReasons: string[] }
  /** Reserved for future modes that cannot exhaustively evaluate their final domain. */
  | { status: "unresolved"; stats: SearchStats; unresolvedBoxes: number; checkerReasons: string[] }
  | { status: "budget_exhausted"; stats: SearchStats; unresolvedBoxes: number; checkerReasons: string[] };

const EPS = 1e-9;

function orderedDimensions(dimensions: SearchDimension[]): SearchDimension[] {
  const ids = new Set<string>();
  const normalizedDimensions: SearchDimension[] = [];
  for (const dimension of dimensions) {
    if (!dimension.id || ids.has(dimension.id)) throw new Error("Search dimension IDs must be non-empty and unique");
    ids.add(dimension.id);
    const normalized = intervalUnion(dimension.ranges);
    if (!normalized.length) throw new Error(`Search dimension ${dimension.id} has no feasible range`);
    normalizedDimensions.push({ ...dimension, ranges: normalized });
  }
  return normalizedDimensions.sort((a, b) => {
    if (a.phase !== b.phase) return a.phase === "backbone" ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

function *boxesFor(
  dimensions: SearchDimension[],
  step: number,
): Generator<RangeBox> {
  const box: RangeBox = {};
  function *walk(index: number): Generator<RangeBox> {
    if (index === dimensions.length) {
      yield { ...box };
      return;
    }
    const dimension = dimensions[index];
    for (const cell of partitionIntervals(dimension.ranges, step)) {
      box[dimension.id] = cell;
      yield* walk(index + 1);
    }
    delete box[dimension.id];
  }
  yield* walk(0);
}

function *valuesForDimension(
  dimension: SearchDimension,
  cell: Interval,
  step: number,
): Generator<number> {
  const seen = new Set<number>();
  for (const range of dimension.ranges) {
    const emit = function *(value: number): Generator<number> {
      if (value < cell.min - EPS || value > cell.max + EPS) return;
      const normalized = Number(value.toFixed(9));
      if (seen.has(normalized)) return;
      seen.add(normalized);
      yield normalized;
    };
    yield* emit(range.min);
    for (let index = 1; ; index++) {
      const value = range.min + index * step;
      if (value >= range.max - EPS) break;
      yield* emit(value);
    }
    if (range.max > range.min + EPS) yield* emit(range.max);
  }
}

/** Enumerate the final lattice, anchored at each original allowed interval. */
function *pointBoxesFor(
  dimensions: SearchDimension[],
  parent: RangeBox,
  step: number,
): Generator<RangeBox> {
  const point: RangeBox = {};
  function *walk(index: number): Generator<RangeBox> {
    if (index === dimensions.length) {
      yield { ...point };
      return;
    }
    const dimension = dimensions[index];
    const cell = parent[dimension.id];
    if (!cell) throw new Error(`Parent range is missing search dimension ${dimension.id}`);
    for (const value of valuesForDimension(dimension, cell, step)) {
      point[dimension.id] = { min: value, max: value };
      yield* walk(index + 1);
    }
    delete point[dimension.id];
  }
  yield* walk(0);
}

/**
 * Search backbone ranges before branch ranges. A range oracle may prune only
 * with a proof that covers the whole box. Unresolved coarse boxes are swept at
 * the final lattice, and every concrete route passes the independent checker.
 * At a singleton point, materialize() returning null means no route exists at
 * that assignment in the declared candidate model. The result is infeasible
 * only after every final point was checked or soundly pruned; a budget cutoff
 * remains budget_exhausted.
 */
export function searchBoundedRanges<Route>(
  topologies: SearchTopology[],
  plan: SearchPlan,
  oracle: BoundedSearchOracle<Route>,
): BoundedSearchResult<Route> {
  if (!Number.isFinite(plan.coarseStepIn) || plan.coarseStepIn <= 0 ||
      !Number.isFinite(plan.finalStepIn) || plan.finalStepIn <= 0 ||
      !Number.isSafeInteger(plan.maxBoxes) || plan.maxBoxes <= 0) {
    throw new RangeError("Search steps and box budget must be positive finite values");
  }
  if (plan.finalStepIn > plan.coarseStepIn + EPS) {
    throw new RangeError("Final search resolution may not be coarser than the initial pass");
  }
  if (!topologies.length) throw new Error("At least one topology must be searched");
  const topologyIds = new Set<string>();
  for (const topology of topologies) {
    if (!topology.id || topologyIds.has(topology.id)) throw new Error("Topology IDs must be non-empty and unique");
    topologyIds.add(topology.id);
  }

  const stats: SearchStats = {
    boxesExamined: 0,
    rangesPruned: 0,
    candidateRoutes: 0,
    checkerRejected: 0,
    coarseBoxes: 0,
    refinedBoxes: 0,
  };
  const blockingReasons = new Set<string>();
  const checkerReasons = new Set<string>();
  let unresolvedBoxes = 0;
  let exhausted = false;
  const refinementQueue: Array<{ topology: SearchTopology; dimensions: SearchDimension[]; box: RangeBox }> = [];

  const visit = (topology: SearchTopology, box: RangeBox, refined: boolean): {
    accepted?: { route: Route; verification: VerificationResult };
    provenImpossible: boolean;
  } => {
    if (stats.boxesExamined >= plan.maxBoxes) {
      exhausted = true;
      unresolvedBoxes++;
      return { provenImpossible: false };
    }
    stats.boxesExamined++;
    if (refined) stats.refinedBoxes++;
    else stats.coarseBoxes++;

    const proof = proveMainSlopeImpossible(box, topology.mainSlopeConstraints ?? []) ?? oracle.proveImpossible(box, topology);
    if (proof) {
      stats.rangesPruned++;
      blockingReasons.add(proof);
      return { provenImpossible: true };
    }

    const candidate = oracle.materialize(box, topology);
    if (candidate !== null) {
      stats.candidateRoutes++;
      const checked = oracle.verify(candidate);
      if (checked.accepted) return { accepted: { route: candidate, verification: checked }, provenImpossible: false };
      stats.checkerRejected++;
      for (const reason of checked.reasons ?? []) checkerReasons.add(reason);
    }
    // The point has been exhaustively attempted at the declared final resolution.
    return { provenImpossible: false };
  };

  for (const topology of topologies) {
    const dimensions = orderedDimensions(topology.dimensions);
    for (const box of boxesFor(dimensions, plan.coarseStepIn)) {
      const outcome = visit(topology, box, false);
      if (outcome.accepted) {
        return { status: "feasible", topologyId: topology.id, ...outcome.accepted, stats };
      }
      if (exhausted) return { status: "budget_exhausted", stats, unresolvedBoxes, checkerReasons: [...checkerReasons] };
      if (!outcome.provenImpossible) refinementQueue.push({ topology, dimensions, box });
    }
  }

  const visitedPoints = new Map<string, Set<string>>();
  for (const queued of refinementQueue) {
    const pointKeys = visitedPoints.get(queued.topology.id) ?? new Set<string>();
    visitedPoints.set(queued.topology.id, pointKeys);
    for (const box of pointBoxesFor(queued.dimensions, queued.box, plan.finalStepIn)) {
      const key = queued.dimensions.map((dimension) => `${dimension.id}=${box[dimension.id].min.toFixed(9)}`).join(";");
      if (pointKeys.has(key)) continue;
      pointKeys.add(key);
      const outcome = visit(queued.topology, box, true);
      if (outcome.accepted) {
        return { status: "feasible", topologyId: queued.topology.id, ...outcome.accepted, stats };
      }
      if (exhausted) return { status: "budget_exhausted", stats, unresolvedBoxes, checkerReasons: [...checkerReasons] };
    }
  }

  const allBlockingReasons = new Set([...blockingReasons, ...checkerReasons]);
  if (!allBlockingReasons.size) allBlockingReasons.add(`No route was found at the exhaustive ${plan.finalStepIn}-inch coordinate resolution in the declared candidate model.`);
  return { status: "infeasible", stats, resolutionIn: plan.finalStepIn, blockingReasons: [...allBlockingReasons] };
}

/** Exact bounds for a range cell; useful to require a lower bound in a sound prune. */
export function intervalContains(outer: Interval, inner: Interval): boolean {
  return outer.min <= inner.min + EPS && outer.max + EPS >= inner.max;
}
