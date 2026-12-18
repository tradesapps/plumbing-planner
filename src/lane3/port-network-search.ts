import { searchBoundedRanges, type BoundedSearchResult, type RangeBox, type SearchTopology } from "./bounded-search";
import { BASE_WEIGHTS, type CostWeights } from "../cost";
import { PIPE_OD } from "../data/fittings";
import { checkPortNetwork, type NetworkFitting, type NetworkPipeService, type NetworkPort, type PortNetwork, type PortPoint } from "./port-network-checker";
import { enumerateSharedSegmentTopologies, type SharedFixtureInput, type SharedSegmentTopology } from "./shared-segment-topologies";
import type { Lane3Modification, Lane3Site } from "./site";

const MIN_GRADE = 1 / 48;
const FINAL_STEP_IN = 0.25;
const MIN_FLOOR_DROP_IN = FINAL_STEP_IN;
const EPS = 1e-7;

export interface PortNetworkSearchInput {
  fixtures: SharedFixtureInput[];
  mainDrainTerminal: { point: PortPoint; sizeIn: number };
  ventStackTerminal: PortPoint;
  maxTopologies: number;
  maxBoxes: number;
  coarseStepIn: number;
  /** Maximum station shift around the 45-degree wye location. */
  stationToleranceIn?: number;
  /** Optional structure and existing-opening model supplied by JobInput. */
  site?: Lane3Site;
  /** Maps the trunk's local +X/+Z search plane back into project coordinates. */
  frame?: { origin: { x: number; z: number }; axis: { x: number; z: number } };
  /** Lane scoring weights; currently used for reported route cost, not search ranking. */
  costWeights?: CostWeights;
}

export type PortNetworkSearchResult = BoundedSearchResult<PortNetwork> & {
  enumeratedTopologies: number;
  topologyEnumerationStatus: "complete" | "budget_exhausted";
  estimatedCost?: number;
  searchTier?: 0 | 1 | 2;
  tierSearchStats?: Array<{ tier: 0 | 1 | 2; stage?: "single-change" | "two-change" | "joist-bore";
    status: BoundedSearchResult<PortNetwork>["status"]; stats: BoundedSearchResult<PortNetwork>["stats"];
    blockingReasons?: string[] }>;
  /** Counts of candidate materializations rejected before independent checking, keyed by fixture/reason. */
  buildFailureCounts?: Record<string, number>;
  /** One representative geometry detail per fixture/reason key. */
  buildFailureExamples?: Record<string, string>;
};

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

/** Route-only estimate using the app's existing lane weights; physical changes are costed separately. */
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
  const reuseCredit = (network.pipes.reduce((count, pipe) => count + (pipe.penetrations?.length ?? 0), 0)) * weights.reuse;
  const modificationCost = (network.modifications ?? []).reduce((total, modification) => total + modification.cost, 0);
  return Math.max(0, pipeCost + fittingCost - reuseCredit + modificationCost);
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

export function wallDropAlongRanges(input: PortNetworkSearchInput, fixture: SharedFixtureInput): Array<{ min: number; max: number }> {
  const wallAlong = input.site?.wallAlong;
  if (!wallAlong) return [];
  const outletWorld = toWorldPoint(fixture.drainOutlet, input.frame);
  const terminalWorld = toWorldPoint(input.mainDrainTerminal.point, input.frame);
  const pipeRadius = (PIPE_OD[fixture.sizeIn as keyof typeof PIPE_OD] ?? fixture.sizeIn ?? 2) / 2;
  const margin = pipeRadius + (input.site?.pipeClearanceIn ?? 0);
  const wallPerp = wallAlong === "x" ? "z" : "x";
  const plate = input.site?.members.find((member) => member.kind === "plate" && member.id === "plate-bottom");
  const openingCenters = (input.site?.openings ?? []).filter((opening) => {
    if (!plate || opening.status !== "existing" || opening.memberKind !== "plate" ||
        opening.memberId !== plate.id || opening.axis !== "y") return false;
    const allowance = opening.diameterIn / 2 - pipeRadius;
    return allowance >= -EPS && Math.abs(opening.center[wallPerp] - outletWorld[wallPerp]) <= allowance + EPS &&
      opening.center.y >= plate.box.min.y - EPS && opening.center.y <= plate.box.max.y + EPS;
  }).map((opening) => opening.center[wallAlong])
    .filter((value) => value >= Math.min(outletWorld[wallAlong], terminalWorld[wallAlong]) - EPS &&
      value <= Math.max(outletWorld[wallAlong], terminalWorld[wallAlong]) + EPS);
  const joists = (input.site?.members ?? []).filter((member) => member.kind === "joist")
    .map((member) => ({ min: member.box.min[wallAlong], max: member.box.max[wallAlong], depth: member.depthIn }))
    .filter((member) => member.max - member.min <= member.depth * 0.5)
    .sort((left, right) => left.min - right.min);
  const bays: Array<{ min: number; max: number }> = [];
  for (let index = 0; index + 1 < joists.length; index++) {
    const min = joists[index].max + margin;
    const max = joists[index + 1].min - margin;
    if (min <= max + EPS) bays.push({ min, max });
  }
  // Keep all structural joist bays searchable even when the site has unrelated
  // openings (for example a stack plate hole or a floor outlet hole). A valid
  // plate opening is an extra exact candidate, not a replacement for the bays.
  const legalOpeningPoints = openingCenters.map((value) => ({ min: value, max: value }));
  if (bays.length) return [...bays, ...legalOpeningPoints];
  const min = Math.min(outletWorld[wallAlong], terminalWorld[wallAlong]);
  const max = Math.max(outletWorld[wallAlong], terminalWorld[wallAlong]);
  return [{ min, max }, ...legalOpeningPoints];
}

function wallDropOpeningPoints(input: PortNetworkSearchInput, fixture: SharedFixtureInput): number[] {
  const wallAlong = input.site?.wallAlong;
  if (!wallAlong) return [];
  const outletWorld = toWorldPoint(fixture.drainOutlet, input.frame);
  const terminalWorld = toWorldPoint(input.mainDrainTerminal.point, input.frame);
  const wallPerp = wallAlong === "x" ? "z" : "x";
  const pipeRadius = (PIPE_OD[fixture.sizeIn as keyof typeof PIPE_OD] ?? fixture.sizeIn ?? 2) / 2;
  const plate = input.site?.members.find((member) => member.kind === "plate" && member.id === "plate-bottom");
  if (!plate) return [];
  return (input.site?.openings ?? []).filter((opening) => {
    if (opening.status !== "existing" || opening.memberKind !== "plate" || opening.memberId !== plate.id ||
        opening.axis !== "y") return false;
    const allowance = opening.diameterIn / 2 - pipeRadius;
    return allowance >= -EPS && Math.abs(opening.center[wallPerp] - outletWorld[wallPerp]) <= allowance + EPS &&
      opening.center.y >= plate.box.min.y - EPS && opening.center.y <= plate.box.max.y + EPS;
  }).map((opening) => opening.center[wallAlong])
    .filter((value) => value >= Math.min(outletWorld[wallAlong], terminalWorld[wallAlong]) - EPS &&
      value <= Math.max(outletWorld[wallAlong], terminalWorld[wallAlong]) + EPS);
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
      if (magnitude <= EPS || Math.abs(delta[axis]) / magnitude < Math.cos(10 * Math.PI / 180)) continue;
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

function proposedOpeningVariants(network: PortNetwork, site: Lane3Site | undefined,
  tier: 1 | 2, weights: CostWeights): PortNetwork[] {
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
      if (pipe.penetrations?.some((use) => use.memberId === member.id)) continue;
      const extents = axes.map((axis) => member.box.max[axis] - member.box.min[axis]);
      const axis = axes.reduce((best, current) => extents[axes.indexOf(best)] <= extents[axes.indexOf(current)] ? best : current);
      if (Math.abs(delta[axis]) / runLength < Math.cos(10 * Math.PI / 180)) continue;
      const plane = (member.box.min[axis] + member.box.max[axis]) / 2;
      const t = (plane - from[axis]) / delta[axis];
      if (t <= EPS || t >= 1 - EPS) continue;
      const crossing = { x: from.x + delta.x * t, y: from.y + delta.y * t, z: from.z + delta.z * t };
      const crossAxes = axes.filter((coordinate) => coordinate !== axis);
      if (crossAxes.some((coordinate) => crossing[coordinate] < member.box.min[coordinate] - EPS ||
          crossing[coordinate] > member.box.max[coordinate] + EPS)) continue;

      const nearbyHole = site.openings.find((opening) => opening.status === "existing" && opening.memberId === member.id &&
        opening.axis === axis && crossAxes.every((coordinate) =>
          Math.abs(opening.center[coordinate] - crossing[coordinate]) <= opening.diameterIn / 2 + pipeDiameter / 2));
      let openingId: string;
      let openingDiameter: number;
      let openingCenter: PortPoint;
      let kind: Lane3Modification["kind"];
      let cost: number;
      let amountIn: number;
      let replacesOpeningId: string | undefined;
      // The checker requires only that the physical opening contain the pipe
      // OD. Preferred hole clearance is not a second code margin around the
      // bore and must not inflate the priced enlargement.
      const enlargedDiameter = nearbyHole ? Math.ceil((pipeDiameter + 2 * Math.max(...crossAxes.map((coordinate) =>
        Math.abs(nearbyHole.center[coordinate] - crossing[coordinate]))) - EPS) * 4) / 4 : 0;
      if (tier === 1 && nearbyHole && enlargedDiameter > nearbyHole.diameterIn + EPS) {
        openingDiameter = enlargedDiameter;
        if (openingDiameter <= nearbyHole.diameterIn + EPS) continue;
        openingId = `enlarged:${nearbyHole.id}:${pipe.id}`;
        openingCenter = { ...nearbyHole.center };
        kind = "enlarge-hole";
        cost = weights.reframe * (openingDiameter - nearbyHole.diameterIn);
        amountIn = openingDiameter - nearbyHole.diameterIn;
        replacesOpeningId = nearbyHole.id;
      } else if (!nearbyHole && tier === 1 && member.kind === "stud" && site.constraints.allowStudPenetrations &&
          (!site.newBoreKinds || site.newBoreKinds.includes("stud"))) {
        openingDiameter = Math.ceil((pipeDiameter + site.holeClearanceIn - EPS) * 4) / 4;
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
      } else if (!nearbyHole && tier === 1 && member.kind === "subfloor" &&
          (() => {
            const fixtureId = pipe.id.startsWith("drop.") ? pipe.id.slice("drop.".length)
              : pipe.id.startsWith("dry-rise.") ? pipe.id.slice("dry-rise.".length) : "";
            return !!fixtureId && site.fixtureOutlets[fixtureId] === "wall";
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
        memberId: member.id, openingId, ...(replacesOpeningId ? { replacesOpeningId } : {}) };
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

/** Combine two distinct Tier 1 opening changes for one route geometry. */
function twoModificationVariants(base: PortNetwork, site: Lane3Site | undefined,
  weights: CostWeights): PortNetwork[] {
  if (!site) return [];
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
      if (uniqueOpenings.length !== 2) continue;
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
      result.set(signature, candidate);
    }
  }
  return [...result.values()].sort((left, right) =>
    (left.modifications ?? []).reduce((sum, item) => sum + item.cost, 0) -
    (right.modifications ?? []).reduce((sum, item) => sum + item.cost, 0));
}

function candidateStations(
  input: PortNetworkSearchInput,
  topology: CandidateData,
  box: RangeBox,
  recordFailure: (fixtureId: string, reason: string, detail?: string) => void,
): Map<string, PortPoint> | undefined {
  const fixtures = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const stations = new Map<string, PortPoint>();
  for (let index = topology.junctionOrder.length - 1; index >= 0; index--) {
    const id = topology.junctionOrder[index];
    const fixture = fixtures.get(id);
    const xRange = interval(box, `station.${id}.x`);
    const yRange = interval(box, `station.${id}.y`);
    const zRange = interval(box, `station.${id}.z`);
    if (!fixture || !xRange || !yRange || !zRange) {
      recordFailure(id, "missing-station-input");
      return undefined;
    }
    const x = (xRange.min + xRange.max) / 2;
    const z = (zRange.min + zRange.max) / 2;
    const stationPlan = { x, y: fixture.drainOutlet.y, z };
    const dropAlongRange = interval(box, `wallDrop.${id}.along`);
    const dropAlong = dropAlongRange ? (dropAlongRange.min + dropAlongRange.max) / 2 : undefined;
    const dropPoint = wallDropPoint(input, fixture, stationPlan, dropAlong);
    const wallRun = fixture.outlet === "wall" ? horizontalDistance(fixture.drainOutlet, dropPoint) : 0;
    const branchRun = horizontalDistance(dropPoint, stationPlan);
    const horizontal = wallRun + branchRun;
    if (!Number.isFinite(horizontal) || horizontal <= EPS) {
      recordFailure(id, "zero-or-invalid-branch-run");
      return undefined;
    }
    const minimumFall = horizontal * MIN_GRADE;
    const branchMinimumY = input.mainDrainTerminal.point.y;
    let branchMaximumY = fixture.drainOutlet.y - minimumFall -
      (fixture.outlet === "floor" ? MIN_FLOOR_DROP_IN : 0);
    if (fixture.outlet === "wall" && input.site?.fixtureOutlets[id] === "wall") {
      const subfloorBottom = input.site.members.find((member) => member.kind === "subfloor")?.box.min.y;
      const pipeRadius = (PIPE_OD[fixture.sizeIn as keyof typeof PIPE_OD] ?? fixture.sizeIn ?? 2) / 2;
      if (subfloorBottom !== undefined) branchMaximumY = subfloorBottom - pipeRadius -
        (input.site.pipeClearanceIn ?? 0) - branchRun * MIN_GRADE;
    }
    const downstream = index + 1 < topology.junctionOrder.length
      ? stations.get(topology.junctionOrder[index + 1])!
      : input.mainDrainTerminal.point;
    const trunkRun = Math.hypot(downstream.x - x, downstream.z - z);
    const minimumTrunkY = downstream.y + trunkRun * MIN_GRADE;
    const desiredY = Math.min(branchMaximumY, Math.max(branchMinimumY, minimumTrunkY));
    const y = Math.max(yRange.min, Math.min(yRange.max, desiredY));
    if (y < branchMinimumY - EPS || y > branchMaximumY + EPS || y + EPS < minimumTrunkY) {
      recordFailure(id, "no-grade-feasible-station-elevation", [
        yRange.min, yRange.max, branchMinimumY, branchMaximumY, minimumTrunkY, y,
      ].map((value) => value.toFixed(1)).join(","));
      return undefined;
    }
    stations.set(id, { x, y, z });
  }
  return stations;
}

function buildCandidate(
  input: PortNetworkSearchInput,
  topology: CandidateData,
  box: RangeBox,
  recordFailure: (fixtureId: string, reason: string, detail?: string) => void,
): PortNetwork | null {
  const fixtures = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const stations = candidateStations(input, topology, box, recordFailure);
  if (!stations) return null;
  for (const fixture of input.fixtures) {
    if (!Number.isFinite(fixture.drainOutlet.x) || !Number.isFinite(fixture.drainOutlet.y) ||
        !Number.isFinite(fixture.drainOutlet.z) || !Number.isFinite(fixture.floodRimElevationIn)) return null;
  }
  const orderedStations = topology.junctionOrder.map((id) => stations.get(id)!);
  const invalidPair = orderedStations.findIndex((point, index) => index > 0 &&
    (point.x < orderedStations[index - 1].x - EPS || samePoint(point, orderedStations[index - 1])));
  if (invalidPair >= 0) {
    recordFailure(topology.junctionOrder[invalidPair], samePoint(orderedStations[invalidPair], orderedStations[invalidPair - 1])
      ? "duplicate-trunk-station" : "downstream-station-order");
    return null;
  }
  if (input.mainDrainTerminal.point.x < orderedStations.at(-1)!.x - EPS ||
      samePoint(input.mainDrainTerminal.point, orderedStations.at(-1)!)) {
    recordFailure(topology.junctionOrder.at(-1)!, samePoint(input.mainDrainTerminal.point, orderedStations.at(-1)!)
      ? "duplicate-drain-terminal-station" : "terminal-station-order");
    return null;
  }
  const gradePasses = (from: PortPoint, to: PortPoint): boolean => {
    const horizontal = Math.hypot(to.x - from.x, to.z - from.z);
    const fall = from.y - to.y;
    return horizontal > EPS && fall > EPS && fall + EPS >= horizontal * MIN_GRADE && fall <= horizontal + EPS;
  };
  const orderedMainAxis = unit({ x: 1, y: -MIN_GRADE, z: 0 });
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
    if (branchHorizontal <= EPS || (wallRun <= EPS && branchHorizontal <= EPS)) {
      recordFailure(id, "zero-horizontal-wye-branch");
      return null;
    }
    const wallOutletDrop = input.site?.fixtureOutlets[id] === "wall" &&
      input.site.members.some((member) => member.kind === "plate" && member.id === "plate-bottom");
    const needsVerticalDrop = fixture.outlet === "floor" || wallOutletDrop ||
      fixture.drainOutlet.y - point.y > wallRun + branchHorizontal + EPS;
    const wallRunEnd = { x: dropPoint.x,
      y: fixture.drainOutlet.y - wallRun * MIN_GRADE, z: dropPoint.z };
    const branchStart = needsVerticalDrop
      ? { x: dropPoint.x, y: point.y + branchHorizontal * MIN_GRADE, z: dropPoint.z }
      : dropPoint;
    if (fixture.outlet === "wall" && wallOutletDrop) wallDropTops.set(id, wallRunEnd);
    const downstream = topology.junctionOrder.indexOf(id) + 1 < topology.junctionOrder.length
      ? stations.get(topology.junctionOrder[topology.junctionOrder.indexOf(id) + 1])!
      : input.mainDrainTerminal.point;
    const runDirection = topology.junctionOrder.indexOf(id) === topology.junctionOrder.length - 1
      ? orderedMainAxis : unit(vector(point, downstream));
    const branchDirection = unit(vector(point, branchStart));
    const angle = Math.acos(Math.max(-1, Math.min(1, -dot(branchDirection, runDirection)))) * 180 / Math.PI;
    if (fixture.outlet === "wall" && wallOutletDrop) {
      const subfloorBottom = input.site!.members.find((member) => member.kind === "subfloor")?.box.min.y;
      const pipeRadius = (PIPE_OD[fixture.sizeIn as keyof typeof PIPE_OD] ?? fixture.sizeIn ?? 2) / 2;
      const minimumDepth = subfloorBottom === undefined ? MIN_FLOOR_DROP_IN
        : wallRunEnd.y - subfloorBottom + pipeRadius + (input.site!.pipeClearanceIn ?? 0);
      if (wallRun > EPS && !gradePasses(fixture.drainOutlet, wallRunEnd)) {
        recordFailure(id, "wall-run-grade");
        return null;
      }
      if (wallRunEnd.y - branchStart.y + EPS < minimumDepth) {
        recordFailure(id, "wall-drop-depth");
        return null;
      }
    } else if (needsVerticalDrop && branchStart.y >= fixture.drainOutlet.y - MIN_FLOOR_DROP_IN + EPS) {
      recordFailure(id, "floor-drop-depth");
      return null;
    }
    if (!gradePasses(branchStart, point)) {
      recordFailure(id, "branch-grade-or-length");
      return null;
    }
    if (angle < 40 - EPS || angle > 50 + EPS) {
      recordFailure(id, "wye-branch-angle");
      return null;
    }
    branchStarts.set(id, branchStart);
  }
  const firstFixture = fixtures.get(topology.junctionOrder[0])!;
  const sourceRun = Math.hypot(orderedStations[0].x - firstFixture.drainOutlet.x,
    orderedStations[0].z - firstFixture.drainOutlet.z);
  if (sourceRun <= EPS) {
    recordFailure(topology.junctionOrder[0], "zero-main-source-run");
    return null;
  }
  const sourcePoint = { x: orderedStations[0].x - sourceRun, y: orderedStations[0].y + sourceRun * MIN_GRADE, z: orderedStations[0].z };
  const mainPoints = [
    sourcePoint,
    ...orderedStations,
    input.mainDrainTerminal.point,
  ];
  if (mainPoints.slice(0, -1).some((point, index) => !gradePasses(point, mainPoints[index + 1]))) {
    recordFailure("network", "main-trunk-grade-or-length");
    return null;
  }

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

  const wyePorts = new Map<string, { runIn: NetworkPort; runOut: NetworkPort; branch: NetworkPort }>();
  const wyeInletElbows = new Map<string, { inlet: NetworkPort; outlet: NetworkPort }>();
  for (let fixtureIndex = 0; fixtureIndex < topology.junctionOrder.length; fixtureIndex++) {
    const id = topology.junctionOrder[fixtureIndex];
    const point = stations.get(id)!;
    const fixture = fixtures.get(id)!;
    const branchStart = branchStarts.get(id)!;
    const branch = unit(vector(point, branchStart));
    const downstreamPoint = fixtureIndex + 1 < topology.junctionOrder.length
      ? stations.get(topology.junctionOrder[fixtureIndex + 1])!
      : input.mainDrainTerminal.point;
    const actualDownstreamDirection = unit(vector(point, downstreamPoint));
    const runDirection = fixtureIndex === topology.junctionOrder.length - 1 ? orderedMainAxis : actualDownstreamDirection;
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
    if (Math.abs(dot(incomingDirection, runDirection)) < 0.99) {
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
    let wallOutletTakeoff: { drainIn: NetworkPort; drainOut: NetworkPort; vent: NetworkPort } | undefined;
    if (wallOutletDrop && mode === "dry") {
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
        const wallRun = addPipe(`wall-run.${id}`, fixture.drainOutlet, wallRunEnd,
          sharedVentService, fixture.sizeIn ?? 2);
        if (!wallRun) return null;
        connect(dropInputPort, wallRun.fromPort);
        const elbowId = `wall-drop-elbow.${id}`;
        const elbowIn = put(pointPort(`${elbowId}.in`, elbowId, "in", wallRunEnd,
          opposite(unit(vector(fixture.drainOutlet, wallRunEnd)))));
        const elbowOut = put(pointPort(`${elbowId}.out`, elbowId, "out", wallRunEnd, { x: 0, y: -1, z: 0 }));
        fittings.push({ id: elbowId, type: "elbow", ports: [
          { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
        ] });
        connect(wallRun.toPort, elbowIn);
        dropInputPort = elbowOut;
      }
    }
    if (branchStart.y < fixture.drainOutlet.y - EPS) {
      if (fixture.outlet === "floor" && fixture.kind === "shower") {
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
      const drop = addPipe(`drop.${id}`, dropFrom, branchStart, dropService, fixture.sizeIn ?? 2);
      if (!drop) return null;
      connect(dropInputPort, drop.fromPort);
      const elbowId = `drop-elbow.${id}`;
      const elbowIn = put(pointPort(`${elbowId}.in`, elbowId, "in", branchStart, { x: 0, y: 1, z: 0 }));
      const elbowOut = put(pointPort(`${elbowId}.out`, elbowId, "out", branchStart,
        unit(vector(branchStart, point))));
      fittings.push({ id: elbowId, type: "elbow", ports: [
        { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
      ] });
      connect(drop.toPort, elbowIn);
      branchStartPort = elbowOut;
    }
    if (mode === "dry") {
      const takeoffId = `takeoff.${id}`;
      const midpoint = {
        x: (branchStart.x + point.x) / 2,
        y: (branchStart.y + point.y) / 2,
        z: (branchStart.z + point.z) / 2,
      };
      // A wall outlet already enters the wall cavity. Put its vent takeoff at
      // the top of the fixture drop so the rise can stay in the wall, rather
      // than starting halfway along a branch in the joist bay.
      if (wallOutletTakeoff) {
        const arm = addPipe(`arm.${id}.downstream`, branchStart, point, sharedVentService, fixture.sizeIn ?? 2);
        if (!arm) return null;
        connect(branchStartPort, arm.fromPort);
        connect(arm.toPort, branchPort);
      } else {
        const takeoffCenter = midpoint;
        const drainIn = put(pointPort(`${takeoffId}.drain-in`, takeoffId, "drain-in", takeoffCenter, branch));
        const drainOut = put(pointPort(`${takeoffId}.drain-out`, takeoffId, "drain-out", takeoffCenter, opposite(branch)));
        const ventPoint = { ...takeoffCenter, y: takeoffCenter.y + 0.125 };
        const vent = put(pointPort(`${takeoffId}.vent`, takeoffId, "vent", ventPoint, { x: 0, y: 1, z: 0 }));
        fittings.push({ id: takeoffId, type: "vent-takeoff", ports: [
          { portId: drainIn.id, role: "drain-in" }, { portId: drainOut.id, role: "drain-out" }, { portId: vent.id, role: "vent" },
        ] });
        const first = addPipe(`arm.${id}.upstream`, branchStart, takeoffCenter, "drain", fixture.sizeIn ?? 2);
        const second = addPipe(`arm.${id}.downstream`, takeoffCenter, point, sharedVentService, fixture.sizeIn ?? 2);
        if (!first || !second) return null;
        connect(branchStartPort, first.fromPort);
        connect(first.toPort, drainIn);
        connect(drainOut, second.fromPort);
        connect(second.toPort, branchPort);
        airPortId = vent.id;
      }
    } else {
      const armService: NetworkPipeService = wallOutletDrop ? sharedVentService : "drain";
      const arm = addPipe(`arm.${id}`, branchStart, point, armService, fixture.sizeIn ?? 2);
      if (!arm) return null;
      connect(branchStartPort, arm.fromPort);
      connect(arm.toPort, branchPort);
    }
    networkFixtures.push({ id, type: fixture.kind, kind: fixture.kind, drainPortId: outlet.id, airPortId,
      ventMode: mode, floodRimElevationIn: fixture.floodRimElevationIn });
  }

  const firstId = topology.junctionOrder[0];
  const firstStation = stations.get(firstId)!;
  const sourceDirection = unit(vector(sourcePoint, firstStation));
  const source = put(pointPort("main.source", "main-source", "drain", sourcePoint, sourceDirection));
  const inlet = addPipe("main.upstream", sourcePoint, firstStation, "drain", input.mainDrainTerminal.sizeIn);
  if (!inlet) return null;
  connect(source, inlet.fromPort);
  const firstElbow = wyeInletElbows.get(firstId);
  connect(inlet.toPort, firstElbow?.inlet ?? wyePorts.get(firstId)!.runIn);
  for (let index = 0; index < topology.junctionOrder.length; index++) {
    const id = topology.junctionOrder[index];
    const from = stations.get(id)!;
    const to = index + 1 < topology.junctionOrder.length
      ? stations.get(topology.junctionOrder[index + 1])!
      : input.mainDrainTerminal.point;
    const nextId = topology.junctionOrder[index + 1];
    // The trunk segment before each wet branch carries air from the upstream
    // dry vent as well as drainage. Segments after the final wet tie-in remain
    // ordinary drainage, so a later dry-vented washer can join downstream.
    const service: NetworkPipeService = nextId && topology.ventModes[nextId] === "wet" ? "wet-vent" : "drain";
    const trunk = addPipe(`main.${id}.downstream`, from, to, service, input.mainDrainTerminal.sizeIn);
    if (!trunk) return null;
    const actualDirection = unit(vector(from, to));
    if (index === topology.junctionOrder.length - 1 && Math.abs(dot(actualDirection, orderedMainAxis)) < 0.99) {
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
    if (index + 1 < topology.junctionOrder.length) {
      const nextId = topology.junctionOrder[index + 1];
      connect(trunk.toPort, wyeInletElbows.get(nextId)?.inlet ?? wyePorts.get(nextId)!.runIn);
    }
    else {
      const terminal = put(pointPort("main.terminal", "main-terminal", "drain", input.mainDrainTerminal.point, opposite(unit(vector(from, to)))));
      connect(trunk.toPort, terminal);
    }
  }

  const dryIds = topology.junctionOrder.filter((id) => topology.ventModes[id] === "dry");
  if (dryIds.length) {
    const takeoffs = new Map(dryIds.map((id) => [id,
      ports.find((port) => port.id === `takeoff.${id}.vent`)!,
    ]));
    const topPlateBottom = Math.min(...(input.site?.members ?? [])
      .filter((member) => member.kind === "plate" && member.id.startsWith("plate-top-") &&
        Number.isFinite(member.box.min.y))
      .map((member) => member.box.min.y), Number.POSITIVE_INFINITY);
    const highestCavityHeader = topPlateBottom - (PIPE_OD[1.5] ?? 1.5) / 2 -
      (input.site?.pipeClearanceIn ?? 0);
    const headerY = Math.max(
      ...input.fixtures.map((fixture) => fixture.floodRimElevationIn + FINAL_STEP_IN),
      ...[...takeoffs.values()].map((takeoff) => takeoff.point.y + FINAL_STEP_IN),
    );
    if (headerY > highestCavityHeader + EPS) return null;
    if (dryIds.length === 1 &&
        Math.hypot(takeoffs.get(dryIds[0])!.point.x - input.ventStackTerminal.x,
          takeoffs.get(dryIds[0])!.point.z - input.ventStackTerminal.z) <= EPS) {
      const takeoff = takeoffs.get(dryIds[0])!;
      const vent = addPipe(`dry-vent.${dryIds[0]}`, takeoff.point, input.ventStackTerminal, "dry-vent", 1.5);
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
      const rise = addPipe(`dry-rise.${id}`, takeoffs.get(id)!.point, fixtureTop.get(id)!, "dry-vent", 1.5);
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
      const lateral = addPipe(`air-lateral.${id}`, top, nodePoint, "dry-vent", 1.5);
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
        const rise = addPipe("air-stack-rise", input.ventStackTerminal, stackNode.point, "dry-vent", 1.5);
        if (!rise) return null;
        connect(stackTerminal, rise.fromPort);
        connect(rise.toPort, stackJunction.branch ?? stackJunction.inlet!);
      } else {
        const rise = addPipe("air-stack-rise", stackNode.point, input.ventStackTerminal, "dry-vent", 1.5);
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
      const header = addPipe(`air-header.${index + 1}`, nodes[index].point, nodes[index + 1].point, "dry-vent", 1.5);
      if (!header) return null;
      connect(left.runOut ?? left.outlet!, header.fromPort);
      connect(header.toPort, right.runIn ?? right.outlet!);
    }
    }
  }

  return { ports, pipes, fittings, connections, fixtures: networkFixtures,
    terminals: { drainPortId: "main.terminal", airPortId: "stack.terminal", upstreamDrainPortId: "main.source" } };
}

function makeSearchTopology(input: PortNetworkSearchInput, topology: CandidateData, tolerance: number): SearchTopology {
  const holeGuides = (input.site?.openings ?? []).filter((opening) => opening.status === "existing" && opening.memberKind === "joist")
    .map((opening) => toLocalPoint(opening.center, input.frame));
  return {
    id: topology.id,
    useCoarseAnchors: true,
    data: topology,
    dimensions: topology.junctionOrder.flatMap((id) => {
      const fixture = input.fixtures.find((entry) => entry.id === id)!;
      // Preserve the 45-degree branch approach from the fixture to the trunk
      // lane. The fixture's across-lane displacement is paid in X, not by
      // moving the trunk lane onto the joist-hole coordinate.
      const dropRanges = fixture.outlet === "wall" ? wallDropAlongRanges(input, fixture) : [];
      const dropTargets = dropRanges.map((range) => {
        const worldOutlet = toWorldPoint(fixture.drainOutlet, input.frame);
        const along = input.site?.wallAlong;
        if (!along) return fixture.drainOutlet;
        return toLocalPoint({ ...worldOutlet, [along]: (range.min + range.max) / 2 }, input.frame);
      });
      const targetPoints = dropTargets.length ? dropTargets : [fixture.drainOutlet];
      const minimumFloorOffset = fixture.outlet === "floor" && Math.abs(fixture.drainOutlet.z) <= EPS
        ? Math.max(2, PIPE_OD[fixture.sizeIn as keyof typeof PIPE_OD] ?? fixture.sizeIn ?? 2) : 0;
      const needsLateralOutletRoute = input.fixtures.some((entry) => entry.outlet === "floor");
      const baselineZ = needsLateralOutletRoute
        ? { min: -tolerance - minimumFloorOffset, max: tolerance + minimumFloorOffset }
        : { min: 0, max: 0 };
      const zRanges = minimumFloorOffset > 0
        ? [baselineZ, { min: -minimumFloorOffset, max: -minimumFloorOffset },
          { min: minimumFloorOffset, max: minimumFloorOffset }]
        : [baselineZ];
      // A 45-degree branch's required downstream station depends on its
      // lateral displacement from each allowed trunk lane, not on absolute Z.
      // Include the endpoint and zero-separation anchors for every legal lane
      // range so off-center fixtures aren't forced to an incorrect station.
      const targetStations = targetPoints.flatMap((target) => zRanges.flatMap((lane) => {
        const laneMid = (lane.min + lane.max) / 2;
        const offsets = [Math.abs(target.z - lane.min), Math.abs(target.z - laneMid), Math.abs(target.z - lane.max)];
        if (target.z >= lane.min - EPS && target.z <= lane.max + EPS) offsets.push(0);
        return offsets.map((offset) => target.x + offset);
      }));
      const stationNudge = Math.min(2, tolerance);
      const stationHints = stationNudge > EPS
        ? targetStations.flatMap((station) => [station, station - stationNudge, station + stationNudge])
        : targetStations;
      const xRange = { min: Math.min(...targetStations) - tolerance,
        max: Math.max(...targetStations) + tolerance };
      const zRange = baselineZ;
      const gap = (range: { min: number; max: number }, value: number) =>
        range.max < value ? value - range.max : range.min > value ? range.min - value : 0;
      const nearestDx = gap(xRange, fixture.drainOutlet.x);
      const nearestDz = gap(zRange, fixture.drainOutlet.z);
      const minimumHorizontal = Math.hypot(nearestDx, nearestDz);
      const branchMinimumY = input.mainDrainTerminal.point.y;
  let branchMaximumY = fixture.drainOutlet.y - minimumHorizontal * MIN_GRADE -
        (fixture.outlet === "floor" ? MIN_FLOOR_DROP_IN : 0);
      if (fixture.outlet === "wall" && input.site?.fixtureOutlets[id] === "wall") {
        const subfloorBottom = input.site.members.find((member) => member.kind === "subfloor")?.box.min.y;
        if (subfloorBottom !== undefined) {
          const pipeRadius = (PIPE_OD[fixture.sizeIn as keyof typeof PIPE_OD] ?? fixture.sizeIn ?? 2) / 2;
          const wallAlong = input.site.wallAlong;
          const wallDropRanges = wallAlong ? dropRanges : [];
          const minimumBranchRun = wallDropRanges.length ? Math.min(...wallDropRanges.map((range) => {
            const outletWorld = toWorldPoint(fixture.drainOutlet, input.frame);
            const localEnds = [range.min, range.max].map((along) => toLocalPoint({ ...outletWorld,
              [wallAlong!]: along }, input.frame));
            const dropX = { min: Math.min(...localEnds.map((point) => point.x)),
              max: Math.max(...localEnds.map((point) => point.x)) };
            const dropZ = { min: Math.min(...localEnds.map((point) => point.z)),
              max: Math.max(...localEnds.map((point) => point.z)) };
            return Math.min(...zRanges.map((laneZ) => {
              const dx = xRange.max < dropX.min ? dropX.min - xRange.max
                : xRange.min > dropX.max ? xRange.min - dropX.max : 0;
              const dz = laneZ.max < dropZ.min ? dropZ.min - laneZ.max
                : laneZ.min > dropZ.max ? laneZ.min - dropZ.max : 0;
              return Math.hypot(dx, dz);
            }));
          })) : 0;
          branchMaximumY = Math.min(branchMaximumY, subfloorBottom - pipeRadius -
            (input.site.pipeClearanceIn ?? 0) - minimumBranchRun * MIN_GRADE);
        }
      }
      const minimumRunToTerminal = Math.hypot(gap(xRange, input.mainDrainTerminal.point.x),
        gap(zRange, input.mainDrainTerminal.point.z));
      const yMinimum = Math.max(branchMinimumY,
        input.mainDrainTerminal.point.y + minimumRunToTerminal * MIN_GRADE);
      const yMaximum = branchMaximumY;
      return [
        ...(dropRanges.length ? [{ id: `wallDrop.${id}.along`, phase: "branch" as const,
          ranges: dropRanges, candidatePoints: [...dropRanges.map((range) => (range.min + range.max) / 2),
            ...wallDropOpeningPoints(input, fixture)] }] : []),
        { id: `station.${id}.x`, phase: "backbone" as const, ranges: [xRange],
          candidatePoints: [...holeGuides.map((point) => point.x),
            ...stationHints.filter((station) => station >= xRange.min - EPS && station <= xRange.max + EPS)] },
        { id: `station.${id}.z`, phase: "backbone" as const, ranges: zRanges,
          candidatePoints: [...holeGuides.map((point) => point.z),
            ...(minimumFloorOffset > 0 ? [-minimumFloorOffset, minimumFloorOffset] : [])] },
        { id: `station.${id}.y`, phase: "backbone" as const,
          ranges: [{ min: yMinimum <= yMaximum ? yMinimum : yMaximum, max: yMaximum }],
          candidatePoints: holeGuides.map((point) => point.y) },
      ];
    }),
  };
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

function turnIsCatalogPlausible(incoming: PortPoint, outgoing: PortPoint): boolean {
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(unit(incoming), unit(outgoing))))) * 180 / Math.PI;
  return angle <= 5 || Math.abs(angle - 45) <= 5 || Math.abs(angle - 90) <= 5;
}

/** Route a branch through a joist opening with paired 45-degree fitting offsets.
 * The approach may be diagonal: solve the two-leg 45-degree approach on each
 * side of the joist instead of assuming the branch already follows the joist
 * normal. Every candidate still has the original pipe's endpoint directions.
 */
function offsetPipeThroughOpening(network: PortNetwork, pipe: PortNetwork["pipes"][number],
  opening: NonNullable<Lane3Site["openings"]>[number], site: Lane3Site): PortNetwork | undefined {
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
      if (pipe.id !== "main.upstream" || sourcePort?.componentId !== "main-source") return undefined;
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
  const holeAllowance = opening.diameterIn / 2 - radius;
  // A too-small existing hole can still define a Tier 1 alignment candidate.
  // Leave it unattached so proposedOpeningVariants can price the enlargement;
  // the independent checker will reject the unmodified geometry in Tier 0.
  if (holeAllowance >= -EPS && Math.abs(centerY - centerPoint.y) > holeAllowance + EPS) return undefined;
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
      ...(index === 2 && holeAllowance >= -EPS ? { penetrations: [{ memberId: member.id, openingId: opening.id }] } : {}) };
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

function holeThreadingVariants(network: PortNetwork, site: Lane3Site | undefined): PortNetwork[] {
  if (!site) return [];
  const variants: PortNetwork[] = [];
  for (const pipe of network.pipes.filter((item) => /^(arm|main)\./.test(item.id))) {
    const ports = new Map(network.ports.map((port) => [port.id, port]));
    const from = ports.get(pipe.fromPortId)?.point;
    const to = ports.get(pipe.toPortId)?.point;
    if (!from || !to) continue;
    const openings = site.openings.filter((opening) => opening.status === "existing" && opening.memberKind === "joist" &&
      (opening.axis === "x" || opening.axis === "z") &&
      opening.center[opening.axis] >= Math.min(from[opening.axis], to[opening.axis]) - EPS &&
      opening.center[opening.axis] <= Math.max(from[opening.axis], to[opening.axis]) + EPS)
      .sort((a, b) => dot(vector(from, a.center), unit(vector(from, to))) -
        dot(vector(from, b.center), unit(vector(from, to))));
    // Thread the pipe through a sequence of member openings. Each later hole
    // is applied to the downstream segment created by the earlier dogleg.
    // Keep partial chains as candidates too; every geometry still goes through
    // the independent framing and clearance checker.
    let states = [network];
    for (const opening of openings) {
      const nextStates = [...states];
      for (const state of states) {
        const descendants = state.pipes.filter((candidate) => candidate.id === pipe.id || candidate.id.startsWith(`${pipe.id}.`));
        for (const descendant of descendants) {
          const candidate = offsetPipeThroughOpening(state, descendant, opening, site);
          if (candidate) {
            const alignedCandidate = attachExistingOpenings(candidate, site);
            variants.push(alignedCandidate);
            nextStates.push(alignedCandidate);
          }
        }
      }
      const seen = new Set<string>();
      states = nextStates.filter((state) => {
        const signature = state.pipes.filter((candidate) => candidate.id.startsWith(`${pipe.id}.`) || candidate.id === pipe.id)
          .map((candidate) => `${candidate.id}:${(candidate.penetrations ?? []).map((use) => use.openingId).join(",")}`)
          .sort().join("|");
        if (seen.has(signature)) return false;
        seen.add(signature);
        return true;
      });
    }
  }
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
    if (fixture.outlet === "floor" || fixture.drainOutlet.y - y.min > minimumHorizontal + EPS) return [];
    return [{ a: { min: outlet, max: outlet }, b: station, size: fixture.sizeIn ?? 2, label: `${id} branch` }];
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
  const framingProof = proveWholeBoxFramingImpossible(box, topology, input, tier);
  if (framingProof) return framingProof;
  const data = topologyData(topology);
  if (!data) return "Topology data is missing.";
  const fixtureMap = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const stationX = (id: string) => interval(box, `station.${id}.x`)!;
  const stationZ = (id: string) => interval(box, `station.${id}.z`)!;
  const stationY = (id: string) => interval(box, `station.${id}.y`)!;
  for (let index = 0; index + 1 < data.junctionOrder.length; index++) {
    const upstreamId = data.junctionOrder[index];
    const downstreamId = data.junctionOrder[index + 1];
    const maximumRunX = stationX(downstreamId).max - stationX(upstreamId).min;
    const upstreamZ = stationZ(upstreamId);
    const downstreamZ = stationZ(downstreamId);
    const maximumRunZ = Math.max(Math.abs(downstreamZ.max - upstreamZ.min), Math.abs(downstreamZ.min - upstreamZ.max));
    if (maximumRunX < -EPS || (maximumRunX <= EPS && maximumRunZ <= EPS)) {
      return `Main order ${upstreamId} to ${downstreamId} cannot advance or separate laterally in any point of this box.`;
    }
  }
  const lastStationId = data.junctionOrder.at(-1)!;
  const possibleTerminalX = input.mainDrainTerminal.point.x - stationX(lastStationId).min;
  const possibleTerminalZ = Math.max(Math.abs(input.mainDrainTerminal.point.z - stationZ(lastStationId).min),
    Math.abs(input.mainDrainTerminal.point.z - stationZ(lastStationId).max));
  if (possibleTerminalX < -EPS || (possibleTerminalX <= EPS && possibleTerminalZ <= EPS)) {
    return `Final station ${lastStationId} cannot lie upstream of or laterally separate from the main drain terminal in any point of this box.`;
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
export function searchPortNetworks(input: PortNetworkSearchInput): PortNetworkSearchResult {
  const enumeration = enumerateSharedSegmentTopologies(input.fixtures, input.maxTopologies);
  const stationTolerance = input.stationToleranceIn ?? input.coarseStepIn / 2;
  // Hole centers remain candidate points for branch and trunk stations inside
  // each topology. Do not turn their local-X (along-trunk) coordinate into a
  // forced local-Z trunk lane: in rotated frames that can place the whole
  // header on a joist centerline. `holeThreadingVariants` routes concrete
  // branches through openings after the station geometry is selected.
  const topologies = enumeration.topologies.map((topology) => makeSearchTopology(input, topology, stationTolerance));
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
  topologies.sort((left, right) => alignmentScore(left) - alignmentScore(right) || left.id.localeCompare(right.id));
  if (!topologies.length) {
    return { status: "budget_exhausted", enumeratedTopologies: 0, topologyEnumerationStatus: enumeration.status,
      stats: { boxesExamined: 0, rangesPruned: 0, candidateRoutes: 0, checkerRejected: 0, coarseBoxes: 0, refinedBoxes: 0 },
      unresolvedBoxes: 1, checkerReasons: ["No topology was evaluated."], searchTier: 0, tierSearchStats: [] };
  }
  const weights = input.costWeights ?? BASE_WEIGHTS;
  const buildFailureCounts = new Map<string, number>();
  const buildFailureExamples = new Map<string, string>();
  const recordBuildFailure = (fixtureId: string, reason: string, detail?: string) => {
    const key = `${fixtureId}:${reason}`;
    buildFailureCounts.set(key, (buildFailureCounts.get(key) ?? 0) + 1);
    if (detail && !buildFailureExamples.has(key)) buildFailureExamples.set(key, detail);
  };
  const buildFailureReport = () => Object.fromEntries([...buildFailureCounts.entries()].sort(([a], [b]) => a.localeCompare(b)));
  const buildFailureExampleReport = () => Object.fromEntries([...buildFailureExamples.entries()].sort(([a], [b]) => a.localeCompare(b)));
  const materializeCandidate = (box: RangeBox, topology: SearchTopology): PortNetwork | null => {
      const data = topologyData(topology);
      const candidate = data ? buildCandidate(input, data, box, recordBuildFailure) : null;
      if (!data) recordBuildFailure("network", "missing-topology-data");
      return candidate ? attachExistingOpenings(worldNetwork(candidate, input.frame), input.site) : null;
  };
  const verify = (network: PortNetwork) => {
      const checked = checkPortNetwork(network, input.site);
      const wetAirPath = checked.needsReview.filter((finding) => finding.rule === "wet-vent air path");
      const reasons = [
        ...checked.violations.map((finding) => `${finding.rule}${finding.objectId ? `@${finding.objectId}` : ""}`),
        ...wetAirPath.map((finding) => `${finding.rule}${finding.objectId ? `@${finding.objectId}` : ""}`),
      ];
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
        : tierResult.status === "budget_exhausted" ? tierResult.checkerReasons
          : tierResult.status === "feasible" ? tierResult.verification.reasons ?? [] : [];
  const runTier = (tier: 0 | 1 | 2, stage?: "single-change" | "two-change" | "joist-bore"):
    BoundedSearchResult<PortNetwork> => searchBoundedRanges(topologies, {
    coarseStepIn: input.coarseStepIn, finalStepIn: 0.25, maxBoxes: input.maxBoxes,
  }, {
    proveImpossible: (box, topology) => proveCandidateBoxImpossible(box, topology, input, tier),
    materialize: materializeCandidate,
    materializeAlternatives: (box, topology) => {
      const candidate = materializeCandidate(box, topology);
      if (!candidate) return [];
      const geometries = [candidate, ...holeThreadingVariants(candidate, input.site)];
      if (tier === 0) return geometries;
      if (tier === 1 && stage === "two-change") {
        return geometries.flatMap((geometry) => twoModificationVariants(geometry, input.site, weights));
      }
      return geometries.flatMap((geometry) => proposedOpeningVariants(geometry, input.site, tier, weights));
    },
    verify,
  });
  const completeAtTier = (result: BoundedSearchResult<PortNetwork>): boolean =>
    result.status === "infeasible" && enumeration.status === "complete";
  const toBudgetExhausted = (result: BoundedSearchResult<PortNetwork>) => ({
    status: "budget_exhausted" as const,
    stats: result.stats,
    unresolvedBoxes: Math.max(1, result.status === "budget_exhausted" ? result.unresolvedBoxes : enumeration.omittedAtLeast),
    checkerReasons: result.status === "infeasible" ? result.blockingReasons
      : result.status === "unsupported" ? result.unsupportedRules : result.status === "budget_exhausted" ? result.checkerReasons : [],
  });
  const finish = (result: BoundedSearchResult<PortNetwork>, tier: 0 | 1 | 2): PortNetworkSearchResult => {
    const finalResult = enumeration.status === "budget_exhausted" &&
      (result.status === "infeasible" || result.status === "unsupported")
      ? toBudgetExhausted(result) : result;
    return { ...finalResult,
      ...(finalResult.status === "feasible" ? { estimatedCost: estimatePortNetworkCost(finalResult.route, weights) } : {}),
      enumeratedTopologies: enumeration.topologies.length,
      topologyEnumerationStatus: enumeration.status,
      searchTier: tier,
      tierSearchStats: [...tierSearchStats],
      buildFailureCounts: buildFailureReport(),
      buildFailureExamples: buildFailureExampleReport(),
    } as PortNetworkSearchResult;
  };

  let result = runTier(0);
  tierSearchStats.push({ tier: 0, status: result.status, stats: result.stats,
    blockingReasons: reasonsForTier(result) });
  if (!completeAtTier(result) || !input.site) return finish(result, 0);
  result = runTier(1, "single-change");
  tierSearchStats.push({ tier: 1, stage: "single-change", status: result.status, stats: result.stats,
    blockingReasons: reasonsForTier(result) });
  if (!completeAtTier(result)) return finish(result, 1);
  result = runTier(1, "two-change");
  tierSearchStats.push({ tier: 1, stage: "two-change", status: result.status, stats: result.stats,
    blockingReasons: reasonsForTier(result) });
  if (!completeAtTier(result)) return finish(result, 1);
  result = runTier(2, "joist-bore");
  tierSearchStats.push({ tier: 2, stage: "joist-bore", status: result.status, stats: result.stats,
    blockingReasons: reasonsForTier(result) });
  return finish(result, 2);
}
