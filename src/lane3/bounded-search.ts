import { intervalUnion, partitionIntervals, type Interval } from "./ranges";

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
  /** Find one concrete candidate in the box, or null if none is currently known. */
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
  | { status: "infeasible"; stats: SearchStats; blockingReasons: string[] }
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

/**
 * Search backbone ranges before branch ranges. The range oracle may prune only
 * with a proof that covers the entire box. Concrete routes pass a separate
 * verifier. A missed candidate never becomes an infeasibility result: any
 * unpruned final-resolution box makes the result unresolved.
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

  const runPass = (step: number, refined: boolean): { route?: Route; topologyId?: string; verification?: VerificationResult } => {
    for (const topology of topologies) {
      const dimensions = orderedDimensions(topology.dimensions);
      for (const box of boxesFor(dimensions, step)) {
        if (stats.boxesExamined >= plan.maxBoxes) {
          exhausted = true;
          unresolvedBoxes++;
          return {};
        }
        stats.boxesExamined++;
        if (refined) stats.refinedBoxes++;
        else stats.coarseBoxes++;

        const proof = oracle.proveImpossible(box, topology);
        if (proof) {
          stats.rangesPruned++;
          blockingReasons.add(proof);
          continue;
        }

        const candidate = oracle.materialize(box, topology);
        if (candidate !== null) {
          stats.candidateRoutes++;
          const checked = oracle.verify(candidate);
          if (checked.accepted) return { route: candidate, topologyId: topology.id, verification: checked };
          stats.checkerRejected++;
          for (const reason of checked.reasons ?? []) checkerReasons.add(reason);
        }
        // The box may contain a solution that this materializer did not find.
        unresolvedBoxes++;
      }
    }
    return {};
  };

  const coarse = runPass(plan.coarseStepIn, false);
  if (coarse.route !== undefined) {
    return { status: "feasible", topologyId: coarse.topologyId!, route: coarse.route, verification: coarse.verification!, stats };
  }
  if (exhausted) {
    return { status: "budget_exhausted", stats, unresolvedBoxes, checkerReasons: [...checkerReasons] };
  }

  // The refined pass revisits the original full domains at final resolution.
  unresolvedBoxes = 0;
  const refined = runPass(plan.finalStepIn, true);
  if (refined.route !== undefined) {
    return { status: "feasible", topologyId: refined.topologyId!, route: refined.route, verification: refined.verification!, stats };
  }
  if (exhausted) {
    return { status: "budget_exhausted", stats, unresolvedBoxes, checkerReasons: [...checkerReasons] };
  }
  if (unresolvedBoxes > 0) {
    return { status: "unresolved", stats, unresolvedBoxes, checkerReasons: [...checkerReasons] };
  }
  return { status: "infeasible", stats, blockingReasons: [...blockingReasons] };
}

/** Exact bounds for a range cell; useful to require a lower bound in a sound prune. */
export function intervalContains(outer: Interval, inner: Interval): boolean {
  return outer.min <= inner.min + EPS && outer.max + EPS >= inner.max;
}
