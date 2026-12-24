import type { StationExclusion } from "./station-reach";
import { intervalUnion, partitionIntervals, type Interval } from "./ranges";
import { proveMainSlopeImpossible, type MainSlopeConstraint } from "./main-slope-proof";

export type SearchPhase = "backbone" | "branch";

export interface SearchDimension {
  id: string;
  phase: SearchPhase;
  ranges: Interval[];
  /** Geometry-critical candidate coordinates, such as measured hole centers. */
  candidatePoints?: number[];
  /** Preserve a common lattice across projected, off-grid fitting limits. */
  gridOrigin?: number;
  /** Fixed-main chain in flow order. The first gap is already in its domain. */
  station?: { index: number; minGap: number; exclude?: (cell: Interval) => StationExclusion | undefined };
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
  /** Stop after evaluating the coarse lattice; never claim fine-resolution infeasibility. */
  coarseOnly?: boolean;
  /** After this many coarse probes and a witness, prioritize its cell and
   * sweep its coupled station grid. Remaining work stays unresolved. */
  refineWitnessAfter?: number;
  /** Continue past the witness grid into the rest of the queued product. */
  continueAfterWitness?: boolean;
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
   * model; for a coarse box, null means only that the sampled assignment yielded none.
   */
  materialize(box: RangeBox, topology: SearchTopology): Route | null;
  /** Optional ordered variants for the same geometry point, such as priced physical changes. */
  materializeAlternatives?(box: RangeBox, topology: SearchTopology): Route[];
  /** Run the independent checker on a concrete candidate. */
  verify(route: Route): VerificationResult;
  /**
   * When supplied, the search keeps every accepted route and returns the
   * best ranked route instead of stopping at the first one. Costs must be comparable
   * across the routes in this call.
   */
  cost?(route: Route): number;
  /** Optional engineering priorities ahead of price, applied to verified witnesses. */
  compare?(candidate: Route, incumbent: Route): number;
}

export interface SearchStats {
  boxesExamined: number;
  /** Visited boxes rejected by proof, including coarse and singleton boxes. */
  rangesPruned: number;
  /** Whole coarse boxes included in rangesPruned. */
  coarseRangesPruned?: number;
  /** Additional predecessor intervals skipped before any point visit. */
  stationIntervalsPruned?: number;
  /** Disjoint full-grid tuples excluded by those intervals. */
  stationPointsPruned?: number;
  /** Axis exclusions before visiting products. Count the first failing
   * axis, then any newly unreachable suffix in station order. */
  coarseExcluded?: Exclusions;
  /** Whole products excluded by chain spacing after the individual axes. */
  coarseStationOrderPruned?: number;
  refinedExcluded?: Exclusions;
  candidateRoutes: number;
  checkerRejected: number;
  coarseBoxes: number;
  refinedBoxes: number;
  /** Tuples varying at least two stations from the first point visited in their cell. */
  coupledBoxes?: number;
  /** Station cells with at least one visited tuple, including completed cells. */
  stationCellsStarted?: number;
  stationCellsCompleted?: number;
  /** Coupled points and all refined networks outside the winning cell of its topology. */
  otherCellCoupledBoxes?: number;
  otherCellNetworks?: number;
}

export type BoundedSearchResult<Route> =
  | { status: "feasible"; topologyId: string; route: Route; verification: VerificationResult; stats: SearchStats;
      /** False when a cost comparison stopped at maxBoxes with an incumbent still in hand. */
      optimizationComplete: boolean;
      /** Boxes not compared after the incumbent was kept. Present only when optimization stopped early. */
      unresolvedBoxes?: number }
  /** No route in the declared candidate model at the stated point resolution. */
  | { status: "infeasible"; stats: SearchStats; resolutionIn: number; blockingReasons: string[] }
  /** Candidate geometry passed hard checks, but only unsupported rules blocked acceptance. */
  | { status: "unsupported"; stats: SearchStats; unsupportedRules: string[] }
  /** Reserved for future modes that cannot exhaustively evaluate their final domain. */
  | { status: "unresolved"; stats: SearchStats; unresolvedBoxes: number; checkerReasons: string[] }
  /** Lower bound while any coarse domains remain; exact after full point-phase exhaustion. */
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
    if (dimension.gridOrigin !== undefined && !Number.isFinite(dimension.gridOrigin)) throw new Error("Invalid grid origin");
    if (dimension.candidatePoints?.some((value) => !Number.isFinite(value))) {
      throw new Error(`Search dimension ${dimension.id} has a non-finite candidate point`);
    }
    normalizedDimensions.push({ ...dimension, ranges: normalized,
      ...(dimension.candidatePoints ? { candidatePoints: [...new Set(dimension.candidatePoints)] } : {}) });
  }
  const chain = stationChain(normalizedDimensions);
  if (chain.some((d, i) => d.station!.index !== i || !Number.isFinite(d.station!.minGap) || d.station!.minGap < 0))
    throw new Error("Fixed-main stations need consecutive indices and finite nonnegative gaps");
  return normalizedDimensions.sort((a, b) => {
    if (a.phase !== b.phase) return a.phase === "backbone" ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

// The earliest reachable wye is sufficient for all downstream fits. Later
// choices can only increase the required position. Never narrow the box
// passed to the fitter, which can still choose any compatible interior point.
function earliestStation(previous: number, d: SearchDimension, cell: Interval) {
  const x = Math.max(cell.min, previous + d.station!.minGap);
  if (x > cell.max) return undefined;
  // The full cell passed the axis filter. Spacing may have removed
  // every position within the framed floor or available branch fall.
  return x > cell.min ? d.station!.exclude?.({ min: x, max: cell.max }) ?? x : x;
}

// Prefixes with the same earliest station have identical continuations.
// Each value comes from a cell minimum plus a suffix of the chain gaps.
// Count them before expanding independent wall drops, even under a cutoff.
function coarseProductSize(dimensions: SearchDimension[], lists: Interval[][], stats: SearchStats) {
  const independent = dimensions.reduce((n, d, i) => d.station ? n : n * lists[i].length, 1);
  const chain = stationChain(dimensions);
  const cells = chain.map(d => lists[dimensions.indexOf(d)]);
  let prefixes = new Map([[-Infinity, 1]]);
  for (const [i, d] of chain.entries()) {
    // A failing prefix rules out every downstream choice and wall drop.
    // Only surviving prefixes contribute to the next step.
    const weight = cells.slice(i + 1).reduce((n, v) => n * v.length, independent);
    const next = new Map<number, number>();
    for (const cell of cells[i]) {
      for (const [previous, count] of prefixes) {
        const x = earliestStation(previous, d, cell);
        if (typeof x === "number") next.set(x, (next.get(x) ?? 0) + count);
        else if (x === undefined)
          stats.coarseStationOrderPruned = (stats.coarseStationOrderPruned ?? 0) + weight * count;
        else stats.coarseExcluded![x] += weight * count;
      }
    }
    prefixes = next;
  }
  return independent * [...prefixes.values()].reduce((n, count) => n + count, 0);
}

// On fixed mains, visit every one-station variation before the coupled
// product. Interleave axes so a short budget can move more than one wye.
// The index test below skips just those tuples in the remaining product.
function *orderedProduct(dimensions: SearchDimension[], values: Interval[][], refine = false): Generator<RangeBox> {
  if (values.some(v => !v.length)) return;
  const axes = dimensions.flatMap((d, i) => d.gridOrigin === undefined ? [] : [i]);
  const box: RangeBox = {};
  const chain = stationChain(dimensions);
  function fitsChain() {
    let earliest = -Infinity;
    for (const d of chain) {
      const x = earliestStation(earliest, d, box[d.id]);
      if (typeof x !== "number") return false;
      earliest = x;
    }
    return true;
  }
  if (axes.length) {
    dimensions.forEach((d, i) => box[d.id] = values[i][0]);
    if (fitsChain()) yield { ...box };
    for (let index = 1; axes.some(i => index < values[i].length); index++) {
      for (const i of axes) {
        if (index >= values[i].length) continue;
        const id = dimensions[i].id;
        box[id] = values[i][index];
        if (fitsChain()) yield { ...box };
        box[id] = values[i][0];
      }
    }
  }
  // Walk the fixed stations upstream first so a failed separation skips
  // the entire remaining product, including all wall-drop combinations.
  const order = dimensions.map((_, i) => i);
  if (chain.length) order.sort((a, b) => (dimensions[a].station?.index ?? chain.length) -
    (dimensions[b].station?.index ?? chain.length));
  // Retain hint-first axis visits above. In the coupled walk, seek directly
  // to the first fitting downstream value. Keep the original seed identity
  // when counting changed coordinates, even when that seed was off-grid.
  const sorted = values.map((list, i) => refine && dimensions[i].station?.index
    ? [...list].sort((a, b) => a.min - b.min) : list);
  function *walk(index: number, changes: number, previous: number): Generator<RangeBox> {
    if (index === dimensions.length) {
      if (!axes.length || changes > 1) yield { ...box };
      return;
    }
    const axis = order[index];
    const dimension = dimensions[axis];
    const list = sorted[axis];
    const station = dimension.station;
    let first = 0;
    if (refine && station?.index) {
      const min = previous + station.minGap;
      let end = list.length;
      while (first < end) {
        const mid = Math.floor((first + end) / 2);
        if (list[mid].min < min) first = mid + 1;
        else end = mid;
      }
    }
    for (let i = first; i < list.length; i++) {
      const earliest = station ? earliestStation(previous, dimension, list[i]) : previous;
      if (typeof earliest !== "number") continue;
      box[dimension.id] = list[i];
      const changed = list[i] === values[axis][0] ? 0 : dimension.gridOrigin === undefined ? 2 : 1;
      yield* walk(index + 1, changes + changed, earliest);
    }
  }
  yield* walk(0, 0, -Infinity);
}

export type Exclusions = Record<StationExclusion, number>;

export function emptyExclusions(): Exclusions {
  return { framedFloor: 0, branchGrade: 0, dropClearance: 0 };
}

// Disjoint attribution: preceding axes already passed, following axes are
// unconstrained. Keep the original cells so boundaries, hints and the common
// lattice never move when a neighboring cell is removed.
function filterAxes(dimensions: SearchDimension[], lists: Interval[][], counts: Exclusions) {
  let prefix = 1;
  return lists.map((list, i) => {
    const exclude = dimensions[i].station?.exclude;
    if (exclude) {
      const weight = lists.slice(i + 1).reduce((n, v) => n * v.length, prefix);
      list = list.filter(cell => {
        const reason = exclude(cell);
        if (!reason) return true;
        counts[reason] += weight;
        return false;
      });
    }
    prefix *= list.length;
    return list;
  });
}

function coarseAxes(dimensions: SearchDimension[], step: number, counts: Exclusions) {
  const lists = dimensions.map(d => {
    const cells = partitionIntervals(d.ranges, step);
    const hint = d.candidatePoints?.[0];
    if (d.gridOrigin !== undefined && hint !== undefined) {
      const distance = (c: Interval) => Math.max(c.min - hint, hint - c.max, 0);
      cells.sort((a, b) => distance(a) - distance(b));
    }
    return cells;
  });
  return filterAxes(dimensions, lists, counts);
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
    const origin = dimension.gridOrigin ?? range.min;
    const first = Math.ceil((Math.max(range.min, cell.min) - origin - EPS) / step);
    for (let index = first; ; index++) {
      const value = origin + index * step;
      if (value >= range.max - EPS || value > cell.max + EPS) break;
      if (value <= range.min + EPS) continue;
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
  sample = false,
): Generator<RangeBox> {
  yield* orderedProduct(dimensions, dimensions.map(d => {
    const values = [...valuesForDimension(d, parent[d.id], step)]
      .filter(x => !d.station?.exclude?.({ min: x, max: x }));
    const hint = d.candidatePoints?.[0];
    if (d.gridOrigin !== undefined && hint !== undefined)
      values.sort((a, b) => Math.abs(a - hint) - Math.abs(b - hint));
    // Take one actual lattice point from each third of both station lists.
    // The seed order follows the fitting hint, including any off-grid endpoint.
    if (sample && values.length > 3) {
      return [0, 1, 2].map(i => {
        const v = values[Math.floor((i + 0.5) * values.length / 3)];
        return { min: v, max: v };
      });
    }
    return values.map(v => ({ min: v, max: v }));
  }), true);
}

function axisSweepSize(dimensions: SearchDimension[], lists: Interval[][]) {
  return dimensions.reduce((n, d, i) => n + (d.gridOrigin === undefined ? 0 : Math.max(0, lists[i].length - 1)), 1);
}

function countPointValues(dimension: SearchDimension, cell: Interval, step: number): number {
  return [...valuesForDimension(dimension, cell, step)].length;
}

function stationChain(dimensions: SearchDimension[]) {
  return dimensions.filter(d => d.station).sort((a, b) => a.station!.index - b.station!.index);
}

/** Count surviving tuples without expanding the product. At downstream
 * station x, all predecessors above x - minGap form one impossible interval.
 * Sum only the reachable upstream prefixes. Since each prefix is counted
 * once, overlapping exclusions in a longer chain never double-subtract. */
function refinementSize(dimensions: SearchDimension[], box: RangeBox, step: number, counts = emptyExclusions()) {
  const independent = dimensions.reduce((product, d) =>
    d.station ? product : product * countPointValues(d, box[d.id], step), 1);
  const chain = stationChain(dimensions);
  if (!chain.length) return { raw: independent, points: independent, intervals: 0 };
  const lists = chain.map(d => [...valuesForDimension(d, box[d.id], step)].map(x => ({ min: x, max: x })));
  const raw = lists.reduce((n, v) => n * v.length, independent);
  const excluded = emptyExclusions();
  const filtered = filterAxes(chain, lists, excluded);
  for (const key of Object.keys(excluded) as StationExclusion[]) counts[key] += independent * excluded[key];
  let intervals = 0;
  let previous: { x: number; count: number }[] = [];
  for (const d of chain) {
    const { index, minGap } = d.station!;
    const values = filtered[index].map(cell => cell.min).sort((a, b) => a - b);
    let limit = 0, count = index === 0 ? 1 : 0;
    const upstream = previous;
    previous = values.map(x => {
      while (limit < upstream.length && upstream[limit].x + minGap <= x)
        count += upstream[limit++].count;
      if (limit < upstream.length && upstream.at(-1)!.count > 0) intervals++;
      return { x, count };
    });
  }
  const points = independent * previous.reduce((sum, v) => sum + v.count, 0);
  return { raw, points, intervals };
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
    const lists = coarseAxes(dimensions, plan.coarseStepIn, stats.coarseExcluded ??= emptyExclusions());
    const coarseTotal = coarseProductSize(dimensions, lists, stats);
    return { topology, dimensions, lists, coarseTotal };
  });
  if (stats.coarseStationOrderPruned)
    blockingReasons.add("Fixed-main station intervals cannot fit the ordered wye run legs.");
  const totalCoarseBoxes = prepared.reduce((sum, entry) => sum + entry.coarseTotal, 0);
  let coarseBoxesProcessed = 0;
  let witnessCell: RangeBox | undefined;
  let best: { topologyId: string; route: Route; verification: VerificationResult; cost: number } | undefined;
  const feasibleBest = (optimizationComplete: boolean, unresolved = 0) => best
    ? { status: "feasible" as const, topologyId: best.topologyId, route: best.route, verification: best.verification, stats,
        optimizationComplete, ...(optimizationComplete ? {} : { unresolvedBoxes: unresolved }) }
    : undefined;

  const visit = (topology: SearchTopology, box: RangeBox, refined: boolean): {
    accepted?: { route: Route; verification: VerificationResult };
    provenImpossible: boolean;
  } => {
    stats.boxesExamined++;
    if (refined) stats.refinedBoxes++;
    else stats.coarseBoxes++;

    const proof = proveMainSlopeImpossible(box, topology.mainSlopeConstraints ?? []) ?? oracle.proveImpossible(box, topology);
    if (proof) {
      stats.rangesPruned++;
      if (!refined) stats.coarseRangesPruned = (stats.coarseRangesPruned ?? 0) + 1;
      blockingReasons.add(proof);
      return { provenImpossible: true };
    }

    const candidates = oracle.materializeAlternatives
      ? oracle.materializeAlternatives(box, topology)
      : [oracle.materialize(box, topology)].filter((candidate): candidate is Route => candidate !== null);
    for (const candidate of candidates) {
      stats.candidateRoutes++;
      const checked = oracle.verify(candidate);
      if (checked.accepted) {
        if (oracle.cost) {
          const cost = oracle.cost(candidate);
          if (!best || (oracle.compare?.(candidate, best.route) ?? cost - best.cost) < 0) {
            best = { topologyId: topology.id, route: candidate, verification: checked, cost };
            if (!refined) witnessCell = box;
          }
          continue;
        }
        return { accepted: { route: candidate, verification: checked }, provenImpossible: false };
      }
      stats.checkerRejected++;
      for (const reason of checked.reasons ?? []) checkerReasons.add(reason);
      for (const reason of checked.unsupportedReasons ?? []) unsupportedRules.add(reason);
      if (!(checked.reasons?.length) && !!checked.unsupportedReasons?.length) sawUnsupportedOnlyCandidate = true;
    }
    // The point has been exhaustively attempted at the declared final resolution.
    return { provenImpossible: false };
  };

  const coarseCursors = prepared.map((entry) => ({ ...entry, boxes: orderedProduct(entry.dimensions, entry.lists), visited: 0, done: false }));
  let activeCoarseTopologies = coarseCursors.length;
  const coarseBudget = plan.refineWitnessAfter !== undefined
    ? Math.min(plan.maxBoxes, Math.max(plan.refineWitnessAfter, Math.floor(plan.maxBoxes / 2)))
    : totalCoarseBoxes > plan.maxBoxes
    ? Math.min(plan.maxBoxes, Math.max(coarseCursors.length, Math.floor(plan.maxBoxes / 2))) : plan.maxBoxes;
  let coarseBudgetLimited = false;
  while (activeCoarseTopologies > 0 && !coarseBudgetLimited) {
    // Round-robin the coarse pass so a broad early topology cannot consume the
    // entire budget before later, more promising topologies are considered.
    for (const cursor of coarseCursors) {
      if (cursor.done) continue;
      const next = cursor.boxes.next();
      if (next.done) {
        cursor.done = true;
        activeCoarseTopologies--;
        continue;
      }
      const { topology, dimensions } = cursor;
      const box = next.value;
      if (stats.boxesExamined >= plan.maxBoxes) {
        unresolvedBoxes = totalCoarseBoxes - coarseBoxesProcessed + refinementQueue.reduce(
          (sum, queued) => sum + refinementSize(queued.dimensions, queued.box, plan.finalStepIn).points, 0);
        return feasibleBest(false, unresolvedBoxes) ?? { status: "budget_exhausted", stats, unresolvedBoxes, checkerReasons: [...checkerReasons] };
      }
      const outcome = visit(topology, box, false);
      coarseBoxesProcessed++;
      cursor.visited++;
      if (outcome.accepted) {
        return { status: "feasible", topologyId: topology.id, ...outcome.accepted, stats, optimizationComplete: true };
      }
      if (!outcome.provenImpossible && Object.values(box).some((cell) => cell.max - cell.min > EPS)) {
        refinementQueue.push({ topology, dimensions, box });
      }
      const refineWitness = best && !plan.continueAfterWitness && plan.refineWitnessAfter !== undefined && coarseBoxesProcessed >= plan.refineWitnessAfter;
      if ((refineWitness || coarseBoxesProcessed >= coarseBudget) && coarseBoxesProcessed < totalCoarseBoxes &&
          refinementQueue.length > 0) {
        coarseBudgetLimited = true;
        break;
      }
    }
  }

  // Two free stations and otherwise fixed geometry form a small 2-D
  // product. Open cells where both stations move as well as the axes.
  // Reserve room for the original witness grid under a small box cap.
  let pairTopology: SearchTopology | undefined;
  if (best && plan.refineWitnessAfter !== undefined && coarseBoxesProcessed < coarseBudget) {
    const cursor = coarseCursors.find(c => c.topology.id === best!.topologyId)!;
    let limit = axisSweepSize(cursor.dimensions, cursor.lists);
    const free = cursor.dimensions.filter(d => d.ranges.length > 1 || d.ranges[0].max > d.ranges[0].min + EPS);
    if (witnessCell && free.length === 2 && free.every(d => d.gridOrigin !== undefined)) {
      pairTopology = cursor.topology;
      const reserved = refinementSize(cursor.dimensions, witnessCell, plan.finalStepIn).points;
      limit = Math.max(limit, Math.min(cursor.coarseTotal, cursor.visited + plan.maxBoxes - stats.boxesExamined - reserved));
    }
    while (cursor.visited < limit && stats.boxesExamined < coarseBudget) {
      const next = cursor.boxes.next();
      if (next.done) break;
      const box = next.value;
      const { topology, dimensions } = cursor;
      const outcome = visit(topology, box, false);
      coarseBoxesProcessed++;
      cursor.visited++;
      if (!outcome.provenImpossible && Object.values(box).some(c => c.max - c.min > EPS))
        refinementQueue.push({ topology, dimensions, box });
    }
    coarseBudgetLimited = coarseBoxesProcessed < totalCoarseBoxes;
  }

  // Refine the witness first, then favor geometry-critical coordinates.
  // Count every remaining cell and point even when returning a witness early.
  const refinementPriority = (queued: typeof refinementQueue[number]) => {
    let hintedDimensions = 0;
    for (const dimension of queued.dimensions) {
      const cell = queued.box[dimension.id];
      if (!cell) continue;
      if (dimension.candidatePoints?.some((point) => point >= cell.min - EPS && point <= cell.max + EPS)) {
        hintedDimensions++;
      }
    }
    const size = refinementSize(queued.dimensions, queued.box, plan.finalStepIn, stats.refinedExcluded ??= emptyExclusions());
    if (size.raw > size.points)
      stats.stationPointsPruned = (stats.stationPointsPruned ?? 0) + (size.raw - size.points);
    if (size.intervals) {
      stats.stationIntervalsPruned = (stats.stationIntervalsPruned ?? 0) + size.intervals;
      blockingReasons.add("Fixed-main station pairs overlap the required wye run legs.");
    }
    return { hintedDimensions, ...size };
  };
  const priorities = new Map(refinementQueue.map(q => [q, refinementPriority(q)]));
  const coarseSavings = Object.values(stats.coarseExcluded ?? {}).reduce((a, b) => a + b, 0);
  if (coarseSavings || Object.values(stats.refinedExcluded ?? {}).some(n => n > 0))
    blockingReasons.add("Some fixed-main stations exceed the framed run or available branch fall.");
  refinementQueue.sort((left, right) => {
    if (plan.refineWitnessAfter !== undefined && left.box !== right.box) {
      if (left.box === witnessCell) return -1;
      if (right.box === witnessCell) return 1;
    }
    const a = priorities.get(left)!;
    const b = priorities.get(right)!;
    return b.hintedDimensions - a.hintedDimensions || a.raw - b.raw;
  });

  const totalRefinementPoints = refinementQueue.reduce(
    (sum, queued) => sum + priorities.get(queued)!.points, 0);
  if (plan.coarseOnly) {
    unresolvedBoxes = totalCoarseBoxes - coarseBoxesProcessed + totalRefinementPoints;
    return feasibleBest(false, unresolvedBoxes) ?? { status: "unresolved", stats,
      unresolvedBoxes: Math.max(1, unresolvedBoxes),
      checkerReasons: [...checkerReasons, `Coarse pass ended before the exhaustive ${plan.finalStepIn}-inch point sweep.`] };
  }
  // The local pass starts with the witness and nearest coupled cell.
  // All unsampled, unproved points stay pending, including other topologies.
  const local = plan.refineWitnessAfter !== undefined && !plan.continueAfterWitness;
  const anchor = witnessCell;
  const expandPairs = local && !!pairTopology && !!anchor;
  const work = refinementQueue.filter(q => (!expandPairs || q.topology === pairTopology) && priorities.get(q)!.points > 0);
  const full = new Set<typeof work[number]>();
  let neighbor: typeof work[number] | undefined;
  if (expandPairs) {
    let nearest = Infinity;
    for (const cell of work) {
      const moves = cell.dimensions.filter(d => d.gridOrigin !== undefined)
        .map(d => Math.abs(cell.box[d.id].min - anchor[d.id].min)).filter(delta => delta > EPS);
      const distance = Math.hypot(...moves);
      if (moves.length === 2 && distance < nearest) {
        nearest = distance;
        neighbor = cell;
      }
    }
    // Cap reinvestment at one grid per coarse proof pass plus saved points.
    // Prefer distant coupled cells to test different stretches of the main.
    const grid = Math.floor(plan.coarseStepIn / plan.finalStepIn) ** 2;
    let saved = Math.min(coarseSavings, grid);
    for (const cell of work) if (cell.box === anchor || cell === neighbor) {
      full.add(cell);
      const { raw, points } = priorities.get(cell)!;
      saved += raw - points;
    }
    const distance = (cell: typeof work[number]) => Math.min(...cell.dimensions
      .filter(d => d.gridOrigin !== undefined).map(d => Math.abs(cell.box[d.id].min - anchor[d.id].min)));
    const coupled = work.filter(cell => !full.has(cell) && distance(cell) > EPS);
    coupled.sort((a, b) => distance(b) - distance(a) || priorities.get(a)!.points - priorities.get(b)!.points);
    // Commit the original choices first. Pooling both budgets up front
    // can displace a cheaper completed cell with a more distant one.
    for (const extra of [0, Math.min(stats.coarseStationOrderPruned ?? 0, grid)]) {
      saved += extra;
      for (const cell of coupled) {
        if (full.has(cell)) continue;
        const { points } = priorities.get(cell)!;
        if (points > saved) continue;
        saved -= points;
        full.add(cell);
      }
    }
    work.sort((a, b) => Number(full.has(b)) - Number(full.has(a)));
    if (neighbor) {
      work.splice(work.indexOf(neighbor), 1);
      work.splice(1, 0, neighbor);
    }
  }
  const anchorId = best?.topologyId;
  let refinementPointsProcessed = 0;
  for (const queued of work) {
    const sample = expandPairs && !full.has(queued);
    const outside = !!anchor && queued.box !== anchor && queued.topology.id === anchorId;
    let visited = 0;
    const axes = queued.dimensions.filter(d => d.gridOrigin !== undefined);
    let seed: RangeBox | undefined;
    for (const box of pointBoxesFor(queued.dimensions, queued.box, plan.finalStepIn, sample)) {
      if (stats.boxesExamined >= plan.maxBoxes) {
        unresolvedBoxes = totalCoarseBoxes - coarseBoxesProcessed + totalRefinementPoints - refinementPointsProcessed;
        return feasibleBest(false, unresolvedBoxes) ?? { status: "budget_exhausted", stats, unresolvedBoxes, checkerReasons: [...checkerReasons] };
      }
      if (axes.length && !visited) stats.stationCellsStarted = (stats.stationCellsStarted ?? 0) + 1;
      seed ??= box;
      if (axes.filter(d => box[d.id].min !== seed![d.id].min).length >= 2) {
        stats.coupledBoxes = (stats.coupledBoxes ?? 0) + 1;
        if (outside) stats.otherCellCoupledBoxes = (stats.otherCellCoupledBoxes ?? 0) + 1;
      }
      const before = stats.candidateRoutes;
      const outcome = visit(queued.topology, box, true);
      if (outside) stats.otherCellNetworks = (stats.otherCellNetworks ?? 0) + stats.candidateRoutes - before;
      visited++;
      refinementPointsProcessed++;
      if (outcome.accepted) {
        return { status: "feasible", topologyId: queued.topology.id, ...outcome.accepted, stats, optimizationComplete: true };
      }
    }
    if (axes.length && visited === priorities.get(queued)!.points)
      stats.stationCellsCompleted = (stats.stationCellsCompleted ?? 0) + 1;
    if (best && local && !expandPairs) break;
  }
  if (best && local) {
    const pending = totalCoarseBoxes - coarseBoxesProcessed + totalRefinementPoints - refinementPointsProcessed;
    if (pending > 0) return feasibleBest(false, pending)!;
  }

  if (coarseBudgetLimited) {
    unresolvedBoxes = totalCoarseBoxes - coarseBoxesProcessed;
    return feasibleBest(false, unresolvedBoxes) ?? { status: "budget_exhausted", stats, unresolvedBoxes, checkerReasons: [...checkerReasons] };
  }

  const chosen = feasibleBest(true);
  if (chosen) return chosen;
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
