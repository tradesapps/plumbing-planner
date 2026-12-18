import { intervalUnion, partitionIntervals, type Interval } from "./ranges";
import { proveMainSlopeImpossible, type MainSlopeConstraint } from "./main-slope-proof";

export type SearchPhase = "backbone" | "branch";

export interface SearchDimension {
  id: string;
  phase: SearchPhase;
  ranges: Interval[];
  /** Geometry-critical candidate coordinates, such as measured hole centers. */
  candidatePoints?: number[];
}

export type RangeBox = Record<string, Interval>;

export interface SearchTopology {
  id: string;
  dimensions: SearchDimension[];
  /** Plumbing grade bounds applied automatically by the search kernel. */
  mainSlopeConstraints?: MainSlopeConstraint[];
  /** Topology-specific connection tree or other candidate data for the oracle. */
  data?: unknown;
  /** Try one explicit geometric anchor per coarse cell as an early witness; the full box is still refined on failure. */
  useCoarseAnchors?: boolean;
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
  /** Checker outcome for an accepted route; needs_review is preserved. */
  status?: "screened" | "needs_review";
  reasons?: string[];
  /** Rules the checker cannot determine, separate from hard violations. */
  unsupportedReasons?: string[];
  warnings?: string[];
}

export interface BoundedSearchOracle<Route> {
  /** Return a reason only when the whole box is proven impossible. */
  proveImpossible(box: RangeBox, topology: SearchTopology): string | undefined;
  /**
   * Find a concrete candidate in the box. For a singleton final-grid box,
   * null means no route exists at that assignment in the declared candidate
   * model. A coarse box may be tried at an explicit anchor and/or midpoint;
   * null only means those witnesses failed, so the original box is refined.
   */
  materialize(box: RangeBox, topology: SearchTopology): Route | null;
  /** Optional ordered variants for the same geometry point, such as priced physical changes. */
  materializeAlternatives?(box: RangeBox, topology: SearchTopology): Route[];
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
  /** Candidate geometry passed hard checks, but only unsupported rules blocked acceptance. */
  | { status: "unsupported"; stats: SearchStats; unsupportedRules: string[] }
  /** Reserved for future modes that cannot exhaustively evaluate their final domain. */
  | { status: "unresolved"; stats: SearchStats; unresolvedBoxes: number; checkerReasons: string[] }
  /** In the coarse phase this is a lower bound; in the point phase it is exact. */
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
    if (dimension.candidatePoints?.some((value) => !Number.isFinite(value))) {
      throw new Error(`Search dimension ${dimension.id} has a non-finite candidate point`);
    }
    normalizedDimensions.push({ ...dimension, ranges: normalized,
      ...(dimension.candidatePoints ? { candidatePoints: [...new Set(dimension.candidatePoints)] } : {}) });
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

/** Pick one legal witness coordinate inside a coarse cell, preferring explicit anchors. */
function coarseCandidateBox(dimensions: SearchDimension[], box: RangeBox): RangeBox {
  const candidate: RangeBox = {};
  for (const dimension of dimensions) {
    const cell = box[dimension.id];
    if (!cell) continue;
    const midpoint = (cell.min + cell.max) / 2;
    const anchors = (dimension.candidatePoints ?? []).filter((value) =>
      value >= cell.min - EPS && value <= cell.max + EPS &&
      dimension.ranges.some((range) => value >= range.min - EPS && value <= range.max + EPS));
    const value = anchors.length
      ? anchors.reduce((best, next) => Math.abs(next - midpoint) < Math.abs(best - midpoint) ? next : best, anchors[0])
      : midpoint;
    candidate[dimension.id] = { min: value, max: value };
  }
  return candidate;
}

function *valuesForDimension(
  dimension: SearchDimension,
  cell: Interval,
  step: number,
): Generator<number> {
  const emitted = new Set<number>();
  for (const value of dimension.candidatePoints ?? []) {
    const range = dimension.ranges.find((candidate) => value >= candidate.min - EPS && value <= candidate.max + EPS);
    if (!range || value < cell.min - EPS || value > cell.max + EPS) continue;
    if (Math.abs(value - cell.max) <= EPS && cell.max < range.max - EPS) continue;
    const normalized = Number(value.toFixed(9));
    if (emitted.has(normalized)) continue;
    emitted.add(normalized);
    yield normalized;
  }
  for (const range of dimension.ranges) {
    const emit = function *(value: number): Generator<number> {
      if (value < cell.min - EPS || value > cell.max + EPS) return;
      // Coarse cells are closed intervals. Give a shared boundary to the cell
      // on its right so each final-grid point belongs to exactly one cell.
      if (Math.abs(value - cell.max) <= EPS && cell.max < range.max - EPS) return;
      const normalized = Number(value.toFixed(9));
      if (emitted.has(normalized)) return;
      emitted.add(normalized);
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

function countCoarseCells(range: Interval, step: number): number {
  return partitionIntervals([range], step).length;
}

function countCoarseBoxes(dimensions: SearchDimension[], step: number): number {
  return dimensions.reduce((product, dimension) => product *
    dimension.ranges.reduce((sum, range) => sum + countCoarseCells(range, step), 0), 1);
}

function countPointValues(dimension: SearchDimension, cell: Interval, step: number): number {
  return [...valuesForDimension(dimension, cell, step)].length;
}

function countPointBoxes(dimensions: SearchDimension[], parent: RangeBox, step: number): number {
  return dimensions.reduce((product, dimension) => {
    const cell = parent[dimension.id];
    if (!cell) throw new Error(`Parent range is missing search dimension ${dimension.id}`);
    return product * countPointValues(dimension, cell, step);
  }, 1);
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
  const unsupportedRules = new Set<string>();
  let sawUnsupportedOnlyCandidate = false;
  let unresolvedBoxes = 0;
  const refinementQueue: Array<{ topology: SearchTopology; dimensions: SearchDimension[]; box: RangeBox }> = [];
  const prepared = topologies.map((topology) => {
    const dimensions = orderedDimensions(topology.dimensions);
    const ids = new Set(dimensions.map((dimension) => dimension.id));
    for (const constraint of topology.mainSlopeConstraints ?? []) {
      const hasRunDimension = constraint.horizontalRunDimensionId !== undefined;
      const hasFixedRun = constraint.horizontalRunIn !== undefined;
      if (hasRunDimension === hasFixedRun) {
        throw new Error(`Main slope constraint ${constraint.id} must specify exactly one horizontal run source`);
      }
      if (hasFixedRun && !Number.isFinite(constraint.horizontalRunIn)) {
        throw new Error(`Main slope constraint ${constraint.id} must have a finite horizontal run`);
      }
      if (hasRunDimension && !ids.has(constraint.horizontalRunDimensionId!)) {
        throw new Error(`Main slope constraint ${constraint.id} references missing dimension ${constraint.horizontalRunDimensionId}`);
      }
      if (!ids.has(constraint.downstreamElevationDimensionId)) {
        throw new Error(`Main slope constraint ${constraint.id} references missing dimension ${constraint.downstreamElevationDimensionId}`);
      }
      if (!Number.isFinite(constraint.upstreamElevationIn) || !Number.isFinite(constraint.minimumSlopeInPerIn) || constraint.minimumSlopeInPerIn <= 0) {
        throw new Error(`Main slope constraint ${constraint.id} must have finite elevations and a positive minimum slope`);
      }
    }
    return { topology, dimensions, coarseTotal: countCoarseBoxes(dimensions, plan.coarseStepIn) };
  });
  const totalCoarseBoxes = prepared.reduce((sum, entry) => sum + entry.coarseTotal, 0);
  let coarseBoxesProcessed = 0;

  const visit = (topology: SearchTopology, box: RangeBox, dimensions: SearchDimension[], refined: boolean): {
    accepted?: { route: Route; verification: VerificationResult };
    provenImpossible: boolean;
  } => {
    stats.boxesExamined++;
    if (refined) stats.refinedBoxes++;
    else stats.coarseBoxes++;

    const proof = proveMainSlopeImpossible(box, topology.mainSlopeConstraints ?? []) ?? oracle.proveImpossible(box, topology);
    if (proof) {
      stats.rangesPruned++;
      blockingReasons.add(proof);
      return { provenImpossible: true };
    }

    const candidateBoxes = !refined && topology.useCoarseAnchors
      ? [coarseCandidateBox(dimensions, box), box]
      : [box];
    const attempted = new Set<string>();
    for (const candidateBox of candidateBoxes) {
      const key = Object.keys(candidateBox).sort().map((id) => `${id}:${candidateBox[id].min}:${candidateBox[id].max}`).join("|");
      if (attempted.has(key)) continue;
      attempted.add(key);
      const candidates = oracle.materializeAlternatives
        ? oracle.materializeAlternatives(candidateBox, topology)
        : [oracle.materialize(candidateBox, topology)].filter((candidate): candidate is Route => candidate !== null);
      for (const candidate of candidates) {
        stats.candidateRoutes++;
        const checked = oracle.verify(candidate);
        if (checked.accepted) return { accepted: { route: candidate, verification: checked }, provenImpossible: false };
        stats.checkerRejected++;
        for (const reason of checked.reasons ?? []) checkerReasons.add(reason);
        for (const reason of checked.unsupportedReasons ?? []) unsupportedRules.add(reason);
        if (!(checked.reasons?.length) && !!checked.unsupportedReasons?.length) sawUnsupportedOnlyCandidate = true;
      }
    }
    // The point has been exhaustively attempted at the declared final resolution.
    return { provenImpossible: false };
  };

  // Visit coarse cells round-robin across topologies. A broad first topology
  // must not consume the whole budget before later, potentially much smaller
  // topology families receive any candidate evaluations.
  const coarseQueues = prepared.map(({ topology, dimensions }) => ({
    topology, dimensions, boxes: boxesFor(dimensions, plan.coarseStepIn)[Symbol.iterator](),
  }));
  let activeQueues = coarseQueues;
  while (activeQueues.length) {
    const nextRound: typeof activeQueues = [];
    for (const queued of activeQueues) {
      const next = queued.boxes.next();
      if (next.done) continue;
      nextRound.push(queued);
      if (stats.boxesExamined >= plan.maxBoxes) {
        unresolvedBoxes = totalCoarseBoxes - coarseBoxesProcessed + refinementQueue.reduce(
          (sum, cell) => sum + countPointBoxes(cell.dimensions, cell.box, plan.finalStepIn), 0);
        return { status: "budget_exhausted", stats, unresolvedBoxes, checkerReasons: [...checkerReasons] };
      }
      const outcome = visit(queued.topology, next.value, queued.dimensions, false);
      coarseBoxesProcessed++;
      if (outcome.accepted) {
        return { status: "feasible", topologyId: queued.topology.id, ...outcome.accepted, stats };
      }
      if (!outcome.provenImpossible && Object.values(next.value).some((cell) => cell.max - cell.min > EPS)) {
        refinementQueue.push({ topology: queued.topology, dimensions: queued.dimensions, box: next.value });
      }
    }
    activeQueues = nextRound;
  }

  const totalRefinementPoints = refinementQueue.reduce(
    (sum, queued) => sum + countPointBoxes(queued.dimensions, queued.box, plan.finalStepIn), 0);
  let refinementPointsProcessed = 0;
  for (const queued of refinementQueue) {
    for (const box of pointBoxesFor(queued.dimensions, queued.box, plan.finalStepIn)) {
      if (stats.boxesExamined >= plan.maxBoxes) {
        unresolvedBoxes = totalRefinementPoints - refinementPointsProcessed;
        return { status: "budget_exhausted", stats, unresolvedBoxes, checkerReasons: [...checkerReasons] };
      }
      const outcome = visit(queued.topology, box, queued.dimensions, true);
      refinementPointsProcessed++;
      if (outcome.accepted) {
        return { status: "feasible", topologyId: queued.topology.id, ...outcome.accepted, stats };
      }
    }
  }

  const allBlockingReasons = new Set([...blockingReasons, ...checkerReasons]);
  if (sawUnsupportedOnlyCandidate) {
    return { status: "unsupported", stats, unsupportedRules: [...unsupportedRules] };
  }
  if (!allBlockingReasons.size) allBlockingReasons.add(`No route was found at the exhaustive ${plan.finalStepIn}-inch coordinate resolution in the declared candidate model.`);
  return { status: "infeasible", stats, resolutionIn: plan.finalStepIn, blockingReasons: [...allBlockingReasons] };
}

/** Exact bounds for a range cell; useful to require a lower bound in a sound prune. */
export function intervalContains(outer: Interval, inner: Interval): boolean {
  return outer.min <= inner.min + EPS && outer.max + EPS >= inner.max;
}
