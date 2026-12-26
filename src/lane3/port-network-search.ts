import { ventSizes } from "./vent-sizing";
import { stationFits, mainPoint, stationDimensions, stationWindows, type StationWindow } from "./main-stations";
import { auditFittingSpace, insideWall, ventBendFace, ventTeeFace, wyeRow } from "./fitting-space";
import { stationExclusion, type StationReach } from "./station-reach";
import { emptyExclusions, searchBoundedRanges, type BoundedSearchResult, type RangeBox, type SearchDimension, type SearchTopology } from "./bounded-search";
import { BASE_WEIGHTS, type CostWeights } from "../cost";
import { dfuFor } from "../rules";
import { catalogTrap, sizeRow, hubOutsideDiameter, PIPE_OD } from "../data/fittings";
import { existingHoleChainGradeWitness, framedRunBounds, joistLayout, legalOpeningDiameter, planCollinearHoleBranch, planJoistBayEscape, studBoreLimit, type JoistEscapePlan } from "./joist-escape";
import { checkPortNetwork, type NetworkFitting, type NetworkPipeService, type NetworkPort, type PortNetwork, type PortPoint } from "./port-network-checker";
import { enumerateSharedSegmentTopologies, type SharedFixtureInput, type SharedSegmentTopology } from "./shared-segment-topologies";
import { intervalUnion } from "./ranges";
import type { Lane3Modification, Lane3Site } from "./site";

const MIN_GRADE = 1 / 48;
const FINAL_STEP_IN = 0.25;
const MIN_FLOOR_DROP_IN = FINAL_STEP_IN;
const EPS = 1e-7;

export interface PortNetworkSearchInput {
  fixtures: SharedFixtureInput[];
  material?: "ABS" | "PVC";
  /** Upstream endpoint of the existing main run, when supplied by the job adapter. */
  mainDrainStart?: PortPoint;
  mainDrainTerminal: { point: PortPoint; sizeIn: number };
  ventStackTerminal: PortPoint;
  maxTopologies: number;
  maxBoxes: number;
  /** Continue coupled fixed-main refinement after a witness, up to maxBoxes. */
  optimizeMainStations?: boolean;
  coarseStepIn: number;
  /** Maximum station shift around the 45-degree wye location. */
  stationToleranceIn?: number;
  /** Optional structure and existing-opening model supplied by JobInput. */
  site?: Lane3Site;
  /** Maps the trunk's local +X/+Z search plane back into project coordinates. */
  frame?: { origin: { x: number; z: number }; axis: { x: number; z: number } };
  /** Compare costs within the same construction, review and fit priorities. */
  costWeights?: CostWeights;
  /**
   * Continue after an unresolved tier. The result is labeled exploratory and is
   * not a minimum-change proof. A budget cutoff still stops.
   */
  exploreAfterUnresolved?: boolean;
  /** Optional read-only hook for review diagnostics; it does not affect search decisions. */
  onRejectedCandidate?: (network: PortNetwork, verification: ReturnType<typeof checkPortNetwork>,
    context?: { tier: 0 | 1 | 2; stage: string; inputVariant?: string; candidateFamily?: string }) => void;
  /** Optional observer for all materialized networks after the independent checker runs. */
  onCandidateEvaluated?: (network: PortNetwork, verification: ReturnType<typeof checkPortNetwork>,
    context?: { tier: 0 | 1 | 2; stage: string; inputVariant?: string; candidateFamily?: string }) => void;
}

export type PortNetworkSearchResult = BoundedSearchResult<PortNetwork> & {
  enumeratedTopologies: number;
  topologyEnumerationStatus: "complete" | "budget_exhausted" | "incomplete";
  estimatedCost?: number;
  /** Independent of the graph verdict. Neither status grants construction approval. */
  construction?: ReturnType<typeof auditFittingSpace>;
  mainStations?: ReturnType<typeof describeMainStations>;
  /** A witness can be feasible while the station sweep is incomplete. */
  stationSweepScope?: "local" | "extended";
  stationSweepStatus?: "complete" | "unresolved" | "budget_exhausted";
  searchTier?: 0 | 1 | 2;
  /** True when a later tier ran after an unresolved tier. That route is not a minimum-change result. */
  exploratory: boolean;
  /** True when the selected candidate uses an explicitly yellow alternative. */
  yellowAlternative?: boolean;
  tierSearchStats?: Array<{ tier: 0 | 1 | 2; stage?: "single-change" | "two-change" | "bundled-tier1-coarse" | "yellow-vent-coarse" | "yellow-bump-out-coarse" | "yellow-bracketed-hole-coarse" | "bundled-tier1" | "joist-bore";
    status: BoundedSearchResult<PortNetwork>["status"]; stats: BoundedSearchResult<PortNetwork>["stats"];
    unresolvedBoxes?: number; blockingReasons?: string[]; openingCount?: number; exploratory?: boolean; inputVariant?: string }>;
  inputVariantsEvaluated?: number;
  /** Checker findings aggregated across every examined candidate in this run. */
  blockers?: SearchBlocker[];
  /** Per-candidate rejection counts. A candidate counts once per rule even when several objects violate it. */
  checkerRejectionSummary?: {
    candidatesChecked: number;
    candidatesRejected: number;
    byRule: Array<{ rule: string; candidateCount: number }>;
    directOrParallelApproachCandidates: number;
  };
};

export interface SearchBlocker {
  findingKind: string;
  count: number;
  memberId?: string;
  fixtureIds: string[];
  affectedObjects: string[];
  resolutionOptions?: string[];
  inputVariants?: string[];
}

type CandidateData = SharedSegmentTopology;

function vector(from: PortPoint, to: PortPoint): PortPoint {
  return { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
}
function dot(a: PortPoint, b: PortPoint): number { return a.x * b.x + a.y * b.y + a.z * b.z; }
function length(v: PortPoint): number { return Math.hypot(v.x, v.y, v.z); }
function unit(v: PortPoint): PortPoint {
  const magnitude = length(v);
  return { x: v.x / magnitude, y: v.y / magnitude, z: v.z / magnitude };
}
function opposite(v: PortPoint): PortPoint { return { x: -v.x, y: -v.y, z: -v.z }; }
function samePoint(a: PortPoint, b: PortPoint): boolean { return length(vector(a, b)) <= EPS; }
function pointPort(id: string, componentId: string, role: string, point: PortPoint, axis: PortPoint): NetworkPort {
  return { id, componentId, role, point: { ...point }, axis: unit(axis) };
}

function topologyData(topology: SearchTopology): CandidateData | undefined {
  return topology.data as CandidateData | undefined;
}

/**
 * Positive route cost. Pipe, fittings, and priced modifications stay comparable
 * across weight sets. Existing-opening reuse is not subtracted: a credit large
 * enough to clamp every route at zero makes the weight sets identical.
 */
export function estimatePortNetworkCost(network: PortNetwork, weights: CostWeights = BASE_WEIGHTS): number {
  const ports = new Map(network.ports.map((port) => [port.id, port]));
  const pipeCost = network.pipes.reduce((total, pipe) => {
    const from = ports.get(pipe.fromPortId)?.point;
    const to = ports.get(pipe.toPortId)?.point;
    if (!from || !to) return total;
    const lengthIn = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
    const ventRise = pipe.service === "dry-vent" ? Math.max(0, to.y - from.y) : 0;
    return total + lengthIn * weights.laneLength + ventRise * weights.ventClimb;
  }, 0);
  const fittingCost = network.fittings.length * weights.laneFitting;
  const modificationCost = (network.modifications ?? []).reduce((total, modification) => total + modification.cost, 0);
  return pipeCost + fittingCost + modificationCost;
}

function interval(box: RangeBox, id: string): { min: number; max: number } | undefined {
  return box[id];
}

function toWorldPoint(point: PortPoint, frame: PortNetworkSearchInput["frame"]): PortPoint {
  if (!frame) return { ...point };
  const side = { x: frame.axis.z, z: -frame.axis.x };
  return { x: frame.origin.x + frame.axis.x * point.x + side.x * point.z, y: point.y,
    z: frame.origin.z + frame.axis.z * point.x + side.z * point.z };
}

function toWorldAxis(axis: PortPoint, frame: PortNetworkSearchInput["frame"]): PortPoint {
  if (!frame) return { ...axis };
  const side = { x: frame.axis.z, z: -frame.axis.x };
  return { x: frame.axis.x * axis.x + side.x * axis.z, y: axis.y,
    z: frame.axis.z * axis.x + side.z * axis.z };
}

function toLocalPoint(point: PortPoint, frame: PortNetworkSearchInput["frame"]): PortPoint {
  if (!frame) return { ...point };
  const dx = point.x - frame.origin.x;
  const dz = point.z - frame.origin.z;
  return { x: dx * frame.axis.x + dz * frame.axis.z, y: point.y,
    z: dx * frame.axis.z - dz * frame.axis.x };
}

function worldNetwork(network: PortNetwork, frame: PortNetworkSearchInput["frame"]): PortNetwork {
  if (!frame) return network;
  return { ...network,
    ports: network.ports.map((port) => ({ ...port, point: toWorldPoint(port.point, frame), axis: toWorldAxis(port.axis, frame) })),
    pipes: network.pipes.map((pipe) => ({ ...pipe,
      penetrations: pipe.penetrations?.map((penetration) => ({ ...penetration })),
    })),
    fixtures: network.fixtures.map((fixture) => ({ ...fixture,
      ...(fixture.originalDrainPoint ? { originalDrainPoint: toWorldPoint(fixture.originalDrainPoint, frame) } : {}) })),
    modifications: network.modifications?.map((modification) => ({ ...modification,
      ...(modification.from ? { from: toWorldPoint(modification.from, frame) } : {}),
      ...(modification.to ? { to: toWorldPoint(modification.to, frame) } : {}) })),
  };
}

/** Project a wall outlet onto the wall at the station's along-wall coordinate. */
function wallDropPoint(input: PortNetworkSearchInput, fixture: SharedFixtureInput,
  station: PortPoint, dropAlongIn?: number): PortPoint {
  const wallAlong = input.site?.wallAlong;
  if (fixture.outlet !== "wall" || !wallAlong) return { ...fixture.drainOutlet };
  const outletWorld = toWorldPoint(fixture.drainOutlet, input.frame);
  const stationWorld = toWorldPoint(station, input.frame);
  const wallPerp = wallAlong === "x" ? "z" : "x";
  const acrossOffset = stationWorld[wallPerp] - outletWorld[wallPerp];
  // Place the wall drop one equal offset upstream along the wall so its
  // horizontal branch approaches the trunk junction at the wye's 45° axis.
  const along = dropAlongIn ?? stationWorld[wallAlong] - Math.abs(acrossOffset);
  return toLocalPoint({ ...outletWorld, [wallAlong]: along }, input.frame);
}

export function shiftedWallTakeoff(input: PortNetworkSearchInput, outlet: PortPoint, wallRunEnd: PortPoint,
  clearanceIn: number, drainSizeIn?: number): PortPoint | undefined {
  const outletWorld = toWorldPoint(outlet, input.frame);
  const wallAlong = input.site?.wallAlong;
  if (!wallAlong) return undefined;
  const endWorld = toWorldPoint(wallRunEnd, input.frame);
  const span = endWorld[wallAlong] - outletWorld[wallAlong];
  const wallPerp = wallAlong === "x" ? "z" : "x";
  const blocked = (point: PortPoint) => (input.site?.members ?? []).some((member) => member.kind === "stud" &&
    point[wallPerp] >= member.box.min[wallPerp] - clearanceIn - EPS &&
    point[wallPerp] <= member.box.max[wallPerp] + clearanceIn + EPS &&
    point[wallAlong] > member.box.min[wallAlong] - clearanceIn + EPS &&
    point[wallAlong] < member.box.max[wallAlong] + clearanceIn - EPS);
  if (!blocked(outletWorld)) return undefined;
  // If the outlet begins in a stud, leave room on the outgoing side for
  // the full sister and fitting before the dry rise. The proposal must
  // still actually declare the pair, with the checker deciding clearance.
  const drainOd = drainSizeIn && (PIPE_OD[drainSizeIn as keyof typeof PIPE_OD] ?? drainSizeIn);
  const sistered = drainOd && input.site?.constraints.allowStudPenetrations
    ? input.site.members.filter((member) => member.kind === "stud" && !member.bearing &&
      outletWorld[wallAlong] >= member.box.min[wallAlong] && outletWorld[wallAlong] <= member.box.max[wallAlong] &&
      outletWorld[wallPerp] >= member.box.min[wallPerp] && outletWorld[wallPerp] <= member.box.max[wallPerp] &&
      outletWorld.y >= member.box.min.y && outletWorld.y <= member.box.max.y &&
      drainOd > studBoreLimit(member.depthIn, false) + EPS) : [];
  if (Math.abs(span) <= 0.5) return undefined;
  for (let inches = 0.25; inches < Math.abs(span) - EPS; inches += 0.25) {
    const along = outletWorld[wallAlong] + Math.sign(span) * inches;
    const fraction = Math.abs((along - outletWorld[wallAlong]) / span);
    const world: PortPoint = { ...endWorld, [wallAlong]: along, y: outlet.y + (wallRunEnd.y - outlet.y) * fraction };
    if (sistered.some((member) => {
      const face = span < 0 ? member.box.min[wallAlong] : member.box.max[wallAlong];
      return (along - face) * Math.sign(span) < 1.5 + Math.max(clearanceIn,
        (drainOd ?? 0) / 2 + (input.site?.pipeClearanceIn ?? 0)) - EPS;
    })) continue;
    if (!blocked(world)) return toLocalPoint(world, input.frame);
  }
  return undefined;
}

/** In-wall drain drops only. Stack penetrations and floor-outlet openings are not wall-drop targets. */
function wallDropAlongRanges(input: PortNetworkSearchInput, fixture: SharedFixtureInput): Array<{ min: number; max: number }> {
  const wallAlong = input.site?.wallAlong;
  if (!wallAlong) return [];
  const wallPerp = wallAlong === "x" ? "z" : "x";
  const outletWorld = toWorldPoint(fixture.drainOutlet, input.frame);
  const stackWorld = toWorldPoint(input.ventStackTerminal, input.frame);
  const plate = input.site?.members.find((member) => member.kind === "plate" && member.id === "plate-bottom");
  const inWall = (point: PortPoint) => plate
    ? point[wallPerp] >= plate.box.min[wallPerp] - EPS && point[wallPerp] <= plate.box.max[wallPerp] + EPS
    : Math.abs(point[wallPerp] - outletWorld[wallPerp]) <= 2;
  const isStack = (point: PortPoint) => Math.hypot(point.x - stackWorld.x, point.z - stackWorld.z) <= 1.5;
  const fixtureSize = requiredDrainSize(fixture);
  const pipeRadius = (PIPE_OD[fixtureSize as keyof typeof PIPE_OD] ?? fixtureSize) / 2;
  const margin = pipeRadius + (input.site?.pipeClearanceIn ?? 0);
  const openings = (input.site?.openings ?? []).filter((opening) => opening.status === "existing" &&
    opening.diameterIn + EPS >= pipeRadius * 2 && inWall(opening.center) && !isStack(opening.center) &&
    (opening.memberId === "plate-bottom" || (opening.memberKind === "subfloor" && inWall(opening.center))))
    .map((opening) => opening.center[wallAlong]);
  const layout = joistLayout(input.site, margin);
  const bays = layout && layout.spacing === wallAlong ? layout.bays : [];
  const initialRanges = openings.length && !bays.length
    ? [...new Set(openings)].sort((left, right) => left - right).map((value) => ({ min: value, max: value }))
    : bays.length ? bays : [{ min: outletWorld[wallAlong], max: outletWorld[wallAlong] }];
  // A vertical full-size drop occupies the wall cavity through the bottom
  // plate. Keep its centerline out of stud stock; a horizontal stud bore does
  // not make a vertical pipe through the same stud legal.
  const studMargin = margin;
  let clearRanges = initialRanges;
  for (const stud of input.site?.members.filter((member) => member.kind === "stud") ?? []) {
    if (stud.box.max[wallPerp] < outletWorld[wallPerp] - margin - EPS ||
        stud.box.min[wallPerp] > outletWorld[wallPerp] + margin + EPS) continue;
    const blockMin = stud.box.min[wallAlong] - studMargin;
    const blockMax = stud.box.max[wallAlong] + studMargin;
    clearRanges = clearRanges.flatMap((range) => {
      if (blockMax <= range.min + EPS || blockMin >= range.max - EPS) return [range];
      const pieces: Array<{ min: number; max: number }> = [];
      if (range.min < blockMin - EPS) pieces.push({ min: range.min, max: blockMin });
      if (blockMax < range.max - EPS) pieces.push({ min: blockMax, max: range.max });
      return pieces;
    });
  }
  return clearRanges;
}

function canStudBore(site: Lane3Site, sizeIn: number): boolean {
  const studs = site.members.filter((member) => member.kind === "stud");
  if (!studs.length || !site.constraints.allowStudPenetrations) return !studs.length;
  const outside = PIPE_OD[sizeIn as keyof typeof PIPE_OD] ?? sizeIn;
  return studs.every((stud) => legalOpeningDiameter(outside, site.holeClearanceIn,
    studBoreLimit(stud.depthIn, stud.bearing)) !== undefined);
}

function runCrossesStud(site: Lane3Site, wallAlong: "x" | "z", from: number, to: number): boolean {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  return site.members.some((member) => member.kind === "stud" &&
    member.box.max[wallAlong] > lo + 0.15 && member.box.min[wallAlong] < hi - 0.15);
}

function joistBandY(site: Lane3Site): number {
  const joist = site.members.find((member) => member.kind === "joist");
  if (!joist) return 0;
  return (joist.box.min.y + joist.box.max.y) / 2;
}

/** Drain and wet-vent barrels stay at the fixture's required size. A stud that cannot take that size is not a reason to shrink the pipe. */
function requiredDrainSize(fixture: SharedFixtureInput): number {
  const minimum = dfuFor(fixture.kind, "private").minDrain;
  return Math.max(fixture.sizeIn ?? Math.max(2, minimum), minimum);
}

/** A wall-outlet drop must cross the bottom plate; a missing existing bore is a Tier 0 proof. */
function tierZeroWallDropBlocker(input: PortNetworkSearchInput): string | undefined {
  const site = input.site;
  const plate = site?.members.find((member) => member.kind === "plate" && member.id === "plate-bottom");
  if (!site || !plate) return undefined;
  const wallAlong = site.wallAlong;
  if (!wallAlong) return undefined;
  const wallPerp = wallAlong === "x" ? "z" : "x";
  // A below-plate drop is forced only when the drain terminal itself is below
  // the plate and the plate spans the wall outlet's drop line. Otherwise a
  // route can stay above the plate or pass around its end, so absence of a
  // listed bore is not an infeasibility proof.
  if (input.mainDrainTerminal.point.y >= plate.box.min.y - EPS) return undefined;
  for (const fixture of input.fixtures) {
    if (fixture.outlet !== "wall" || site.fixtureOutlets[fixture.id] !== "wall") continue;
    const pipeOd = PIPE_OD[requiredDrainSize(fixture) as keyof typeof PIPE_OD] ?? requiredDrainSize(fixture);
    const radius = pipeOd / 2 + (site.pipeClearanceIn ?? 0);
    const outlet = toWorldPoint(fixture.drainOutlet, input.frame);
    const dropRanges = wallDropAlongRanges(input, fixture);
    const plateSpansDropRange = dropRanges.some((range) => range.max >= plate.box.min[wallAlong] - radius - EPS &&
      range.min <= plate.box.max[wallAlong] + radius + EPS &&
      outlet[wallPerp] >= plate.box.min[wallPerp] - radius - EPS &&
      outlet[wallPerp] <= plate.box.max[wallPerp] + radius + EPS);
    if (!plateSpansDropRange) continue;
    const stack = toWorldPoint(input.ventStackTerminal, input.frame);
    const hasUsableExistingOpening = site.openings.some((opening) => {
      if (opening.status !== "existing" || opening.memberId !== plate.id || opening.axis !== "y" ||
          opening.diameterIn + EPS < pipeOd) return false;
      const stackRadius = (PIPE_OD[1.5] ?? 1.5) / 2 + (site.pipeClearanceIn ?? 0);
      // An opening is occupied by the stack only when the stack pipe physically
      // intersects that bore. Nearby, separate bores remain available.
      const stackOccupiesOpening = Math.hypot(opening.center.x - stack.x, opening.center.z - stack.z) <=
        opening.diameterIn / 2 + stackRadius + EPS;
      return !stackOccupiesOpening && opening.center[wallAlong] >= plate.box.min[wallAlong] - EPS &&
        opening.center[wallAlong] <= plate.box.max[wallAlong] + EPS &&
        opening.center[wallPerp] >= plate.box.min[wallPerp] - EPS &&
        opening.center[wallPerp] <= plate.box.max[wallPerp] + EPS;
    });
    if (!hasUsableExistingOpening) {
      return `${fixture.id} wall-outlet drop requires a bottom-plate opening for ${pipeOd.toFixed(3)}-in OD pipe; no usable existing opening is available in the wall cavity.`;
    }
  }
  return undefined;
}

function wallSegmentSize(_input: PortNetworkSearchInput, fixture: SharedFixtureInput,
  _from: PortPoint, _to: PortPoint): number {
  return requiredDrainSize(fixture);
}

export function clearOfStuds(site: Lane3Site, wallAlong: "x" | "z", along: number, lo: number, hi: number,
  margin: number): number | undefined {
  const blocked = (value: number) => value < lo - EPS || value > hi + EPS || site.members.some((member) =>
    member.kind === "stud" && value >= member.box.min[wallAlong] - margin - EPS &&
      value <= member.box.max[wallAlong] + margin + EPS);
  if (!blocked(along)) return along;
  for (let step = 0.25; step <= Math.max(hi - lo, 0); step += 0.25) {
    for (const sign of [-1, 1]) {
      const candidate = along + sign * step;
      if (!blocked(candidate)) return candidate;
    }
  }
  return undefined;
}

/** One discrete in-bay drop per wall fixture. Pipes that fit a stud bore may run to the trunk bay. */
export function assignWallDrops(input: PortNetworkSearchInput): Map<string, number> {
  const drops = new Map<string, number>();
  const site = input.site;
  const wallAlong = site?.wallAlong;
  const layout = site ? joistLayout(site, 0) : undefined;
  if (!site || !wallAlong || !layout) return drops;
  if (layout.spacing !== wallAlong) {
    // Joists parallel to the wall leave the whole bay available along it.
    // Anchor each drop at the nearest clear opening (or the outlet itself)
    // before solving stations, instead of projecting from local x = 0.
    for (const fixture of input.fixtures.filter((f) => f.outlet === "wall")) {
      const along = toWorldPoint(fixture.drainOutlet, input.frame)[wallAlong];
      const nearest = wallDropAlongRanges(input, fixture)
        .map(({ min, max }) => Math.max(min, Math.min(along, max)))
        .sort((a, b) => Math.abs(a - along) - Math.abs(b - along))[0];
      if (nearest !== undefined) drops.set(fixture.id, nearest);
    }
    return drops;
  }
  const terminal = toWorldPoint(input.mainDrainTerminal.point, input.frame);
  const stack = toWorldPoint(input.ventStackTerminal, input.frame);
  const trunk = terminal[wallAlong];
  const trunkBay = layout.bays.find((bay) => trunk >= bay.min - EPS && trunk <= bay.max + EPS);
  const reservedRuns: Array<{ min: number; max: number; radius: number }> = [];
  const reservedDistances: number[] = [];
  for (const fixture of input.fixtures.filter((entry) => entry.outlet === "wall")) {
    const outlet = toWorldPoint(fixture.drainOutlet, input.frame);
    const ownBay = layout.bays.find((bay) => outlet[wallAlong] >= bay.min - EPS && outlet[wallAlong] <= bay.max + EPS);
    const wallPerp = wallAlong === "x" ? "z" : "x";
    const pipeRadius = (PIPE_OD[requiredDrainSize(fixture) as keyof typeof PIPE_OD] ?? requiredDrainSize(fixture)) / 2;
    const crossedStuds = site.members.filter((member) => member.kind === "stud" &&
      member.box.max[wallAlong] > Math.min(outlet[wallAlong], trunk) + EPS &&
      member.box.min[wallAlong] < Math.max(outlet[wallAlong], trunk) - EPS &&
      outlet[wallPerp] >= member.box.min[wallPerp] - pipeRadius - EPS &&
      outlet[wallPerp] <= member.box.max[wallPerp] + pipeRadius + EPS &&
      outlet.y >= member.box.min.y - pipeRadius - EPS && outlet.y <= member.box.max.y + pipeRadius + EPS);
    const canPriceSisteredRun = crossedStuds.length > 0 && site.constraints.allowStudPenetrations &&
      (!site.newBoreKinds || site.newBoreKinds.includes("stud")) &&
      crossedStuds.every((member) => !member.bearing);
    // A wall outlet can run horizontally through a Tier 1 sistered stud bore
    // before dropping into the trunk bay. Do not strand an outlet in its own
    // bay merely because an unmodified 2-inch bore exceeds the stud limit;
    // proposedOpeningVariants and the independent checker price and validate
    // the paired bores for every crossed stud.
    const reachesTrunk = !!trunkBay && (canStudBore(site, requiredDrainSize(fixture)) ||
      !runCrossesStud(site, wallAlong, outlet[wallAlong], trunk) || canPriceSisteredRun);
    const bay = reachesTrunk ? trunkBay! : ownBay ?? trunkBay ?? layout.bays[0];
    const keep = pipeRadius + (site.pipeClearanceIn ?? 0);
    const usableMin = bay.min + keep;
    const usableMax = bay.max - keep;
    let along = outlet[wallAlong];
    let placed = false;
    if (bay === trunkBay && usableMin <= usableMax) {
      for (let attempt = 0; attempt < 12 && !placed; attempt++) {
        const side = attempt % 2 === 0 ? -1 : 1;
        const attemptDistance = 3 + Math.floor(attempt / 2) * 2;
        const candidate = clearOfStuds(site, wallAlong, trunk + side * attemptDistance, usableMin, usableMax, keep);
        if (candidate === undefined) continue;
        const stackClash = Math.hypot(candidate - stack[wallAlong], outlet[wallAlong === "x" ? "z" : "x"] - stack[wallAlong === "x" ? "z" : "x"]) <= 4;
        const runMin = Math.min(outlet[wallAlong], candidate);
        const runMax = Math.max(outlet[wallAlong], candidate);
        const runClash = reservedRuns.some((used) => runMin < used.max + keep + used.radius - EPS &&
          runMax > used.min - keep - used.radius + EPS);
        const reservedDistance = Math.abs(candidate - trunk);
        const distanceClash = reservedDistances.some((used) => Math.abs(used - reservedDistance) < 1.5);
        if (candidate < usableMin - EPS || candidate > usableMax + EPS || stackClash || runClash || distanceClash) continue;
        along = candidate;
        placed = true;
      }
    }
    if (!placed) {
      const target = usableMin <= usableMax
        ? Math.min(usableMax, Math.max(usableMin, outlet[wallAlong]))
        : (bay.min + bay.max) / 2;
      const clearAlong = clearOfStuds(site, wallAlong, target, usableMin, usableMax, keep);
      if (clearAlong === undefined) continue;
      along = clearAlong;
    }
    reservedRuns.push({ min: Math.min(outlet[wallAlong], along), max: Math.max(outlet[wallAlong], along), radius: keep });
    reservedDistances.push(Math.abs(along - trunk));
    drops.set(fixture.id, along);
  }
  return drops;
}

/** Test the concrete run endpoints only. An overlap at a sampled drop
 * must not exclude other drop positions in the enclosing search box. */
function wallRunsOverlap(input: PortNetworkSearchInput, tops: Map<string, PortPoint>): boolean {
  const along = input.site?.wallAlong;
  if (!along || tops.size < 2) return false;
  const across = along === "x" ? "z" : "x";
  const runs = input.fixtures.filter((f) => tops.has(f.id)).map((f) => {
    const start = toWorldPoint(f.drainOutlet, input.frame);
    const end = toWorldPoint(tops.get(f.id)!, input.frame);
    const size = requiredDrainSize(f);
    return { min: Math.min(start[along], end[along]), max: Math.max(start[along], end[along]),
      across: start[across], radius: (PIPE_OD[size as keyof typeof PIPE_OD] ?? size) / 2,
      elevation: (at: number) => start.y - Math.abs(at - start[along]) * MIN_GRADE };
  });
  return runs.some((a, i) => runs.slice(i + 1).some((b) => {
    // Compare two actual centerline points at the nearest plan positions.
    // If the intervals overlap, also check the opposite end of the overlap.
    const left = Math.max(a.min, b.min), right = Math.min(a.max, b.max);
    const clashes = (atA: number, atB: number) => Math.hypot(atA - atB, a.across - b.across,
      a.elevation(atA) - b.elevation(atB)) < a.radius + b.radius - EPS;
    if (left <= right) return clashes(left, left) || clashes(right, right);
    return a.max < b.min ? clashes(a.max, b.min) : clashes(a.min, b.max);
  }));
}

function floorOffsetSign(input: PortNetworkSearchInput): number {
  const layout = input.site ? joistLayout(input.site, 0) : undefined;
  if (!layout) return -1;
  const terminal = toWorldPoint(input.mainDrainTerminal.point, input.frame);
  const bay = layout.bays.find((entry) => terminal[layout.spacing] >= entry.min - EPS && terminal[layout.spacing] <= entry.max + EPS);
  if (!bay) return -1;
  const probe = toWorldPoint({ ...input.mainDrainTerminal.point, z: input.mainDrainTerminal.point.z + 1 }, input.frame);
  const worldPerLocal = probe[layout.spacing] - terminal[layout.spacing];
  if (Math.abs(worldPerLocal) <= EPS) return -1;
  const towardPositiveSpacing = bay.max - terminal[layout.spacing] >= terminal[layout.spacing] - bay.min ? 1 : -1;
  return Math.sign(towardPositiveSpacing / worldPerLocal);
}

function solveAnalyticalStations(input: PortNetworkSearchInput, topology: CandidateData,
  drops: Map<string, number>, unplannedFixtureId?: string | "all",
  laneOffsetOverride?: number, laneSignOverride?: number): Map<string, PortPoint> | undefined {
  if (!input.site || !joistLayout(input.site)) return undefined;
  const fixtures = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const trunkZ = input.mainDrainTerminal.point.z;
  const stations = new Map<string, PortPoint>();
  const plans = new Map<string, { x: number; z: number; y?: number }>();
  const trunkFixture = topology.junctionOrder.map((id) => fixtures.get(id)).find((fixture) => !!fixture &&
    fixture.outlet === "floor" && Math.abs(fixture.drainOutlet.z - trunkZ) <= Math.max(2,
      PIPE_OD[requiredDrainSize(fixture) as keyof typeof PIPE_OD] ?? requiredDrainSize(fixture)));
  const laneOffset = trunkFixture
    ? laneOffsetOverride ?? Math.max(2, PIPE_OD[requiredDrainSize(trunkFixture) as keyof typeof PIPE_OD] ??
      requiredDrainSize(trunkFixture)) : 0;
  const laneZ = trunkZ + (laneSignOverride ?? floorOffsetSign(input)) * laneOffset;
  let lane = 0;
  for (const id of topology.junctionOrder) {
    const fixture = fixtures.get(id);
    if (!fixture) return undefined;
    const dropAlong = drops.get(id);
    const dropLocal = fixture.outlet === "wall"
      ? wallDropPoint(input, fixture, { x: 0, y: fixture.drainOutlet.y, z: laneZ }, dropAlong)
      : { ...fixture.drainOutlet };
    const onTrunk = fixture.outlet === "floor" && Math.abs(fixture.drainOutlet.z - trunkZ) <= Math.max(2,
      PIPE_OD[requiredDrainSize(fixture) as keyof typeof PIPE_OD] ?? requiredDrainSize(fixture));
    let z = laneZ;
    let x = onTrunk
      ? fixture.drainOutlet.x + Math.abs(z - trunkZ)
      : dropLocal.x + Math.abs(dropLocal.z - z);
    let plannedY: number | undefined;
    const probeY = joistBandY(input.site);
    const dropWorld = toWorldPoint({ ...dropLocal, y: probeY }, input.frame);
    const stationWorld = toWorldPoint({ x, y: probeY, z }, input.frame);
    const terminalWorld = toWorldPoint(input.mainDrainTerminal.point, input.frame);
    const preserveUnplannedStation = unplannedFixtureId === "all" || unplannedFixtureId === id;
    const holes = preserveUnplannedStation ? undefined
      : planCollinearHoleBranch(input.site, dropWorld, stationWorld, terminalWorld, requiredDrainSize(fixture));
    if (holes) {
      const local = toLocalPoint(holes.station, input.frame);
      x = local.x;
      z = local.z;
      plannedY = local.y;
    } else if (!preserveUnplannedStation) {
      const escape = planJoistBayEscape(input.site, dropWorld, stationWorld, terminalWorld, requiredDrainSize(fixture),
        lane, input.site.pipeClearanceIn ?? 0);
      if (escape) {
        const local = toLocalPoint(escape.station, input.frame);
        x = local.x;
        z = local.z;
        lane += 1;
      }
    }
    plans.set(id, { x, z, ...(plannedY !== undefined ? { y: plannedY } : {}) });
  }
  for (let index = topology.junctionOrder.length - 1; index >= 0; index--) {
    const id = topology.junctionOrder[index];
    const fixture = fixtures.get(id)!;
    const plan = plans.get(id)!;
    const dropAlong = drops.get(id);
    const dropPoint = fixture.outlet === "wall"
      ? wallDropPoint(input, fixture, { x: plan.x, y: fixture.drainOutlet.y, z: plan.z }, dropAlong)
      : fixture.drainOutlet;
    const branchRun = horizontalDistance(dropPoint, { x: plan.x, y: fixture.drainOutlet.y, z: plan.z });
    let branchMaximumY = fixture.drainOutlet.y - Math.max(branchRun, EPS) * MIN_GRADE -
      (fixture.outlet === "floor" ? MIN_FLOOR_DROP_IN : 0);
    if (fixture.outlet === "wall") {
      const subfloorBottom = input.site.members.find((member) => member.kind === "subfloor")?.box.min.y;
    const fixtureSize = requiredDrainSize(fixture);
    const pipeRadius = (PIPE_OD[fixtureSize as keyof typeof PIPE_OD] ?? fixtureSize) / 2;
      if (subfloorBottom !== undefined) branchMaximumY = subfloorBottom - pipeRadius -
        (input.site.pipeClearanceIn ?? 0) - Math.max(branchRun, EPS) * MIN_GRADE;
    }
    const downstream = index + 1 < topology.junctionOrder.length
      ? stations.get(topology.junctionOrder[index + 1])!
      : input.mainDrainTerminal.point;
    const minimumTrunkY = downstream.y + Math.hypot(downstream.x - plan.x, downstream.z - plan.z) * MIN_GRADE;
    const y = plan.y !== undefined ? plan.y : Math.min(branchMaximumY, Math.max(input.mainDrainTerminal.point.y, minimumTrunkY));
    if (y > branchMaximumY + 1 || y + EPS < minimumTrunkY) return undefined;
    stations.set(id, { x: plan.x, y, z: plan.z });
  }
  return stations;
}

function analyticalDimensions(input: PortNetworkSearchInput, topology: CandidateData,
  unplannedFixtureId?: string | "all", laneOffsetOverride?: number,
  laneSignOverride?: number): SearchDimension[] | undefined {
  const drops = assignWallDrops(input);
  const stations = solveAnalyticalStations(input, topology, drops, unplannedFixtureId,
    laneOffsetOverride, laneSignOverride);
  if (!stations) return undefined;
  return topology.junctionOrder.flatMap((id) => {
    const station = stations.get(id)!;
    const drop = drops.get(id);
    return [
      ...(drop !== undefined ? [{ id: `wallDrop.${id}.along`, phase: "branch" as const,
        ranges: [{ min: drop, max: drop }] }] : []),
      { id: `station.${id}.x`, phase: "backbone" as const, ranges: [{ min: station.x, max: station.x }] },
      { id: `station.${id}.z`, phase: "backbone" as const, ranges: [{ min: station.z, max: station.z }] },
      { id: `station.${id}.y`, phase: "backbone" as const, ranges: [{ min: station.y, max: station.y }] },
    ];
  });
}

function horizontalDistance(a: PortPoint, b: PortPoint): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Attach only openings whose member-plane crossing is actually centered in the hole. */
function attachExistingOpenings(network: PortNetwork, site: Lane3Site | undefined): PortNetwork {
  if (!site) return network;
  const ports = new Map(network.ports.map((port) => [port.id, port]));
  return { ...network, pipes: network.pipes.map((pipe) => {
    const from = ports.get(pipe.fromPortId)?.point;
    const to = ports.get(pipe.toPortId)?.point;
    if (!from || !to) return pipe;
    const delta = vector(from, to);
    const magnitude = length(delta);
    const assigned: Array<{ memberId: string; openingId: string }> = [];
    for (const member of site.members) {
      const extents = [member.box.max.x - member.box.min.x, member.box.max.y - member.box.min.y,
        member.box.max.z - member.box.min.z];
      const axes = ["x", "y", "z"] as const;
      const axis = axes.reduce((best, candidate) => extents[axes.indexOf(best)] <= extents[axes.indexOf(candidate)] ? best : candidate);
      const alignment = magnitude > EPS ? Math.abs(delta[axis]) / magnitude : 0;
      const yellowDiagonalVent = pipe.service === "dry-vent" &&
        (network.yellowVentPipeIds ?? []).includes(pipe.id) && member.kind === "subfloor" &&
        alignment + EPS >= 0.5;
      if (magnitude <= EPS || (alignment < Math.cos(10 * Math.PI / 180) && !yellowDiagonalVent)) continue;
      const plane = (member.box.min[axis] + member.box.max[axis]) / 2;
      const t = (plane - from[axis]) / delta[axis];
      if (t < -EPS || t > 1 + EPS) continue;
      const hit = { x: from.x + delta.x * t, y: from.y + delta.y * t, z: from.z + delta.z * t };
      if ((["x", "y", "z"] as const).some((coord) => coord !== axis &&
          (hit[coord] < member.box.min[coord] - EPS || hit[coord] > member.box.max[coord] + EPS))) continue;
      const crossAxes = axes.filter((coord) => coord !== axis);
      const opening = site.openings.find((item) => item.memberId === member.id && item.axis === axis &&
        Math.hypot(hit[crossAxes[0]] - item.center[crossAxes[0]], hit[crossAxes[1]] - item.center[crossAxes[1]]) <=
          Math.max(0, item.diameterIn / 2 - (PIPE_OD[pipe.sizeIn as keyof typeof PIPE_OD] ?? pipe.sizeIn) / 2) + EPS);
      if (opening) assigned.push({ memberId: member.id, openingId: opening.id });
    }
    return { ...pipe, ...(assigned.length ? { penetrations: assigned } : {}) };
  }) };
}

/**
 * Add a vent route that follows a joist bay before rising into the existing
 * wall header. Ordinary runs rise at 45 degrees or steeper; the yellow
 * version permits a 30-degree rise while it remains below the flood-rim
 * allowance.
 */
function joistSpaceVentVariants(network: PortNetwork, input: PortNetworkSearchInput, yellow: boolean): PortNetwork[] {
  const site = input.site;
  const layout = joistLayout(site, 0);
  if (!site || !layout) return [];
  const variants: PortNetwork[] = [];
  for (const fixture of network.fixtures) {
    if (fixture.ventMode !== "dry") continue;
    const oldRise = network.pipes.find((pipe) => pipe.id === `dry-rise.${fixture.id}` && pipe.service === "dry-vent");
    if (!oldRise) continue;
    const ventSizeIn = oldRise.sizeIn;
    const clearance = (site.pipeClearanceIn ?? 0) + (PIPE_OD[ventSizeIn as keyof typeof PIPE_OD] ?? ventSizeIn) / 2;
    const bayFor = (point: PortPoint) => layout.bays.find((bay) =>
      point[layout.spacing] >= bay.min + clearance - EPS && point[layout.spacing] <= bay.max - clearance + EPS);
    const takeoff = network.ports.find((port) => port.id === fixture.airPortId);
    if (!takeoff || !bayFor(takeoff.point)) continue;
    const oldFrom = network.ports.find((port) => port.id === oldRise.fromPortId);
    const oldTo = network.ports.find((port) => port.id === oldRise.toPortId);
    if (!oldFrom || !oldTo) continue;
    const startConnection = network.connections.find((connection) =>
      [connection.aPortId, connection.bPortId].includes(takeoff.id) &&
      [connection.aPortId, connection.bPortId].some((id) => id === oldFrom.id || id === oldTo.id));
    if (!startConnection) continue;
    const oldStartPortId = startConnection.aPortId === takeoff.id ? startConnection.bPortId : startConnection.aPortId;
    const topPort = oldStartPortId === oldFrom.id ? oldTo : oldFrom;
    const headerConnection = network.connections.find((connection) =>
      connection.aPortId === topPort.id || connection.bPortId === topPort.id);
    const headerPortId = headerConnection?.aPortId === topPort.id ? headerConnection.bPortId : headerConnection?.aPortId;
    const headerPort = headerPortId ? network.ports.find((port) => port.id === headerPortId) : undefined;
    if (!headerPort) continue;
    const fixtureTakeoffFitting = network.fittings.find((fitting) => fitting.type === "vent-takeoff" &&
      fitting.ports.some((entry) => entry.portId === takeoff.id));
    if (!fixtureTakeoffFitting) continue;
    const drainTakeoffIds = new Set(fixtureTakeoffFitting.ports
      .filter((entry) => entry.role === "drain-in" || entry.role === "drain-out").map((entry) => entry.portId));
    const adjacentDrainPortIds = new Set(network.connections.flatMap((connection) => {
      const a = drainTakeoffIds.has(connection.aPortId) ? connection.bPortId : undefined;
      const b = drainTakeoffIds.has(connection.bPortId) ? connection.aPortId : undefined;
      return [a, b].filter((id): id is string => !!id);
    }));
    const supplemental = network.pipes.find((pipe) => pipe.service === "drain" && pipe.sizeIn >= 2 &&
      [pipe.fromPortId, pipe.toPortId].some((id) => adjacentDrainPortIds.has(id)));
    if (!supplemental) continue;

    const stackAlong = toWorldPoint(input.ventStackTerminal, input.frame)[layout.run];
    const drainPort = network.ports.find((port) => port.id === fixture.drainPortId);
    const drainOffset = drainPort ? takeoff.point[layout.run] - drainPort.point[layout.run] : 0;
    // Start the in-bay vent run away from the fixture's drain drop. A stack
    // terminal can lie on the near side of that drop; following it directly
    // would send the vent back through the same drop and trap assembly.
    const directionSign = Math.abs(drainOffset) > EPS ? Math.sign(drainOffset)
      : Math.sign(stackAlong - takeoff.point[layout.run]);
    if (!directionSign) continue;
    const endAlong = directionSign > 0 ? layout.pastMax : layout.pastMin;
    const distance = Math.abs(endAlong - takeoff.point[layout.run]);
    if (distance <= EPS) continue;
    let runDistance = distance;
    const subfloorBottom = site.members.filter((member) => member.kind === "subfloor")
      .map((member) => member.box.min.y).reduce((value, y) => Math.min(value, y), Number.POSITIVE_INFINITY);
    if (yellow && !Number.isFinite(subfloorBottom)) continue;
    const riseCeiling = Number.isFinite(subfloorBottom) ? subfloorBottom - clearance : topPort.point.y;
    const risePerRun = Math.tan(yellow ? Math.PI / 6 : Math.PI / 4);
    const riseRunLimit = (riseCeiling - takeoff.point.y) / risePerRun;
    // Leave a real vertical continuation at the far end instead of allowing
    // the diagonal bay segment to consume the entire rise and then collapsing
    // the following dry-rise to zero length.
    const diagonalRun = Math.max(0, riseRunLimit - Math.min(1, riseRunLimit / 2));
    runDistance = Math.min(distance, diagonalRun);
    if (runDistance <= EPS) continue;
    const runEnd: PortPoint = { ...takeoff.point,
      [layout.run]: takeoff.point[layout.run] + directionSign * runDistance,
      y: takeoff.point.y + runDistance * risePerRun };
    const topEnd: PortPoint = { ...runEnd, y: topPort.point.y };
    if (topEnd.y <= runEnd.y + EPS) continue;

    const ports = network.ports.filter((port) => port.id !== oldRise.fromPortId && port.id !== oldRise.toPortId);
    const pipes = network.pipes.filter((pipe) => pipe.id !== oldRise.id);
    const fittings = [...network.fittings];
    const connections = network.connections.filter((connection) =>
      connection.aPortId !== oldRise.fromPortId && connection.bPortId !== oldRise.fromPortId &&
      connection.aPortId !== oldRise.toPortId && connection.bPortId !== oldRise.toPortId);
    const addPort = (id: string, componentId: string, role: string, point: PortPoint, axis: PortPoint) => {
      const next = pointPort(id, componentId, role, point, axis);
      ports.push(next);
      return next;
    };
    const connect = (a: NetworkPort, b: NetworkPort) => connections.push({ aPortId: a.id, bPortId: b.id });
    const addPipe = (id: string, from: PortPoint, to: PortPoint): { fromPort: NetworkPort; toPort: NetworkPort } | undefined => {
      const axis = unit(vector(from, to));
      if (!Number.isFinite(axis.x) || length(vector(from, to)) <= EPS) return undefined;
      const fromPort = addPort(`${id}.from`, id, "from", from, opposite(axis));
      const toPort = addPort(`${id}.to`, id, "to", to, axis);
      pipes.push({ id, fromPortId: fromPort.id, toPortId: toPort.id, sizeIn: ventSizeIn, service: "dry-vent" });
      return { fromPort, toPort };
    };
    const runId = `joist-space-vent.${fixture.id}`;
    const runAxis = unit(vector(takeoff.point, runEnd));
    const startElbowId = `joist-space-start-elbow.${fixture.id}`;
    const startIn = addPort(`${startElbowId}.in`, startElbowId, "in", takeoff.point, opposite(takeoff.axis));
    const startOut = addPort(`${startElbowId}.out`, startElbowId, "out", takeoff.point, runAxis);
    fittings.push({ id: startElbowId, type: "elbow", ports: [
      { portId: startIn.id, role: "in" }, { portId: startOut.id, role: "out" },
    ] });
    connect(takeoff, startIn);
    const run = addPipe(runId, takeoff.point, runEnd);
    if (!run) continue;
    connect(startOut, run.fromPort);

    const endElbowId = `joist-space-end-elbow.${fixture.id}`;
    const riseAxis = unit(vector(runEnd, topEnd));
    const endIn = addPort(`${endElbowId}.in`, endElbowId, "in", runEnd, opposite(runAxis));
    const endOut = addPort(`${endElbowId}.out`, endElbowId, "out", runEnd, riseAxis);
    fittings.push({ id: endElbowId, type: "elbow", ports: [
      { portId: endIn.id, role: "in" }, { portId: endOut.id, role: "out" },
    ] });
    connect(run.toPort, endIn);
    const rise = addPipe(`dry-rise.${fixture.id}`, runEnd, topEnd);
    if (!rise) continue;
    connect(endOut, rise.fromPort);

    if (samePoint(topEnd, headerPort.point)) {
      connect(rise.toPort, headerPort);
    } else {
      const lateralVector = unit(vector(topEnd, headerPort.point));
      const topElbowId = `joist-space-top-elbow.${fixture.id}`;
      const topIn = addPort(`${topElbowId}.in`, topElbowId, "in", topEnd, opposite(riseAxis));
      const topOut = addPort(`${topElbowId}.out`, topElbowId, "out", topEnd, lateralVector);
      fittings.push({ id: topElbowId, type: "elbow", ports: [
        { portId: topIn.id, role: "in" }, { portId: topOut.id, role: "out" },
      ] });
      connect(rise.toPort, topIn);
      const lateral = addPipe(`joist-space-header.${fixture.id}`, topEnd, headerPort.point);
      if (!lateral) continue;
      connect(topOut, lateral.fromPort);
      const joinElbowId = `joist-space-header-elbow.${fixture.id}`;
      const joinIn = addPort(`${joinElbowId}.in`, joinElbowId, "in", headerPort.point, opposite(lateralVector));
      const joinOut = addPort(`${joinElbowId}.out`, joinElbowId, "out", headerPort.point, opposite(headerPort.axis));
      fittings.push({ id: joinElbowId, type: "elbow", ports: [
        { portId: joinIn.id, role: "in" }, { portId: joinOut.id, role: "out" },
      ] });
      connect(lateral.toPort, joinIn);
      connect(joinOut, headerPort);
    }
    const candidate: PortNetwork = { ...network, ports, pipes, fittings, connections,
      supplementalVentPipeIds: [...new Set([...(network.supplementalVentPipeIds ?? []), supplemental.id])],
      joistSpaceVentPipeIds: [...new Set([...(network.joistSpaceVentPipeIds ?? []), runId])],
      ...(yellow ? { yellowVentPipeIds: [...new Set([...(network.yellowVentPipeIds ?? []), runId])] } : {}) };
    variants.push(attachExistingOpenings(candidate, site));
  }
  return variants;
}

/** Add a yellow 3.5-inch wall chase around one straight wall-parallel vent header using four real elbows. */
export function wallBumpOutVentVariants(network: PortNetwork, input: PortNetworkSearchInput,
  weights: CostWeights): PortNetwork[] {
  const site = input.site;
  const wallAlong = site?.wallAlong;
  if (!site || !wallAlong) return [];
  const wallPerp = wallAlong === "x" ? "z" : "x";
  const wallMembers = site.members.filter((member) => member.kind === "stud" || member.kind === "plate");
  if (!wallMembers.length) return [];
  const faceMin = Math.min(...wallMembers.map((member) => member.box.min[wallPerp]));
  const faceMax = Math.max(...wallMembers.map((member) => member.box.max[wallPerp]));
  const variants: PortNetwork[] = [];
  const portMap = new Map(network.ports.map((port) => [port.id, port]));
  for (const pipe of network.pipes.filter((candidate) => candidate.service === "dry-vent" &&
    (candidate.id.startsWith("air-header.") || candidate.id.startsWith("joist-space-header.")))) {
    const from = portMap.get(pipe.fromPortId);
    const to = portMap.get(pipe.toPortId);
    if (!from || !to || Math.abs(from.point.y - to.point.y) > EPS ||
        Math.abs(from.point[wallAlong] - to.point[wallAlong]) <= EPS) continue;
    const fromLink = network.connections.find((connection) => connection.aPortId === from.id || connection.bPortId === from.id);
    const toLink = network.connections.find((connection) => connection.aPortId === to.id || connection.bPortId === to.id);
    if (!fromLink || !toLink) continue;
    const externalFromId = fromLink.aPortId === from.id ? fromLink.bPortId : fromLink.aPortId;
    const externalToId = toLink.aPortId === to.id ? toLink.bPortId : toLink.aPortId;
    const externalFrom = portMap.get(externalFromId);
    const externalTo = portMap.get(externalToId);
    if (!externalFrom || !externalTo) continue;
    const direction = Math.sign(to.point[wallAlong] - from.point[wallAlong]);
    const diameter = PIPE_OD[pipe.sizeIn as keyof typeof PIPE_OD] ?? pipe.sizeIn;
    const radius = Math.max(diameter, hubOutsideDiameter(pipe.sizeIn as 1.5 | 2 | 3 | 4)) / 2 +
      (site.pipeClearanceIn ?? 0);
    for (const side of [-1, 1] as const) {
      const face = side < 0 ? faceMin : faceMax;
      const offsetDistance = 3.5 - radius;
      if (offsetDistance <= EPS) continue;
      const outboardPerp = face + side * offsetDistance;
      const fromBend = { ...from.point, [wallPerp]: outboardPerp };
      const toBend = { ...to.point, [wallPerp]: outboardPerp };
      // Skip degenerate elbows/pipes. The header may approach the wall at an
      // angle, so its endpoints need not share a perpendicular coordinate.
      if ([vector(from.point, fromBend), vector(fromBend, toBend), vector(toBend, to.point)]
        .some((segment) => length(segment) <= EPS)) continue;
      const segmentPoints = [from.point, fromBend, toBend, to.point];
      if (segmentPoints.some((point) => point[wallPerp] < Math.min(faceMin, faceMax) - 3.5 - EPS ||
          point[wallPerp] > Math.max(faceMin, faceMax) + 3.5 + EPS)) continue;
      const ports = network.ports.filter((port) => port.id !== from.id && port.id !== to.id);
      const pipes = network.pipes.filter((candidate) => candidate.id !== pipe.id);
      const fittings = [...network.fittings];
      const connections = network.connections.filter((connection) =>
        connection !== fromLink && connection !== toLink);
      const addPort = (id: string, componentId: string, role: string, point: PortPoint, axis: PortPoint) => {
        const next = pointPort(id, componentId, role, point, axis);
        ports.push(next);
        return next;
      };
      const addElbow = (id: string, point: PortPoint, inAxis: PortPoint, outAxis: PortPoint) => {
        const inlet = addPort(`${id}.in`, id, "in", point, inAxis);
        const outlet = addPort(`${id}.out`, id, "out", point, outAxis);
        fittings.push({ id, type: "elbow", ports: [
          { portId: inlet.id, role: "in" }, { portId: outlet.id, role: "out" },
        ] });
        return { inlet, outlet };
      };
      const addVent = (id: string, start: PortPoint, end: PortPoint) => {
        const axis = unit(vector(start, end));
        const inlet = addPort(`${id}.from`, id, "from", start, opposite(axis));
        const outlet = addPort(`${id}.to`, id, "to", end, axis);
        pipes.push({ id, fromPortId: inlet.id, toPortId: outlet.id, sizeIn: pipe.sizeIn, service: "dry-vent" });
        return { inlet, outlet };
      };
      const normal = { x: 0, y: 0, z: 0, [wallPerp]: side } as PortPoint;
      const along = { x: 0, y: 0, z: 0, [wallAlong]: direction } as PortPoint;
      const entry = addElbow(`wall-chase-entry.${pipe.id}.${side}`, from.point, from.axis, normal);
      const first = addVent(`wall-chase-offset.${pipe.id}.${side}`, from.point, fromBend);
      connections.push({ aPortId: externalFrom.id, bPortId: entry.inlet.id },
        { aPortId: entry.outlet.id, bPortId: first.inlet.id });
      const turnOut = addElbow(`wall-chase-turn-out.${pipe.id}.${side}`, fromBend, opposite(normal), along);
      const middle = addVent(`wall-chase-header.${pipe.id}.${side}`, fromBend, toBend);
      connections.push({ aPortId: first.outlet.id, bPortId: turnOut.inlet.id },
        { aPortId: turnOut.outlet.id, bPortId: middle.inlet.id });
      const turnBack = addElbow(`wall-chase-turn-back.${pipe.id}.${side}`, toBend, opposite(along), opposite(normal));
      const last = addVent(`wall-chase-return.${pipe.id}.${side}`, toBend, to.point);
      connections.push({ aPortId: middle.outlet.id, bPortId: turnBack.inlet.id },
        { aPortId: turnBack.outlet.id, bPortId: last.inlet.id });
      const exit = addElbow(`wall-chase-exit.${pipe.id}.${side}`, to.point, normal, to.axis);
      connections.push({ aPortId: last.outlet.id, bPortId: exit.inlet.id },
        { aPortId: exit.outlet.id, bPortId: externalTo.id });
      const margin = radius;
      const min = { x: Math.min(...segmentPoints.map((point) => point.x)) - margin,
        y: Math.min(...segmentPoints.map((point) => point.y)) - margin,
        z: Math.min(...segmentPoints.map((point) => point.z)) - margin };
      const max = { x: Math.max(...segmentPoints.map((point) => point.x)) + margin,
        y: Math.max(...segmentPoints.map((point) => point.y)) + margin,
        z: Math.max(...segmentPoints.map((point) => point.z)) + margin };
      const modification: Lane3Modification = { id: `yellow-wall-chase:${pipe.id}:${side}`, kind: "bump-out", tier: 1,
        amountIn: 3.5, cost: weights.bump, from: min, to: max, yellowLabel: "wall-bump-out" };
      const allPorts = new Map([...network.ports, ...ports].map((candidate) => [candidate.id, candidate]));
      const pipesWithWallOpenings = pipes.map((candidate) => {
        const start = allPorts.get(candidate.fromPortId)?.point;
        const end = allPorts.get(candidate.toPortId)?.point;
        if (!start || !end) return candidate;
        const delta = vector(start, end);
        const pipeDiameter = PIPE_OD[candidate.sizeIn as keyof typeof PIPE_OD] ?? candidate.sizeIn;
        const pipeRadius = pipeDiameter / 2;
        const magnitude = length(delta);
        const references = [...(candidate.penetrations ?? [])];
        for (const member of wallMembers) {
          const extents = { x: member.box.max.x - member.box.min.x,
            y: member.box.max.y - member.box.min.y, z: member.box.max.z - member.box.min.z };
          const axis = (Object.keys(extents) as Array<keyof typeof extents>)
            .reduce((best, current) => extents[best] <= extents[current] ? best : current);
          if (Math.abs(delta[axis]) <= EPS || magnitude <= EPS ||
              Math.abs(delta[axis]) / magnitude < Math.cos(10 * Math.PI / 180)) continue;
          const plane = (member.box.min[axis] + member.box.max[axis]) / 2;
          const t = (plane - start[axis]) / delta[axis];
          if (t < -EPS || t > 1 + EPS) continue;
          const hit = { x: start.x + delta.x * t, y: start.y + delta.y * t, z: start.z + delta.z * t };
          const crossAxes = (["x", "y", "z"] as const).filter((coordinate) => coordinate !== axis);
          if (crossAxes.some((coordinate) => hit[coordinate] < member.box.min[coordinate] - pipeRadius - EPS ||
              hit[coordinate] > member.box.max[coordinate] + pipeRadius + EPS)) continue;
          const opening = site.openings.find((candidateOpening) => candidateOpening.status === "existing" &&
            candidateOpening.memberId === member.id && candidateOpening.memberKind === member.kind &&
            candidateOpening.axis === axis && candidateOpening.diameterIn + EPS >= pipeDiameter &&
            Math.hypot(hit[crossAxes[0]] - candidateOpening.center[crossAxes[0]],
              hit[crossAxes[1]] - candidateOpening.center[crossAxes[1]]) <=
              candidateOpening.diameterIn / 2 - pipeRadius + EPS);
          if (opening && !references.some((reference) => reference.memberId === member.id)) {
            references.push({ memberId: member.id, openingId: opening.id });
          }
        }
        return references.length ? { ...candidate, penetrations: references } : candidate;
      });
      const candidate: PortNetwork = { ...network, ports, pipes: pipesWithWallOpenings, fittings, connections,
        modifications: [...(network.modifications ?? []), modification] };
      // Only reject an undeclared crossing on one of the three new
      // axis-aligned legs. Other branches still need their opening proposals.
      // The final verify call checks the entire network, including fittings.
      const wallConflicts = [first, middle, last].some(({ inlet, outlet }) => {
        const leg = pipesWithWallOpenings.find((item) => item.id === inlet.componentId)!;
        return wallMembers.some((member) => {
          if (leg.penetrations?.some((use) => use.memberId === member.id)) return false;
          const gaps = (["x", "y", "z"] as const).map((axis) => Math.max(0,
            member.box.min[axis] - Math.max(inlet.point[axis], outlet.point[axis]),
            Math.min(inlet.point[axis], outlet.point[axis]) - member.box.max[axis]));
          return Math.hypot(...gaps) + EPS < diameter / 2 + (site.pipeClearanceIn ?? 0);
        });
      });
      if (!wallConflicts) variants.push(candidate);
    }
  }
  return variants;
}

function proposedOpeningVariants(network: PortNetwork, site: Lane3Site | undefined,
  tier: 1 | 2, weights: CostWeights, allowYellowBracket = false): PortNetwork[] {
  if (!site) return [];
  const ports = new Map(network.ports.map((port) => [port.id, port]));
  const variants: PortNetwork[] = [];
  const axes = ["x", "y", "z"] as const;
  for (const pipe of network.pipes) {
    const from = ports.get(pipe.fromPortId)?.point;
    const to = ports.get(pipe.toPortId)?.point;
    if (!from || !to) continue;
    const delta = vector(from, to);
    const runLength = length(delta);
    if (runLength <= EPS) continue;
    const pipeDiameter = PIPE_OD[pipe.sizeIn as keyof typeof PIPE_OD] ?? pipe.sizeIn;
    for (const member of site.members) {
      const existingUse = pipe.penetrations?.find((use) => use.memberId === member.id &&
        site.openings.some((opening) => opening.id === use.openingId && opening.status === "existing"));
      if (pipe.penetrations?.some((use) => use.memberId === member.id && use.openingId !== existingUse?.openingId)) continue;
      const extents = axes.map((axis) => member.box.max[axis] - member.box.min[axis]);
      const axis = axes.reduce((best, current) => extents[axes.indexOf(best)] <= extents[axes.indexOf(current)] ? best : current);
      const axisAlignment = Math.abs(delta[axis]) / runLength;
      const yellowDiagonalVent = pipe.service === "dry-vent" &&
        (network.yellowVentPipeIds ?? []).includes(pipe.id) && member.kind === "subfloor" && axisAlignment + EPS >= 0.5;
      if (axisAlignment < Math.cos(10 * Math.PI / 180) && !yellowDiagonalVent) continue;
      const plane = (member.box.min[axis] + member.box.max[axis]) / 2;
      const t = (plane - from[axis]) / delta[axis];
      const startsInside = (["x", "y", "z"] as const).every((coordinate) =>
        from[coordinate] >= member.box.min[coordinate] - EPS && from[coordinate] <= member.box.max[coordinate] + EPS);
      if (t < -EPS || t > 1 + EPS) continue;
      if ((t <= EPS || t >= 1 - EPS) && !startsInside) continue;
      const crossing = { x: from.x + delta.x * t, y: from.y + delta.y * t, z: from.z + delta.z * t };
      const crossAxes = axes.filter((coordinate) => coordinate !== axis);
      if (crossAxes.some((coordinate) => crossing[coordinate] < member.box.min[coordinate] - EPS ||
          crossing[coordinate] > member.box.max[coordinate] + EPS)) continue;

      // A moved existing joist hole is a priced Tier 1 input change, not a
      // new bore. Put the existing hole at this pipe's actual crossing point
      // only when no other pipe in this candidate still depends on its old
      // location and the moved circle remains inside the member/edge limits.
      if (tier === 1 && member.kind === "joist") {
        const relocationCandidates = site.openings.filter((opening) => opening.status === "existing" &&
          opening.memberId === member.id && opening.axis === axis && !opening.id.startsWith("existing-stack"))
          .map((opening) => ({ opening, distance: Math.hypot(...crossAxes.map((coordinate) =>
            crossing[coordinate] - opening.center[coordinate])) }))
          .filter(({ opening, distance }) => distance > EPS &&
            !network.pipes.some((other) => other.id !== pipe.id &&
              other.penetrations?.some((use) => use.openingId === opening.id)))
          .sort((left, right) => left.distance - right.distance || left.opening.id.localeCompare(right.opening.id));
        const nearest = relocationCandidates[0];
        if (nearest) {
          const original = nearest.opening;
          const radius = original.diameterIn / 2;
          const verticalAxis = crossAxes.find((coordinate) => coordinate === "y");
          const horizontalAxis = crossAxes.find((coordinate) => coordinate !== "y");
          const verticalClear = verticalAxis && crossing[verticalAxis] - radius >= member.box.min[verticalAxis] + 2 - EPS &&
            crossing[verticalAxis] + radius <= member.box.max[verticalAxis] - 2 + EPS;
          const horizontalClear = horizontalAxis && crossing[horizontalAxis] - radius >= member.box.min[horizontalAxis] - EPS &&
            crossing[horizontalAxis] + radius <= member.box.max[horizontalAxis] + EPS;
          if (verticalClear && horizontalClear && original.diameterIn <= member.depthIn / 3 + EPS) {
            const openingId = `moved:${original.id}:${pipe.id}`;
            const center = { ...crossing, [axis]: plane };
            const moveDistance = Math.hypot(...crossAxes.map((coordinate) => center[coordinate] - original.center[coordinate]));
            const opening = { ...original, id: openingId, center, status: "proposed" as const };
            const modification: Lane3Modification = { id: `mod:${openingId}`, kind: "move-hole", tier: 1,
              amountIn: moveDistance, cost: weights.reframe * Math.max(moveDistance, 0.25), memberId: member.id,
              openingId, replacesOpeningId: original.id, from: { ...original.center }, to: { ...center } };
            variants.push({ ...network,
              pipes: network.pipes.map((entry) => entry.id === pipe.id ? { ...entry,
                penetrations: [...(entry.penetrations ?? []).filter((use) => use.memberId !== member.id),
                  { memberId: member.id, openingId }] } : entry),
              proposedOpenings: [...(network.proposedOpenings ?? []), opening],
              modifications: [...(network.modifications ?? []), modification],
            });
          }
        }
      }

      const nearbyHole = (existingUse && site.openings.find((opening) => opening.id === existingUse.openingId)) ??
        site.openings.find((opening) => opening.status === "existing" && opening.memberId === member.id &&
          opening.axis === axis && !opening.id.startsWith("existing-stack") && crossAxes.every((coordinate) =>
            Math.abs(opening.center[coordinate] - crossing[coordinate]) <= opening.diameterIn / 2 + pipeDiameter / 2));
      let openingId: string;
      let openingDiameter: number;
      let openingCenter: PortPoint;
      let kind: Lane3Modification["kind"];
      let cost: number;
      let amountIn: number;
      let replacesOpeningId: string | undefined;
      let yellowLabel: Lane3Modification["yellowLabel"];
      // The checker requires only that the physical opening contain the pipe
      // OD. Preferred hole clearance is not a second code margin around the
      // bore and must not inflate the priced enlargement.
      const centerDelta = nearbyHole ? crossAxes.map((coordinate) => crossing[coordinate] - nearbyHole.center[coordinate]) : [];
      const centerShift = nearbyHole ? Math.hypot(...centerDelta) : 0;
      // Move the enlarged opening center between the original hole and the
      // pipe center. This minimizes the new diameter while containing both
      // circles; centering every enlargement on the pipe needlessly discards
      // the center-shift allowance.
      const enlargedDiameter = nearbyHole
        ? Math.max(pipeDiameter, (nearbyHole.diameterIn + pipeDiameter) / 2 + centerShift) : 0;
      if (tier === 1 && nearbyHole && enlargedDiameter > nearbyHole.diameterIn + EPS) {
        openingDiameter = enlargedDiameter;
        const centerMove = Math.max(0, (openingDiameter - nearbyHole.diameterIn) / 2);
        const openingCrossCenter = { ...nearbyHole.center };
        if (centerShift > EPS) crossAxes.forEach((coordinate, index) => {
          openingCrossCenter[coordinate] += centerDelta[index] * centerMove / centerShift;
        });
        openingCenter = { ...openingCrossCenter, [axis]: plane };
        let bracketedBeyondDepthLimit = false;
        if (member.kind === "joist") {
          const fromBottom = openingCenter.y - member.box.min.y;
          const edgeDiameterMax = 2 * (Math.min(fromBottom, member.depthIn - fromBottom) - 2);
          if (openingDiameter > edgeDiameterMax + EPS) continue;
          if (openingDiameter > member.depthIn / 3 + EPS) {
            if (!allowYellowBracket) continue;
            bracketedBeyondDepthLimit = true;
          }
        }
        if (openingDiameter <= nearbyHole.diameterIn + EPS || openingDiameter + EPS < pipeDiameter) continue;
        openingId = `enlarged:${nearbyHole.id}:${pipe.id}`;
        kind = bracketedBeyondDepthLimit ? "bracketed-enlarge-hole" : "enlarge-hole";
        if (bracketedBeyondDepthLimit) yellowLabel = "metal-bracket";
        cost = weights.reframe * (openingDiameter - nearbyHole.diameterIn) +
          (bracketedBeyondDepthLimit ? weights.stud : 0);
        amountIn = openingDiameter - nearbyHole.diameterIn;
        replacesOpeningId = nearbyHole.id;
      } else if (!nearbyHole && tier === 1 && member.kind === "stud" && site.constraints.allowStudPenetrations &&
          (!site.newBoreKinds || site.newBoreKinds.includes("stud"))) {
        const limit = studBoreLimit(member.depthIn, member.bearing);
        const unclamped = legalOpeningDiameter(pipeDiameter, site.holeClearanceIn);
        const sized = legalOpeningDiameter(pipeDiameter, site.holeClearanceIn, limit);
        if (unclamped === undefined) continue;
        if (sized === undefined && !member.bearing && site.wallAlong === axis) {
          const along = site.wallAlong;
          // Prefer the side with more room to the nearest turn or drop.
          // Keep both legal choices for the single and paired-change passes.
          const leftRoom = member.box.min[along] - Math.min(from[along], to[along]);
          const rightRoom = Math.max(from[along], to[along]) - member.box.max[along];
          const sides = leftRoom >= rightRoom ? [-1, 1] as const : [1, -1] as const;
          for (const side of sides) {
            const sisterId = `${member.id}:sister:${side < 0 ? "negative" : "positive"}`;
            const sisterMinAlong = side < 0 ? member.box.min[along] - 1.5 : member.box.max[along];
            const sisterMaxAlong = side < 0 ? member.box.min[along] : member.box.max[along] + 1.5;
            const startAlong = from[along];
            const endAlong = to[along];
            if (!((startAlong <= sisterMinAlong + EPS && endAlong >= sisterMaxAlong - EPS) ||
                  (endAlong <= sisterMinAlong + EPS && startAlong >= sisterMaxAlong - EPS))) continue;
            const siblingPlane = (sisterMinAlong + sisterMaxAlong) / 2;
            const siblingT = (siblingPlane - from[along]) / delta[along];
            if (siblingT < -EPS || siblingT > 1 + EPS) continue;
            const siblingCrossing = { x: from.x + delta.x * siblingT, y: from.y + delta.y * siblingT,
              z: from.z + delta.z * siblingT };
            if (crossAxes.some((coordinate) => siblingCrossing[coordinate] < member.box.min[coordinate] - EPS ||
                siblingCrossing[coordinate] > member.box.max[coordinate] + EPS)) continue;
            const openingId = `stud-sister-bore:${member.id}:${side < 0 ? "negative" : "positive"}:${pipe.id}`;
            const sisterOpeningId = `${openingId}:sister`;
            const diameterIn = unclamped;
            const originalOpening = { id: openingId, memberId: member.id, memberKind: member.kind,
              memberIndex: Number(member.id.match(/\d+/)?.[0] ?? 0),
              center: { ...crossing, [axis]: plane }, diameterIn, axis, status: "proposed" as const };
            const sisterOpening = { ...originalOpening, id: sisterOpeningId, memberId: sisterId,
              center: { ...siblingCrossing, [axis]: siblingPlane } };
            const modification: Lane3Modification = { id: `mod:${openingId}`, kind: "stud-sister", tier: 1,
              amountIn: 1.5, cost: weights.stud, memberId: member.id, sisterSide: side,
              openingId, openingIds: [openingId, sisterOpeningId] };
            variants.push({ ...network,
              pipes: network.pipes.map((entry) => entry.id === pipe.id ? { ...entry,
                penetrations: [...(entry.penetrations ?? []).filter((use) => use.memberId !== member.id && use.memberId !== sisterId),
                  { memberId: member.id, openingId }, { memberId: sisterId, openingId: sisterOpeningId }] } : entry),
              proposedOpenings: [...(network.proposedOpenings ?? []), originalOpening, sisterOpening],
              modifications: [...(network.modifications ?? []), modification],
            });
          }
          continue;
        }
        // Prefer a bore that satisfies the stud limit. An oversized bore is still
        // proposed so the independent checker can reject it instead of hiding the collision.
        openingDiameter = sized ?? unclamped;
        openingId = `stud-bore:${member.id}:${pipe.id}`;
        openingCenter = { ...crossing, [axis]: plane };
        kind = "stud-bore";
        cost = weights.stud;
        amountIn = openingDiameter;
      } else if (!nearbyHole && tier === 1 && member.kind === "plate" && member.id === "plate-bottom" &&
          site.constraints.allowStudPenetrations) {
        openingDiameter = Math.ceil((pipeDiameter + site.holeClearanceIn - EPS) * 4) / 4;
        openingId = `plate-bore:${member.id}:${pipe.id}`;
        openingCenter = { ...crossing, [axis]: plane };
        kind = "plate-bore";
        cost = weights.stud;
        amountIn = openingDiameter;
      } else if (!nearbyHole && tier === 1 && member.kind === "plate" &&
          member.id.startsWith("plate-top-") && pipe.service === "dry-vent" && site.constraints.allowStudPenetrations) {
        openingDiameter = Math.ceil((pipeDiameter + site.holeClearanceIn - EPS) * 4) / 4;
        openingId = `plate-bore:${member.id}:${pipe.id}`;
        openingCenter = { ...crossing, [axis]: plane };
        kind = "plate-bore";
        cost = weights.stud;
        amountIn = openingDiameter;
      } else if (!nearbyHole && tier === 1 && member.kind === "subfloor" &&
          (() => {
            const fixtureId = pipe.id.startsWith("drop.") ? pipe.id.slice("drop.".length)
              : pipe.id.startsWith("dry-rise.") ? pipe.id.slice("dry-rise.".length)
                : pipe.id.startsWith("joist-space-vent.") ? pipe.id.slice("joist-space-vent.".length) : "";
            return !!fixtureId && (site.fixtureOutlets[fixtureId] === "wall" ||
              ((pipe.id.startsWith("dry-rise.") || pipe.id.startsWith("joist-space-vent.")) &&
                site.fixtureOutlets[fixtureId] === "floor"));
          })()) {
        openingDiameter = Math.ceil((pipeDiameter + site.holeClearanceIn - EPS) * 4) / 4;
        openingId = `subfloor-bore:${member.id}:${pipe.id}`;
        openingCenter = { ...crossing, [axis]: plane };
        kind = "subfloor-bore";
        cost = weights.stud;
        amountIn = openingDiameter;
      } else if (!nearbyHole && tier === 2 && member.kind === "joist" && site.constraints.allowJoistPenetrations &&
          (!site.newBoreKinds || site.newBoreKinds.includes("joist"))) {
        openingDiameter = Math.ceil((pipeDiameter + site.holeClearanceIn - EPS) * 4) / 4;
        openingId = `joist-bore:${member.id}:${pipe.id}`;
        openingCenter = { ...crossing, [axis]: plane };
        kind = "joist-bore";
        cost = weights.laneBore;
        amountIn = openingDiameter;
      } else {
        continue;
      }
      const opening = { id: openingId, memberId: member.id, memberKind: member.kind,
        memberIndex: Number(member.id.match(/\d+/)?.[0] ?? 0), center: openingCenter,
        diameterIn: openingDiameter, axis, status: "proposed" as const };
      const modification: Lane3Modification = { id: `mod:${openingId}`, kind, tier, amountIn, cost,
        memberId: member.id, openingId, ...(replacesOpeningId ? { replacesOpeningId } : {}),
        ...(yellowLabel ? { yellowLabel } : {}) };
      variants.push({ ...network,
        pipes: network.pipes.map((entry) => entry.id === pipe.id ? { ...entry,
          penetrations: [...(entry.penetrations ?? []).filter((use) => use.memberId !== member.id),
            { memberId: member.id, openingId }] } : entry),
        proposedOpenings: [...(network.proposedOpenings ?? []), opening],
        modifications: [...(network.modifications ?? []), modification],
      });
    }
  }
  if (tier === 2 && variants.length > 1) {
    const allBoreVariants = variants.filter((candidate) => candidate.modifications?.length === 1 &&
      candidate.modifications[0].kind === "joist-bore");
    const uniqueBores = new Map<string, NonNullable<PortNetwork["proposedOpenings"]>[number]>();
    const addedUses = new Map<string, Array<{ memberId: string; openingId: string }>>();
    for (const candidate of allBoreVariants) {
      const opening = candidate.proposedOpenings?.[0];
      const modification = candidate.modifications?.[0];
      if (!opening || !modification) continue;
      uniqueBores.set(opening.id, opening);
      const pipeId = opening.id.slice(`joist-bore:${opening.memberId}:`.length);
      addedUses.set(pipeId, [...(addedUses.get(pipeId) ?? []), { memberId: opening.memberId, openingId: opening.id }]);
    }
    if (uniqueBores.size > 1) {
      const modifications = allBoreVariants.flatMap((candidate) => candidate.modifications ?? []);
      const dedupedModifications = [...new Map(modifications.map((modification) => [modification.id, modification])).values()];
      variants.push({ ...network,
        pipes: network.pipes.map((pipe) => ({ ...pipe,
          penetrations: [...(pipe.penetrations ?? []), ...(addedUses.get(pipe.id) ?? [])] })),
        proposedOpenings: [...(network.proposedOpenings ?? []), ...uniqueBores.values()],
        modifications: [...(network.modifications ?? []), ...dedupedModifications],
      });
    }
  }
  return variants;
}

/** A sister is framing shared by the whole network. A drain and an air
 * header may require separate, differently sized bores in the same pair.
 * Charge per bore run, and attach every pair to one physical modification. */
function allocateStudSisters(network: PortNetwork, site: Lane3Site): PortNetwork {
  const changes = network.modifications ?? [];
  const axis = site.wallAlong;
  if (!axis || !changes.some((change) => change.kind === "stud-sister")) return network;
  const allocated = new Map<string, Lane3Modification>();
  const openings = [...(network.proposedOpenings ?? [])];
  const extraUses = new Map<string, { memberId: string; openingId: string }[]>();
  const absorbed = new Set<Lane3Modification>();
  for (const change of changes) {
    if (change.kind !== "stud-sister" || !change.memberId || !change.sisterSide) continue;
    const sibling = `${change.memberId}:sister:${change.sisterSide < 0 ? "negative" : "positive"}`;
    const existing = allocated.get(sibling);
    if (!existing) {
      allocated.set(sibling, { ...change, openingIds: [...(change.openingIds ?? [])] });
    } else {
      existing.openingIds!.push(...(change.openingIds ?? []));
      existing.cost += change.cost;
    }
    absorbed.add(change);
  }
  for (const [sibling, sister] of allocated) {
    const member = site.members.find((item) => item.id === sister.memberId)!;
    const face = sister.sisterSide === -1 ? member.box.min[axis] : member.box.max[axis];
    const plane = face + sister.sisterSide! * 0.75;
    for (const bore of changes) {
      if (bore.kind !== "stud-bore" || bore.memberId !== member.id || absorbed.has(bore)) continue;
      const opening = openings.find((item) => item.id === bore.openingId);
      const pipe = network.pipes.find((item) => item.penetrations?.some((use) => use.openingId === bore.openingId));
      if (!pipe || !opening || opening.axis !== axis) continue;
      const from = network.ports.find((port) => port.id === pipe.fromPortId)!.point;
      const to = network.ports.find((port) => port.id === pipe.toPortId)!.point;
      // Never claim a crossing for a pipe ending in the added wood.
      if (Math.min(from[axis], to[axis]) > plane - 0.75 + EPS ||
          Math.max(from[axis], to[axis]) < plane + 0.75 - EPS) continue;
      const t = (plane - from[axis]) / (to[axis] - from[axis]);
      const center = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t,
        z: from.z + (to.z - from.z) * t };
      const openingId = `${opening.id}:sister`;
      openings.push({ ...opening, id: openingId, memberId: sibling, center });
      extraUses.set(pipe.id, [...(extraUses.get(pipe.id) ?? []), { memberId: sibling, openingId }]);
      sister.openingIds!.push(opening.id, openingId);
      sister.cost += bore.cost;
      absorbed.add(bore);
    }
  }
  return { ...network, proposedOpenings: openings,
    modifications: [...changes.filter((change) => !absorbed.has(change)), ...allocated.values()],
    pipes: network.pipes.map((pipe) => extraUses.has(pipe.id)
      ? { ...pipe, penetrations: [...(pipe.penetrations ?? []), ...extraUses.get(pipe.id)!] } : pipe) };
}

/** Combine two distinct Tier 1 opening changes for one route geometry. */
function twoModificationVariants(base: PortNetwork, site: Lane3Site | undefined,
  weights: CostWeights): PortNetwork[] {
  if (!site) return [];
  const existingChanges = base.modifications ?? [];
  if (existingChanges.length === 1 && existingChanges[0].kind === "move-outlet") {
    return proposedOpeningVariants(base, site, 1, weights)
      .filter((candidate) => (candidate.modifications?.length ?? 0) === 2)
      .sort((left, right) => (left.modifications ?? []).reduce((sum, item) => sum + item.cost, 0) -
        (right.modifications ?? []).reduce((sum, item) => sum + item.cost, 0));
  }
  const singleChanges = proposedOpeningVariants(base, site, 1, weights)
    .filter((candidate) => (candidate.modifications?.length ?? 0) === 1);
  const baseModificationIds = new Set((base.modifications ?? []).map((item) => item.id));
  const result = new Map<string, PortNetwork>();
  for (let left = 0; left < singleChanges.length; left++) {
    for (let right = left + 1; right < singleChanges.length; right++) {
      const first = singleChanges[left];
      const second = singleChanges[right];
      const a = first.modifications!.find((item) => !baseModificationIds.has(item.id))!;
      const b = second.modifications!.find((item) => !baseModificationIds.has(item.id))!;
      if (a.id === b.id || (a.openingId && a.openingId === b.openingId) ||
          (a.replacesOpeningId && a.replacesOpeningId === b.replacesOpeningId)) continue;
      const usesA = first.pipes.flatMap((pipe) => (pipe.penetrations ?? [])
        .filter((use) => !base.pipes.find((item) => item.id === pipe.id)?.penetrations?.some((previous) =>
          previous.memberId === use.memberId && previous.openingId === use.openingId))
        .map((use) => ({ pipeId: pipe.id, ...use })));
      const usesB = second.pipes.flatMap((pipe) => (pipe.penetrations ?? [])
        .filter((use) => !base.pipes.find((item) => item.id === pipe.id)?.penetrations?.some((previous) =>
          previous.memberId === use.memberId && previous.openingId === use.openingId))
        .map((use) => ({ pipeId: pipe.id, ...use })));
      if (!usesA.length || !usesB.length || usesA.some((use) => usesB.some((other) =>
        use.pipeId === other.pipeId && use.memberId === other.memberId))) continue;
      const additions = [...(first.proposedOpenings ?? []).filter((opening) =>
        !(base.proposedOpenings ?? []).some((previous) => previous.id === opening.id)),
      ...(second.proposedOpenings ?? []).filter((opening) =>
        !(base.proposedOpenings ?? []).some((previous) => previous.id === opening.id))];
      const uniqueOpenings = [...new Map(additions.map((opening) => [opening.id, opening])).values()];
      if (uniqueOpenings.length < 2) continue;
      const addedUses = new Map<string, Array<{ memberId: string; openingId: string }>>();
      for (const use of [...usesA, ...usesB]) {
        addedUses.set(use.pipeId, [...(addedUses.get(use.pipeId) ?? []),
          { memberId: use.memberId, openingId: use.openingId }]);
      }
      const modifications = [...(base.modifications ?? []), a, b];
      const candidate: PortNetwork = { ...base,
        pipes: base.pipes.map((pipe) => ({ ...pipe,
          penetrations: [...(pipe.penetrations ?? []), ...(addedUses.get(pipe.id) ?? [])] })),
        proposedOpenings: [...(base.proposedOpenings ?? []), ...uniqueOpenings],
        modifications,
      };
      const signature = modifications.map((item) => item.id).sort().join("|");
      result.set(signature, allocateStudSisters(candidate, site));
    }
  }
  return [...result.values()].sort((left, right) =>
    (left.modifications ?? []).reduce((sum, item) => sum + item.cost, 0) -
    (right.modifications ?? []).reduce((sum, item) => sum + item.cost, 0));
}

/** Apply every distinct Tier 1 opening a concrete route needs. Pairs cover the two-change case. */
function bundleTier1Openings(network: PortNetwork, site: Lane3Site | undefined, weights: CostWeights,
  minimumChanges = 3): PortNetwork | undefined {
  if (!site) return undefined;
  const singles = proposedOpeningVariants(network, site, 1, weights)
    .filter((candidate) => (candidate.modifications?.length ?? 0) === (network.modifications?.length ?? 0) + 1);
  const baseIds = new Set((network.modifications ?? []).map((item) => item.id));
  const additions = new Map<string, { network: PortNetwork; id: string }>();
  for (const single of singles) {
    const added = single.modifications?.find((item) => !baseIds.has(item.id));
    if (added && !additions.has(added.id)) additions.set(added.id, { network: single, id: added.id });
  }
  if (additions.size < minimumChanges) return undefined;
  let merged: PortNetwork = {
    ...network,
    pipes: network.pipes.map((pipe) => ({ ...pipe, penetrations: [...(pipe.penetrations ?? [])] })),
    proposedOpenings: [...(network.proposedOpenings ?? [])],
    modifications: [...(network.modifications ?? [])],
  };
  const claimedMembersByPipe = new Map<string, Set<string>>();
  for (const { network: single, id } of additions.values()) {
    const openings = single.proposedOpenings?.filter((item) =>
      !(network.proposedOpenings ?? []).some((prior) => prior.id === item.id)) ?? [];
    const modification = single.modifications?.find((item) => item.id === id);
    if (!openings.length || !modification) continue;
    // A sister option contributes two paired penetrations for one pipe. The
    // opposite-side option for the same stud is an alternative, not an
    // additional change: combining both creates duplicate member references
    // and installs unnecessary sisters on both sides of the same bore.
    const newUses = single.pipes.flatMap((candidatePipe) => {
      const basePipe = network.pipes.find((candidate) => candidate.id === candidatePipe.id);
      return (candidatePipe.penetrations ?? []).filter((use) =>
        !(basePipe?.penetrations ?? []).some((prior) => prior.memberId === use.memberId && prior.openingId === use.openingId))
        .map((use) => ({ pipeId: candidatePipe.id, memberId: use.memberId }));
    });
    if (newUses.some((use) => claimedMembersByPipe.get(use.pipeId)?.has(use.memberId))) continue;
    for (const use of newUses) claimedMembersByPipe.set(use.pipeId,
      new Set([...(claimedMembersByPipe.get(use.pipeId) ?? []), use.memberId]));
    merged = {
      ...merged,
      pipes: merged.pipes.map((pipe) => {
        const updated = single.pipes.find((item) => item.id === pipe.id);
        const addedUses = (updated?.penetrations ?? []).filter((use) =>
          !(pipe.penetrations ?? []).some((prior) => prior.memberId === use.memberId && prior.openingId === use.openingId));
        return addedUses.length ? { ...pipe, penetrations: [...(pipe.penetrations ?? []), ...addedUses] } : pipe;
      }),
      proposedOpenings: [...(merged.proposedOpenings ?? []), ...openings],
      modifications: [...(merged.modifications ?? []), modification],
    };
  }
  return (merged.modifications?.length ?? 0) >= (network.modifications?.length ?? 0) + minimumChanges
    ? allocateStudSisters(merged, site) : undefined;
}

function applyJoistEscapes(input: PortNetworkSearchInput, topology: CandidateData, box: RangeBox,
  stations: Map<string, PortPoint>, routes: Map<string, PortPoint[]>, allowBumpOutEndRun = false): boolean {
  const site = input.site;
  if (!site || !joistLayout(site)) return false;
  const fixtures = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const terminalWorld = toWorldPoint(input.mainDrainTerminal.point, input.frame);
  const plans = new Map<string, JoistEscapePlan>();
  let lane = 0;
  for (const id of topology.junctionOrder) {
    const fixture = fixtures.get(id);
    const station = stations.get(id);
    if (!fixture || !station) return false;
    // Wall outlets already get a distinct in-wall horizontal run and a
    // bottom-plate drop. Do not send that path around joist ends as if it
    // started as a floor outlet in a joist bay.
    if (fixture.outlet === "wall") continue;
    const dropAlong = interval(box, `wallDrop.${id}.along`);
    const dropLocal = wallDropPoint(input, fixture, station, dropAlong ? (dropAlong.min + dropAlong.max) / 2 : undefined);
    const probeY = joistBandY(site);
    const dropWorld = toWorldPoint({ ...dropLocal, y: probeY }, input.frame);
    const stationWorld = toWorldPoint({ ...station, y: probeY }, input.frame);
    const plan = planJoistBayEscape(site, dropWorld, stationWorld, terminalWorld, requiredDrainSize(fixture),
      lane, site.pipeClearanceIn ?? 0, allowBumpOutEndRun);
    if (!plan) continue;
    plans.set(id, plan);
    const local = toLocalPoint(plan.station, input.frame);
    station.x = local.x;
    station.z = local.z;
    lane += 1;
  }
  if (!plans.size) return false;
  let downstream = { ...input.mainDrainTerminal.point };
  for (let index = topology.junctionOrder.length - 1; index >= 0; index--) {
    const id = topology.junctionOrder[index];
    const station = stations.get(id)!;
    const fixture = fixtures.get(id)!;
    const run = Math.hypot(station.x - downstream.x, station.z - downstream.z);
    const trunkY = downstream.y + run * MIN_GRADE;
    const dropAlong = interval(box, `wallDrop.${id}.along`);
    const dropLocal = wallDropPoint(input, fixture, station, dropAlong ? (dropAlong.min + dropAlong.max) / 2 : undefined);
    const straight = Math.hypot(station.x - dropLocal.x, station.z - dropLocal.z);
    const path = plans.get(id)?.horizontalIn ?? straight;
    const subfloorBottom = site.members.find((member) => member.kind === "subfloor")?.box.min.y;
    const fixtureSize = requiredDrainSize(fixture);
    const radius = (PIPE_OD[fixtureSize as keyof typeof PIPE_OD] ?? fixtureSize) / 2;
    const landingCeiling = (subfloorBottom ?? fixture.drainOutlet.y - MIN_FLOOR_DROP_IN) - radius - (site.pipeClearanceIn ?? 0);
    const branchCeiling = landingCeiling - Math.max(path, EPS) * MIN_GRADE;
    if (trunkY > branchCeiling + 0.05) return false;
    station.y = trunkY;
    downstream = station;
  }
  for (const [id, plan] of plans) {
    const station = stations.get(id)!;
    const local = plan.waypoints.map((point) => toLocalPoint(point, input.frame));
    const fall = plan.horizontalIn * MIN_GRADE;
    const lengths = local.slice(1).map((point, index) => Math.hypot(point.x - local[index].x, point.z - local[index].z));
    const total = lengths.reduce((sum, value) => sum + value, 0);
    if (total <= EPS) return false;
    let walked = 0;
    local[0].y = station.y + fall;
    for (let index = 1; index < local.length; index++) {
      walked += lengths[index - 1];
      local[index].y = local[0].y - fall * walked / total;
    }
    local[local.length - 1] = { ...station };
    routes.set(id, local);
  }
  return true;
}

/** Build necessary conditions from the same pre-escape station and
 * drop ceilings as candidateStations. Never assume the whole drain is an
 * unvented trap arm. A takeoff may occur before the junction. */
function withStationProofs(input: PortNetworkSearchInput, topology: SearchTopology,
  shared: boolean, allowEndRun: boolean): SearchTopology {
  const { mainDrainStart: start, site } = input;
  if (!start) return topology;
  const end = input.mainDrainTerminal.point;
  const bounds = site && framedRunBounds(site);
  const layout = joistLayout(site, 0);
  // A regular floor branch may be re-stationed beyond a joist end before
  // the floor check. If there is room there, keep its original station.
  const canRelocate = layout && bounds && (layout.pastMin > bounds.min || layout.pastMax < bounds.max);
  const dimensions = topology.dimensions.map(d => {
    if (!d.station) return d;
    const f = input.fixtures.find(f => d.id === `station.${f.id}.x`);
    if (!f) return d;
    const reach: StationReach = { start, end };
    if (bounds && !allowEndRun && (shared || f.outlet === "wall" || !canRelocate))
      reach.floor = { ...bounds, worldRun: p => toWorldPoint(p, input.frame)[bounds.axis] };
    const bottom = site?.members.find(m => m.kind === "subfloor")?.box.min.y;
    const clearanceLimited = f.outlet === "wall" && site?.fixtureOutlets[f.id] === "wall" && bottom !== undefined;
    const size = requiredDrainSize(f);
    const ceiling = clearanceLimited
      ? bottom - (PIPE_OD[size as keyof typeof PIPE_OD] ?? size) / 2 - (site?.pipeClearanceIn ?? 0)
      : f.drainOutlet.y - (f.outlet === "floor" ? MIN_FLOOR_DROP_IN : 0);
    // A variable wall drop lies between the affine images of its extreme
    // coordinates. Without explicit limits its position can depend on the
    // station, so leave that case to the full builder.
    const drops = topology.dimensions.find(v => v.id === `wallDrop.${f.id}.along`);
    const points = f.outlet !== "wall" || !site?.wallAlong ? [f.drainOutlet]
      : drops?.ranges.flatMap(r => [r.min, r.max].map(x => wallDropPoint(input, f, start, x))) ?? [];
    if (points.length) {
      const span = (k: "x" | "z") => ({ min: Math.min(...points.map(p => p[k])), max: Math.max(...points.map(p => p[k])) });
      reach.source = { x: span("x"), z: span("z"), ceiling, clearanceLimited };
    }
    return { ...d, station: { ...d.station, exclude: (cell: { min: number; max: number }) => stationExclusion(reach, cell) } };
  });
  return { ...topology, dimensions };
}

function fixedMainWindows(input: PortNetworkSearchInput, order: string[], box?: RangeBox) {
  const { mainDrainStart: start, mainDrainTerminal: end } = input;
  if (!start) return;
  const fixtures = new Map(input.fixtures.map(f => [f.id, f]));
  const legs = order.map(id => {
    const row = wyeRow(end.sizeIn, requiredDrainSize(fixtures.get(id)!), input.material);
    // Missing catalog data cannot justify narrowing an interval.
    return { id, runUp: row?.runUp ?? 0, runDown: row?.runDown ?? 0 };
  });
  const pitch = Math.max(Math.min(12, input.coarseStepIn), 3 * hubOutsideDiameter(end.sizeIn as keyof typeof PIPE_OD));
  let x = start.x;
  const hints = legs.map(({ runUp }, i) =>
    x += Math.max(i ? pitch : 0, (legs[i - 1]?.runDown ?? 0) + runUp + FINAL_STEP_IN));
  return stationWindows(start, end.point, legs, hints, box);
}

// Fitting proposals are separate from the quarter-inch lattice. A direct
// entry may be off-grid. The offset option reserves working space within
// the current interval, including when a neighbor moved during this fit.
function* branchStationChoices(input: PortNetworkSearchInput, fixture: SharedFixtureInput,
  slot: StationWindow, box: RangeBox, shared: boolean) {
  const { min, max, preferred } = slot;
  if (max - min <= EPS) {
    yield min;
    return;
  }
  const start = input.mainDrainStart!;
  if (!shared) {
    const along = interval(box, `wallDrop.${fixture.id}.along`);
    const drop = wallDropPoint(input, fixture, mainPoint(start, input.mainDrainTerminal.point, min),
      along && (along.min + along.max) / 2);
    const direct = drop.x + Math.abs(drop.z - start.z);
    if (direct >= min && direct <= max) yield direct;
  }
  yield Math.max(min, Math.min(max, preferred));
  const target = min + Math.min(FINAL_STEP_IN, (max - min) / 2);
  const aligned = start.x + Math.ceil((target - start.x - EPS) / FINAL_STEP_IN) * FINAL_STEP_IN;
  yield aligned < max - EPS ? aligned : target;
}

function candidateStations(
  input: PortNetworkSearchInput,
  topology: CandidateData,
  box: RangeBox,
  selected?: Map<string, number>,
): Map<string, PortPoint> | undefined {
  const fixtures = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const stations = new Map<string, PortPoint>();
  if (input.mainDrainStart && !selected) return;
  for (let index = topology.junctionOrder.length - 1; index >= 0; index--) {
    const id = topology.junctionOrder[index];
    const fixture = fixtures.get(id);
    const xRange = interval(box, `station.${id}.x`);
    const yRange = interval(box, `station.${id}.y`);
    const zRange = interval(box, `station.${id}.z`);
    const fixed = selected && mainPoint(input.mainDrainStart!, input.mainDrainTerminal.point, selected.get(id)!);
    if (!fixture || !xRange || (!fixed && (!yRange || !zRange))) return undefined;
    const x = fixed?.x ?? (xRange.min + xRange.max) / 2;
    const z = fixed?.z ?? (zRange!.min + zRange!.max) / 2;
    const stationPlan = { x, y: fixture.drainOutlet.y, z };
    const dropAlongRange = interval(box, `wallDrop.${id}.along`);
    const dropAlong = dropAlongRange ? (dropAlongRange.min + dropAlongRange.max) / 2 : undefined;
    const dropPoint = wallDropPoint(input, fixture, stationPlan, dropAlong);
    const wallRun = fixture.outlet === "wall" ? horizontalDistance(fixture.drainOutlet, dropPoint) : 0;
    const branchRun = horizontalDistance(dropPoint, stationPlan);
    const horizontal = wallRun + branchRun;
    if (!Number.isFinite(horizontal) || horizontal <= EPS) return undefined;
    const minimumFall = horizontal * MIN_GRADE;
    const branchMinimumY = input.mainDrainTerminal.point.y;
    let branchMaximumY = fixture.drainOutlet.y - minimumFall -
      (fixture.outlet === "floor" ? MIN_FLOOR_DROP_IN : 0);
    if (fixture.outlet === "wall" && input.site?.fixtureOutlets[id] === "wall") {
      const subfloorBottom = input.site.members.find((member) => member.kind === "subfloor")?.box.min.y;
      const fixtureSize = requiredDrainSize(fixture);
      const pipeRadius = (PIPE_OD[fixtureSize as keyof typeof PIPE_OD] ?? fixtureSize) / 2;
      if (subfloorBottom !== undefined) branchMaximumY = subfloorBottom - pipeRadius -
        (input.site.pipeClearanceIn ?? 0) - branchRun * MIN_GRADE;
    }
    const downstream = index + 1 < topology.junctionOrder.length
      ? stations.get(topology.junctionOrder[index + 1])!
      : input.mainDrainTerminal.point;
    const trunkRun = Math.hypot(downstream.x - x, downstream.z - z);
    const minimumTrunkY = downstream.y + trunkRun * MIN_GRADE;
    const desiredY = Math.min(branchMaximumY, Math.max(branchMinimumY, minimumTrunkY));
    const y = fixed?.y ?? Math.max(yRange!.min, Math.min(yRange!.max, desiredY));
    if (y < branchMinimumY - EPS || y > branchMaximumY + EPS || y + EPS < minimumTrunkY) {
      return undefined;
    }
    stations.set(id, { x, y, z });
  }
  return stations;
}

/** Build a generic existing-hole branch that crosses the joist chain, runs in the
 * trunk bay beside the fixed main, then approaches a downstream wye at 45°.
 * The main itself is never moved or re-threaded by this candidate family.
 */
export function planHoleChainParallelMainRoute(input: PortNetworkSearchInput, fixture: SharedFixtureInput,
  startLocal: PortPoint, stationLocal: PortPoint, nearMainStart = false): PortPoint[] | undefined {
  const site = input.site;
  if (!site || !input.mainDrainStart || fixture.outlet !== "floor") return undefined;
  const layout = joistLayout(site, 0);
  if (!layout) return undefined;
  const start = toWorldPoint(startLocal, input.frame);
  const station = toWorldPoint(stationLocal, input.frame);
  const mainStart = toWorldPoint(input.mainDrainStart, input.frame);
  const mainEnd = toWorldPoint(input.mainDrainTerminal.point, input.frame);
  const { spacing, run } = layout;
  const runSign = Math.sign(mainEnd[run] - mainStart[run]);
  if (!runSign || Math.abs(mainEnd[spacing] - mainStart[spacing]) > 0.05) return undefined;
  const branchOd = PIPE_OD[requiredDrainSize(fixture) as keyof typeof PIPE_OD] ?? requiredDrainSize(fixture);
  const mainOd = PIPE_OD[input.mainDrainTerminal.sizeIn as keyof typeof PIPE_OD] ?? input.mainDrainTerminal.sizeIn;
  const requiredGap = branchOd / 2 + mainOd / 2 + (site.pipeClearanceIn ?? 0);
  const bay = layout.bays.find((item) => mainStart[spacing] >= item.min - EPS && mainStart[spacing] <= item.max + EPS);
  if (!bay) return undefined;
  const branchRadius = branchOd / 2 + (site.pipeClearanceIn ?? 0);
  const aligned = Math.abs(start[spacing] - station[spacing]) <= EPS;
  // A centered outlet needs enough straight length on both diagonal legs.
  const offsets = aligned ? [...new Set([Math.max(requiredGap, 1.5 * branchOd), requiredGap])] : [requiredGap];
  // At an early wye the turn can lie upstream of the actual start of the
  // fixed main. A narrower bay is then usable without running parallel to
  // the main at less than the combined radii. Verify all clearances later.
  if (nearMainStart && aligned) {
    // Leave the outer part of the bay for a second parallel wall drain.
    offsets.unshift(Math.max(requiredGap, branchOd + 0.5 + 2 * site.pipeClearanceIn));
  }
  if (nearMainStart && !aligned) {
    const room = start[spacing] > station[spacing] ? bay.max - station[spacing] : station[spacing] - bay.min;
    const gap = Math.min(requiredGap, room - branchRadius);
    if (gap <= EPS || (station[run] - mainStart[run]) * runSign >= gap) return;
    offsets.splice(0, offsets.length, gap);
  }
  const laneValues = offsets.flatMap((gap) => [-1, 1].map((side) => station[spacing] + side * gap))
    .filter((value) => value >= bay.min + branchRadius - EPS && value <= bay.max - branchRadius + EPS)
    .sort((a, b) => aligned ? 0 : Math.abs(a - start[spacing]) - Math.abs(b - start[spacing]));
  for (const lane of laneValues) {
    const offset = Math.abs(lane - station[spacing]);
    const approachRun = station[run] - runSign * offset;
    const departureRun = start[run] + (aligned ? runSign * offset : 0);
    if ((approachRun - departureRun) * runSign <= EPS) continue;
    const crossed = site.members.filter((member) => member.kind === "joist" &&
      member.box.max[spacing] > Math.min(start[spacing], lane) + EPS &&
      member.box.min[spacing] < Math.max(start[spacing], lane) - EPS)
      .sort((a, b) => Math.abs(a.box.min[spacing] - start[spacing]) - Math.abs(b.box.min[spacing] - start[spacing]));
    if (!crossed.length && !aligned) continue;
    if (crossed.some((member) => !site.openings.some((opening) => opening.status === "existing" &&
      opening.memberId === member.id && opening.axis === spacing))) continue;
    // Opening proposals intersect the graded pipe with each member. A joist
    // face is a penetration boundary, never a bend in the pipe.
    const points: PortPoint[] = [{ ...start }];
    const laneStart: PortPoint = { ...start, [spacing]: lane, [run]: departureRun };
    const finalApproach: PortPoint = { ...station, [spacing]: lane, [run]: approachRun };
    points.push(laneStart, finalApproach, station);
    let horizontal = 0;
    for (let index = 1; index < points.length; index++) {
      horizontal += Math.hypot(points[index]["x"] - points[index - 1]["x"],
        points[index]["z"] - points[index - 1]["z"]);
    }
    if (horizontal <= EPS || station.y + horizontal * MIN_GRADE >= fixture.drainOutlet.y - MIN_FLOOR_DROP_IN + EPS) continue;
    let walked = 0;
    points[0].y = station.y + horizontal * MIN_GRADE;
    for (let index = 1; index < points.length; index++) {
      walked += Math.hypot(points[index]["x"] - points[index - 1]["x"],
        points[index]["z"] - points[index - 1]["z"]);
      points[index].y = station.y + (horizontal - walked) * MIN_GRADE;
    }
    return points.map((point) => toLocalPoint(point, input.frame));
  }
  return undefined;
}

/** Keep the artificial upstream main inside the framed floor. The declared terminal may leave it. */
function clampSourceToFramedFloor(input: PortNetworkSearchInput, source: PortPoint, station: PortPoint): PortPoint | undefined {
  const bounds = input.site ? framedRunBounds(input.site) : undefined;
  if (!bounds) return source;
  const world = toWorldPoint(source, input.frame);
  if (world[bounds.axis] >= bounds.min - EPS && world[bounds.axis] <= bounds.max + EPS) return source;
  const clampedWorld = { ...world, [bounds.axis]: Math.min(bounds.max, Math.max(bounds.min, world[bounds.axis])) };
  const clamped = toLocalPoint(clampedWorld, input.frame);
  const run = Math.hypot(station.x - clamped.x, station.z - clamped.z);
  if (run <= EPS || clamped.x >= station.x - EPS) return undefined;
  return { x: clamped.x, y: station.y + run * MIN_GRADE, z: clamped.z };
}

/** Try a recessed wall drop in the outlet's own bay and merge into an
 * existing transverse hole chain. A downstream floor drain may also
 * receive the combined branch before returning to the main.
 * The remaining wall drains cross the wall above the floor and drop in
 * the main bay, so no new joist opening is needed to reach the main. */
function sharedCrossingSeeds(input: PortNetworkSearchInput, orders: CandidateData[]): SearchTopology[] {
  const { site, mainDrainStart: start, mainDrainTerminal: terminal } = input;
  const layout = joistLayout(site);
  if (!start || !site || !layout || site.wallAlong !== layout.spacing ||
      Math.abs(start.z - terminal.point.z) > EPS || terminal.point.x <= start.x) return [];
  const { spacing } = layout;
  const main = toWorldPoint(start, input.frame);
  const bayFor = (x: number) => layout.bays.find((b) => b.min < x && b.max > x);
  const mainBay = bayFor(main[spacing]);
  if (!mainBay) return [];
  const fixtures = new Map(input.fixtures.map((f) => [f.id, f]));
  const drops = assignWallDrops(input);
  return orders.flatMap((order) => {
    const [wallId, floorId, ...others] = order.junctionOrder;
    const wall = fixtures.get(wallId), floor = fixtures.get(floorId);
    if (wall?.outlet !== "wall" || floor?.outlet !== "floor") return [];
    const receiver = fixtures.get(others[0]);
    const collector = wall.kind === "lavatory" && floor.kind === "shower" &&
      receiver?.kind === "water-closet" && receiver.outlet === "floor" &&
      order.ventModes[floorId] === "wet" && order.ventModes[receiver.id] === "wet" &&
      order.ventModes[wallId] === "dry" && others.slice(1).every(id => order.ventModes[id] === "dry");
    if (!collector && order.junctionOrder.some((id) => order.ventModes[id] !== "dry")) return [];
    // A horizontal wet vent still needs an actual wall for its dry source.
    if (collector && !insideWall(toWorldPoint(wall.drainOutlet, input.frame), PIPE_OD[1.5] / 2, site)) return [];
    const outlet = toWorldPoint(wall.drainOutlet, input.frame)[spacing];
    const source = toWorldPoint(floor.drainOutlet, input.frame)[spacing];
    const bay = bayFor(outlet);
    if (!bay || bay === mainBay || (outlet - main[spacing]) * (source - outlet) <= 0) return [];
    const dimensions: SearchDimension[] = [];
    const pin = (id: string, value: number) => dimensions.push({ id,
      phase: id.startsWith("station.") ? "backbone" : "branch", ranges: [{ min: value, max: value }] });
    for (const id of others) {
      if (fixtures.get(id)?.outlet !== "wall") continue;
      const drop = drops.get(id);
      if (drop === undefined || bayFor(drop) !== mainBay) return [];
      pin(`wallDrop.${id}.along`, drop);
    }
    const slots = fixedMainWindows(input, collector ? others : [floorId, ...others]);
    if (!slots) return [];
    dimensions.push(...stationDimensions(slots, start.x));
    return wallDropAlongRanges(input, wall).flatMap(({ min, max }) => {
      // Leave room for the drop hub as well as the barrel.
      const inset = (hubOutsideDiameter(requiredDrainSize(wall) as keyof typeof PIPE_OD) -
        PIPE_OD[requiredDrainSize(wall) as keyof typeof PIPE_OD]) / 2;
      if (collector && max - min < 2 * inset) return [];
      const drop = collector ? (source > main[spacing] ? max - inset : min + inset) : (min + max) / 2;
      if (bayFor(drop) !== bay) return [];
      const dropDimension: SearchDimension = { id: `wallDrop.${wallId}.along`, phase: "branch",
        ranges: [{ min: drop, max: drop }] };
      const family = collector ? "bathroom-collector" : "shared-crossing";
      return [{ id: `${order.id}:${family}:${drop}`, dimensions: [...dimensions, dropDimension], data: order }];
    });
  });
}

/** Minimum lateral span for a 45-degree hub bend feeding a wye branch. */
function returnOffset(run: number, branch: number, material: "ABS" | "PVC" = "ABS") {
  const leg = wyeRow(run, branch, material)?.branch;
  const bend = sizeRow("eighth-bend", String(branch), material)?.centerToEnd;
  if (!leg || !bend) return Infinity;
  return Math.ceil((leg + bend) / Math.SQRT2 / FINAL_STEP_IN) * FINAL_STEP_IN;
}

/** A wall drain can join the transverse floor arm before the last joist.
 * One graded barrel then uses the last opening. The two upstream drains
 * can have separate dry takeoffs or share a wet vent via a WC collector. */
interface SharedCrossing {
  wall: string;
  floor: string;
  wallRoute: PortPoint[];
  floorRoute: PortPoint[];
  junction: PortPoint;
  collector?: { id: string; inlet: PortPoint[]; outlet: PortPoint[]; trapTurns: PortPoint[] };
}

function sharedCrossing(input: PortNetworkSearchInput, order: string[], station: PortPoint,
  box: RangeBox, receiverId?: string): SharedCrossing | undefined {
  const [wall, floor] = order;
  const site = input.site;
  const layout = joistLayout(site);
  if (!layout || !site || !input.mainDrainStart || layout.spacing !== site.wallAlong) return;
  const { spacing, run } = layout;
  const guest = input.fixtures.find((f) => f.id === wall)!;
  const host = input.fixtures.find((f) => f.id === floor)!;
  const drop = interval(box, `wallDrop.${wall}.along`);
  if (!drop || guest.outlet !== "wall" || host.outlet !== "floor" ||
      requiredDrainSize(guest) > requiredDrainSize(host)) return;
  const outlet = toWorldPoint(host.drainOutlet, input.frame);
  const top = toWorldPoint(guest.drainOutlet, input.frame);
  const landing = { ...top, [spacing]: (drop.min + drop.max) / 2 };
  let collector: SharedCrossing["collector"];
  let floorRoute: PortPoint[] | undefined;
  if (receiverId) {
    // In local plan the fixed main runs along +x. Put the WC collector
    // opposite the approaching transverse drain and solve all rises backwards.
    const receiver = input.fixtures.find(f => f.id === receiverId)!;
    const wc = receiver.drainOutlet, shower = host.drainOutlet;
    const wye = station;
    const side = Math.sign(shower.z - wye.z);
    if (!side || Math.abs(wc.z - wye.z) > EPS ||
        Math.abs(toWorldPoint(input.mainDrainStart, input.frame)[spacing] -
          toWorldPoint(wye, input.frame)[spacing]) > EPS) return;
    const size = requiredDrainSize(receiver);
    const offset = returnOffset(input.mainDrainTerminal.sizeIn, size, input.material);
    const cross = returnOffset(size, requiredDrainSize(host), input.material);
    const lane = wye.z - side * offset;
    const last = { x: wye.x - offset, z: lane, y: wye.y + Math.SQRT2 * offset * MIN_GRADE };
    const onLane = (x: number) => ({ x, z: lane, y: last.y + (last.x - x) * MIN_GRADE });
    // A trap whose outlet hub would be inside the first joist cannot
    // point at that joist. Turn along the bay before crossing instead.
    const nominal = requiredDrainSize(host) as keyof typeof PIPE_OD;
    const trap = catalogTrap(nominal, input.material ?? "ABS");
    const bend = sizeRow("eighth-bend", String(nominal), input.material ?? "ABS")?.centerToEnd;
    const sourceBay = layout.bays.find(b => outlet[spacing] > b.min && outlet[spacing] < b.max);
    if (!sourceBay || !trap || !bend) return;
    const room = outlet[spacing] > top[spacing] ? outlet[spacing] - sourceBay.min : sourceBay.max - outlet[spacing];
    const roundUp = (n: number) => Math.ceil(n / FINAL_STEP_IN) * FINAL_STEP_IN;
    // The horizontal turn uses two catalog eighth bends, not a vertical sweep.
    const jog = room >= trap.inletToOutletFace + site.pipeClearanceIn ? 0 : roundUp(2 * bend / Math.SQRT2);
    const leadIn = jog ? roundUp(trap.inletToOutletFace + bend + site.pipeClearanceIn) : 0;
    const turnRun = leadIn + jog;
    if (jog && room < jog + bend + site.pipeClearanceIn) return;
    const join = onLane(shower.x + turnRun + cross);
    // A 22.5 degree approach saves developed length and keeps the WC
    // sweep hub below the subfloor. The final wye still receives a 45.
    const advance = offset / Math.tan(Math.PI / 8);
    const first = onLane(wc.x + advance);
    if (![offset, cross].every(Number.isFinite) || !(first.x < join.x && join.x < last.x)) return;
    const elbow = { x: shower.x + turnRun, z: lane + side * cross, y: join.y + Math.SQRT2 * cross * MIN_GRADE };
    if ((shower.z - elbow.z) * side <= 0) return;
    const wcStart = { ...wc, y: first.y + Math.hypot(advance, offset) * MIN_GRADE };
    const end = { x: elbow.x, z: shower.z - side * jog,
      y: elbow.y + (Math.abs(shower.z - elbow.z) - jog) * MIN_GRADE };
    const begin = { ...shower, x: shower.x + leadIn, y: end.y + Math.SQRT2 * jog * MIN_GRADE };
    collector = { id: receiverId, inlet: [wcStart, first, join], outlet: [join, last, wye],
      trapTurns: jog ? [begin, end] : [] };
    floorRoute = [{ ...shower, y: begin.y + leadIn * MIN_GRADE }, elbow, join];
  } else {
    floorRoute = planHoleChainParallelMainRoute(input, host, host.drainOutlet, station);
  }
  if (!floorRoute) return;
  const turn = toWorldPoint(floorRoute[1], input.frame);
  const direction = Math.sign(turn[spacing] - outlet[spacing]);
  const lead = Math.sign(turn[run] - top[run]);
  if (!direction || !lead || (!collector?.trapTurns.length && Math.abs(turn[run] - outlet[run]) > EPS)) return;
  const guestSize = requiredDrainSize(guest);
  const diameter = PIPE_OD[guestSize as keyof typeof PIPE_OD] ?? guestSize;
  const offset = returnOffset(requiredDrainSize(host), guestSize, input.material);
  // A perpendicular run and equal plan offsets make a 45-degree branch.
  const join = { ...turn, [spacing]: landing[spacing] + direction * offset };
  const joinBay = layout.bays.find((bay) => landing[spacing] > bay.min && landing[spacing] < bay.max);
  const margin = diameter / 2 + site.pipeClearanceIn;
  if (!Number.isFinite(offset) || !joinBay || join[spacing] < joinBay.min + margin || join[spacing] > joinBay.max - margin ||
      (join[spacing] - outlet[spacing]) * direction <= offset ||
      (turn[spacing] - join[spacing]) * direction <= offset ||
      Math.abs(turn[run] - top[run]) <= offset) return;
  join.y += Math.abs(join[spacing] - turn[spacing]) * MIN_GRADE;
  const elbow = { ...landing, [run]: join[run] - lead * offset,
    y: join.y + Math.SQRT2 * offset * MIN_GRADE };
  landing.y = elbow.y + horizontalDistance(landing, elbow) * MIN_GRADE;
  const local = (point: PortPoint) => toLocalPoint(point, input.frame);
  return { wall, floor, wallRoute: [landing, elbow, join].map(local), floorRoute, junction: local(join), collector };
}

interface BranchOptions {
  escapeJoists?: boolean;
  allowBumpOutEndRun?: boolean;
  holeChainParallelMain?: boolean;
  joistSpaceTakeoffFixtureId?: string;
  sharedCrossing?: boolean;
}

function buildCandidate(input: PortNetworkSearchInput, topology: CandidateData, box: RangeBox,
  options?: BranchOptions): PortNetwork | null {
  return buildCandidates(input, topology, box, options).next().value ?? null;
}

function* buildCandidates(input: PortNetworkSearchInput, topology: CandidateData,
  box: RangeBox, options?: BranchOptions): Generator<PortNetwork> {
  const fixtures = new Map(input.fixtures.map(f => [f.id, f]));
  const [, hostId, receiverId] = topology.junctionOrder;
  const useCollector = options?.sharedCrossing && topology.ventModes[hostId] === "wet";
  const mainOrder = options?.sharedCrossing ? topology.junctionOrder.slice(useCollector ? 2 : 1) : topology.junctionOrder;
  const slots = fixedMainWindows(input, mainOrder, box);
  if (input.mainDrainStart && !slots) return;
  const crossings = new Map<number, SharedCrossing>();
  function* proposals(slot: StationWindow) {
    const choices = branchStationChoices(input, fixtures.get(slot.id)!, slot, box, !!options?.sharedCrossing);
    if (!options?.sharedCrossing || slot.id !== mainOrder[0]) {
      yield* choices;
      return;
    }
    for (const x of new Set([...choices, slot.max, slot.min])) {
      const point = mainPoint(input.mainDrainStart!, input.mainDrainTerminal.point, x);
      const crossing = sharedCrossing(input, topology.junctionOrder, point, box, useCollector ? receiverId : undefined);
      if (!crossing) continue;
      crossings.set(x, crossing);
      yield x;
    }
  }
  for (const selection of slots ? stationFits(slots, proposals) : [undefined]) {
    const stations = candidateStations(input, { ...topology, junctionOrder: mainOrder }, box, selection);
    const shared = selection && crossings.get(selection.get(mainOrder[0])!);
    if (!stations || (options?.sharedCrossing && !shared)) continue;
    const network = assembleCandidate(input, topology, box, mainOrder, stations, options, shared);
    if (network) yield network;
  }
}

function assembleCandidate(input: PortNetworkSearchInput, topology: CandidateData, box: RangeBox,
  mainOrder: string[], stations: Map<string, PortPoint>, options?: BranchOptions,
  shared?: SharedCrossing): PortNetwork | null {
  const fixtures = new Map(input.fixtures.map(f => [f.id, f]));
  const branchRoutes = new Map<string, PortPoint[]>();
  if (options?.escapeJoists && !applyJoistEscapes(input, topology, box, stations, branchRoutes,
      options.allowBumpOutEndRun)) return null;
  for (const fixture of input.fixtures) {
    if (!Number.isFinite(fixture.drainOutlet.x) || !Number.isFinite(fixture.drainOutlet.y) ||
        !Number.isFinite(fixture.drainOutlet.z) || !Number.isFinite(fixture.floodRimElevationIn)) return null;
  }
  const orderedStations = mainOrder.map((id) => stations.get(id)!);
  if (input.mainDrainStart) {
    const axis = vector(input.mainDrainStart, input.mainDrainTerminal.point);
    const axisLengthSquared = dot(axis, axis);
    if (axisLengthSquared <= EPS) return null;
    let previousT = -EPS;
    for (const point of orderedStations) {
      const t = dot(vector(input.mainDrainStart, point), axis) / axisLengthSquared;
      if (t < -EPS || t >= 1 - EPS || t <= previousT + EPS) return null;
      previousT = t;
    }
  } else if (orderedStations.some((point, index) => index > 0 && point.x <= orderedStations[index - 1].x + EPS) ||
      input.mainDrainTerminal.point.x <= orderedStations.at(-1)!.x + EPS) return null;
  if (input.mainDrainStart) {
    const start = input.mainDrainStart;
    const end = input.mainDrainTerminal.point;
    const axis = vector(start, end);
    const lengthSquared = dot(axis, axis);
    if (lengthSquared <= EPS) return null;
    let previousT = -EPS;
    for (const point of orderedStations) {
      const t = dot(vector(start, point), axis) / lengthSquared;
      const projection = { x: start.x + axis.x * t, y: start.y + axis.y * t, z: start.z + axis.z * t };
      if (t < -EPS || t > 1 + EPS || length(vector(point, projection)) > 0.01 || t <= previousT + EPS) return null;
      previousT = t;
    }
  }
  const gradePasses = (from: PortPoint, to: PortPoint): boolean => {
    const horizontal = Math.hypot(to.x - from.x, to.z - from.z);
    const fall = from.y - to.y;
    return horizontal > EPS && fall > EPS && fall + EPS >= horizontal * MIN_GRADE && fall <= horizontal + EPS;
  };
  const orderedMainAxis = unit({ x: 1, y: -MIN_GRADE, z: 0 });
  if (shared) {
    stations.set(shared.wall, shared.junction);
    branchRoutes.set(shared.wall, shared.wallRoute);
    branchRoutes.set(shared.floor, shared.floorRoute);
    if (shared.collector) {
      stations.set(shared.floor, shared.collector.outlet[0]);
      branchRoutes.set(shared.collector.id, [...shared.collector.inlet, ...shared.collector.outlet.slice(1)]);
    }
  }
  const sharedDirection = (id: string) => {
    if (shared?.wall === id) return unit(vector(shared.junction, shared.floorRoute[1]));
    if (shared?.collector && shared.floor === id) return unit(vector(shared.collector.outlet[0], shared.collector.outlet[1]));
    return undefined;
  };
  const branchStarts = new Map<string, PortPoint>();
  const wallDropTops = new Map<string, PortPoint>();
  for (const id of topology.junctionOrder) {
    const fixture = fixtures.get(id)!;
    const point = stations.get(id)!;
    const dropAlongRange = interval(box, `wallDrop.${id}.along`);
    const dropAlong = dropAlongRange ? (dropAlongRange.min + dropAlongRange.max) / 2 : undefined;
    const dropPoint = wallDropPoint(input, fixture, point, dropAlong);
    const wallRun = fixture.outlet === "wall" ? horizontalDistance(fixture.drainOutlet, dropPoint) : 0;
    const branchHorizontal = horizontalDistance(dropPoint, point);
    if (branchHorizontal <= EPS || (wallRun <= EPS && branchHorizontal <= EPS)) return null;
    const wallOutletDrop = input.site?.fixtureOutlets[id] === "wall" &&
      input.site.members.some((member) => member.kind === "plate" && member.id === "plate-bottom");
    const needsVerticalDrop = fixture.outlet === "floor" || wallOutletDrop ||
      fixture.drainOutlet.y - point.y > wallRun + branchHorizontal + EPS;
    const wallRunEnd = { x: dropPoint.x,
      y: fixture.drainOutlet.y - wallRun * MIN_GRADE, z: dropPoint.z };
    let planned = branchRoutes.get(id);
    let branchStart = planned?.length
      ? { ...planned[0] }
      : needsVerticalDrop
        ? { x: dropPoint.x, y: point.y + branchHorizontal * MIN_GRADE, z: dropPoint.z }
        : dropPoint;
    if (fixture.outlet === "floor" && (options?.holeChainParallelMain ||
        (!planned && input.mainDrainStart && Math.abs(branchStart.z - point.z) <= EPS))) {
      const route = planHoleChainParallelMainRoute(input, fixture, branchStart, point, !!shared);
      if (route) {
        branchStart = route[0];
        planned = route;
        branchRoutes.set(id, route);
      }
    }
    if (shared && !planned && wallOutletDrop && input.mainDrainStart) {
      // Run parallel to the fixed main in the drop's own bay until the
      // 45-degree return. Cutting across early can clip a neighboring arm.
      const offset = Math.abs(point.z - branchStart.z);
      if (offset > EPS && point.x - offset > branchStart.x + EPS) {
        const elbow = { ...branchStart, x: point.x - offset, y: point.y + Math.SQRT2 * offset * MIN_GRADE };
        branchStart.y = elbow.y + horizontalDistance(branchStart, elbow) * MIN_GRADE;
        planned = [branchStart, elbow, point];
        branchRoutes.set(id, planned);
      }
    }
    if (fixture.outlet === "wall" && wallOutletDrop) wallDropTops.set(id, wallRunEnd);
    const downstream = topology.junctionOrder.indexOf(id) + 1 < topology.junctionOrder.length
      ? stations.get(topology.junctionOrder[topology.junctionOrder.indexOf(id) + 1])!
      : input.mainDrainTerminal.point;
    const runDirection = sharedDirection(id) ?? (topology.junctionOrder.indexOf(id) === topology.junctionOrder.length - 1
      ? orderedMainAxis : unit(vector(point, downstream)));
    const approach = planned && planned.length >= 2 ? planned[planned.length - 2] : branchStart;
    const branchFlow = unit(vector(approach, point));
    const angle = Math.acos(Math.max(-1, Math.min(1, dot(branchFlow, runDirection)))) * 180 / Math.PI;
    if (fixture.outlet === "wall" && wallOutletDrop) {
      const subfloorBottom = input.site!.members.find((member) => member.kind === "subfloor")?.box.min.y;
      const fixtureSize = requiredDrainSize(fixture);
      const pipeRadius = (PIPE_OD[fixtureSize as keyof typeof PIPE_OD] ?? fixtureSize) / 2;
      const minimumDepth = subfloorBottom === undefined ? MIN_FLOOR_DROP_IN
        : wallRunEnd.y - subfloorBottom + pipeRadius + (input.site!.pipeClearanceIn ?? 0);
      if (wallRun > EPS && !gradePasses(fixture.drainOutlet, wallRunEnd)) return null;
      if (wallRunEnd.y - branchStart.y + EPS < minimumDepth) return null;
    } else if (needsVerticalDrop && branchStart.y >= fixture.drainOutlet.y - MIN_FLOOR_DROP_IN + EPS) return null;
    let segments = planned && planned.length >= 2 ? planned : [branchStart, point];
    if (angle < 40 - EPS || angle > 50 + EPS) {
      // Add a real elbow before the wye instead of changing the wye angle.
      // Choose a 45-degree direction closest to the current branch and keep
      // enough straight pipe for the fitting ends in this simplified model.
      const direct = unit(vector(approach, point));
      const perpendicularRaw = { x: direct.x - runDirection.x * dot(direct, runDirection),
        y: direct.y - runDirection.y * dot(direct, runDirection),
        z: direct.z - runDirection.z * dot(direct, runDirection) };
      const perpendicularLength = length(perpendicularRaw);
      if (perpendicularLength <= EPS) {
        // No usable offset in this family. Keep the direct diagnostic for the checker.
        branchStarts.set(id, branchStart);
        continue;
      }
      const perpendicular = unit(perpendicularRaw);
      const size = requiredDrainSize(fixture);
      const pipeOd = PIPE_OD[size as keyof typeof PIPE_OD] ?? size;
      const fittingStraight = Math.max(3, pipeOd * 1.5);
      const validApproach = (() => {
        // A vertical drop may provide grade reserve before the angled approach.
        // Try that physical slack in quarter-inch increments; never move a
        // horizontal fixture outlet or the fixed main to manufacture it.
        const lastWaypoint = planned && planned.length >= 2 ? planned[planned.length - 2] : branchStart;
        // For a fixed main construct the last leg in plan, then recover
        // elevations from the actual developed run. Rotating a graded 3-D
        // direction by 45 degrees can leave the last leg below minimum fall.
        if (input.mainDrainStart && !planned && needsVerticalDrop) {
          const run = unit({ ...runDirection, y: 0 });
          const side = { x: -run.z, y: 0, z: run.x };
          const lateral = dot(vector(point, branchStart), side);
          const offset = Math.max(fittingStraight / Math.SQRT2, Math.min(Math.abs(lateral),
            Math.max(fittingStraight, pipeOd + (input.site?.pipeClearanceIn ?? 0))));
          const sign = Math.sign(lateral) || 1;
          const elbowPoint = { x: point.x + offset * (sign * side.x - run.x),
            z: point.z + offset * (sign * side.z - run.z), y: point.y + offset * Math.SQRT2 * MIN_GRADE };
          const start = { ...branchStart, y: elbowPoint.y + horizontalDistance(branchStart, elbowPoint) * MIN_GRADE };
          const floorBottom = input.site?.members.find((m) => m.kind === "subfloor")?.box.min.y;
          const limit = wallOutletDrop && floorBottom !== undefined
            ? floorBottom - pipeOd / 2 - (input.site?.pipeClearanceIn ?? 0)
            : wallRunEnd.y - MIN_FLOOR_DROP_IN;
          if (start.y <= limit + EPS && dot(vector(start, elbowPoint), run) > EPS &&
              gradePasses(start, elbowPoint) && gradePasses(elbowPoint, point)) return { start, elbowPoint };
        }
        const starts = [lastWaypoint];
        if (!planned?.length && needsVerticalDrop) {
          let maximumStartY = fixture.outlet === "floor"
            ? fixture.drainOutlet.y - MIN_FLOOR_DROP_IN : fixture.drainOutlet.y;
          if (fixture.outlet === "wall" && wallOutletDrop) {
            const subfloorBottom = input.site!.members.find((member) => member.kind === "subfloor")?.box.min.y;
            const fixtureSize = requiredDrainSize(fixture);
            const pipeRadius = (PIPE_OD[fixtureSize as keyof typeof PIPE_OD] ?? fixtureSize) / 2;
            const minimumDepth = subfloorBottom === undefined ? MIN_FLOOR_DROP_IN
              : wallRunEnd.y - subfloorBottom + pipeRadius + (input.site!.pipeClearanceIn ?? 0);
            maximumStartY = wallRunEnd.y - minimumDepth;
          }
          for (let extra = 0.25; extra <= 6 + EPS; extra += 0.25) {
            if (branchStart.y + extra <= maximumStartY + EPS) {
              starts.push({ ...branchStart, y: branchStart.y + extra });
            }
          }
        }
        for (const start of starts) {
          const approachOptions = [1, -1].map((sign) => unit({
            x: runDirection.x / Math.SQRT2 + sign * perpendicular.x / Math.SQRT2,
            y: runDirection.y / Math.SQRT2 + sign * perpendicular.y / Math.SQRT2,
            z: runDirection.z / Math.SQRT2 + sign * perpendicular.z / Math.SQRT2,
          }));
          for (const branchDirection of approachOptions) {
            const availableStraight = dot(vector(start, point), branchDirection);
            if (availableStraight <= fittingStraight + EPS) continue;
            const elbowPoint = { x: point.x - branchDirection.x * fittingStraight,
              y: point.y - branchDirection.y * fittingStraight,
              z: point.z - branchDirection.z * fittingStraight };
            if (gradePasses(start, elbowPoint) && gradePasses(elbowPoint, point)) {
              return { start, elbowPoint };
            }
          }
        }
        return undefined;
      })();
      if (validApproach) {
        const { start, elbowPoint } = validApproach;
        planned = [...(planned?.length ? planned.slice(0, -2) : []), start, elbowPoint, point];
        branchStart = planned[0];
        branchRoutes.set(id, planned);
        segments = planned;
      }
    }
    if (segments.slice(0, -1).some((from, index) => !gradePasses(from, segments[index + 1]))) return null;
    // When no catalog-length elbow can be placed while preserving grade, keep
    // the direct candidate so the independent checker can report the fitting
    // angle as a concrete rejection instead of hiding this topology before
    // candidate accounting. Only checker-accepted geometry is returned.
    branchStarts.set(id, branchStart);
  }
  if (wallRunsOverlap(input, wallDropTops)) return null;
  const firstFixture = fixtures.get(mainOrder[0])!;
  const sourceRun = Math.hypot(orderedStations[0].x - firstFixture.drainOutlet.x,
    orderedStations[0].z - firstFixture.drainOutlet.z);
  if (sourceRun <= EPS) return null;
  const draftedSource = { x: orderedStations[0].x - sourceRun, y: orderedStations[0].y + sourceRun * MIN_GRADE, z: orderedStations[0].z };
  const sourcePoint = input.mainDrainStart
    ? { ...input.mainDrainStart }
    : clampSourceToFramedFloor(input, draftedSource, orderedStations[0]);
    if (!sourcePoint) return null;
  const mainPoints = [
    sourcePoint,
    ...orderedStations,
    input.mainDrainTerminal.point,
  ];
  if (mainPoints.slice(0, -1).some((point, index) => !gradePasses(point, mainPoints[index + 1]))) return null;

  const ports: NetworkPort[] = [];
  const pipes: PortNetwork["pipes"] = [];
  const fittings: NetworkFitting[] = [];
  const connections: PortNetwork["connections"] = [];
  const networkFixtures: PortNetwork["fixtures"] = [];
  const put = (port: NetworkPort) => { ports.push(port); return port; };
  const connect = (a: NetworkPort, b: NetworkPort) => connections.push({ aPortId: a.id, bPortId: b.id });
  const addPipe = (id: string, from: PortPoint, to: PortPoint, service: NetworkPipeService, sizeIn: number) => {
    const direction = unit(vector(from, to));
    if (!Number.isFinite(direction.x)) return null;
    const fromPort = put(pointPort(`${id}.from`, id, "from", from, opposite(direction)));
    const toPort = put(pointPort(`${id}.to`, id, "to", to, direction));
    pipes.push({ id, fromPortId: fromPort.id, toPortId: toPort.id, sizeIn, service,
      ...(service === "drain" || service === "wet-vent" ? { drainFlow: [fromPort.id, toPort.id] as [string, string] } : {}) });
    return { fromPort, toPort };
  };
  const layBranch = (id: string, fromPort: NetworkPort, waypoints: PortPoint[],
    service: NetworkPipeService, sizeIn: number): NetworkPort | null => {
    const usable: PortPoint[] = [];
    for (const point of waypoints) {
      const last = usable.at(-1);
      if (last && samePoint(last, point)) continue;
      const previous = usable.at(-2);
      if (previous && last && samePoint(unit(vector(previous, last)), unit(vector(last, point)))) usable.pop();
      usable.push(point);
    }
    if (usable.length < 2) return null;
    let cursor = fromPort;
    for (let index = 0; index + 1 < usable.length; index++) {
      const pipeId = usable.length === 2 ? id : `${id}.${index + 1}`;
      const pipe = addPipe(pipeId, usable[index], usable[index + 1], service, sizeIn);
      if (!pipe) return null;
      connect(cursor, pipe.fromPort);
      if (index + 2 >= usable.length) return pipe.toPort;
      const elbowId = `branch-elbow.${pipeId}`;
      const incoming = unit(vector(usable[index], usable[index + 1]));
      const outgoing = unit(vector(usable[index + 1], usable[index + 2]));
      const elbowIn = put(pointPort(`${elbowId}.in`, elbowId, "in", usable[index + 1], opposite(incoming)));
      const elbowOut = put(pointPort(`${elbowId}.out`, elbowId, "out", usable[index + 1], outgoing));
      fittings.push({ id: elbowId, type: "elbow", ports: [
        { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
      ] });
      connect(pipe.toPort, elbowIn);
      cursor = elbowOut;
    }
    return null;
  };

  const vents = ventSizes(fixtures, topology);
  if (!vents) return null;
  const { stack: stackSize, rises: dryVentSize } = vents;
  const wyePorts = new Map<string, { runIn: NetworkPort; runOut: NetworkPort; branch: NetworkPort }>();
  const wyeInletElbows = new Map<string, { inlet: NetworkPort; outlet: NetworkPort }>();
  for (let fixtureIndex = 0; fixtureIndex < topology.junctionOrder.length; fixtureIndex++) {
    const id = topology.junctionOrder[fixtureIndex];
    const point = stations.get(id)!;
    const fixture = fixtures.get(id)!;
    const fixtureSize = requiredDrainSize(fixture);
    const branchStart = branchStarts.get(id)!;
    const route = branchRoutes.get(id);
    const waypoints = route && route.length >= 2 ? route : [branchStart, point];
    const branch = unit(vector(point, waypoints.length >= 2 ? waypoints[waypoints.length - 2] : branchStart));
    const downstreamPoint = fixtureIndex + 1 < topology.junctionOrder.length
      ? stations.get(topology.junctionOrder[fixtureIndex + 1])!
      : input.mainDrainTerminal.point;
    const actualDownstreamDirection = unit(vector(point, downstreamPoint));
    const runDirection = sharedDirection(id) ??
      (fixtureIndex === topology.junctionOrder.length - 1 ? orderedMainAxis : actualDownstreamDirection);
    const previousPoint = fixtureIndex > 0
      ? stations.get(topology.junctionOrder[fixtureIndex - 1])!
      : sourcePoint;
    const incomingDirection = unit(vector(previousPoint, point));
    const fittingId = `wye.${id}`;
    const runIn = put(pointPort(`${fittingId}.run-in`, fittingId, "run-in", point, opposite(runDirection)));
    const runOut = put(pointPort(`${fittingId}.run-out`, fittingId, "run-out", point, runDirection));
    const branchPort = put(pointPort(`${fittingId}.branch`, fittingId, "branch-in", point, branch));
    fittings.push({ id: fittingId, type: "wye", ports: [
      { portId: runIn.id, role: "run-in" }, { portId: runOut.id, role: "run-out" }, { portId: branchPort.id, role: "branch-in" },
    ] });
    wyePorts.set(id, { runIn, runOut, branch: branchPort });
    if (shared?.wall !== id && shared?.floor !== id && shared?.collector?.id !== id && Math.abs(dot(incomingDirection, runDirection)) < 0.99) {
      const elbowId = `main-elbow.${id}`;
      const elbowIn = put(pointPort(`${elbowId}.in`, elbowId, "in", point, opposite(incomingDirection)));
      const elbowOut = put(pointPort(`${elbowId}.out`, elbowId, "out", point, runDirection));
      fittings.push({ id: elbowId, type: "elbow", ports: [
        { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
      ] });
      connect(elbowOut, runIn);
      wyeInletElbows.set(id, { inlet: elbowIn, outlet: elbowOut });
    }

    const mode = topology.ventModes[id];
    const nextId = topology.junctionOrder[fixtureIndex + 1];
    const sharedVentService: NetworkPipeService = nextId && topology.ventModes[nextId] === "wet" ? "wet-vent" : "drain";
    let airPortId = branchPort.id;
    const wallOutletDrop = input.site?.fixtureOutlets[id] === "wall" &&
      input.site.members.some((member) => member.kind === "plate" && member.id === "plate-bottom");
    const wallDropTop = wallDropTops.get(id);
    const wallRunDirection = wallDropTop && horizontalDistance(fixture.drainOutlet, wallDropTop) > EPS
      ? unit(vector(fixture.drainOutlet, wallDropTop)) : undefined;
    const outletAxis = wallOutletDrop && wallRunDirection ? wallRunDirection
      : branchStart.y < fixture.drainOutlet.y - EPS ? { x: 0, y: -1, z: 0 } : opposite(branch);
    const outlet = put(pointPort(`${id}.outlet`, id, "drain", fixture.drainOutlet, outletAxis));
    const joistSpaceTakeoff = options?.joistSpaceTakeoffFixtureId === id;
    const takeoffShift = wallOutletDrop && mode === "dry" && wallDropTop && !joistSpaceTakeoff
      ? shiftedWallTakeoff(input, fixture.drainOutlet, wallDropTop,
        PIPE_OD[dryVentSize.get(id)!] / 2 + (input.site?.pipeClearanceIn ?? 0), fixtureSize) : undefined;
    let wallOutletTakeoff: { drainIn: NetworkPort; drainOut: NetworkPort; vent: NetworkPort } | undefined;
    if (wallOutletDrop && mode === "dry" && !takeoffShift && !joistSpaceTakeoff) {
      const takeoffId = `takeoff.${id}`;
      const drainAxis = wallRunDirection ?? { x: 0, y: -1, z: 0 };
      const drainIn = put(pointPort(`${takeoffId}.drain-in`, takeoffId, "drain-in", fixture.drainOutlet, opposite(drainAxis)));
      const drainOut = put(pointPort(`${takeoffId}.drain-out`, takeoffId, "drain-out", fixture.drainOutlet, drainAxis));
      const vent = put(pointPort(`${takeoffId}.vent`, takeoffId, "vent",
        { ...fixture.drainOutlet, y: fixture.drainOutlet.y + 0.125 }, { x: 0, y: 1, z: 0 }));
      fittings.push({ id: takeoffId, type: "vent-takeoff", ports: [
        { portId: drainIn.id, role: "drain-in" }, { portId: drainOut.id, role: "drain-out" }, { portId: vent.id, role: "vent" },
      ] });
      connect(outlet, drainIn);
      wallOutletTakeoff = { drainIn, drainOut, vent };
      airPortId = vent.id;
    }
    let branchStartPort = outlet;
    let dropInputPort = wallOutletTakeoff?.drainOut ?? outlet;
    if (wallOutletDrop && wallDropTop) {
      const wallRunEnd = { ...wallDropTop };
      const wallRunLength = horizontalDistance(fixture.drainOutlet, wallRunEnd);
      if (wallRunLength > EPS) {
        let runFrom = fixture.drainOutlet;
        let runFromPort = dropInputPort;
        if (takeoffShift && wallRunDirection) {
          const approach = addPipe(`wall-run.${id}`, fixture.drainOutlet, takeoffShift, "drain",
            wallSegmentSize(input, fixture, fixture.drainOutlet, takeoffShift));
          if (!approach) return null;
          connect(outlet, approach.fromPort);
          const takeoffId = `takeoff.${id}`;
          const drainIn = put(pointPort(`${takeoffId}.drain-in`, takeoffId, "drain-in", takeoffShift, opposite(wallRunDirection)));
          const drainOut = put(pointPort(`${takeoffId}.drain-out`, takeoffId, "drain-out", takeoffShift, wallRunDirection));
          const vent = put(pointPort(`${takeoffId}.vent`, takeoffId, "vent",
            { ...takeoffShift, y: takeoffShift.y + 0.125 }, { x: 0, y: 1, z: 0 }));
          fittings.push({ id: takeoffId, type: "vent-takeoff", ports: [
            { portId: drainIn.id, role: "drain-in" }, { portId: drainOut.id, role: "drain-out" }, { portId: vent.id, role: "vent" },
          ] });
          connect(approach.toPort, drainIn);
          wallOutletTakeoff = { drainIn, drainOut, vent };
          airPortId = vent.id;
          runFrom = takeoffShift;
          runFromPort = drainOut;
        }
        const runEndDistance = horizontalDistance(runFrom, wallRunEnd);
        let elbowSource = runFromPort;
        let elbowBack = unit(vector(runFrom, wallRunEnd));
        if (runEndDistance > EPS) {
          const wallRun = addPipe(takeoffShift ? `wall-run.${id}.bay` : `wall-run.${id}`, runFrom, wallRunEnd,
            sharedVentService, wallSegmentSize(input, fixture, runFrom, wallRunEnd));
          if (!wallRun) return null;
          connect(runFromPort, wallRun.fromPort);
          elbowSource = wallRun.toPort;
          elbowBack = unit(vector(runFrom, wallRunEnd));
        }
        const elbowId = `wall-drop-elbow.${id}`;
        const elbowIn = put(pointPort(`${elbowId}.in`, elbowId, "in", wallRunEnd, opposite(elbowBack)));
        const elbowOut = put(pointPort(`${elbowId}.out`, elbowId, "out", wallRunEnd, { x: 0, y: -1, z: 0 }));
        fittings.push({ id: elbowId, type: "elbow", ports: [
          { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
        ] });
        connect(elbowSource, elbowIn);
        dropInputPort = elbowOut;
      }
    }
    if (branchStart.y < fixture.drainOutlet.y - EPS) {
      const horizontalTrap = shared?.collector && shared.floor === id;
      if (fixture.outlet === "floor" && fixture.kind === "shower" && !horizontalTrap) {
        const trapId = `p-trap.${id}`;
        const trapIn = put(pointPort(`${trapId}.in`, trapId, "in", fixture.drainOutlet, { x: 0, y: 1, z: 0 }));
        const trapOut = put(pointPort(`${trapId}.out`, trapId, "out", fixture.drainOutlet, { x: 0, y: -1, z: 0 }));
        fittings.push({ id: trapId, type: "p-trap", ports: [
          { portId: trapIn.id, role: "in" }, { portId: trapOut.id, role: "out" },
        ] });
        connect(outlet, trapIn);
        dropInputPort = trapOut;
      }
      const dropFrom = wallDropTop ?? fixture.drainOutlet;
      const dropService: NetworkPipeService = wallOutletDrop ? sharedVentService : "drain";
      const drop = addPipe(`drop.${id}`, dropFrom, branchStart, dropService, fixtureSize);
      if (!drop) return null;
      connect(dropInputPort, drop.fromPort);
      const elbowId = horizontalTrap ? `p-trap.${id}` : `drop-elbow.${id}`;
      const elbowIn = put(pointPort(`${elbowId}.in`, elbowId, "in", branchStart, { x: 0, y: 1, z: 0 }));
      const elbowAim = horizontalTrap ? shared.collector!.trapTurns[0] ?? shared.junction : waypoints[1] ?? point;
      const elbowOut = put(pointPort(`${elbowId}.out`, elbowId, "out", branchStart,
        unit(vector(branchStart, elbowAim))));
      fittings.push({ id: elbowId, type: horizontalTrap ? "p-trap" : "elbow", ports: [
        { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
      ] });
      connect(drop.toPort, elbowIn);
      branchStartPort = elbowOut;
    }
    if (mode === "dry") {
      const takeoffId = `takeoff.${id}`;
      // A wall outlet already enters the wall cavity. Put its vent takeoff at
      // the top of the fixture drop so the rise can stay in the wall, rather
      // than starting halfway along a branch in the joist bay.
      if (joistSpaceTakeoff) {
        const firstWaypoint = waypoints[1] ?? point;
        const axis = unit(vector(branchStart, firstWaypoint));
        const drainIn = put(pointPort(`${takeoffId}.drain-in`, takeoffId, "drain-in", branchStart, opposite(axis)));
        const drainOut = put(pointPort(`${takeoffId}.drain-out`, takeoffId, "drain-out", branchStart, axis));
        const vent = put(pointPort(`${takeoffId}.vent`, takeoffId, "vent",
          { ...branchStart, y: branchStart.y + 0.125 }, { x: 0, y: 1, z: 0 }));
        fittings.push({ id: takeoffId, type: "vent-takeoff", ports: [
          { portId: drainIn.id, role: "drain-in" }, { portId: drainOut.id, role: "drain-out" },
          { portId: vent.id, role: "vent" },
        ] });
        connect(branchStartPort, drainIn);
        const armEnd = layBranch(`arm.${id}.downstream`, drainOut, waypoints, "drain", fixtureSize);
        if (!armEnd) return null;
        connect(armEnd, branchPort);
        airPortId = vent.id;
      } else if (wallOutletTakeoff) {
        const armEnd = layBranch(`arm.${id}.downstream`, branchStartPort, waypoints, sharedVentService, fixtureSize);
        if (!armEnd) return null;
        connect(armEnd, branchPort);
      } else {
        // Split a real drain leg. Its axis can differ from the final wye approach.
        const isFloorDrop = fixture.outlet === "floor" && branchStart.y < fixture.drainOutlet.y - EPS;
        const drainOd = PIPE_OD[fixtureSize as keyof typeof PIPE_OD] ?? fixtureSize;
        const ventSize = dryVentSize.get(id) ?? 1.5;
        const ventOd = PIPE_OD[ventSize as keyof typeof PIPE_OD] ?? ventSize;
        const clearance = (drainOd + ventOd + Math.max(drainOd, ventOd)) / 2 + (input.site?.pipeClearanceIn ?? 0);
        const transverse = shared?.floor === id ? wyePorts.get(shared.wall) : undefined;
        const arm = transverse && shared ? [branchStart, shared.junction] : waypoints;
        let split: { center: PortPoint; axis: PortPoint; index: number } | undefined;
        for (let i = 1; i < arm.length; i++) {
          const a = arm[i - 1], b = arm[i];
          const run = horizontalDistance(a, b);
          if (run <= EPS) continue;
          let distance = isFloorDrop ? Math.max(clearance, arm.length > 2 ? run / 2 : 0) : run / 2;
          if (transverse && input.site?.wallAlong) {
            // Keep the takeoff between joists and the header connection between studs.
            const along = input.site.wallAlong;
            const start = toWorldPoint(a, input.frame)[along];
            const end = toWorldPoint(b, input.frame)[along];
            const inset = Math.max(ventOd, drainOd) / 2 + input.site.pipeClearanceIn;
            const bays = joistLayout(input.site, inset)?.bays ?? [];
            const mid = (start + end) / 2;
            const clear = bays.flatMap(({ min, max }) => {
              const lo = Math.max(min, Math.min(start, end) + clearance);
              const hi = Math.min(max, Math.max(start, end) - clearance);
              if (lo > hi) return [];
              const value = clearOfStuds(input.site!, along, Math.max(lo, Math.min(mid, hi)), lo, hi, inset);
              return value === undefined ? [] : [value];
            }).sort((l, r) => Math.abs(l - mid) - Math.abs(r - mid))[0];
            if (clear === undefined) continue;
            distance = Math.abs(clear - start);
          }
          if (distance >= run - EPS) continue;
          const delta = vector(a, b);
          const center = { x: a.x + delta.x * distance / run, y: a.y + delta.y * distance / run,
            z: a.z + delta.z * distance / run };
          if (isFloorDrop && horizontalDistance(branchStart, center) + EPS < clearance) continue;
          split = { center, axis: unit(delta), index: i };
          break;
        }
        if (!split) return null;
        const { center: takeoffCenter, axis, index } = split;
        const drainIn = put(pointPort(`${takeoffId}.drain-in`, takeoffId, "drain-in", takeoffCenter, opposite(axis)));
        const drainOut = put(pointPort(`${takeoffId}.drain-out`, takeoffId, "drain-out", takeoffCenter, axis));
        const ventPoint = { ...takeoffCenter, y: takeoffCenter.y + 0.125 };
        const vent = put(pointPort(`${takeoffId}.vent`, takeoffId, "vent", ventPoint, { x: 0, y: 1, z: 0 }));
        fittings.push({ id: takeoffId, type: "vent-takeoff", ports: [
          { portId: drainIn.id, role: "drain-in" }, { portId: drainOut.id, role: "drain-out" }, { portId: vent.id, role: "vent" },
        ] });
        const upstream = layBranch(`arm.${id}.upstream`, branchStartPort,
          [...arm.slice(0, index), takeoffCenter], "drain", fixtureSize);
        const downstream = layBranch(`arm.${id}.downstream`, drainOut,
          [takeoffCenter, ...arm.slice(index)], sharedVentService, fixtureSize);
        if (!upstream || !downstream) return null;
        connect(upstream, drainIn);
        if (transverse && shared) {
          connect(downstream, transverse.runIn);
          const combined = layBranch(`shared.${id}`, transverse.runOut,
            [shared.junction, ...waypoints.slice(1)], "drain", fixtureSize);
          if (!combined) return null;
          connect(combined, branchPort);
        } else connect(downstream, branchPort);
        airPortId = vent.id;
      }
    } else if (shared?.collector && (id === shared.floor || id === shared.collector.id)) {
      const transverse = id === shared.floor;
      const joint = wyePorts.get(transverse ? shared.wall : shared.floor)!;
      const inlet = transverse ? [branchStart, ...shared.collector.trapTurns,
        shared.junction] : shared.collector.inlet;
      const outlet = transverse ? [shared.junction, ...shared.floorRoute.slice(1)] : shared.collector.outlet;
      const arm = layBranch(`arm.${id}`, branchStartPort, inlet, "drain", fixtureSize);
      const combined = layBranch(`shared.${id}`, joint.runOut, outlet, transverse ? "wet-vent" : "drain", fixtureSize);
      if (!arm || !combined) return null;
      connect(arm, joint.runIn);
      connect(combined, branchPort);
      airPortId = joint.runIn.id;
    } else {
      const armService: NetworkPipeService = wallOutletDrop ? sharedVentService : "drain";
      const armEnd = layBranch(`arm.${id}`, branchStartPort, waypoints, armService, fixtureSize);
      if (!armEnd) return null;
      connect(armEnd, branchPort);
    }
    networkFixtures.push({ id, type: fixture.kind, kind: fixture.kind, drainPortId: outlet.id, airPortId,
      ventMode: mode, floodRimElevationIn: fixture.floodRimElevationIn,
      ...(fixture.flexIn !== undefined ? { flexIn: fixture.flexIn } : {}),
      ...(fixture.originalDrainOutlet ? { originalDrainPoint: fixture.originalDrainOutlet } : {}) });
  }

  const firstId = mainOrder[0];
  const firstStation = stations.get(firstId)!;
  const sourceDirection = unit(vector(sourcePoint, firstStation));
  const source = put(pointPort("main.source", "main-source", "drain", sourcePoint, sourceDirection));
  const inlet = addPipe("main.upstream", sourcePoint, firstStation, "drain", input.mainDrainTerminal.sizeIn);
  if (!inlet) return null;
  connect(source, inlet.fromPort);
  const firstElbow = wyeInletElbows.get(firstId);
  connect(inlet.toPort, firstElbow?.inlet ?? wyePorts.get(firstId)!.runIn);
  for (let index = 0; index < mainOrder.length; index++) {
    const id = mainOrder[index];
    const from = stations.get(id)!;
    const to = index + 1 < mainOrder.length
      ? stations.get(mainOrder[index + 1])!
      : input.mainDrainTerminal.point;
    const nextId = mainOrder[index + 1];
    // The trunk segment before each wet branch carries air from the upstream
    // dry vent as well as drainage. Segments after the final wet tie-in remain
    // ordinary drainage, so a later dry-vented washer can join downstream.
    const service: NetworkPipeService = nextId && topology.ventModes[nextId] === "wet" ? "wet-vent" : "drain";
    const trunk = addPipe(`main.${id}.downstream`, from, to, service, input.mainDrainTerminal.sizeIn);
    if (!trunk) return null;
    const actualDirection = unit(vector(from, to));
    if (index === mainOrder.length - 1 && Math.abs(dot(actualDirection, orderedMainAxis)) < 0.99) {
      const elbowId = `main-downstream-elbow.${id}`;
      const elbowIn = put(pointPort(`${elbowId}.in`, elbowId, "in", from, opposite(orderedMainAxis)));
      const elbowOut = put(pointPort(`${elbowId}.out`, elbowId, "out", from, actualDirection));
      fittings.push({ id: elbowId, type: "elbow", ports: [
        { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
      ] });
      connect(wyePorts.get(id)!.runOut, elbowIn);
      connect(elbowOut, trunk.fromPort);
    } else {
      connect(wyePorts.get(id)!.runOut, trunk.fromPort);
    }
    if (index + 1 < mainOrder.length) {
      const nextId = mainOrder[index + 1];
      connect(trunk.toPort, wyeInletElbows.get(nextId)?.inlet ?? wyePorts.get(nextId)!.runIn);
    }
    else {
      const terminal = put(pointPort("main.terminal", "main-terminal", "drain", input.mainDrainTerminal.point, opposite(unit(vector(from, to)))));
      connect(trunk.toPort, terminal);
    }
  }

  const dryIds = [...dryVentSize.keys()];
  if (dryIds.length) {
    const takeoffList = dryIds.map((id) => ports.find((port) => port.id === `takeoff.${id}.vent`));
    if (takeoffList.some((port) => !port)) return null;
    const takeoffs = new Map(dryIds.map((id, index) => [id, takeoffList[index]!]));
    const topPlateBottom = Math.min(...(input.site?.members ?? [])
      .filter((member) => member.kind === "plate" && member.id.startsWith("plate-top-") &&
        Number.isFinite(member.box.min.y))
      .map((member) => member.box.min.y), Number.POSITIVE_INFINITY);
    const highestCavityHeader = topPlateBottom - PIPE_OD[stackSize] / 2 -
      (input.site?.pipeClearanceIn ?? 0);
    const headerY = Math.max(
      ...input.fixtures.map((fixture) => fixture.floodRimElevationIn + FINAL_STEP_IN),
      ...[...takeoffs.values()].map((takeoff) => takeoff.point.y + FINAL_STEP_IN),
    );
    if (headerY > highestCavityHeader + EPS) return null;
    const routeCavityHeader = (): "skip" | "ok" | "fail" => {
      const site = input.site;
      if (!site?.members.some((member) => member.kind === "stud")) return "skip";
      const plateMember = site.members.find((member) => member.kind === "plate" && member.id === "plate-bottom")
        ?? site.members.find((member) => member.kind === "plate");
      if (!plateMember) return "skip";
      const localMemberBox = (box: { min: PortPoint; max: PortPoint }) => {
        const corners: PortPoint[] = [];
        for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
          corners.push(toLocalPoint({ x, y, z }, input.frame));
        }
        return {
          min: { x: Math.min(...corners.map((corner) => corner.x)), y: Math.min(...corners.map((corner) => corner.y)),
            z: Math.min(...corners.map((corner) => corner.z)) },
          max: { x: Math.max(...corners.map((corner) => corner.x)), y: Math.max(...corners.map((corner) => corner.y)),
            z: Math.max(...corners.map((corner) => corner.z)) },
        };
      };
      const plate = localMemberBox(plateMember.box);
      const along = plate.max.x - plate.min.x >= plate.max.z - plate.min.z ? "x" as const : "z" as const;
      const perp = along === "x" ? "z" as const : "x" as const;
      const center = (plate.min[perp] + plate.max[perp]) / 2;
      let stackPoint = { ...input.ventStackTerminal };
      for (const member of site.members) {
        if (member.kind !== "plate") continue;
        const local = localMemberBox(member.box);
        if (stackPoint.x < local.min.x - EPS || stackPoint.x > local.max.x + EPS) continue;
        if (stackPoint.z < local.min.z - EPS || stackPoint.z > local.max.z + EPS) continue;
        if (stackPoint.y > local.min.y + EPS && stackPoint.y < local.max.y - EPS) {
          stackPoint = { ...stackPoint, y: local.max.y + 0.05 };
        }
      }
      const nodes = [
        ...dryIds.map((id) => ({ id, kind: "fixture" as const,
          point: { ...takeoffs.get(id)!.point, y: headerY, [perp]: center } })),
        { id: "stack", kind: "stack" as const, point: { ...stackPoint, y: headerY, [perp]: center } },
      ].sort((left, right) => left.point[along] - right.point[along]);
      if (nodes.some((node, index) => index > 0 && node.point[along] - nodes[index - 1].point[along] <= 0.5)) return "skip";
      if (shared?.collector && dryIds.some(id =>
        !insideWall(toWorldPoint(takeoffs.get(id)!.point, input.frame), PIPE_OD[dryVentSize.get(id)!] / 2, site))) return "fail";
      // When a header end would put an elbow hub inside a stud, move
      // only the upper rise away from it using two 22.5 degree bends.
      const riseOffsets = new Map<string, PortPoint[]>();
      if (shared?.collector) for (const end of [nodes[0], nodes.at(-1)!]) {
        if (end.kind !== "fixture") continue;
        const bottom = takeoffs.get(end.id)!.point;
        if (Math.abs(bottom[perp] - center) > EPS) continue;
        const size = dryVentSize.get(end.id)!;
        const material = input.material ?? "ABS";
        const ell = ventBendFace("vent-ell", size, material);
        const bend = ventBendFace("sixteenth-bend", size, material);
        if (!ell || !bend) continue;
        const away = end === nodes[0] ? -1 : 1;
        const angle = Math.PI / 8;
        for (const member of site.members) {
          if (member.kind !== "stud") continue;
          const box = localMemberBox(member.box);
          if (center < box.min[perp] || center > box.max[perp] || headerY < box.min.y || headerY > box.max.y) continue;
          const space = away * (bottom[along] - (away > 0 ? box.max[along] : box.min[along]));
          if (space <= EPS || space >= ell + site.pipeClearanceIn - EPS) continue;
          const run = Math.max(ell + site.pipeClearanceIn - space, (2 * bend + FINAL_STEP_IN) * Math.sin(angle));
          const rise = run / Math.tan(angle);
          const lead = (headerY - bottom.y - rise) / 2;
          if (lead < ell + bend) continue;
          end.point[along] = bottom[along] + away * run;
          riseOffsets.set(end.id, [bottom, { ...bottom, y: bottom.y + lead },
            { ...end.point, y: headerY - lead }, end.point]);
          break;
        }
      }
      const stackIndex = nodes.findIndex(node => node.kind === "stack");
      const stackNode = nodes[stackIndex];
      if (shared?.collector && stackIndex > 0 && stackIndex < nodes.length - 1) {
        // Keep both header hubs out of the adjacent studs. Only the tee
        // slides along the wall. The existing plate openings stay fixed.
        const face = (i: number) => ventTeeFace(stackSize, vents.header(nodes, i), "run", input.material ?? "ABS");
        const left = face(stackIndex - 1), right = face(stackIndex);
        if (!left || !right) return "fail";
        let min = nodes[stackIndex - 1].point[along] + left;
        let max = nodes[stackIndex + 1].point[along] - right;
        for (const member of site.members) {
          if (member.kind !== "stud") continue;
          const box = localMemberBox(member.box);
          if (center < box.min[perp] || center > box.max[perp] || headerY < box.min.y || headerY > box.max.y) continue;
          if (box.max[along] <= stackPoint[along]) min = Math.max(min, box.max[along] + left + site.pipeClearanceIn);
          if (box.min[along] >= stackPoint[along]) max = Math.min(max, box.min[along] - right - site.pipeClearanceIn);
        }
        if (max < min) return "fail";
        stackNode.point[along] = Math.max(min, Math.min(max, stackPoint[along]));
      }
      const offset = horizontalDistance(stackNode.point, stackPoint);
      const offsetStack = shared?.collector && offset > 0.3;
      const stackLeavesVertically = offsetStack || Math.abs(stackPoint[perp] - center) <= 0.3;
      const stackBranchAxis = stackLeavesVertically
        ? { x: 0, y: 1, z: 0 }
        : { x: 0, y: 0, z: 0, [perp]: Math.sign(stackPoint[perp] - center) || 1 };
      const forward = { x: 0, y: 0, z: 0 };
      forward[along] = 1;
      const junction = new Map<string, { inlet?: NetworkPort; outlet?: NetworkPort; branch?: NetworkPort; runIn?: NetworkPort; runOut?: NetworkPort }>();
      for (let index = 0; index < nodes.length; index++) {
        const node = nodes[index];
        const endDirection = index === 0 ? forward : opposite(forward);
        const fixtureTakeoff = node.kind === "fixture" ? takeoffs.get(node.id) : undefined;
        const fixtureRiseDirection = fixtureTakeoff
          ? unit(vector(riseOffsets.get(node.id)?.at(-2) ?? fixtureTakeoff.point, node.point)) : undefined;
        if (index === 0 || index === nodes.length - 1) {
          const fittingId = `air-end.${node.id}`;
          const vertical = node.kind === "stack" ? stackBranchAxis
            : fixtureRiseDirection ? opposite(fixtureRiseDirection) : { x: 0, y: -1, z: 0 };
          const headerPort = put(pointPort(`${fittingId}.header`, fittingId, index === 0 ? "out" : "in", node.point, endDirection));
          const risePort = put(pointPort(`${fittingId}.rise`, fittingId, index === 0 ? "in" : "out", node.point, vertical));
          fittings.push({ id: fittingId, type: "elbow", ports: [
            { portId: headerPort.id, role: index === 0 ? "out" : "in" },
            { portId: risePort.id, role: index === 0 ? "in" : "out" },
          ] });
          junction.set(node.id, node.kind === "stack"
            ? (index === 0 ? { outlet: headerPort, branch: risePort } : { runIn: headerPort, branch: risePort })
            : (index === 0 ? { outlet: headerPort, inlet: risePort } : { runIn: headerPort, inlet: risePort }));
        } else {
          const fittingId = `air-tee.${node.id}`;
          const runIn = put(pointPort(`${fittingId}.run-in`, fittingId, "run-in", node.point, opposite(forward)));
          const runOut = put(pointPort(`${fittingId}.run-out`, fittingId, "run-out", node.point, forward));
          const branch = put(pointPort(`${fittingId}.branch`, fittingId, "branch-in", node.point,
            node.kind === "stack" ? stackBranchAxis
              : fixtureRiseDirection ? opposite(fixtureRiseDirection) : { x: 0, y: -1, z: 0 }));
          fittings.push({ id: fittingId, type: "tee", ports: [
            { portId: runIn.id, role: "run-in" }, { portId: runOut.id, role: "run-out" }, { portId: branch.id, role: "branch-in" },
          ] });
          junction.set(node.id, { runIn, runOut, branch });
        }
      }
      for (const id of dryIds) {
        const offsetPoints = riseOffsets.get(id);
        if (offsetPoints) {
          const end = layBranch(`dry-rise.${id}`, takeoffs.get(id)!, offsetPoints, "dry-vent", dryVentSize.get(id)!);
          if (!end) return "fail";
          connect(end, junction.get(id)!.inlet!);
          continue;
        }
        const top = { ...takeoffs.get(id)!.point, y: headerY, [perp]: center };
        const riseDirection = unit(vector(takeoffs.get(id)!.point, top));
        // The header endpoint can be displaced across the cavity. The vent
        // takeoff and its fitting port must follow that actual >=45-degree
        // rise axis, not claim a vertical axis for a diagonal rise.
        takeoffs.get(id)!.axis = riseDirection;
        const rise = addPipe(`dry-rise.${id}`, takeoffs.get(id)!.point, top, "dry-vent", dryVentSize.get(id)!);
        if (!rise) return "fail";
        connect(takeoffs.get(id)!, rise.fromPort);
        const portsAtNode = junction.get(id)!;
        connect(rise.toPort, portsAtNode.inlet ?? portsAtNode.branch!);
      }
      for (let index = 0; index + 1 < nodes.length; index++) {
        const left = junction.get(nodes[index].id)!;
        const right = junction.get(nodes[index + 1].id)!;
        const header = addPipe(`air-header.${index + 1}`, nodes[index].point, nodes[index + 1].point, "dry-vent", vents.header(nodes, index));
        if (!header) return "fail";
        connect(left.runOut ?? left.outlet!, header.fromPort);
        connect(header.toPort, right.runIn ?? right.inlet!);
      }
      const stackJunction = junction.get("stack")!;
      let riseFrom = stackNode.point;
      let riseFromPort = stackJunction.branch ?? stackJunction.inlet!;
      if (offset > 0.3) {
        let jogRise = 0;
        if (offsetStack) {
          // Try the compact 45 pair first. For a shallow offset the hubs
          // may overlap. A 22.5 pair trades more rise for a longer jog.
          const material = input.material ?? "ABS";
          const tee = stackIndex > 0 && stackIndex < nodes.length - 1
            ? ventTeeFace(stackSize, stackSize, "branch", material) : ventBendFace("vent-ell", stackSize, material);
          if (!tee) return "fail";
          for (const [part, angle] of [["eighth-bend", Math.PI / 4], ["sixteenth-bend", Math.PI / 8]] as const) {
            const bend = ventBendFace(part, stackSize, material);
            if (!bend || offset / Math.sin(angle) + EPS < 2 * bend) continue;
            const leadY = headerY + tee + bend + FINAL_STEP_IN;
            const rise = offset / Math.tan(angle);
            if (leadY + rise + bend >= Math.min(stackPoint.y, topPlateBottom)) continue;
            riseFrom = { ...riseFrom, y: leadY };
            jogRise = rise;
            break;
          }
          if (!jogRise) return "fail";
          const lead = addPipe("air-stack-lead", stackNode.point, riseFrom, "dry-vent", stackSize);
          if (!lead) return "fail";
          connect(riseFromPort, lead.fromPort);
          const id = "air-stack-offset";
          const inlet = put(pointPort(id + ".in", id, "in", riseFrom, { x: 0, y: -1, z: 0 }));
          riseFromPort = put(pointPort(id + ".out", id, "out", riseFrom,
            { x: stackPoint.x - riseFrom.x, y: jogRise, z: stackPoint.z - riseFrom.z }));
          fittings.push({ id, type: "elbow", ports: [
            { portId: inlet.id, role: "in" }, { portId: riseFromPort.id, role: "out" },
          ] });
          connect(lead.toPort, inlet);
        }
        const jogPoint = { ...stackPoint, y: riseFrom.y + jogRise };
        if (jogPoint.y >= stackPoint.y) return "fail";
        const jog = addPipe("air-stack-jog", riseFrom, jogPoint, "dry-vent", stackSize);
        if (!jog) return "fail";
        connect(riseFromPort, jog.fromPort);
        const elbowId = "air-stack-elbow";
        const elbowIn = put(pointPort(`${elbowId}.in`, elbowId, "in", jogPoint, opposite(unit(vector(riseFrom, jogPoint)))));
        const elbowOut = put(pointPort(`${elbowId}.out`, elbowId, "out", jogPoint, { x: 0, y: 1, z: 0 }));
        fittings.push({ id: elbowId, type: "elbow", ports: [
          { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
        ] });
        connect(jog.toPort, elbowIn);
        riseFrom = jogPoint;
        riseFromPort = elbowOut;
      }
      const stackTerminal = put(pointPort("stack.terminal", "stack-terminal", "air", stackPoint, { x: 0, y: -1, z: 0 }));
      const rise = addPipe("air-stack-rise", riseFrom, stackPoint, "dry-vent", stackSize);
      if (!rise) return "fail";
      connect(riseFromPort, rise.fromPort);
      connect(rise.toPort, stackTerminal);
      return "ok";
    };
    const cavityHeader = routeCavityHeader();
    if (cavityHeader === "fail") return null;
    if (cavityHeader === "ok") {
      // The wall-cavity header is complete.
    } else if (dryIds.length === 1 &&
        Math.hypot(takeoffs.get(dryIds[0])!.point.x - input.ventStackTerminal.x,
          takeoffs.get(dryIds[0])!.point.z - input.ventStackTerminal.z) <= EPS) {
      const takeoff = takeoffs.get(dryIds[0])!;
      const vent = addPipe(`dry-vent.${dryIds[0]}`, takeoff.point, input.ventStackTerminal, "dry-vent", dryVentSize.get(dryIds[0])!);
      if (!vent) return null;
      connect(takeoff, vent.fromPort);
      const stack = put(pointPort("stack.terminal", "stack-terminal", "air", input.ventStackTerminal,
        opposite(unit(vector(takeoff.point, input.ventStackTerminal)))));
      connect(vent.toPort, stack);
    } else {
    const nodePoints = [
      ...dryIds.map((id) => ({
        id,
        kind: "fixture" as const,
        point: { x: takeoffs.get(id)!.point.x, y: headerY, z: takeoffs.get(id)!.point.z },
      })),
      { id: "stack", kind: "stack" as const, point: { ...input.ventStackTerminal, y: headerY } },
    ];
    const candidateAngles = Array.from({ length: 180 }, (_, index) => index * Math.PI / 180);
    for (let left = 0; left < nodePoints.length; left++) {
      for (let right = left + 1; right < nodePoints.length; right++) {
        const dx = nodePoints[right].point.x - nodePoints[left].point.x;
        const dz = nodePoints[right].point.z - nodePoints[left].point.z;
        if (Math.hypot(dx, dz) > EPS) candidateAngles.push(Math.atan2(dz, dx) + 0.013);
      }
    }
    const axisFor = (angle: number): PortPoint => ({ x: Math.cos(angle), y: 0, z: Math.sin(angle) });
    const axisScore = (axis: PortPoint) => {
      const values = nodePoints.map((node) =>
        (node.point.x - input.ventStackTerminal.x) * axis.x +
        (node.point.z - input.ventStackTerminal.z) * axis.z).sort((a, b) => a - b);
      const gaps = values.slice(1).map((value, index) => value - values[index]);
      return gaps.length ? Math.min(...gaps) : Number.POSITIVE_INFINITY;
    };
    // Choose a manifold direction from the actual terminal and takeoff points.
    // This avoids fixed X/Z offsets and finds a non-colliding projection for
    // arbitrary stack positions in the horizontal plane.
    const mainAxis = candidateAngles.map(axisFor).reduce((best, axis) => axisScore(axis) > axisScore(best) ? axis : best);
    if (axisScore(mainAxis) <= EPS) return null;
    const coordinate = (point: PortPoint) => point.x * mainAxis.x + point.z * mainAxis.z;
    const projectedPoint = (point: PortPoint): PortPoint => {
      const distance = (point.x - input.ventStackTerminal.x) * mainAxis.x +
        (point.z - input.ventStackTerminal.z) * mainAxis.z;
      return { x: input.ventStackTerminal.x + distance * mainAxis.x, y: headerY,
        z: input.ventStackTerminal.z + distance * mainAxis.z };
    };
    const nodes = nodePoints.map((node) => ({ ...node, point: projectedPoint(node.point) }))
      .sort((a, b) => coordinate(a.point) - coordinate(b.point));
    if (nodes.some((node, index) => index > 0 && coordinate(node.point) - coordinate(nodes[index - 1].point) <= EPS)) return null;

    const fixtureTop = new Map(dryIds.map((id) => [id,
      { x: takeoffs.get(id)!.point.x, y: headerY, z: takeoffs.get(id)!.point.z },
    ]));
    const fixtureRise = new Map<string, { fromPort: NetworkPort; toPort: NetworkPort }>();
    for (const id of dryIds) {
      const rise = addPipe(`dry-rise.${id}`, takeoffs.get(id)!.point, fixtureTop.get(id)!, "dry-vent", dryVentSize.get(id)!);
      if (!rise) return null;
      connect(takeoffs.get(id)!, rise.fromPort);
      fixtureRise.set(id, rise);
    }

    const junctionPorts = new Map<string, { runIn?: NetworkPort; runOut?: NetworkPort; branch?: NetworkPort; inlet?: NetworkPort; outlet?: NetworkPort }>();
    for (let index = 0; index < nodes.length; index++) {
      const node = nodes[index];
      const endpointDirection = index === 0 ? mainAxis : opposite(mainAxis);
      if (index === 0 || index === nodes.length - 1) {
        const sourcePoint = node.kind === "fixture" ? fixtureTop.get(node.id)! : input.ventStackTerminal;
        const incoming = samePoint(sourcePoint, node.point) ? { x: 0, y: -1, z: 0 } : unit(vector(node.point, sourcePoint));
        const fittingId = `air-end.${node.id}`;
        const inlet = put(pointPort(`${fittingId}.in`, fittingId, "in", node.point, incoming));
        const outlet = put(pointPort(`${fittingId}.out`, fittingId, "out", node.point, endpointDirection));
        fittings.push({ id: fittingId, type: "elbow", ports: [
          { portId: inlet.id, role: "in" }, { portId: outlet.id, role: "out" },
        ] });
        junctionPorts.set(node.id, { inlet, outlet });
      } else {
        const fittingId = `air-tee.${node.id}`;
        let branchAxis: PortPoint;
        if (node.kind === "fixture") {
          const top = fixtureTop.get(node.id)!;
          const offset = vector(node.point, top);
          branchAxis = length(offset) > EPS ? unit(offset) : { x: 0, y: -1, z: 0 };
        } else {
          const stackDirection = vector(node.point, input.ventStackTerminal);
          branchAxis = length(stackDirection) > EPS ? unit(stackDirection) : { x: 0, y: -1, z: 0 };
        }
        const runIn = put(pointPort(`${fittingId}.run-in`, fittingId, "run-in", node.point, opposite(mainAxis)));
        const runOut = put(pointPort(`${fittingId}.run-out`, fittingId, "run-out", node.point, mainAxis));
        const branch = put(pointPort(`${fittingId}.branch`, fittingId, "branch-in", node.point, branchAxis));
        fittings.push({ id: fittingId, type: "tee", ports: [
          { portId: runIn.id, role: "run-in" }, { portId: runOut.id, role: "run-out" }, { portId: branch.id, role: "branch-in" },
        ] });
        junctionPorts.set(node.id, { runIn, runOut, branch });
      }
    }

    for (const id of dryIds) {
      const top = fixtureTop.get(id)!;
      const nodePoint = projectedPoint(top);
      const offset = vector(top, nodePoint);
      const isEndpoint = nodes[0].id === id || nodes.at(-1)!.id === id;
      const portsAtNode = junctionPorts.get(id)!;
      const rise = fixtureRise.get(id)!;
      if (length(offset) <= EPS) {
        connect(rise.toPort, isEndpoint ? portsAtNode.inlet! : portsAtNode.branch!);
        continue;
      }
      const towardNode = unit(offset);
      const elbowId = `dry-elbow.${id}`;
      const elbowIn = put(pointPort(`${elbowId}.in`, elbowId, "in", top, { x: 0, y: -1, z: 0 }));
      const elbowOut = put(pointPort(`${elbowId}.out`, elbowId, "out", top, towardNode));
      fittings.push({ id: elbowId, type: "elbow", ports: [
        { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
      ] });
      connect(rise.toPort, elbowIn);
      const lateral = addPipe(`air-lateral.${id}`, top, nodePoint, "dry-vent", dryVentSize.get(id)!);
      if (!lateral) return null;
      connect(elbowOut, lateral.fromPort);
      connect(lateral.toPort, isEndpoint ? portsAtNode.inlet! : portsAtNode.branch!);
    }

    const stackNode = nodes.find((node) => node.kind === "stack")!;
    const stackJunction = junctionPorts.get("stack")!;
    const towardHeader = vector(input.ventStackTerminal, stackNode.point);
    const terminalAxis = length(towardHeader) > EPS ? unit(towardHeader)
      : opposite(stackJunction.branch?.axis ?? stackJunction.inlet!.axis);
    const stackTerminal = put(pointPort("stack.terminal", "stack-terminal", "air", input.ventStackTerminal, terminalAxis));
    if (!samePoint(input.ventStackTerminal, stackNode.point)) {
      if (input.ventStackTerminal.y < headerY) {
        const rise = addPipe("air-stack-rise", input.ventStackTerminal, stackNode.point, "dry-vent", stackSize);
        if (!rise) return null;
        connect(stackTerminal, rise.fromPort);
        connect(rise.toPort, stackJunction.branch ?? stackJunction.inlet!);
      } else {
        const rise = addPipe("air-stack-rise", stackNode.point, input.ventStackTerminal, "dry-vent", stackSize);
        if (!rise) return null;
        connect(stackJunction.branch ?? stackJunction.inlet!, rise.fromPort);
        connect(rise.toPort, stackTerminal);
      }
    } else {
      connect(stackTerminal, stackJunction.branch ?? stackJunction.inlet!);
    }

    for (let index = 0; index + 1 < nodes.length; index++) {
      const left = junctionPorts.get(nodes[index].id)!;
      const right = junctionPorts.get(nodes[index + 1].id)!;
      const header = addPipe(`air-header.${index + 1}`, nodes[index].point, nodes[index + 1].point, "dry-vent", vents.header(nodes, index));
      if (!header) return null;
      connect(left.runOut ?? left.outlet!, header.fromPort);
      connect(header.toPort, right.runIn ?? right.outlet!);
    }
    }
  }

  const weights = input.costWeights ?? BASE_WEIGHTS;
  const movedOutlets = input.fixtures.flatMap((fixture) => fixture.originalDrainOutlet &&
    !samePoint(fixture.originalDrainOutlet, fixture.drainOutlet) ? [{
      id: `move-outlet:${fixture.id}`, kind: "move-outlet" as const, tier: 1 as const,
      amountIn: length(vector(fixture.originalDrainOutlet, fixture.drainOutlet)), cost: weights.bump,
      fixtureId: fixture.id, from: { ...fixture.originalDrainOutlet }, to: { ...fixture.drainOutlet },
    }] : []);
  const network: PortNetwork = { ports, pipes, fittings, connections, fixtures: networkFixtures,
    ...(movedOutlets.length ? { modifications: movedOutlets } : {}),
    terminals: { drainPortId: "main.terminal", airPortId: "stack.terminal", upstreamDrainPortId: "main.source" } };
  if (input.mainDrainStart && input.site && !options?.allowBumpOutEndRun) {
    const bounds = framedRunBounds(input.site);
    if (bounds && orderedStations.some(p => {
      const run = toWorldPoint(p, input.frame)[bounds.axis];
      return run < bounds.min - EPS || run > bounds.max + EPS;
    })) return null;
  }
  if (options?.allowBumpOutEndRun) {
    const bumpOut = bumpOutForOutsideBranches(network, input, weights);
    if (!bumpOut) return null;
    network.modifications = [...(network.modifications ?? []), bumpOut];
  }
  return network;
}

/** Describe the smallest rectangular soffit/chase envelope that contains route portions beyond the floor end. */
function bumpOutForOutsideBranches(network: PortNetwork, input: PortNetworkSearchInput,
  weights: CostWeights): NonNullable<PortNetwork["modifications"]>[number] | undefined {
  const site = input.site;
  const bounds = site ? framedRunBounds(site) : undefined;
  if (!site || !bounds) return undefined;
  const ports = new Map(network.ports.map((port) => [port.id, port]));
  const radiusByPipe = (sizeIn: number) => (PIPE_OD[sizeIn as keyof typeof PIPE_OD] ?? sizeIn) / 2 +
    (site.pipeClearanceIn ?? 0);
  const envelopePoints: PortPoint[] = [];
  let extensionIn = 0;
  for (const pipe of network.pipes.filter((item) => !item.id.startsWith("main."))) {
    const fromLocal = ports.get(pipe.fromPortId)?.point;
    const toLocal = ports.get(pipe.toPortId)?.point;
    if (!fromLocal || !toLocal) continue;
    const from = toWorldPoint(fromLocal, input.frame);
    const to = toWorldPoint(toLocal, input.frame);
    const a = from[bounds.axis];
    const b = to[bounds.axis];
    if (a >= bounds.min - EPS && a <= bounds.max + EPS && b >= bounds.min - EPS && b <= bounds.max + EPS) continue;
    const outsideSide: -1 | 1 = a < bounds.min || b < bounds.min ? -1 : 1;
    const edge = outsideSide < 0 ? bounds.min : bounds.max;
    const t = Math.abs(b - a) <= EPS ? 0 : Math.max(0, Math.min(1, (edge - a) / (b - a)));
    const boundary: PortPoint = { x: from.x + (to.x - from.x) * t,
      y: from.y + (to.y - from.y) * t, z: from.z + (to.z - from.z) * t };
    const outside = outsideSide < 0 ? (a < bounds.min ? from : to) : (a > bounds.max ? from : to);
    if ((outside[bounds.axis] < bounds.min - EPS && outsideSide > 0) ||
        (outside[bounds.axis] > bounds.max + EPS && outsideSide < 0)) continue;
    envelopePoints.push(boundary, outside);
    extensionIn = Math.max(extensionIn, Math.abs(outside[bounds.axis] - edge));
  }
  if (!envelopePoints.length) return undefined;
  const margin = Math.max(...network.pipes.filter((pipe) => !pipe.id.startsWith("main."))
    .map((pipe) => radiusByPipe(pipe.sizeIn)));
  const min = { x: Math.min(...envelopePoints.map((point) => point.x)) - margin,
    y: Math.min(...envelopePoints.map((point) => point.y)) - margin,
    z: Math.min(...envelopePoints.map((point) => point.z)) - margin };
  const max = { x: Math.max(...envelopePoints.map((point) => point.x)) + margin,
    y: Math.max(...envelopePoints.map((point) => point.y)) + margin,
    z: Math.max(...envelopePoints.map((point) => point.z)) + margin };
  return { id: "yellow-soffit-bump-out", kind: "bump-out", tier: 1,
    amountIn: extensionIn + margin, cost: weights.bump, from: min, to: max, yellowLabel: "soffit-bump-out" };
}

/** Framed floors collapse the station grid to one constructed point. Bare joist fixtures keep the grid. */
function usesAnalyticalModel(input: PortNetworkSearchInput): boolean {
  const site = input.site;
  if (!site || !joistLayout(site)) return false;
  return !!site.wallAlong || site.members.some((member) => member.kind === "subfloor");
}

function makeSearchTopologies(input: PortNetworkSearchInput, topology: CandidateData, tolerance: number,
  forceGeneric = false): SearchTopology[] {
  // An empty stud-cleared wall-drop domain must stay empty. Omitting the
  // dimension would let candidateStations invent a station-derived fallback
  // that was never checked against framing.
  if (input.site?.wallAlong && input.fixtures.some((fixture) => fixture.outlet === "wall" &&
      input.site!.fixtureOutlets[fixture.id] === "wall" && wallDropAlongRanges(input, fixture).length === 0)) return [];
  if (!input.mainDrainStart && !forceGeneric && usesAnalyticalModel(input)) {
    const analytical = analyticalDimensions(input, topology);
    const variants: SearchTopology[] = analytical
      ? [{ id: topology.id, data: topology, dimensions: analytical }] : [];
    const floorFixture = topology.junctionOrder.map((id) => input.fixtures.find((fixture) => fixture.id === id))
      .find((fixture) => fixture?.outlet === "floor");
    const layout = joistLayout(input.site);
    if (floorFixture && layout) {
      const terminal = toWorldPoint(input.mainDrainTerminal.point, input.frame);
      const bay = layout.bays.find((entry) => terminal[layout.spacing] >= entry.min - EPS &&
        terminal[layout.spacing] <= entry.max + EPS);
      const probe = toWorldPoint({ ...input.mainDrainTerminal.point, z: input.mainDrainTerminal.point.z + 1 }, input.frame);
      const localZPerWorldSpacing = probe[layout.spacing] - terminal[layout.spacing];
      const outletSize = requiredDrainSize(floorFixture);
      const outletOd = PIPE_OD[outletSize as keyof typeof PIPE_OD] ?? outletSize;
      const mainOd = PIPE_OD[input.mainDrainTerminal.sizeIn as keyof typeof PIPE_OD] ?? input.mainDrainTerminal.sizeIn;
      const minimumOffset = Math.max(2, outletOd);
      const edgeRoom = bay && Math.abs(localZPerWorldSpacing) > EPS
        ? Math.max(...[-1, 1].map((sign) => {
          const worldDirection = sign * localZPerWorldSpacing;
          return (worldDirection > 0 ? bay.max - terminal[layout.spacing] :
            terminal[layout.spacing] - bay.min) - mainOd / 2 - (input.site?.pipeClearanceIn ?? 0);
        })) : 0;
      const maximumOffset = Math.min(minimumOffset + mainOd, edgeRoom);
      if (maximumOffset >= minimumOffset + FINAL_STEP_IN - EPS) {
        for (const sign of [-1, 1]) {
          const signRoom = bay && Math.abs(localZPerWorldSpacing) > EPS
            ? (sign * localZPerWorldSpacing > 0 ? bay.max - terminal[layout.spacing] :
              terminal[layout.spacing] - bay.min) - mainOd / 2 - (input.site?.pipeClearanceIn ?? 0)
            : 0;
          const signMaximum = Math.min(maximumOffset, signRoom);
          // These fixed-lane variants are search seeds, not the exhaustive
          // quarter-inch domain. Keep only the first clear offset and the bay
          // edge candidate; the general station ranges remain searchable.
          for (const offset of [...new Set([minimumOffset + FINAL_STEP_IN, signMaximum])]) {
            if (offset > signMaximum + EPS) continue;
            const dimensions = analyticalDimensions(input, topology, undefined, offset, sign);
            if (!dimensions || variants.some((variant) => JSON.stringify(variant.dimensions) === JSON.stringify(dimensions))) continue;
            variants.push({ id: `${topology.id}:floor-lane:${sign}:${offset.toFixed(2)}`,
              data: topology, dimensions });
          }
        }
      }
    }
    // A hole-threaded station is a useful candidate, not a mandatory route.
    // Preserve per-fixture and fully unplanned station alternatives so one
    // opportunistic hole match cannot prune an otherwise viable topology.
    const alternativeIds = [...new Set([...topology.junctionOrder, "all" as const])];
    for (const fixtureId of alternativeIds) {
      const dimensions = analyticalDimensions(input, topology, fixtureId);
      if (!dimensions || variants.some((variant) => JSON.stringify(variant.dimensions) === JSON.stringify(dimensions))) continue;
      variants.push({ id: `${topology.id}:unplanned:${fixtureId}`, data: topology, dimensions });
    }
    // An analytical station solution is an ordering hint, not a reason to
    // discard a valid topology. Keep topologies whose exact station solver
    // cannot find a point in the generic bounded search instead.
    if (!variants.length) return makeSearchTopologies(input, topology, tolerance, true);
    return variants;
  }
  const holeGuides = (input.site?.openings ?? []).filter((opening) => opening.status === "existing" && opening.memberKind === "joist")
    .map((opening) => toLocalPoint(opening.center, input.frame));
  const sharedFloorFixture = input.fixtures.find((entry) => entry.outlet === "floor" &&
    Math.abs(entry.drainOutlet.z - input.mainDrainTerminal.point.z) <= Math.max(2,
      PIPE_OD[requiredDrainSize(entry) as keyof typeof PIPE_OD] ?? requiredDrainSize(entry)));
  const sharedFloorOffset = sharedFloorFixture
    ? Math.max(2, PIPE_OD[requiredDrainSize(sharedFloorFixture) as keyof typeof PIPE_OD] ??
      requiredDrainSize(sharedFloorFixture)) : undefined;
  const base: SearchTopology = {
    id: topology.id,
    data: topology,
    dimensions: topology.junctionOrder.flatMap((id) => {
      const fixture = input.fixtures.find((entry) => entry.id === id)!;
      // Preserve the 45-degree branch approach from the fixture to the trunk
      // lane. The fixture's across-lane displacement is paid in X, not by
      // moving the trunk lane onto the joist-hole coordinate.
      const dropRanges = fixture.outlet === "wall" ? wallDropAlongRanges(input, fixture) : [];
      if (input.mainDrainStart) return dropRanges.length ? [{
        id: `wallDrop.${id}.along`, phase: "branch" as const, ranges: dropRanges,
        candidatePoints: dropRanges.map(range => (range.min + range.max) / 2),
      }] : [];
      const dropTargetGroups = dropRanges.map((range) => [range.min, range.max].map((alongValue) => {
        const worldOutlet = toWorldPoint(fixture.drainOutlet, input.frame);
        const along = input.site?.wallAlong;
        if (!along) return fixture.drainOutlet;
        return toLocalPoint({ ...worldOutlet, [along]: alongValue }, input.frame);
      }));
      const targetGroups = dropTargetGroups.length ? dropTargetGroups : [[fixture.drainOutlet]];
      const targetPoints = targetGroups.flat();
      const outletSize = requiredDrainSize(fixture);
      const outletOd = PIPE_OD[outletSize as keyof typeof PIPE_OD] ?? outletSize;
      const mainOd = PIPE_OD[input.mainDrainTerminal.sizeIn as keyof typeof PIPE_OD] ?? input.mainDrainTerminal.sizeIn;
      const floorAboveTrunk = fixture.outlet === "floor" && Math.abs(fixture.drainOutlet.z -
        input.mainDrainTerminal.point.z) <= Math.max(2, outletOd);
      // A floor outlet directly above the trunk needs a lateral 45-degree
      // branch lane. Bound its offset by pipe envelopes: the lower bound clears
      // the outlet drop; the upper bound clears the trunk while retaining a
      // finite, slope-prunable search interval.
      const floorOffset = floorAboveTrunk || sharedFloorOffset !== undefined
        ? { min: Math.max(2, outletOd), max: Math.max(Math.max(2, outletOd), outletOd + mainOd) }
        : undefined;
      const minimumFloorOffset = floorOffset?.max ?? 0;
      const needsLateralOutletRoute = input.fixtures.some((entry) => entry.outlet === "floor");
      const baselineZ = needsLateralOutletRoute
        ? { min: -tolerance - minimumFloorOffset, max: tolerance + minimumFloorOffset }
        : { min: 0, max: 0 };
      const zRange = baselineZ;
      const zRanges = floorOffset
        ? [baselineZ,
          { min: input.mainDrainTerminal.point.z - floorOffset.max,
          max: input.mainDrainTerminal.point.z - floorOffset.min },
        { min: input.mainDrainTerminal.point.z + floorOffset.min,
          max: input.mainDrainTerminal.point.z + floorOffset.max }]
        : [zRange];
      const stationZTargets = [...new Set([input.mainDrainTerminal.point.z,
        ...zRanges.flatMap((range) => [range.min, range.max])])];
      const targetStations = targetPoints.flatMap((target) => stationZTargets
        .map((stationZ) => target.x + Math.abs(target.z - stationZ)));
      const xRanges = intervalUnion(targetGroups.map((group) => {
        const stations = group.flatMap((target) => stationZTargets
          .map((stationZ) => target.x + Math.abs(target.z - stationZ)));
        return { min: Math.min(...stations) - tolerance, max: Math.max(...stations) + tolerance };
      }));
      const xRange = { min: xRanges[0].min, max: xRanges.at(-1)!.max };
      const gap = (range: { min: number; max: number }, value: number) =>
        range.max < value ? value - range.max : range.min > value ? range.min - value : 0;
      const gapToRanges = (ranges: Array<{ min: number; max: number }>, value: number) =>
        Math.min(...ranges.map((range) => gap(range, value)));
      const nearestDx = gapToRanges(xRanges, fixture.drainOutlet.x);
      const nearestDz = Math.min(...zRanges.map((range) => gap(range, fixture.drainOutlet.z)));
      const minimumHorizontal = Math.hypot(nearestDx, nearestDz);
      const branchMinimumY = input.mainDrainTerminal.point.y;
      const branchMaximumY = fixture.drainOutlet.y - minimumHorizontal * MIN_GRADE -
        (fixture.outlet === "floor" ? MIN_FLOOR_DROP_IN : 0);
      const minimumRunToTerminal = Math.hypot(gapToRanges(xRanges, input.mainDrainTerminal.point.x),
        Math.min(...zRanges.map((range) => gap(range, input.mainDrainTerminal.point.z))));
      const yMinimum = Math.max(branchMinimumY,
        input.mainDrainTerminal.point.y + minimumRunToTerminal * MIN_GRADE);
      const yMaximum = branchMaximumY;
      // Seed the point sweep with exact slope-boundary stations. These are
      // candidate hints only: the declared ranges remain unchanged and the
      // independent checker still decides whether a materialized route passes.
      // In particular, this gives floor outlets a useful 45-degree plan point
      // instead of spending the whole budget bisecting a broad XYZ box.
      const floorLaneZCandidates = input.fixtures.filter((entry) => entry.outlet === "floor").flatMap((entry) => {
        const size = requiredDrainSize(entry);
        const od = PIPE_OD[size as keyof typeof PIPE_OD] ?? size;
        const mainSize = input.mainDrainTerminal.sizeIn;
        const mainOd = PIPE_OD[mainSize as keyof typeof PIPE_OD] ?? mainSize;
        const minimum = Math.max(2, od);
        return [input.mainDrainTerminal.point.z - minimum, input.mainDrainTerminal.point.z + minimum,
          input.mainDrainTerminal.point.z - Math.min(minimum + mainOd, minimum + tolerance),
          input.mainDrainTerminal.point.z + Math.min(minimum + mainOd, minimum + tolerance)];
      });
      const stationZCandidates = [...new Set([
        input.mainDrainTerminal.point.z,
        ...floorLaneZCandidates,
        ...zRanges.flatMap((range) => [range.min, range.max]),
      ])];
      const wyeAngleSeeds: number[] = [];
      for (const stationZ of stationZCandidates) {
        for (let stationX = Math.ceil(xRange.min / FINAL_STEP_IN) * FINAL_STEP_IN;
          stationX <= xRange.max + EPS; stationX += FINAL_STEP_IN) {
          const branch = { x: stationX - fixture.drainOutlet.x, z: stationZ - fixture.drainOutlet.z };
          const downstream = { x: input.mainDrainTerminal.point.x - stationX,
            z: input.mainDrainTerminal.point.z - stationZ };
          const branchLength = Math.hypot(branch.x, branch.z);
          const downstreamLength = Math.hypot(downstream.x, downstream.z);
          if (branchLength <= EPS || downstreamLength <= EPS) continue;
          const angle = Math.acos(Math.max(-1, Math.min(1,
            (branch.x * downstream.x + branch.z * downstream.z) / (branchLength * downstreamLength)))) * 180 / Math.PI;
          if (angle >= 39 && angle <= 51) wyeAngleSeeds.push(stationX);
        }
      }
      const stationXCandidates = [...new Set([
        ...targetStations,
        ...stationZCandidates.map((stationZ) => fixture.drainOutlet.x +
          Math.abs(stationZ - fixture.drainOutlet.z)),
        ...wyeAngleSeeds,
      ])].filter((value) => xRanges.some((range) => value >= range.min - EPS && value <= range.max + EPS));
      const stationYCandidates = stationXCandidates.flatMap((stationX) => stationZCandidates.flatMap((stationZ) => {
        const branchRun = Math.hypot(stationX - fixture.drainOutlet.x, stationZ - fixture.drainOutlet.z);
        const mainRun = Math.hypot(input.mainDrainTerminal.point.x - stationX,
          input.mainDrainTerminal.point.z - stationZ);
        const branchLimit = fixture.drainOutlet.y - branchRun * MIN_GRADE -
          (fixture.outlet === "floor" ? MIN_FLOOR_DROP_IN : 0);
        const mainLimit = input.mainDrainTerminal.point.y + mainRun * MIN_GRADE;
        return [Math.min(branchLimit, Math.max(mainLimit, yMinimum)), mainLimit];
      })).filter((value) => Number.isFinite(value) && value >= yMinimum - EPS && value <= yMaximum + EPS);
      return [
        ...(dropRanges.length ? [{ id: `wallDrop.${id}.along`, phase: "branch" as const,
          ranges: dropRanges, candidatePoints: dropRanges.map((range) => (range.min + range.max) / 2) }] : []),
        { id: `station.${id}.x`, phase: "backbone" as const, ranges: xRanges,
          candidatePoints: [...holeGuides.map((point) => point.x), ...stationXCandidates] },
        { id: `station.${id}.z`, phase: "backbone" as const, ranges: zRanges,
          candidatePoints: [...holeGuides.map((point) => point.z), ...stationZCandidates,
            ...(floorOffset ? [input.mainDrainTerminal.point.z - floorOffset.min,
              input.mainDrainTerminal.point.z - floorOffset.max,
              input.mainDrainTerminal.point.z + floorOffset.min,
              input.mainDrainTerminal.point.z + floorOffset.max] : [])] },
        { id: `station.${id}.y`, phase: "backbone" as const,
          ranges: [{ min: yMinimum <= yMaximum ? yMinimum : yMaximum, max: yMaximum }],
          candidatePoints: [...holeGuides.map((point) => point.y), ...stationYCandidates] },
      ];
    }),
  };
  if (input.mainDrainStart) {
    const slots = fixedMainWindows(input, topology.junctionOrder);
    if (!slots) return [];
    base.dimensions.push(...stationDimensions(slots, input.mainDrainStart.x));
  }
  const seeded: SearchTopology[] = [base];
  // The analytical solver can miss every station on a fixed main. Carry
  // its coordinated drops into the bounded fallback as a separate seed.
  // Keep the complete independent ranges for refinement and other bays.
  if (input.mainDrainStart && input.site?.wallAlong) {
    const drops = assignWallDrops(input);
    const positions = new Map([...drops].map(([id, value]) => [`wallDrop.${id}.along`, value]));
    let pinned = 0;
    const dimensions = base.dimensions.map((dimension) => {
      const along = positions.get(dimension.id);
      if (along === undefined || !dimension.ranges.some((r) => along >= r.min && along <= r.max)) return dimension;
      pinned++;
      return { ...dimension, ranges: [{ min: along, max: along }], candidatePoints: [along] };
    });
    if (pinned >= 2 && pinned === positions.size) {
      seeded.push({ id: `${topology.id}:wall-drops`, data: topology, dimensions });
    }
  }
  if (input.mainDrainStart) return seeded;
  const terminal = input.mainDrainTerminal.point;
  const floorFixtures = input.fixtures.filter((fixture) => fixture.outlet === "floor");
  const laneOffsets = [...new Set(floorFixtures.flatMap((fixture) => {
    const size = requiredDrainSize(fixture);
    const od = PIPE_OD[size as keyof typeof PIPE_OD] ?? size;
    return [Math.max(2, od), Math.max(2, od) + FINAL_STEP_IN];
  }))];
  for (const offset of laneOffsets) for (const sign of [-1, 1]) {
    const laneZ = terminal.z + sign * offset;
    const planned = new Map<string, PortPoint>();
    let downstream = terminal;
    let validPlan = true;
    for (const id of [...topology.junctionOrder].reverse()) {
      const fixture = input.fixtures.find((entry) => entry.id === id)!;
      const drop = fixture.outlet === "wall"
        ? wallDropPoint(input, fixture, { x: fixture.drainOutlet.x, y: fixture.drainOutlet.y, z: laneZ })
        : fixture.drainOutlet;
      const point = { x: drop.x + Math.abs(laneZ - drop.z), y: 0, z: laneZ };
      const branchRun = Math.hypot(point.x - drop.x, point.z - drop.z);
      const trunkRun = Math.hypot(downstream.x - point.x, downstream.z - point.z);
      const branchMaxY = fixture.drainOutlet.y - branchRun * MIN_GRADE -
        (fixture.outlet === "floor" ? MIN_FLOOR_DROP_IN : 0);
      const minimumY = downstream.y + trunkRun * MIN_GRADE;
      const y = Math.min(branchMaxY, Math.max(terminal.y, minimumY));
      if (y > branchMaxY + EPS || y + EPS < minimumY) { validPlan = false; break; }
      const station = { ...point, y };
      planned.set(id, station);
      downstream = station;
    }
    if (!validPlan) continue;
    const dimensions = base.dimensions.map((dimension) => {
      const suffix = dimension.id.slice(dimension.id.lastIndexOf(".") + 1);
      const fixtureId = dimension.id.startsWith("station.")
        ? dimension.id.slice("station.".length, dimension.id.lastIndexOf(".")) : undefined;
      const station = fixtureId ? planned.get(fixtureId) : undefined;
      if (!station || (suffix !== "x" && suffix !== "y" && suffix !== "z")) return dimension;
      const coordinate = station[suffix];
      if (!dimension.ranges.some((range) => coordinate >= range.min - EPS && coordinate <= range.max + EPS)) {
        return { ...dimension, ranges: [] };
      }
      return { ...dimension, ranges: [{ min: coordinate, max: coordinate }], candidatePoints: [coordinate] };
    });
    if (dimensions.some((dimension) => !dimension.ranges.length)) continue;
    const stationXs = topology.junctionOrder.map((id) => {
      const dimension = dimensions.find((entry) => entry.id === `station.${id}.x`)!;
      return dimension.ranges[0].min;
    });
    if (stationXs.some((value, index) => index > 0 && value <= stationXs[index - 1] + EPS) ||
        terminal.x <= stationXs.at(-1)! + EPS) continue;
    seeded.push({ id: `${topology.id}:floor-lane:${sign}:${offset.toFixed(2)}`, data: topology, dimensions });
  }
  return seeded;
}

interface PointBounds { min: PortPoint; max: PortPoint }

function stationWorldBounds(input: PortNetworkSearchInput, box: RangeBox, id: string): PointBounds | undefined {
  const x = interval(box, `station.${id}.x`);
  const y = interval(box, `station.${id}.y`);
  const z = interval(box, `station.${id}.z`);
  if (!x || !y || !z) return undefined;
  const corners: PortPoint[] = [];
  for (const localX of [x.min, x.max]) for (const localY of [y.min, y.max]) for (const localZ of [z.min, z.max]) {
    corners.push(toWorldPoint({ x: localX, y: localY, z: localZ }, input.frame));
  }
  return { min: { x: Math.min(...corners.map((p) => p.x)), y: Math.min(...corners.map((p) => p.y)), z: Math.min(...corners.map((p) => p.z)) },
    max: { x: Math.max(...corners.map((p) => p.x)), y: Math.max(...corners.map((p) => p.y)), z: Math.max(...corners.map((p) => p.z)) } };
}

/** Proves every segment represented by the endpoint boxes pierces solid member material away from every existing hole. */
function boxForcesFramingCollision(a: PointBounds, b: PointBounds, sizeIn: number,
  member: Lane3Site["members"][number], site: Lane3Site): boolean {
  const extents = [member.box.max.x - member.box.min.x, member.box.max.y - member.box.min.y,
    member.box.max.z - member.box.min.z];
  const axes = ["x", "y", "z"] as const;
  const axis = axes.reduce((best, candidate) => extents[axes.indexOf(best)] <= extents[axes.indexOf(candidate)] ? best : candidate);
  const below = a.max[axis] < member.box.min[axis] - EPS && b.min[axis] > member.box.max[axis] + EPS;
  const above = b.max[axis] < member.box.min[axis] - EPS && a.min[axis] > member.box.max[axis] + EPS;
  if (!below && !above) return false;
  // Spanning the thin axis is insufficient. For example a floor drain
  // crosses stud x-planes below the entire wall. Only prove intersection
  // when the other coordinates stay inside the member for the whole box.
  if (axes.some((other) => other !== axis &&
    (Math.min(a.min[other], b.min[other]) < member.box.min[other] ||
     Math.max(a.max[other], b.max[other]) > member.box.max[other]))) return false;
  const radius = (PIPE_OD[sizeIn as keyof typeof PIPE_OD] ?? sizeIn) / 2;
  const hasPotentialExistingHole = site.openings.some((opening) =>
    opening.status === "existing" && opening.memberId === member.id && opening.axis === axis &&
    // Offset-route candidates can move the crossing to a hole outside the
    // endpoint chord's box. Keep the framing proof conservative whenever a
    // checker-sized opening exists; route materialization decides whether
    // legal fitting approaches can reach its center.
    opening.diameterIn + EPS >= radius * 2);
  return !hasPotentialExistingHole;
}

export function turnIsCatalogPlausible(incoming: PortPoint, outgoing: PortPoint): boolean {
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(unit(incoming), unit(outgoing))))) * 180 / Math.PI;
  // allowSixteenthBends is an input/editor preference, not a prohibition on
  // the fitting family in lane3. Search both ordinary and 22.5-degree turns.
  return angle <= 5 || [22.5, 45, 67.5, 90].some((catalogAngle) => Math.abs(angle - catalogAngle) <= 5);
}

/** Route a branch through a joist opening with paired 45-degree fitting offsets.
 * The approach may be diagonal: solve the two-leg 45-degree approach on each
 * side of the joist instead of assuming the branch already follows the joist
 * normal. Every candidate still has the original pipe's endpoint directions.
 */
function offsetPipeThroughOpening(network: PortNetwork, pipe: PortNetwork["pipes"][number],
  opening: NonNullable<Lane3Site["openings"]>[number], site: Lane3Site,
  keepExistingMainFixed = false): PortNetwork | undefined {
  const member = site.members.find((candidate) => candidate.id === opening.memberId);
  if (!member || member.kind !== "joist" || opening.status !== "existing" ||
      (opening.axis !== "x" && opening.axis !== "z")) return undefined;
  const ports = network.ports.map((port) => ({ ...port, point: { ...port.point }, axis: { ...port.axis } }));
  const portById = new Map(ports.map((port) => [port.id, port]));
  const fromPort = portById.get(pipe.fromPortId);
  const toPort = portById.get(pipe.toPortId);
  if (!fromPort || !toPort || pipe.penetrations?.some((use) => use.openingId === opening.id)) return undefined;
  const from = { ...fromPort.point };
  const to = { ...toPort.point };
  const delta = vector(from, to);
  const horizontalRun = Math.hypot(delta.x, delta.z);
  if (horizontalRun <= EPS) return undefined;
  const alongAxis = opening.axis;
  const offsetAxis = alongAxis === "x" ? "z" : "x";
  const sign = delta[alongAxis] > 0 ? 1 : -1;
  if (Math.abs(delta[alongAxis]) <= EPS) return undefined;
  const radius = (PIPE_OD[pipe.sizeIn as keyof typeof PIPE_OD] ?? pipe.sizeIn) / 2;
  const margin = radius + Math.max(0.125, site.pipeClearanceIn);
  const entry = sign > 0 ? member.box.min[alongAxis] - margin : member.box.max[alongAxis] + margin;
  const exit = sign > 0 ? member.box.max[alongAxis] + margin : member.box.min[alongAxis] - margin;
  if (opening.center.y < member.box.min.y + radius - EPS || opening.center.y > member.box.max.y - radius + EPS ||
      opening.center[offsetAxis] < member.box.min[offsetAxis] + radius - EPS ||
      opening.center[offsetAxis] > member.box.max[offsetAxis] - radius + EPS) return undefined;
  // Intersect a 45-degree heading with the required opening centerline. Work
  // in plan view; elevation is assigned only after a complete path is known.
  const d = { x: delta.x / horizontalRun, y: 0, z: delta.z / horizontalRun };
  const rotate = (v: PortPoint, angle: number): PortPoint => ({
    x: v.x * Math.cos(angle) - v.z * Math.sin(angle), y: 0,
    z: v.x * Math.sin(angle) + v.z * Math.cos(angle),
  });
  const intersect = (target: PortPoint, first: PortPoint, second: PortPoint): [number, number] | undefined => {
    const det = first.x * second.z - first.z * second.x;
    if (Math.abs(det) <= EPS) return undefined;
    return [(target.x * second.z - target.z * second.x) / det,
      (first.x * target.z - first.z * target.x) / det];
  };
  const pointAtPlane = (along: number, across: number): PortPoint => alongAxis === "x"
    ? { x: along, y: opening.center.y, z: across }
    : { x: across, y: opening.center.y, z: along };
  const centerAlong = opening.center[alongAxis];
  const centerPoint = pointAtPlane(centerAlong, opening.center[offsetAxis]);
  if (centerAlong < Math.min(entry, exit) - EPS || centerAlong > Math.max(entry, exit) + EPS) return undefined;
  const targetEntry = pointAtPlane(entry, opening.center[offsetAxis]);
  const targetExit = pointAtPlane(exit, opening.center[offsetAxis]);
  const qChoices = [-Math.PI / 4, Math.PI / 4].map((angle) => rotate(d, angle));
  const crossDirection = alongAxis === "x" ? { x: sign, y: 0, z: 0 } : { x: 0, y: 0, z: sign };
  let points: PortPoint[] | undefined;
  for (const qIn of qChoices) for (const qOut of qChoices) {
    const approach = intersect(vector(from, targetEntry), d, qIn);
    const departure = intersect(vector(targetExit, to), qOut, d);
    if (!approach || !departure || approach[0] <= EPS || approach[1] <= EPS ||
        departure[0] <= EPS || departure[1] <= EPS) continue;
    if (!turnIsCatalogPlausible(qIn, crossDirection) || !turnIsCatalogPlausible(crossDirection, qOut)) continue;
    const p1 = { x: from.x + d.x * approach[0], y: 0, z: from.z + d.z * approach[0] };
    const p4 = { x: to.x - d.x * departure[1], y: 0, z: to.z - d.z * departure[1] };
    // Solved vectors must actually land at both hole faces within numeric
    // tolerance; reject any near-parallel or degenerate construction.
    const reconstructedEntry = { x: p1.x + qIn.x * approach[1], z: p1.z + qIn.z * approach[1] };
    const reconstructedExit = { x: p4.x - qOut.x * departure[0], z: p4.z - qOut.z * departure[0] };
    if (Math.hypot(reconstructedEntry.x - targetEntry.x, reconstructedEntry.z - targetEntry.z) > 0.01 ||
        Math.hypot(reconstructedExit.x - targetExit.x, reconstructedExit.z - targetExit.z) > 0.01) continue;
    points = [from, p1, targetEntry, targetExit, p4, to];
    break;
  }
  if (!points) return undefined;
  // Set pipe centerline elevation at the hole center from the actual path
  // grade, then use a uniform grade for every segment. This avoids accepting
  // a route whose approach is legal but whose drilled center misses the hole.
  const horizontal = points.slice(1).map((point, index) => Math.hypot(point.x - points[index].x, point.z - points[index].z));
  const totalRun = horizontal.reduce((sum, value) => sum + value, 0);
  if (totalRun <= EPS) return undefined;
  const centerFraction = (centerAlong - entry) / (exit - entry);
  const centerRun = horizontal[0] + horizontal[1] + horizontal[2] * centerFraction;
  if (pipe.service === "drain" || pipe.service === "wet-vent") {
    if (from.y - to.y + EPS < totalRun * MIN_GRADE) {
      const sourceConnection = network.connections.find((connection) =>
        connection.aPortId === pipe.fromPortId || connection.bPortId === pipe.fromPortId);
      const sourcePortId = sourceConnection?.aPortId === pipe.fromPortId ? sourceConnection.bPortId
        : sourceConnection?.bPortId === pipe.fromPortId ? sourceConnection.aPortId : undefined;
      const sourcePort = sourcePortId ? portById.get(sourcePortId) : undefined;
      if (keepExistingMainFixed || pipe.id !== "main.upstream" || sourcePort?.componentId !== "main-source") return undefined;
      from.y += totalRun * MIN_GRADE - (from.y - to.y) + 0.001;
      fromPort.point.y = from.y;
      sourcePort.point.y = from.y;
      points[0].y = from.y;
    }
    let traversed = 0;
    for (let index = 1; index < points.length - 1; index++) {
      traversed += horizontal[index - 1];
      points[index].y = from.y - (from.y - to.y) * traversed / totalRun;
    }
  } else {
    const fall = from.y - to.y;
    let traversed = 0;
    for (let index = 1; index < points.length - 1; index++) {
      traversed += horizontal[index - 1];
      points[index].y = from.y - fall * traversed / totalRun;
    }
  }
  const centerY = from.y - (from.y - to.y) * centerRun / totalRun;
  const centerShift = Math.hypot(centerY - centerPoint.y,
    opening.center[offsetAxis] - centerPoint[offsetAxis]);
  const requiredOpeningDiameter = Math.max(radius * 2, opening.diameterIn + 2 * centerShift);
  const fromBottom = centerY - member.box.min.y;
  const edgeRoom = Math.min(fromBottom, member.depthIn - fromBottom) - 2;
  const structuralMax = Math.min(member.depthIn / 3, edgeRoom * 2);
  if (requiredOpeningDiameter > structuralMax + EPS) return undefined;
  const segments = points.slice(1).map((point, index) => ({ from: points[index], to: point }));
  const directions = segments.map((segment) => vector(segment.from, segment.to));
  if (directions.some((direction) => length(direction) <= EPS) ||
      directions.slice(1).some((direction, index) => !turnIsCatalogPlausible(directions[index], direction))) return undefined;
  const ids = ["approach-in", "offset-in", "through", "offset-out", "approach-out"]
    .map((part) => `${pipe.id}.${part}:${opening.id}`);
  const fittingIds = ["offset-entry", "offset-entry-hole", "offset-exit-hole", "offset-exit"]
    .map((part) => `${part}:${pipe.id}:${opening.id}`);
  const generatedPipes = segments.map((_, index) => {
    const fromPortId = `${ids[index]}.from`;
    const toPortId = `${ids[index]}.to`;
    return { id: ids[index], fromPortId, toPortId, sizeIn: pipe.sizeIn, service: pipe.service,
      ...(pipe.service === "drain" || pipe.service === "wet-vent" ? { drainFlow: [fromPortId, toPortId] as [string, string] } : {}),
      ...(index === 2 ? { penetrations: [{ memberId: member.id, openingId: opening.id }] } : {}) };
  });
  const generatedPorts: NetworkPort[] = generatedPipes.flatMap((item, index) => {
    const direction = unit(directions[index]);
    return [
      { id: item.fromPortId, componentId: item.id, role: "from", point: { ...segments[index].from }, axis: opposite(direction) },
      { id: item.toPortId, componentId: item.id, role: "to", point: { ...segments[index].to }, axis: direction },
    ];
  });
  const elbowPorts: NetworkPort[] = [];
  const addedFittings: NetworkFitting[] = [];
  const fittingAtBoundary = new Map<number, { inlet: NetworkPort; outlet: NetworkPort }>();
  for (let index = 0; index < 4; index++) {
    if (dot(unit(directions[index]), unit(directions[index + 1])) > Math.cos(5 * Math.PI / 180)) continue;
    const id = fittingIds[index];
    const point = points[index + 1];
    const inlet = { id: `${id}.in`, componentId: id, role: "in", point: { ...point }, axis: opposite(unit(directions[index])) };
    const outlet = { id: `${id}.out`, componentId: id, role: "out", point: { ...point }, axis: unit(directions[index + 1]) };
    elbowPorts.push(inlet, outlet);
    fittingAtBoundary.set(index, { inlet, outlet });
    addedFittings.push({ id, type: "elbow", ports: [{ portId: inlet.id, role: "in" }, { portId: outlet.id, role: "out" }] });
  }
  const priorFrom = network.connections.find((connection) => connection.aPortId === pipe.fromPortId || connection.bPortId === pipe.fromPortId);
  const priorTo = network.connections.find((connection) => connection.aPortId === pipe.toPortId || connection.bPortId === pipe.toPortId);
  if (!priorFrom || !priorTo) return undefined;
  const externalFromId = priorFrom.aPortId === pipe.fromPortId ? priorFrom.bPortId : priorFrom.aPortId;
  const externalToId = priorTo.aPortId === pipe.toPortId ? priorTo.bPortId : priorTo.aPortId;
  const connections = network.connections.filter((connection) => connection !== priorFrom && connection !== priorTo);
  connections.push({ aPortId: externalFromId, bPortId: generatedPipes[0].fromPortId },
    { aPortId: generatedPipes.at(-1)!.toPortId, bPortId: externalToId });
  for (let index = 0; index < 4; index++) {
    const fitting = fittingAtBoundary.get(index);
    connections.push(fitting
      ? { aPortId: generatedPipes[index].toPortId, bPortId: fitting.inlet.id }
      : { aPortId: generatedPipes[index].toPortId, bPortId: generatedPipes[index + 1].fromPortId });
    if (fitting) connections.push({ aPortId: fitting.outlet.id, bPortId: generatedPipes[index + 1].fromPortId });
  }
  return { ...network,
    ports: [...ports.filter((port) => port.id !== pipe.fromPortId && port.id !== pipe.toPortId), ...generatedPorts, ...elbowPorts],
    pipes: [...network.pipes.filter((candidate) => candidate.id !== pipe.id), ...generatedPipes],
    fittings: [...network.fittings, ...addedFittings], connections,
  };
}

function threadHoleChain(network: PortNetwork, site: Lane3Site, keepExistingMainFixed = false): PortNetwork | undefined {
  let current = network;
  const used = new Set<string>();
  let threaded = false;
  for (let step = 0; step < 6; step++) {
    let advanced = false;
    for (const pipe of current.pipes.filter((item) => /^arm\./.test(item.id) ||
        (!keepExistingMainFixed && /^main\./.test(item.id)))) {
      for (const opening of site.openings.filter((item) => item.status === "existing" && item.memberKind === "joist" && !used.has(item.id))) {
        const candidate = offsetPipeThroughOpening(current, pipe, opening, site, keepExistingMainFixed);
        if (!candidate) continue;
        current = candidate;
        used.add(opening.id);
        threaded = true;
        advanced = true;
        break;
      }
      if (advanced) break;
    }
    if (!advanced) break;
  }
  return threaded ? current : undefined;
}

function holeThreadingVariants(network: PortNetwork, site: Lane3Site | undefined,
  keepExistingMainFixed = false): PortNetwork[] {
  if (!site) return [];
  const variants: PortNetwork[] = [];
  for (const pipe of network.pipes.filter((item) => /^arm\./.test(item.id) ||
      (!keepExistingMainFixed && /^main\./.test(item.id)))) {
    for (const opening of site.openings.filter((item) => item.status === "existing" && item.memberKind === "joist")) {
      const candidate = offsetPipeThroughOpening(network, pipe, opening, site, keepExistingMainFixed);
      if (candidate) variants.push(candidate);
    }
  }
  const chain = threadHoleChain(network, site, keepExistingMainFixed);
  if (chain) variants.push(chain);
  return variants;
}

function tierCanAddressMember(member: Lane3Site["members"][number], site: Lane3Site, tier: 0 | 1 | 2): boolean {
  if (tier === 0) return false;
  const axes = ["x", "y", "z"] as const;
  const extents = axes.map((axis) => member.box.max[axis] - member.box.min[axis]);
  const crossingAxis = axes.reduce((best, axis) => extents[axes.indexOf(best)] <= extents[axes.indexOf(axis)] ? best : axis);
  // A Tier 1 enlargement can use any recorded existing opening on this
  // crossing axis; keep the proof conservative even if that opening later
  // proves structurally too small to enlarge.
  if (site.openings.some((opening) => opening.status === "existing" && opening.memberId === member.id &&
      opening.axis === crossingAxis)) return true;
  if (tier === 1 && member.kind === "stud" && site.constraints.allowStudPenetrations) return true;
  if (tier === 1 && member.kind === "plate" && member.id === "plate-bottom" &&
      site.constraints.allowStudPenetrations) return true;
  if (tier === 1 && member.kind === "plate" && member.id.startsWith("plate-top-") &&
      site.constraints.allowStudPenetrations) return true;
  if (tier === 1 && member.kind === "subfloor" &&
      Object.values(site.fixtureOutlets).some((outlet) => outlet === "wall")) return true;
  if (tier === 2 && member.kind === "joist" && site.constraints.allowJoistPenetrations) return true;
  // Blocking trimming and bump-outs are not yet generated as modifications.
  return false;
}

function proveWholeBoxFramingImpossible(box: RangeBox, topology: SearchTopology, input: PortNetworkSearchInput,
  tier: 0 | 1 | 2): string | undefined {
  const site = input.site;
  const data = topologyData(topology);
  if (!site || !data) return undefined;
  const fixtures = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const branchEndpoints = data.junctionOrder.flatMap((id) => {
    const fixture = fixtures.get(id);
    const station = stationWorldBounds(input, box, id);
    if (!fixture || !station) return [];
    const outlet = toWorldPoint(fixture.drainOutlet, input.frame);
    const x = interval(box, `station.${id}.x`)!;
    const z = interval(box, `station.${id}.z`)!;
    const nearestDx = x.max < fixture.drainOutlet.x ? fixture.drainOutlet.x - x.max
      : x.min > fixture.drainOutlet.x ? x.min - fixture.drainOutlet.x : 0;
    const nearestDz = z.max < fixture.drainOutlet.z ? fixture.drainOutlet.z - z.max
      : z.min > fixture.drainOutlet.z ? z.min - fixture.drainOutlet.z : 0;
    const minimumHorizontal = Math.hypot(nearestDx, nearestDz);
    const y = interval(box, `station.${id}.y`)!;
    // If any assignment in this box may require a vertical drop, the outlet-to-station chord
    // is not a routed segment; skip this branch to keep the proof conservative.
    if (fixture.outlet === "floor" || fixture.outlet === "wall" ||
      fixture.drainOutlet.y - y.min > minimumHorizontal + EPS) return [];
    return [{ a: { min: outlet, max: outlet }, b: station, size: requiredDrainSize(fixture), label: `${id} branch` }];
  });
  const trunkEndpoints: Array<{ a: PointBounds; b: PointBounds; size: number; label: string }> = [];
  for (let index = 0; index < data.junctionOrder.length; index++) {
    const id = data.junctionOrder[index];
    const a = stationWorldBounds(input, box, id);
    const nextId = data.junctionOrder[index + 1];
    const b = nextId ? stationWorldBounds(input, box, nextId) : (() => {
      const terminal = toWorldPoint(input.mainDrainTerminal.point, input.frame);
      return { min: terminal, max: terminal };
    })();
    if (a && b) trunkEndpoints.push({ a, b, size: input.mainDrainTerminal.sizeIn, label: `${id} main` });
  }
  for (const segment of [...branchEndpoints, ...trunkEndpoints]) {
    for (const member of site.members) {
      if (tierCanAddressMember(member, site, tier)) continue;
      if (boxForcesFramingCollision(segment.a, segment.b, segment.size, member, site)) {
        return `${segment.label} crosses ${member.kind} ${member.id} outside every existing opening.`;
      }
    }
  }
  return undefined;
}

function proveCandidateBoxImpossible(box: RangeBox, topology: SearchTopology, input: PortNetworkSearchInput,
  tier: 0 | 1 | 2): string | undefined {
  const data = topologyData(topology);
  if (!data) return "Topology data is missing.";
  if (input.mainDrainStart) {
    const slots = fixedMainWindows(input, data.junctionOrder, box);
    if (!slots) return "No ordered wye stations fit the main run legs in this box.";
    // Bound the full segment, never the sample chosen by the fitter.
    box = { ...box };
    for (const { id, min, max } of slots) {
      const a = mainPoint(input.mainDrainStart, input.mainDrainTerminal.point, min);
      const b = mainPoint(input.mainDrainStart, input.mainDrainTerminal.point, max);
      for (const k of ["x", "y", "z"] as const)
        box[`station.${id}.${k}`] = { min: Math.min(a[k], b[k]), max: Math.max(a[k], b[k]) };
    }
  }
  const framingProof = proveWholeBoxFramingImpossible(box, topology, input, tier);
  if (framingProof) return framingProof;
  const fixtureMap = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const stationX = (id: string) => interval(box, `station.${id}.x`)!;
  const stationZ = (id: string) => interval(box, `station.${id}.z`)!;
  const stationY = (id: string) => interval(box, `station.${id}.y`)!;
  for (let index = 0; index + 1 < data.junctionOrder.length; index++) {
    const upstreamId = data.junctionOrder[index];
    const downstreamId = data.junctionOrder[index + 1];
    if (stationX(upstreamId).min >= stationX(downstreamId).max - EPS) {
      return `Main order ${upstreamId} to ${downstreamId} cannot advance downstream in any point of this box.`;
    }
  }
  const lastStationId = data.junctionOrder.at(-1)!;
  if (stationX(lastStationId).min >= input.mainDrainTerminal.point.x - EPS) {
    return `Final station ${lastStationId} cannot lie upstream of the main drain terminal in any point of this box.`;
  }
  for (const id of data.junctionOrder) {
    const fixture = fixtureMap.get(id)!;
    const x = stationX(id);
    const y = stationY(id);
    const nearestDx = x.max < fixture.drainOutlet.x ? fixture.drainOutlet.x - x.max
      : x.min > fixture.drainOutlet.x ? x.min - fixture.drainOutlet.x : 0;
    const z = stationZ(id);
    const nearestDz = z.max < fixture.drainOutlet.z ? fixture.drainOutlet.z - z.max
      : z.min > fixture.drainOutlet.z ? z.min - fixture.drainOutlet.z : 0;
    const horizontalRun = Math.hypot(nearestDx, nearestDz);
    const maximumFall = fixture.drainOutlet.y - y.min;
    const requiredFall = horizontalRun * MIN_GRADE;
    if (maximumFall + EPS < requiredFall) {
      return `${id} branch has at most ${maximumFall.toFixed(3)} in fall; ${requiredFall.toFixed(3)} in is required at UPC 708.1 grade.`;
    }
  }
  for (let index = 0; index + 1 < data.junctionOrder.length; index++) {
    const upstreamId = data.junctionOrder[index];
    const downstreamId = data.junctionOrder[index + 1];
    const runX = Math.max(0, stationX(downstreamId).min - stationX(upstreamId).max);
    const runZ = Math.max(0, stationZ(downstreamId).min - stationZ(upstreamId).max,
      stationZ(upstreamId).min - stationZ(downstreamId).max);
    const run = Math.hypot(runX, runZ);
    const fall = stationY(upstreamId).max - stationY(downstreamId).min;
    if (fall + EPS < run * MIN_GRADE) {
      return `Main segment ${upstreamId} to ${downstreamId} has at most ${fall.toFixed(3)} in fall; ${ (run * MIN_GRADE).toFixed(3)} in is required at UPC 708.1 grade.`;
    }
  }
  const lastId = data.junctionOrder.at(-1)!;
  const terminalRunX = Math.max(0, input.mainDrainTerminal.point.x - stationX(lastId).max);
  const terminalZ = stationZ(lastId);
  const terminalRunZ = terminalZ.max < input.mainDrainTerminal.point.z
    ? input.mainDrainTerminal.point.z - terminalZ.max
    : terminalZ.min > input.mainDrainTerminal.point.z
      ? terminalZ.min - input.mainDrainTerminal.point.z : 0;
  const terminalRun = Math.hypot(terminalRunX, terminalRunZ);
  const terminalFall = stationY(lastId).max - input.mainDrainTerminal.point.y;
  if (terminalFall + EPS < terminalRun * MIN_GRADE) {
    return `Main segment ${lastId} to drain terminal has at most ${terminalFall.toFixed(3)} in fall; ${(terminalRun * MIN_GRADE).toFixed(3)} in is required at UPC 708.1 grade.`;
  }
  return undefined;
}

/** Search the ordered trunk candidate family; the final oracle is the independent port checker. */
/** The exact full-network materializer used by the search's hole-chain family. */
export function materializeHoleChainCandidate(input: PortNetworkSearchInput, topology: CandidateData,
  box: RangeBox): PortNetwork | null {
  const candidate = buildCandidate(input, topology, box, { holeChainParallelMain: true });
  return candidate ? attachExistingOpenings(worldNetwork(candidate, input.frame), input.site) : null;
}

/** Distances in plan from the upstream end. These intervals reserve the
 * main fitting bodies only. Branch and framing checks still apply. */
function describeMainStations(input: PortNetworkSearchInput, audit: ReturnType<typeof auditFittingSpace>) {
  const start = input.mainDrainStart;
  if (!start) return;
  const chosen = audit.wyes.filter(w => w.onMain).map(w => ({ ...w,
    x: toLocalPoint(w.point, input.frame).x, fixture: w.id.slice("wye.".length) })).sort((a, b) => a.x - b.x);
  const slots = fixedMainWindows(input, chosen.map(w => w.fixture));
  return chosen.map(({ id, x, point, rollDegrees, side }, i) => {
    const slot = slots?.[i];
    const next = slots?.[i + 1];
    return { id, point, stationIn: x - start.x, side, rollDegrees,
      mainRangeIn: slot && { min: slot.min - start.x, max: slot.max - start.x },
      withNeighborsFixedIn: slot && {
        min: (i ? chosen[i - 1].x + slot.separation : slot.min) - start.x,
        max: (next ? chosen[i + 1].x - next.separation : slot.max) - start.x,
      } };
  });
}

function searchPortNetworksFixed(input: PortNetworkSearchInput): PortNetworkSearchResult {
  const enumeration = enumerateSharedSegmentTopologies(input.fixtures, input.maxTopologies);
  const stationTolerance = input.stationToleranceIn ?? input.coarseStepIn / 2;
  // Hole centers remain candidate points for branch and trunk stations inside
  // each topology. Do not turn their local-X (along-trunk) coordinate into a
  // forced local-Z trunk lane: in rotated frames that can place the whole
  // header on a joist centerline. `holeThreadingVariants` routes concrete
  // branches through openings after the station geometry is selected.
  let constructedTopologies = 0;
  const topologies = enumeration.topologies.flatMap((topology) => {
    const made = makeSearchTopologies(input, topology, stationTolerance);
    if (made.length) constructedTopologies++;
    return made;
  });
  const fixtureById = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const alignmentScore = (topology: SearchTopology): number => {
    const data = topologyData(topology);
    if (!data) return Number.POSITIVE_INFINITY;
    const x = new Map(topology.dimensions.filter((dimension) => dimension.id.endsWith(".x"))
      .map((dimension) => [dimension.id.slice("station.".length, -".x".length),
        dimension.ranges.reduce((best, range) => Math.abs(best - range.min) < Math.abs(best - (range.min + range.max) / 2)
          ? best : (range.min + range.max) / 2, dimension.ranges[0].min)]));
    const values = data.junctionOrder.map((id) => x.get(id) ?? fixtureById.get(id)?.drainOutlet.x ?? 0);
    let inversions = 0;
    for (let left = 0; left < values.length; left++) for (let right = left + 1; right < values.length; right++) {
      if (values[left] > values[right] + EPS) inversions++;
    }
    const dryCount = Object.values(data.ventModes).filter((mode) => mode === "dry").length;
    return inversions * 100 - dryCount;
  };
  // A washer can be dry-vented and still discharge through a later wet
  // section. Prefer orders with no such path before spending a box. Retain
  // the rest so the independent checker can report unsupported before cost.
  const washerOnWetPath = (topology: SearchTopology): boolean => {
    const data = topologyData(topology);
    if (!data) return false;
    let washerUpstream = false;
    for (const id of data.junctionOrder) {
      if (fixtureById.get(id)?.kind === "clothes-washer") washerUpstream = true;
      if (washerUpstream && data.ventModes[id] === "wet") return true;
    }
    return false;
  };
  topologies.sort((left, right) => Number(washerOnWetPath(left)) - Number(washerOnWetPath(right)) ||
    Number(right.id.endsWith(":wall-drops")) - Number(left.id.endsWith(":wall-drops")) ||
    alignmentScore(left) - alignmentScore(right) || left.id.localeCompare(right.id));
  const analytical = usesAnalyticalModel(input);
  const skippedTopologies = enumeration.topologies.length - constructedTopologies;
  const enumerationStatus: PortNetworkSearchResult["topologyEnumerationStatus"] =
    enumeration.status === "budget_exhausted" ? "budget_exhausted" : skippedTopologies > 0 ? "incomplete" : "complete";
  const emptyStats = { boxesExamined: 0, rangesPruned: 0, candidateRoutes: 0, checkerRejected: 0, coarseBoxes: 0, refinedBoxes: 0 };
  if (!topologies.length) {
    const capped = enumeration.status === "budget_exhausted";
    return { status: capped ? "budget_exhausted" : "unresolved", enumeratedTopologies: 0,
      topologyEnumerationStatus: enumerationStatus, exploratory: false,
      stats: emptyStats, unresolvedBoxes: Math.max(1, enumeration.topologies.length),
      checkerReasons: [enumeration.topologies.length
        ? `${enumeration.topologies.length} topologies were enumerated and none could be constructed. That is not an infeasibility proof.`
        : "No topology was evaluated."], searchTier: 0, tierSearchStats: [] };
  }
  const weights = input.costWeights ?? BASE_WEIGHTS;
  const blockerCounts = new Map<string, SearchBlocker>();
  const addBlocker = (findingKind: string, objectId?: string) => {
    const object = objectId ?? "unknown";
    const memberId = input.site?.members.find((member) => object.includes(member.id))?.id;
    const fixtureIds = input.fixtures.filter((fixture) => object.includes(fixture.id)).map((fixture) => fixture.id);
    const key = `${memberId ?? ""}|${findingKind}|${fixtureIds.join(",")}`;
    const movableVanity = fixtureIds.some((fixtureId) => input.fixtures.some((fixture) =>
      fixture.id === fixtureId && fixture.kind === "lavatory" && (fixture.flexIn ?? 0) > 0));
    const resolutionOptions = memberId && object.includes("wall-run") && movableVanity
      ? ["shift the vanity outlet within its declared fixtureFlex allowance",
        "bore the stud with a priced 1.5-in sister where the independent checker accepts the paired openings",
        "reframe the stud with a header and two cripples (candidate generation pending)",
        "add a wall bump-out/chase (candidate generation pending)"]
      : undefined;
    const prior = blockerCounts.get(key);
    if (prior) {
      prior.count++;
      if (!prior.affectedObjects.includes(object)) prior.affectedObjects.push(object);
    } else {
      blockerCounts.set(key, { findingKind, count: 1, ...(memberId ? { memberId } : {}), fixtureIds,
        affectedObjects: [object], ...(resolutionOptions ? { resolutionOptions } : {}) });
    }
  };
  const blockerSummary = () => [...blockerCounts.values()].sort((a, b) => b.count - a.count ||
    (a.memberId ?? "").localeCompare(b.memberId ?? "") || a.findingKind.localeCompare(b.findingKind));
  if (input.site && input.mainDrainStart) {
    const layout = joistLayout(input.site);
    if (layout) for (const fixture of input.fixtures.filter((item) => item.outlet === "floor")) {
      const outlet = toWorldPoint(fixture.drainOutlet, input.frame);
      const mainStart = toWorldPoint(input.mainDrainStart, input.frame);
      const mainEnd = toWorldPoint(input.mainDrainTerminal.point, input.frame);
      const spacing = layout.spacing;
      const low = Math.min(outlet[spacing], mainStart[spacing]);
      const high = Math.max(outlet[spacing], mainStart[spacing]);
      const crossed = input.site.members.filter((member) => member.kind === "joist" &&
        member.box.max[spacing] > low + EPS && member.box.min[spacing] < high - EPS)
        .sort((a, b) => (outlet[spacing] >= mainStart[spacing]
          ? b.box.min[spacing] - a.box.min[spacing] : a.box.min[spacing] - b.box.min[spacing]));
      const choices = crossed.map((member) => input.site!.openings
        .filter((opening) => opening.status === "existing" && opening.memberId === member.id && opening.axis === spacing));
      // This narrow witness is only useful when each crossed joist has one
      // existing opening. Otherwise a different opening chain could have a
      // different grade bound and must be evaluated independently.
      if (choices.some((openings) => openings.length !== 1)) continue;
      const chain = choices.map((openings) => openings[0]);
      if (chain.some((opening) => !opening)) continue;
      const witness = existingHoleChainGradeWitness(input.site,
        chain.map((opening) => opening.id), mainStart, mainEnd, requiredDrainSize(fixture));
      if (!witness) continue;
      const routeHint = witness.minimumNecessaryQuarterInDiameterIn > witness.legalMaximumDiameterIn + EPS
        ? ` Optimistic necessary lower bound for yellow engineering review: at least ${witness.minimumNecessaryQuarterInDiameterIn.toFixed(2)} in at ${witness.firstOpeningId}, above the ${witness.legalMaximumDiameterIn.toFixed(3)}-in structural limit. This lower bound is not a sufficient route proof and is not code-compliant.`
        : "";
      blockerCounts.set(`existing-hole-chain:${fixture.id}`, {
        findingKind: `Straight-through existing-hole-chain grade obstruction: ${witness.firstOpeningId} needs centerline y >= ${witness.requiredFirstCenterlineY.toFixed(3)} in, but its legal maximum is ${witness.maximumFirstCenterlineY.toFixed(3)} in (short by at least ${witness.shortfallIn.toFixed(3)} in).`,
        count: 1, fixtureIds: [fixture.id], affectedObjects: [`${fixture.id} existing hole chain ${chain.map((opening) => opening.id).join(" -> ")}`],
        resolutionOptions: [
          `Yellow structural review only.${routeHint}`,
          "Investigate a below-joist soffit route to bypass this hole chain; its minimum dimensions and cost are not established by this search.",
        ],
      });
    }
  }
  let bundleOpeningCount = 0;
  let checkerCandidatesChecked = 0;
  let checkerCandidatesRejected = 0;
  let directOrParallelApproachCandidates = 0;
  const rejectedCandidatesByRule = new Map<string, number>();
  const candidateFamilies = new WeakMap<PortNetwork, string>();
  let activeTier: 0 | 1 | 2 = 0;
  let activeStage = "default";
  const materializeCandidate = (box: RangeBox, topology: SearchTopology): PortNetwork | null => {
      const data = topologyData(topology);
      const candidate = data ? buildCandidate(input, data, box) : null;
      return candidate ? attachExistingOpenings(worldNetwork(candidate, input.frame), input.site) : null;
  };
  const chaseChecks = new WeakMap<PortNetwork, ReturnType<typeof checkPortNetwork>>();
  const yellowRoutes = new WeakSet<PortNetwork>();
  const verify = (network: PortNetwork) => {
      const checked = chaseChecks.get(network) ?? checkPortNetwork(network, input.site, input.material);
      const context = { tier: activeTier, stage: activeStage,
        candidateFamily: candidateFamilies.get(network) ?? "unclassified" };
      input.onCandidateEvaluated?.(network, checked, context);
      const wetAirPath = checked.needsReview.filter((finding) => finding.rule === "wet-vent air path");
      for (const finding of [...checked.violations, ...wetAirPath]) addBlocker(finding.rule, finding.objectId);
      for (const unsupported of checked.unsupportedRules) addBlocker("unsupported rule", unsupported);
      const reasons = [
        ...checked.violations.map((finding) => `${finding.rule}${finding.objectId ? `@${finding.objectId}` : ""}`),
        ...wetAirPath.map((finding) => `${finding.rule}${finding.objectId ? `@${finding.objectId}` : ""}`),
      ];
      checkerCandidatesChecked++;
      const rejectionRules = new Set([
        ...checked.violations.map((finding) => finding.rule),
        ...wetAirPath.map((finding) => finding.rule),
        ...(checked.unsupportedRules.length ? ["unsupported rule"] : []),
      ]);
      const rejected = rejectionRules.size > 0;
      if (!rejected && (checked.needsReview.some(f => f.rule === "wet-vent eligibility") ||
          network.yellowVentPipeIds?.length || network.modifications?.some(m =>
            m.yellowLabel || m.kind === "bracketed-enlarge-hole"))) yellowRoutes.add(network);
      if (rejected) {
        checkerCandidatesRejected++;
        for (const rule of rejectionRules) rejectedCandidatesByRule.set(rule,
          (rejectedCandidatesByRule.get(rule) ?? 0) + 1);
        input.onRejectedCandidate?.(network, checked, context);
      }
      const angleFindings = checked.violations.filter((finding) => finding.rule === "wye branch angle");
      if (angleFindings.length) {
        const hasDirectOrParallelApproach = angleFindings.some((finding) => {
          const fixtureId = finding.objectId?.match(/fixture-[^.:/]+/)?.[0];
          return !fixtureId || !network.fittings.some((fitting) => fitting.id.startsWith("branch-elbow.") &&
            (fitting.id.includes(`.${fixtureId}.`) || fitting.id.endsWith(`.${fixtureId}`)));
        });
        if (hasDirectOrParallelApproach) directOrParallelApproachCandidates++;
      }
      return {
        accepted: checked.violations.length === 0 && checked.unsupportedRules.length === 0 && wetAirPath.length === 0,
        status: checked.status === "screened" || checked.status === "needs_review" ? checked.status : undefined,
        reasons,
        unsupportedReasons: checked.unsupportedRules,
        warnings: checked.needsReview.map((finding) => `${finding.rule}${finding.objectId ? `@${finding.objectId}` : ""}`),
      };
  };
  const tierSearchStats: NonNullable<PortNetworkSearchResult["tierSearchStats"]> = [];
  const reasonsForTier = (tierResult: BoundedSearchResult<PortNetwork>): string[] =>
    tierResult.status === "infeasible" ? tierResult.blockingReasons
      : tierResult.status === "unsupported" ? tierResult.unsupportedRules
        : tierResult.status === "budget_exhausted" || tierResult.status === "unresolved" ? tierResult.checkerReasons
          : tierResult.status === "feasible" ? tierResult.verification.reasons ?? [] : [];
  const singlePointModel = analytical && topologies.every((topology) => topology.dimensions.every((dimension) =>
    dimension.ranges.every((range) => range.max - range.min <= EPS)));
  // This structural witness is independent of topology enumeration: every
  // wall outlet must cross the bottom plate before reaching a framed-floor
  // drain, so a complete absence of a usable existing bore proves Tier 0 out.
  const wallDropBlocker = tierZeroWallDropBlocker(input);
  if (wallDropBlocker) {
    const fixtureId = input.fixtures.find((fixture) => fixture.outlet === "wall" &&
      input.site?.fixtureOutlets[fixture.id] === "wall")?.id;
    blockerCounts.set("plate-bottom|Tier 0 wall-drop proof|", {
      findingKind: "Tier 0 wall-drop proof", count: 1, memberId: "plate-bottom",
      fixtureIds: fixtureId ? [fixtureId] : [], affectedObjects: [wallDropBlocker],
    });
  }
  const asReported = (result: BoundedSearchResult<PortNetwork>): BoundedSearchResult<PortNetwork> => {
    if (result.status !== "infeasible" || (!singlePointModel && skippedTopologies === 0)) return result;
    return { status: "unresolved", stats: result.stats, unresolvedBoxes: Math.max(1, skippedTopologies),
      checkerReasons: [...result.blockingReasons, skippedTopologies > 0
        ? `${skippedTopologies} enumerated topologies were not constructed, so this result is not an infeasibility proof.`
        : "A single constructed station per topology is not an exhaustive proof, so this tier is unresolved rather than infeasible."] };
  };
  const rankings = new WeakMap<PortNetwork, RouteRanking>();
  const rank = (route: PortNetwork) => {
    let entry = rankings.get(route);
    if (!entry) {
      entry = { estimatedCost: estimatePortNetworkCost(route, weights),
        construction: auditFittingSpace(route, input.site, input.material),
        yellowAlternative: yellowRoutes.has(route) };
      rankings.set(route, entry);
    }
    return entry;
  };
  const runTier = (tier: 0 | 1 | 2, stage?: "single-change" | "two-change" | "bundled-tier1-coarse" | "yellow-vent-coarse" | "yellow-bump-out-coarse" | "yellow-bracketed-hole-coarse" | "bundled-tier1" | "joist-bore",
    sweep?: { maxBoxes?: number; coarseOnly?: boolean; crossings?: SearchTopology[] }):
    BoundedSearchResult<PortNetwork> => {
    activeTier = tier;
    activeStage = stage ?? "default";
    // A required wall drop with no existing bottom-plate opening is a complete
    // Tier 0 proof independent of trunk coordinates; later tiers may propose
    // the priced plate bore and are still searched normally.
    if (tier === 0 && wallDropBlocker) return { status: "infeasible", stats: { ...emptyStats },
      resolutionIn: FINAL_STEP_IN, blockingReasons: [wallDropBlocker] };
    const pruneReasons = new Set<string>();
    // Only the supplemental early probe can defer known unsupported orders.
    // The regular tiers must still distinguish unsupported-only solutions
    // from geometric failures, and check every candidate before costing it.
    const preferred = stage === "bundled-tier1-coarse" ? topologies.filter((t) => !washerOnWetPath(t)) : [];
    const regular = (preferred.length ? preferred : topologies)
      .map(t => withStationProofs(input, t, false, stage === "yellow-bump-out-coarse"));
    const sharedSeeds = new Set(sweep?.crossings?.map(t => withStationProofs(input, t, true, false)));
    const tierTopologies = sharedSeeds.size
      ? [regular[0], ...sharedSeeds, ...regular.slice(1)] : regular;
    const searched = searchBoundedRanges(tierTopologies, {
      coarseStepIn: input.mainDrainStart ? Math.min(12, input.coarseStepIn) : input.coarseStepIn,
      finalStepIn: FINAL_STEP_IN, maxBoxes: sweep?.maxBoxes ?? input.maxBoxes,
      ...(input.mainDrainStart && !sweep?.coarseOnly ? { refineWitnessAfter: sharedSeeds.size + 1,
        continueAfterWitness: input.optimizeMainStations } : {}),
      ...(sweep?.coarseOnly ? { coarseOnly: true } : {}),
    }, {
    proveImpossible: (box, topology) => {
      // Only the wyes actually on the main participate in the ordered
      // interval proof. The other junctions are on the transverse branch.
      if (sharedSeeds.has(topology)) {
        const data = topologyData(topology)!;
        const order = data.junctionOrder.slice(data.ventModes[data.junctionOrder[1]] === "wet" ? 2 : 1);
        const slots = fixedMainWindows(input, order, box);
        if (!slots) return "The main wye run legs cannot fit in station order.";
        const bounds = input.site && framedRunBounds(input.site);
        if (bounds && input.mainDrainStart) {
          // World position is affine along the fixed main, including rotated frames.
          const run = (x: number) => toWorldPoint(mainPoint(input.mainDrainStart!,
            input.mainDrainTerminal.point, x), input.frame)[bounds.axis];
          if (slots.some(slot => Math.min(run(slot.min), run(slot.max)) > bounds.max + EPS ||
              Math.max(run(slot.min), run(slot.max)) < bounds.min - EPS))
            return "A main junction lies outside the framed run throughout the cell.";
        }
        return undefined;
      }
      const reason = proveCandidateBoxImpossible(box, topology, input, tier);
      if (reason) pruneReasons.add(reason);
      return reason;
    },
    materialize: materializeCandidate,
    ...(input.mainDrainStart ? {
      cost: (route: PortNetwork) => rank(route).estimatedCost!,
      compare: (a: PortNetwork, b: PortNetwork) => compareOutletRoutes(rank(a), rank(b)),
    } : analytical ? { cost: (route: PortNetwork) => estimatePortNetworkCost(route, weights) } : {}),
    materializeAlternatives: (box, topology) => {
      const data = topologyData(topology);
      if (data && sharedSeeds.has(topology)) {
        return [...buildCandidates(input, data, box, { sharedCrossing: true })].flatMap(built => {
          const base = attachExistingOpenings(worldNetwork(built, input.frame), input.site);
          // Evaluate the raw geometry as well, so blockers addressed by the
          // proposed openings (including wall stud hits) stay observable.
          const family = data.ventModes[data.junctionOrder[1]] === "wet" ? "bathroom-collector" : "shared-crossing";
          candidateFamilies.set(base, family);
          let vented = base;
          for (const f of input.fixtures.filter((item) => item.outlet === "floor")) {
            const variant = joistSpaceVentVariants(vented, input, false)
              .find((v) => v.joistSpaceVentPipeIds?.includes(`joist-space-vent.${f.id}`));
            if (variant) vented = variant;
          }
          const bundle = bundleTier1Openings(vented, input.site, weights, 1);
          if (!bundle) return [base];
          candidateFamilies.set(bundle, family);
          return [base, bundle];
        });
      }
      if (stage === "yellow-bump-out-coarse") {
        if (!data) return [];
        const bases = [buildCandidate(input, data, box),
          buildCandidate(input, data, box, { escapeJoists: true }),
          buildCandidate(input, data, box, { holeChainParallelMain: true }),
          ...data.junctionOrder.filter((id) => data.ventModes[id] === "dry" &&
            input.fixtures.find((fixture) => fixture.id === id)?.outlet === "wall")
            .map((id) => buildCandidate(input, data, box, { joistSpaceTakeoffFixtureId: id }))]
          .filter((candidate): candidate is PortNetwork => !!candidate)
          .map((candidate) => attachExistingOpenings(worldNetwork(candidate, input.frame), input.site));
        return bases.flatMap((base) => {
          const soffit = buildCandidate(input, data, box, { escapeJoists: true, allowBumpOutEndRun: true });
          const alternatives = [
            ...(soffit ? [attachExistingOpenings(worldNetwork(soffit, input.frame), input.site)] : []),
            ...[base, ...joistSpaceVentVariants(base, input, false)]
              .flatMap((vent) => wallBumpOutVentVariants(vent, input, weights))
              .flatMap((chase) => {
                // Opening proposals cannot separate overlapping pipes or fittings.
                // Count that rejected geometry once and avoid multiplying it by
                // every bore choice. Framing-only problems still get proposals.
                const checked = checkPortNetwork(chase, input.site, input.material);
                chaseChecks.set(chase, checked);
                if (checked.violations.some((v) => v.rule === "pipe clearance" || v.rule === "fitting clearance")) {
                  return [chase];
                }
                const bundle = bundleTier1Openings(chase, input.site, weights, 2);
                return [chase, ...proposedOpeningVariants(chase, input.site, 1, weights, true),
                  ...(bundle ? [bundle] : [])];
              }),
          ];
          return alternatives.map((candidate) => { candidateFamilies.set(candidate,
            candidate.modifications?.some((modification) => modification.yellowLabel === "wall-bump-out")
              ? "yellow-wall-bump-out" : "yellow-soffit-bump-out"); return candidate; });
        });
      }
      if (stage === "yellow-vent-coarse") {
        const bases = data ? [buildCandidate(input, data, box),
          buildCandidate(input, data, box, { escapeJoists: true }),
          buildCandidate(input, data, box, { holeChainParallelMain: true }),
          ...data.junctionOrder.filter((id) => data.ventModes[id] === "dry" &&
            input.fixtures.find((fixture) => fixture.id === id)?.outlet === "wall")
            .map((id) => buildCandidate(input, data, box, { joistSpaceTakeoffFixtureId: id }))]
          .filter((candidate): candidate is PortNetwork => !!candidate)
          .map((candidate) => attachExistingOpenings(worldNetwork(candidate, input.frame), input.site)) : [];
        return bases.flatMap((base) => joistSpaceVentVariants(base, input, true)
          .flatMap((candidate) => proposedOpeningVariants(candidate, input.site, 1, weights, true))
          .map((candidate) => { candidateFamilies.set(candidate, "yellow-joist-space-vent"); return candidate; }));
      }
      if (stage === "yellow-bracketed-hole-coarse") {
        if (!data) return [];
        const bases = [buildCandidate(input, data, box), buildCandidate(input, data, box, { escapeJoists: true }),
          buildCandidate(input, data, box, { holeChainParallelMain: true })]
          .filter((candidate): candidate is PortNetwork => !!candidate)
          .map((candidate) => attachExistingOpenings(worldNetwork(candidate, input.frame), input.site));
        return bases.flatMap((base) => proposedOpeningVariants(base, input.site, 1, weights, true)
          .filter((candidate) => candidate.modifications?.some((modification) =>
            modification.kind === "bracketed-enlarge-hole"))
          .map((candidate) => { candidateFamilies.set(candidate, "yellow-bracketed-hole"); return candidate; }));
      }
      const straight = data ? [...buildCandidates(input, data, box)]
        .map(candidate => attachExistingOpenings(worldNetwork(candidate, input.frame), input.site)) : [];
      const escaped = data ? (() => {
        const built = buildCandidate(input, data, box, { escapeJoists: true });
        return built ? attachExistingOpenings(worldNetwork(built, input.frame), input.site) : null;
      })() : null;
      const holeChainRoute = data ? (() => {
        return materializeHoleChainCandidate(input, data, box);
      })() : null;
      const bases = [
        ...straight.map(network => ({ network, family: "straight" })),
        ...(escaped ? [{ network: escaped, family: "joist-escape" }] : []),
        ...(holeChainRoute ? [{ network: holeChainRoute, family: "hole-chain-parallel-main" }] : []),
        ...(data ? data.junctionOrder.filter((id) => data.ventModes[id] === "dry" &&
          input.fixtures.find((fixture) => fixture.id === id)?.outlet === "wall")
          .map((id) => buildCandidate(input, data, box, { joistSpaceTakeoffFixtureId: id }))
          .filter((candidate): candidate is PortNetwork => !!candidate)
          .map((candidate) => ({ network: attachExistingOpenings(worldNetwork(candidate, input.frame), input.site),
            family: "wall-joist-takeoff" })) : []),
      ];
      if (!bases.length) return [];
      const geometries = bases.flatMap(({ network, family }) => [...joistSpaceVentVariants(network, input, false), network,
        ...holeThreadingVariants(network, input.site, !!input.mainDrainStart)].map((candidate) => {
        candidateFamilies.set(candidate, family);
        if (candidate.joistSpaceVentPipeIds?.length) candidateFamilies.set(candidate, "joist-space-vent");
        return candidate;
      }));
      if (tier === 0) return geometries;
      if (tier === 1 && stage === "single-change" &&
          geometries.some((geometry) => geometry.modifications?.some((modification) =>
            modification.kind === "move-outlet"))) return geometries;
      if (tier === 1 && (stage === "bundled-tier1" || stage === "bundled-tier1-coarse")) {
        return geometries.flatMap((geometry) => {
          const bundle = bundleTier1Openings(geometry, input.site, weights);
          if (!bundle) return [];
          bundleOpeningCount = Math.max(bundleOpeningCount, bundle.modifications?.length ?? 0);
          candidateFamilies.set(bundle, candidateFamilies.get(geometry) ?? "unclassified");
          return [bundle];
        });
      }
      if (tier === 1 && stage === "two-change") {
        return geometries.flatMap((geometry) => twoModificationVariants(geometry, input.site, weights).map((candidate) => {
          candidateFamilies.set(candidate, candidateFamilies.get(geometry) ?? "unclassified");
          return candidate;
        }));
      }
      return geometries.flatMap((geometry) => proposedOpeningVariants(geometry, input.site, tier, weights).map((candidate) => {
        candidateFamilies.set(candidate, candidateFamilies.get(geometry) ?? "unclassified");
        return candidate;
      }));
    },
      verify,
    });
    if (tierTopologies.length < topologies.length && searched.status === "infeasible") {
      return { status: "unresolved", stats: searched.stats, unresolvedBoxes: topologies.length - tierTopologies.length,
        checkerReasons: [...searched.blockingReasons, "The early probe deferred washer discharges through wet vents."] };
    }
    const reported = asReported(searched);
    if (stage?.startsWith("yellow") && searched.stats.boxesExamined > 0 &&
        searched.stats.rangesPruned === searched.stats.boxesExamined && reported.status !== "feasible") {
      const reasons = [...pruneReasons].slice(0, 4).map((reason) => `All yellow candidates were pruned before materialization: ${reason}`);
      if (reported.status === "unresolved" || reported.status === "budget_exhausted") {
        return { ...reported, checkerReasons: [...reported.checkerReasons, ...reasons] };
      }
    }
    return reported;
  };
  // An unresolved or budget-capped tier is not a proof that the next tier is
  // the minimum change. Only a complete infeasible result escalates by
  // default. Explicit exploration may continue past either status, but those
  // later tiers can never restore a feasibility proof about the earlier tier.
  let exploratory = false;
  let exploratoryUnresolvedBoxes = 0;
  const advance = (result: BoundedSearchResult<PortNetwork>, tier: 0 | 1 | 2): boolean => {
    if (result.status === "infeasible" && ((tier === 0 && wallDropBlocker) ||
        (enumeration.status === "complete" && skippedTopologies === 0))) return true;
    if (input.exploreAfterUnresolved &&
        (result.status === "unresolved" || result.status === "budget_exhausted")) {
      exploratory = true;
      exploratoryUnresolvedBoxes = Math.max(exploratoryUnresolvedBoxes, result.unresolvedBoxes);
      return true;
    }
    return false;
  };
  const toBudgetExhausted = (result: BoundedSearchResult<PortNetwork>) => ({
    status: "budget_exhausted" as const,
    stats: result.stats,
    unresolvedBoxes: Math.max(1, result.status === "budget_exhausted" ? result.unresolvedBoxes
      : result.status === "unresolved" ? result.unresolvedBoxes
        : exploratoryUnresolvedBoxes || enumeration.omittedAtLeast),
    checkerReasons: result.status === "infeasible" ? result.blockingReasons
      : result.status === "unsupported" ? result.unsupportedRules
        : result.status === "budget_exhausted" || result.status === "unresolved" ? result.checkerReasons : [],
  });
  const finish = (result: BoundedSearchResult<PortNetwork>, tier: 0 | 1 | 2): PortNetworkSearchResult => {
    const finalResult = (exploratory && result.status === "infeasible") ||
        (enumeration.status === "budget_exhausted" && result.status !== "feasible")
      ? toBudgetExhausted(result) : result;
    const construction = finalResult.status === "feasible"
      ? auditFittingSpace(finalResult.route, input.site, input.material) : undefined;
    return { ...finalResult,
      ...(finalResult.status === "feasible" ? { estimatedCost: estimatePortNetworkCost(finalResult.route, weights),
        construction, mainStations: construction && describeMainStations(input, construction),
        ...(input.mainDrainStart ? {
          stationSweepScope: input.optimizeMainStations ? "extended" : "local",
          stationSweepStatus: finalResult.optimizationComplete ? "complete"
          : finalResult.stats.boxesExamined >= input.maxBoxes ? "budget_exhausted" : "unresolved" } : {}) } : {}),
      ...(finalResult.status === "feasible" && yellowRoutes.has(finalResult.route) ? { yellowAlternative: true } : {}),
      enumeratedTopologies: constructedTopologies,
      topologyEnumerationStatus: enumerationStatus,
      exploratory,
      blockers: blockerSummary(),
      checkerRejectionSummary: {
        candidatesChecked: checkerCandidatesChecked,
        candidatesRejected: checkerCandidatesRejected,
        byRule: [...rejectedCandidatesByRule].map(([rule, candidateCount]) => ({ rule, candidateCount }))
          .sort((a, b) => b.candidateCount - a.candidateCount || a.rule.localeCompare(b.rule)),
        directOrParallelApproachCandidates,
      },
      searchTier: tier,
      tierSearchStats: [...tierSearchStats],
    } as PortNetworkSearchResult;
  };
  const record = (tier: 0 | 1 | 2, result: BoundedSearchResult<PortNetwork>,
    stage?: "single-change" | "two-change" | "bundled-tier1-coarse" | "yellow-vent-coarse" | "yellow-bump-out-coarse" | "yellow-bracketed-hole-coarse" | "bundled-tier1" | "joist-bore") => {
    tierSearchStats.push({ tier, ...(stage ? { stage } : {}), status: result.status, stats: result.stats,
      blockingReasons: reasonsForTier(result),
      ...("unresolvedBoxes" in result ? { unresolvedBoxes: result.unresolvedBoxes } : {}),
      ...(exploratory ? { exploratory: true } : {}),
      ...(stage === "bundled-tier1" && bundleOpeningCount > 0 ? { openingCount: bundleOpeningCount } : {}) });
  };

  let pendingCrossings: BoundedSearchResult<PortNetwork> | undefined;
  let yellowFallback: BoundedSearchResult<PortNetwork> | undefined;
  const rememberYellow = (candidate: BoundedSearchResult<PortNetwork>) => {
    if (candidate.status !== "feasible") return;
    if (!yellowFallback || yellowFallback.status !== "feasible" ||
        (input.mainDrainStart ? compareOutletRoutes(rank(candidate.route), rank(yellowFallback.route)) < 0
          : estimatePortNetworkCost(candidate.route, weights) < estimatePortNetworkCost(yellowFallback.route, weights))) {
      yellowFallback = candidate;
    }
  };
  const runYellowCoarseStages = () => {
    const cap = Math.min(input.maxBoxes, 10000);
    const vent = runTier(1, "yellow-vent-coarse", { maxBoxes: cap, coarseOnly: true });
    record(1, vent, "yellow-vent-coarse");
    rememberYellow(vent);
    const bumpOut = runTier(1, "yellow-bump-out-coarse", { maxBoxes: cap, coarseOnly: true });
    record(1, bumpOut, "yellow-bump-out-coarse");
    rememberYellow(bumpOut);
    const bracketed = runTier(1, "yellow-bracketed-hole-coarse", { maxBoxes: cap, coarseOnly: true });
    record(1, bracketed, "yellow-bracketed-hole-coarse");
    rememberYellow(bracketed);
  };
  const finishWithYellowFallback = (strict: BoundedSearchResult<PortNetwork>, tier: 0 | 1 | 2) => {
    if (strict.status === "feasible") return finish(strict, tier);
    if (yellowFallback) {
      if (strict.status !== "infeasible") exploratory = true;
      return finish(yellowFallback, 1);
    }
    return finish(strict, tier);
  };

  const hasPricedOutletShift = input.fixtures.some((fixture) => fixture.originalDrainOutlet &&
    !samePoint(fixture.originalDrainOutlet, fixture.drainOutlet));
  let result = hasPricedOutletShift ? { status: "infeasible" as const, stats: { ...emptyStats },
    resolutionIn: FINAL_STEP_IN, blockingReasons: ["A moved vanity outlet is a Tier 1 priced change and cannot satisfy Tier 0."] }
    : runTier(0);
  record(0, result);
  if (result.status === "feasible" || !input.site) return finish(result, 0);
  const canAdvanceTier0 = advance(result, 0);
  // Give the strict, no-change and bundled Tier 1 families a bounded early
  // look before accepting a yellow fallback. This preserves the preference
  // for an in-frame route while still allowing yellow candidates when the
  // exhaustive strict search is capped.
  const hasLargeFramedSearch = topologies.length > 32 && !!input.site.wallAlong &&
    input.site.members.some((member) => member.kind === "subfloor") &&
    input.site.members.some((member) => member.kind === "plate" && member.id === "plate-bottom") &&
    input.site.members.some((member) => member.kind === "stud");
  const crossings = canAdvanceTier0 ? sharedCrossingSeeds(input, enumeration.topologies) : [];
  let coarseBudget = input.mainDrainStart ? input.maxBoxes : Math.min(input.maxBoxes, 10000);
  if (crossings.length && coarseBudget > 1) {
    // Seed all shared drops, then refine the wye ranges within the same cap.
    // Retain the historical stage name for existing diagnostics.
    const early = runTier(1, "bundled-tier1-coarse", {
      maxBoxes: coarseBudget, crossings,
    });
    record(1, early, "bundled-tier1-coarse");
    if (early.status === "feasible") return finish(early, 1);
    if (early.status === "budget_exhausted" || early.status === "unresolved") pendingCrossings = early;
    coarseBudget -= early.stats.boxesExamined;
  }
  if (hasLargeFramedSearch && coarseBudget > 0) {
    const bundledCoarse = runTier(1, "bundled-tier1-coarse", {
      maxBoxes: coarseBudget, coarseOnly: !input.mainDrainStart,
    });
    record(1, bundledCoarse, "bundled-tier1-coarse");
    if (bundledCoarse.status === "feasible") return finish(bundledCoarse, 1);
  }
  // Yellow alternatives run early at a separate coarse cap. Keep them as
  // fallback candidates while strict in-framing tiers continue; a later
  // strict route always takes precedence, even when yellow was found first.
  // Run before deciding whether the strict tier can advance: a budget cutoff
  // is not an infeasibility proof and must not starve yellow alternatives.
  if (input.site.members.some((member) => member.kind === "subfloor")) runYellowCoarseStages();
  if (!canAdvanceTier0) return finishWithYellowFallback(result, 0);
  result = runTier(1, "single-change");
  record(1, result, "single-change");
  if (!advance(result, 1)) return finishWithYellowFallback(result, 1);
  result = runTier(1, "two-change");
  record(1, result, "two-change");
  if (!advance(result, 1)) return finishWithYellowFallback(result, 1);
  const bundled = runTier(1, "bundled-tier1");
  if (bundled.stats.candidateRoutes > 0 || bundled.status === "feasible") record(1, bundled, "bundled-tier1");
  if (bundled.status === "feasible") return finish(bundled, 1);
  // The ordinary bundle cannot disprove a deferred shared crossing.
  if (pendingCrossings && (bundled.status === "infeasible" || bundled.status === "unsupported"))
    return finishWithYellowFallback(pendingCrossings, 1);
  if (!advance(bundled, 1)) return finishWithYellowFallback(bundled, 1);
  result = runTier(2, "joist-bore");
  record(2, result, "joist-bore");
  if (result.status !== "infeasible") return finishWithYellowFallback(result, 2);
  return finishWithYellowFallback(result, 2);
}

function vanityShiftInputs(input: PortNetworkSearchInput): PortNetworkSearchInput[] {
  const site = input.site;
  const wallAlong = site?.wallAlong;
  if (!site || !wallAlong) return [];
  const wallPerp = wallAlong === "x" ? "z" : "x";
  const shifted: PortNetworkSearchInput[] = [];
  for (const fixture of input.fixtures) {
    if (fixture.kind !== "lavatory" || fixture.outlet !== "wall" || !fixture.flexIn || fixture.flexIn <= EPS) continue;
    const point = toWorldPoint(fixture.drainOutlet, input.frame);
    const radius = (PIPE_OD[requiredDrainSize(fixture) as keyof typeof PIPE_OD] ?? requiredDrainSize(fixture)) / 2 +
      (site.pipeClearanceIn ?? 0);
    const crossingStuds = site.members.filter((member) => member.kind === "stud" &&
      point[wallPerp] >= member.box.min[wallPerp] - radius - EPS &&
      point[wallPerp] <= member.box.max[wallPerp] + radius + EPS &&
      point.y >= member.box.min.y - radius - EPS && point.y <= member.box.max.y + radius + EPS &&
      point[wallAlong] >= member.box.min[wallAlong] - radius - EPS &&
      point[wallAlong] <= member.box.max[wallAlong] + radius + EPS);
    if (!crossingStuds.length) continue;
    const deltas = new Set<number>();
    // Keep the header elbow hub outside the bore as well as clearing the drain.
    const ell = ventBendFace("vent-ell", fixture.ventSizeIn ?? 1.5, input.material ?? "ABS");
    const reserve = Math.max(radius, (ell ?? 0) + site.pipeClearanceIn);
    for (const stud of crossingStuds) {
      for (const side of [-1, 1]) {
        const edge = side < 0 ? stud.box.min[wallAlong] : stud.box.max[wallAlong];
        const shift = edge + side * reserve - point[wallAlong];
        deltas.add(Math.abs(shift) <= fixture.flexIn + EPS ? shift : edge + side * radius - point[wallAlong]);
      }
    }
    const candidates = [...deltas].filter((delta) => Math.abs(delta) > EPS && Math.abs(delta) <= fixture.flexIn! + EPS)
      .map((delta) => ({ delta, along: point[wallAlong] + delta }))
      .filter(({ along }) => !site.members.some((member) => member.kind === "stud" &&
        point[wallPerp] >= member.box.min[wallPerp] - radius - EPS &&
        point[wallPerp] <= member.box.max[wallPerp] + radius + EPS &&
        point.y >= member.box.min.y - radius - EPS && point.y <= member.box.max.y + radius + EPS &&
        along > member.box.min[wallAlong] - radius + EPS && along < member.box.max[wallAlong] + radius - EPS))
      .sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta) || a.delta - b.delta);
    for (const { delta } of candidates) {
      const shiftedWorld = { ...point, [wallAlong]: point[wallAlong] + delta };
      const shiftedLocal = toLocalPoint(shiftedWorld, input.frame);
      const planWorld = fixture.planPosition ? toWorldPoint(fixture.planPosition, input.frame) : undefined;
      const shiftedFixture = { ...fixture, originalDrainOutlet: { ...fixture.drainOutlet }, drainOutlet: shiftedLocal,
        ...(planWorld ? { planPosition: toLocalPoint({ ...planWorld, [wallAlong]: planWorld[wallAlong] + delta }, input.frame) } : {}) };
      shifted.push({ ...input, fixtures: input.fixtures.map((entry) => entry.id === fixture.id ? shiftedFixture : entry) });
    }
  }
  return shifted;
}

type RouteRanking = Pick<PortNetworkSearchResult, "yellowAlternative" | "estimatedCost" | "construction">;

// Prefer usable exposed pipe on the tightest connection. Cap the reward
// at a quarter inch and ignore sub-micron numerical drift on graded runs.
// This preference never rejects a checker witness or changes its price.
function workingMargin(audit: RouteRanking["construction"]) {
  if (!audit || !audit.pieces.length) return -1e6;
  const gap = Math.min(...audit.pieces.map(p => p.gapIn ?? -1));
  return Math.round(Math.min(0.25, gap) * 1e6);
}

/** Apply the same priorities within a cell and across outlet positions. */
export function compareOutletRoutes(a: RouteRanking, b: RouteRanking): number {
  return Number(a.construction?.status === "blocked") - Number(b.construction?.status === "blocked") ||
    Number(!!a.yellowAlternative) - Number(!!b.yellowAlternative) ||
    workingMargin(b.construction) - workingMargin(a.construction) ||
    (a.estimatedCost ?? Infinity) - (b.estimatedCost ?? Infinity);
}

/** Try the smallest stud-clearing vanity shifts allowed by the input before the fixed outlet model. */
export function searchPortNetworks(input: PortNetworkSearchInput): PortNetworkSearchResult {
  const variants = vanityShiftInputs(input);
  const label = (variant: PortNetworkSearchInput): string => {
    const moved = variant.fixtures.find((fixture) => fixture.originalDrainOutlet &&
      !samePoint(fixture.originalDrainOutlet, fixture.drainOutlet));
    if (!moved) return "fixed outlets";
    const along = variant.site?.wallAlong;
    const originalWorld = toWorldPoint(moved.originalDrainOutlet!, variant.frame);
    const movedWorld = toWorldPoint(moved.drainOutlet, variant.frame);
    const delta = along ? movedWorld[along] - originalWorld[along]
      : length(vector(moved.originalDrainOutlet!, moved.drainOutlet));
    return `${moved.id} outlet shift ${delta >= 0 ? "+" : ""}${delta.toFixed(3)} in`;
  };
  const inputs = [{ input, label: "fixed outlets" },
    ...variants.map((variant) => ({ input: variant, label: label(variant) }))];
  const results = inputs.map(({ input: candidateInput, label: variantLabel }) =>
    ({ label: variantLabel, result: searchPortNetworksFixed({ ...candidateInput,
      ...(input.onRejectedCandidate ? { onRejectedCandidate: (network, checked, context) =>
        input.onRejectedCandidate?.(network, checked, { ...(context ?? { tier: 0 as const, stage: "default" }),
          inputVariant: variantLabel }) } : {}),
      ...(input.onCandidateEvaluated ? { onCandidateEvaluated: (network, checked, context) =>
        input.onCandidateEvaluated?.(network, checked, { ...(context ?? { tier: 0 as const, stage: "default" }),
          inputVariant: variantLabel }) } : {}) }) }));
  const exclusions = (key: "coarseExcluded" | "refinedExcluded") => {
    const counts = emptyExclusions();
    for (const { result } of results) {
      const part = result.stats[key];
      if (part) for (const reason of Object.keys(counts) as (keyof typeof counts)[]) counts[reason] += part[reason];
    }
    return counts;
  };
  const stats = results.reduce((sum, { result }) => ({
    coarseExcluded: sum.coarseExcluded, refinedExcluded: sum.refinedExcluded,
    coarseStationOrderPruned: sum.coarseStationOrderPruned + (result.stats.coarseStationOrderPruned ?? 0),
    boxesExamined: sum.boxesExamined + result.stats.boxesExamined,
    rangesPruned: sum.rangesPruned + result.stats.rangesPruned,
    coarseRangesPruned: sum.coarseRangesPruned + (result.stats.coarseRangesPruned ?? 0),
    stationIntervalsPruned: sum.stationIntervalsPruned + (result.stats.stationIntervalsPruned ?? 0),
    stationPointsPruned: sum.stationPointsPruned + (result.stats.stationPointsPruned ?? 0),
    candidateRoutes: sum.candidateRoutes + result.stats.candidateRoutes,
    checkerRejected: sum.checkerRejected + result.stats.checkerRejected,
    coarseBoxes: sum.coarseBoxes + result.stats.coarseBoxes,
    refinedBoxes: sum.refinedBoxes + result.stats.refinedBoxes,
    coupledBoxes: sum.coupledBoxes + (result.stats.coupledBoxes ?? 0),
    stationCellsStarted: sum.stationCellsStarted + (result.stats.stationCellsStarted ?? 0),
    stationCellsCompleted: sum.stationCellsCompleted + (result.stats.stationCellsCompleted ?? 0),
    otherCellCoupledBoxes: sum.otherCellCoupledBoxes + (result.stats.otherCellCoupledBoxes ?? 0),
    otherCellNetworks: sum.otherCellNetworks + (result.stats.otherCellNetworks ?? 0),
  }), { coarseStationOrderPruned: 0, coarseExcluded: exclusions("coarseExcluded"), refinedExcluded: exclusions("refinedExcluded"),
    boxesExamined: 0, rangesPruned: 0, coarseRangesPruned: 0, stationIntervalsPruned: 0, stationPointsPruned: 0, candidateRoutes: 0, checkerRejected: 0, coarseBoxes: 0, refinedBoxes: 0,
    coupledBoxes: 0, stationCellsStarted: 0, stationCellsCompleted: 0, otherCellCoupledBoxes: 0, otherCellNetworks: 0 });
  const tierSearchStats = results.flatMap(({ label: variantLabel, result }) =>
    (result.tierSearchStats ?? []).map((entry) => ({ ...entry, inputVariant: variantLabel })));
  const blockerMap = new Map<string, SearchBlocker>();
  for (const { label: variantLabel, result } of results) for (const blocker of result.blockers ?? []) {
    const key = `${blocker.memberId ?? ""}|${blocker.findingKind}|${blocker.fixtureIds.join(",")}`;
    const prior = blockerMap.get(key);
    if (!prior) {
      blockerMap.set(key, { ...blocker, fixtureIds: [...blocker.fixtureIds], affectedObjects: [...blocker.affectedObjects],
        ...(blocker.resolutionOptions ? { resolutionOptions: [...blocker.resolutionOptions] } : {}),
        inputVariants: [variantLabel] });
      continue;
    }
    prior.count += blocker.count;
    for (const object of blocker.affectedObjects) if (!prior.affectedObjects.includes(object)) prior.affectedObjects.push(object);
    for (const option of blocker.resolutionOptions ?? []) {
      if (!prior.resolutionOptions?.includes(option)) (prior.resolutionOptions ??= []).push(option);
    }
    if (!prior.inputVariants?.includes(variantLabel)) (prior.inputVariants ??= []).push(variantLabel);
  }
  const blockers = [...blockerMap.values()].sort((a, b) => b.count - a.count ||
    (a.memberId ?? "").localeCompare(b.memberId ?? "") || a.findingKind.localeCompare(b.findingKind));
  const common = {
    stats,
    enumeratedTopologies: Math.max(...results.map(({ result }) => result.enumeratedTopologies)),
    topologyEnumerationStatus: results.some(({ result }) => result.topologyEnumerationStatus === "budget_exhausted")
      ? "budget_exhausted" as const : results.some(({ result }) => result.topologyEnumerationStatus === "incomplete")
        ? "incomplete" as const : "complete" as const,
    exploratory: results.some(({ result }) => result.exploratory),
    tierSearchStats,
    blockers,
    checkerRejectionSummary: {
      candidatesChecked: results.reduce((sum, { result }) => sum + (result.checkerRejectionSummary?.candidatesChecked ?? 0), 0),
      candidatesRejected: results.reduce((sum, { result }) => sum + (result.checkerRejectionSummary?.candidatesRejected ?? 0), 0),
      byRule: [...results.reduce((counts, { result }) => {
        for (const entry of result.checkerRejectionSummary?.byRule ?? []) {
          counts.set(entry.rule, (counts.get(entry.rule) ?? 0) + entry.candidateCount);
        }
        return counts;
      }, new Map<string, number>())].map(([rule, candidateCount]) => ({ rule, candidateCount }))
        .sort((a, b) => b.candidateCount - a.candidateCount || a.rule.localeCompare(b.rule)),
      directOrParallelApproachCandidates: results.reduce((sum, { result }) =>
        sum + (result.checkerRejectionSummary?.directOrParallelApproachCandidates ?? 0), 0),
    },
    inputVariantsEvaluated: inputs.length,
  };
  const feasible = results.filter((item) => item.result.status === "feasible");
  if (feasible.length) {
    const winner = feasible.reduce((best, item) => compareOutletRoutes(item.result, best.result) < 0 ? item : best);
    const pending = results.reduce((sum, { result }) =>
      sum + ("unresolvedBoxes" in result ? result.unresolvedBoxes ?? 0 : 0), 0);
    return { ...winner.result, ...common,
      ...(pending ? { optimizationComplete: false, unresolvedBoxes: pending,
        ...(input.mainDrainStart ? { stationSweepStatus: results.some(({ result }) =>
          result.status === "budget_exhausted" || result.stationSweepStatus === "budget_exhausted")
          ? "budget_exhausted" as const : "unresolved" as const } : {}) } : {}) };
  }
  const budget = results.filter((item) => item.result.status === "budget_exhausted");
  if (budget.length) return { status: "budget_exhausted", ...common,
    unresolvedBoxes: budget.reduce((sum, item) => sum +
      (item.result.status === "budget_exhausted" ? item.result.unresolvedBoxes : 0), 0),
    checkerReasons: [...new Set(budget.flatMap((item) =>
      item.result.status === "budget_exhausted" ? item.result.checkerReasons : []))],
    searchTier: Math.max(...budget.map((item) => item.result.searchTier ?? 0)) as 0 | 1 | 2 };
  const unresolved = results.filter((item) => item.result.status === "unresolved");
  if (unresolved.length) return { status: "unresolved", ...common,
    unresolvedBoxes: unresolved.reduce((sum, item) => sum +
      (item.result.status === "unresolved" ? item.result.unresolvedBoxes : 0), 0),
    checkerReasons: [...new Set(unresolved.flatMap((item) =>
      item.result.status === "unresolved" ? item.result.checkerReasons : []))],
    searchTier: Math.max(...unresolved.map((item) => item.result.searchTier ?? 0)) as 0 | 1 | 2 };
  const unsupported = results.filter((item) => item.result.status === "unsupported");
  if (unsupported.length) return { status: "unsupported", ...common,
    unsupportedRules: [...new Set(unsupported.flatMap((item) =>
      item.result.status === "unsupported" ? item.result.unsupportedRules : []))],
    searchTier: Math.max(...unsupported.map((item) => item.result.searchTier ?? 0)) as 0 | 1 | 2 };
  const infeasible = results.flatMap((item) => item.result.status === "infeasible" ? [item.result] : []);
  const lastInfeasible = infeasible.at(-1);
  return { status: "infeasible", ...common, resolutionIn: lastInfeasible?.resolutionIn ?? FINAL_STEP_IN,
    blockingReasons: [...new Set(infeasible.flatMap((result) => result.blockingReasons))],
    searchTier: Math.max(...infeasible.map((result) => result.searchTier ?? 0)) as 0 | 1 | 2 };
}
