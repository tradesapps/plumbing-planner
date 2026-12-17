import { searchBoundedRanges, type BoundedSearchResult, type RangeBox, type SearchTopology } from "./bounded-search";
import { checkPortNetwork, type NetworkFitting, type NetworkPipeService, type NetworkPort, type PortNetwork, type PortPoint } from "./port-network-checker";
import { enumerateSharedSegmentTopologies, type SharedFixtureInput, type SharedSegmentTopology } from "./shared-segment-topologies";

const MIN_GRADE = 1 / 48;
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
}

export type PortNetworkSearchResult = BoundedSearchResult<PortNetwork> & {
  enumeratedTopologies: number;
  topologyEnumerationStatus: "complete" | "budget_exhausted";
};

type CandidateData = SharedSegmentTopology;

function vector(from: PortPoint, to: PortPoint): PortPoint {
  return { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
}
function length(v: PortPoint): number { return Math.hypot(v.x, v.y, v.z); }
function unit(v: PortPoint): PortPoint {
  const magnitude = length(v);
  return { x: v.x / magnitude, y: v.y / magnitude, z: v.z / magnitude };
}
function opposite(v: PortPoint): PortPoint { return { x: -v.x, y: -v.y, z: -v.z }; }
function samePoint(a: PortPoint, b: PortPoint): boolean {
  return length(vector(a, b)) <= EPS;
}

function pointPort(id: string, componentId: string, role: string, point: PortPoint, axis: PortPoint): NetworkPort {
  return { id, componentId, role, point: { ...point }, axis: unit(axis) };
}

function topologyData(topology: SearchTopology): CandidateData | undefined {
  return topology.data as CandidateData | undefined;
}

function stationPoint(fixtureId: string, box: RangeBox): PortPoint | undefined {
  const x = box[`station.${fixtureId}.x`];
  const y = box[`station.${fixtureId}.y`];
  if (!x || !y) return undefined;
  return { x: (x.min + x.max) / 2, y: (y.min + y.max) / 2, z: 0 };
}

function interval(box: RangeBox, id: string): { min: number; max: number } | undefined {
  return box[id];
}

function buildCandidate(
  input: PortNetworkSearchInput,
  topology: CandidateData,
  box: RangeBox,
): PortNetwork | null {
  const fixtures = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const stations = new Map<string, PortPoint>();
  for (const id of topology.junctionOrder) {
    const fixture = fixtures.get(id);
    const point = fixture && stationPoint(id, box);
    if (!fixture || !point || !Number.isFinite(fixture.drainOutlet.x) || !Number.isFinite(fixture.drainOutlet.y) ||
        !Number.isFinite(fixture.drainOutlet.z) || !Number.isFinite(fixture.floodRimElevationIn)) return null;
    stations.set(id, point);
  }
  const orderedStations = topology.junctionOrder.map((id) => stations.get(id)!);
  if (orderedStations.some((point, index) => index > 0 && point.x <= orderedStations[index - 1].x + EPS) ||
      input.mainDrainTerminal.point.x <= orderedStations.at(-1)!.x + EPS) return null;
  const gradePasses = (from: PortPoint, to: PortPoint): boolean => {
    const horizontal = Math.hypot(to.x - from.x, to.z - from.z);
    const fall = from.y - to.y;
    return horizontal > EPS && fall > EPS && fall + EPS >= horizontal * MIN_GRADE && fall <= horizontal + EPS;
  };
  for (const id of topology.junctionOrder) {
    const fixture = fixtures.get(id)!;
    const point = stations.get(id)!;
    const horizontal = Math.hypot(point.x - fixture.drainOutlet.x, point.z - fixture.drainOutlet.z);
    const angle = Math.acos(Math.max(-1, Math.min(1, Math.abs(point.x - fixture.drainOutlet.x) / horizontal))) * 180 / Math.PI;
    if (!gradePasses(fixture.drainOutlet, point) || angle < 40 - EPS || angle > 50 + EPS) return null;
  }
  const mainPoints = [
    { x: orderedStations[0].x - 12, y: orderedStations[0].y + 0.25, z: orderedStations[0].z },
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

  const wyePorts = new Map<string, { runIn: NetworkPort; runOut: NetworkPort; branch: NetworkPort }>();
  for (const id of topology.junctionOrder) {
    const point = stations.get(id)!;
    const fixture = fixtures.get(id)!;
    const branch = unit(vector(point, fixture.drainOutlet));
    const fittingId = `wye.${id}`;
    const runIn = put(pointPort(`${fittingId}.run-in`, fittingId, "run-in", point, { x: -1, y: 0, z: 0 }));
    const runOut = put(pointPort(`${fittingId}.run-out`, fittingId, "run-out", point, { x: 1, y: 0, z: 0 }));
    const branchPort = put(pointPort(`${fittingId}.branch`, fittingId, "branch-in", point, branch));
    fittings.push({ id: fittingId, type: "wye", ports: [
      { portId: runIn.id, role: "run-in" }, { portId: runOut.id, role: "run-out" }, { portId: branchPort.id, role: "branch-in" },
    ] });
    wyePorts.set(id, { runIn, runOut, branch: branchPort });

    const mode = topology.ventModes[id];
    let airPortId = branchPort.id;
    const outlet = put(pointPort(`${id}.outlet`, id, "drain", fixture.drainOutlet, opposite(branch)));
    if (mode === "dry") {
      const takeoffId = `takeoff.${id}`;
      const takeoffCenter = {
        x: (fixture.drainOutlet.x + point.x) / 2,
        y: (fixture.drainOutlet.y + point.y) / 2,
        z: (fixture.drainOutlet.z + point.z) / 2,
      };
      const drainIn = put(pointPort(`${takeoffId}.drain-in`, takeoffId, "drain-in", takeoffCenter, branch));
      const drainOut = put(pointPort(`${takeoffId}.drain-out`, takeoffId, "drain-out", takeoffCenter, opposite(branch)));
      const ventPoint = { ...takeoffCenter, y: takeoffCenter.y + 0.125 };
      const vent = put(pointPort(`${takeoffId}.vent`, takeoffId, "vent", ventPoint, { x: 0, y: 1, z: 0 }));
      fittings.push({ id: takeoffId, type: "vent-takeoff", ports: [
        { portId: drainIn.id, role: "drain-in" }, { portId: drainOut.id, role: "drain-out" }, { portId: vent.id, role: "vent" },
      ] });
      const first = addPipe(`arm.${id}.upstream`, fixture.drainOutlet, takeoffCenter, "drain", fixture.sizeIn ?? 2);
      const second = addPipe(`arm.${id}.downstream`, takeoffCenter, point, "drain", fixture.sizeIn ?? 2);
      if (!first || !second) return null;
      connect(outlet, first.fromPort);
      connect(first.toPort, drainIn);
      connect(drainOut, second.fromPort);
      connect(second.toPort, branchPort);
      airPortId = vent.id;
    } else {
      const arm = addPipe(`arm.${id}`, fixture.drainOutlet, point, "drain", fixture.sizeIn ?? 2);
      if (!arm) return null;
      connect(outlet, arm.fromPort);
      connect(arm.toPort, branchPort);
    }
    networkFixtures.push({ id, type: fixture.kind, kind: fixture.kind, drainPortId: outlet.id, airPortId,
      ventMode: mode, floodRimElevationIn: fixture.floodRimElevationIn });
  }

  const firstId = topology.junctionOrder[0];
  const firstStation = stations.get(firstId)!;
  const sourcePoint = { x: firstStation.x - 12, y: firstStation.y + 0.25, z: firstStation.z };
  const sourceDirection = unit(vector(sourcePoint, firstStation));
  const source = put(pointPort("main.source", "main-source", "drain", sourcePoint, sourceDirection));
  const inlet = addPipe("main.upstream", sourcePoint, firstStation, "drain", input.mainDrainTerminal.sizeIn);
  if (!inlet) return null;
  connect(source, inlet.fromPort);
  connect(inlet.toPort, wyePorts.get(firstId)!.runIn);
  for (let index = 0; index < topology.junctionOrder.length; index++) {
    const id = topology.junctionOrder[index];
    const from = stations.get(id)!;
    const to = index + 1 < topology.junctionOrder.length
      ? stations.get(topology.junctionOrder[index + 1])!
      : input.mainDrainTerminal.point;
    // Only the segment immediately downstream of a wet branch is wet-vented.
    // A later dry-vented washer can join after that shared section without
    // having its discharge classified as entering the wet segment.
    const service: NetworkPipeService = topology.ventModes[id] === "wet" ? "wet-vent" : "drain";
    const trunk = addPipe(`main.${id}.downstream`, from, to, service, input.mainDrainTerminal.sizeIn);
    if (!trunk) return null;
    connect(wyePorts.get(id)!.runOut, trunk.fromPort);
    if (index + 1 < topology.junctionOrder.length) connect(trunk.toPort, wyePorts.get(topology.junctionOrder[index + 1])!.runIn);
    else {
      const terminal = put(pointPort("main.terminal", "main-terminal", "drain", input.mainDrainTerminal.point, opposite(unit(vector(from, to)))));
      connect(trunk.toPort, terminal);
    }
  }

  const dryIds = topology.junctionOrder.filter((id) => topology.ventModes[id] === "dry");
  const headerY = Math.max(...input.fixtures.map((fixture) => fixture.floodRimElevationIn), input.ventStackTerminal.y);
  if (dryIds.length === 1) {
    const fixture = fixtures.get(dryIds[0])!;
    const takeoff = ports.find((port) => port.id === `takeoff.${fixture.id}.vent`)!;
    const end = input.ventStackTerminal;
    const rise = end.y - takeoff.point.y;
    const horizontal = Math.hypot(end.x - takeoff.point.x, end.z - takeoff.point.z);
    if (end.y <= fixture.floodRimElevationIn + EPS || rise + EPS < horizontal) return null;
    const ventPipe = addPipe(`dry-vent.${fixture.id}`, takeoff.point, end, "dry-vent", 1.5);
    if (!ventPipe) return null;
    connect(takeoff, ventPipe.fromPort);
    const stack = put(pointPort("stack.terminal", "stack-terminal", "air", end, opposite(unit(vector(takeoff.point, end)))));
    connect(ventPipe.toPort, stack);
  } else if (dryIds.length > 1) {
    const takeoffs = dryIds.map((id) => ports.find((port) => port.id === `takeoff.${id}.vent`)!);
    const baseZ = takeoffs[0].point.z - 12;
    // The candidate model uses a right-comb air tree. Each rise reaches above
    // the flood rim before its horizontal branch joins an explicit tee.
    if (takeoffs.some((takeoff, index) =>
        Math.abs(takeoff.point.z - (index === takeoffs.length - 1 ? baseZ : baseZ + 12)) > EPS ||
        (index > 0 && takeoff.point.x <= takeoffs[index - 1].point.x + EPS))) return null;
    const teePoints = takeoffs.slice(0, -1).map((takeoff) => ({ x: takeoff.point.x, y: headerY, z: baseZ }));
    for (let index = 0; index < teePoints.length; index++) {
      const point = teePoints[index];
      const id = `air-tee.${index + 1}`;
      const runIn = put(pointPort(`${id}.run-in`, id, "run-in", point, { x: -1, y: 0, z: 0 }));
      const runOut = put(pointPort(`${id}.run-out`, id, "run-out", point, { x: 1, y: 0, z: 0 }));
      const branch = put(pointPort(`${id}.branch`, id, "branch-in", point, { x: 0, y: 0, z: 1 }));
      fittings.push({ id, type: "tee", ports: [
        { portId: runIn.id, role: "run-in" }, { portId: runOut.id, role: "run-out" }, { portId: branch.id, role: "branch-in" },
      ] });
      const takeoff = takeoffs[index];
      const top = { x: takeoff.point.x, y: headerY, z: takeoff.point.z };
      const rise = addPipe(`dry-rise.${dryIds[index]}`, takeoff.point, top, "dry-vent", 1.5);
      if (!rise) return null;
      connect(takeoff, rise.fromPort);
      const elbowId = `dry-elbow.${dryIds[index]}`;
      const elbowIn = put(pointPort(`${elbowId}.in`, elbowId, "in", top, { x: 0, y: -1, z: 0 }));
      const elbowOut = put(pointPort(`${elbowId}.out`, elbowId, "out", top, { x: 0, y: 0, z: -1 }));
      fittings.push({ id: elbowId, type: "elbow", ports: [
        { portId: elbowIn.id, role: "in" }, { portId: elbowOut.id, role: "out" },
      ] });
      connect(rise.toPort, elbowIn);
      const lateral = addPipe(`air-lateral.${dryIds[index]}`, point, top, "dry-vent", 1.5);
      if (!lateral) return null;
      connect(branch, lateral.fromPort);
      connect(lateral.toPort, elbowOut);
    }
    for (let index = 0; index + 1 < teePoints.length; index++) {
      const leftOut = ports.find((port) => port.id === `air-tee.${index + 1}.run-out`)!;
      const rightIn = ports.find((port) => port.id === `air-tee.${index + 2}.run-in`)!;
      const header = addPipe(`air-header.${index + 1}`, leftOut.point, rightIn.point, "dry-vent", 1.5);
      if (!header) return null;
      connect(leftOut, header.fromPort);
      connect(header.toPort, rightIn);
    }
    const lastTeePoint = teePoints.at(-1)!;
    const lastTeeOut = ports.find((port) => port.id === `air-tee.${teePoints.length}.run-out`)!;
    const lastTop = { x: takeoffs.at(-1)!.point.x, y: headerY, z: baseZ };
    if (Math.abs(lastTop.z - lastTeeOut.point.z) > EPS || lastTop.x <= lastTeePoint.x + EPS) return null;
    const finalElbowId = `dry-elbow.${dryIds.at(-1)}`;
    const finalIn = put(pointPort(`${finalElbowId}.in`, finalElbowId, "in", lastTop, { x: 0, y: -1, z: 0 }));
    const finalOut = put(pointPort(`${finalElbowId}.out`, finalElbowId, "out", lastTop, { x: -1, y: 0, z: 0 }));
    fittings.push({ id: finalElbowId, type: "elbow", ports: [
      { portId: finalIn.id, role: "in" }, { portId: finalOut.id, role: "out" },
    ] });
    const finalRise = addPipe(`dry-rise.${dryIds.at(-1)}`, takeoffs.at(-1)!.point, lastTop, "dry-vent", 1.5);
    const finalHeader = addPipe("air-header.final", lastTeeOut.point, lastTop, "dry-vent", 1.5);
    if (!finalRise || !finalHeader) return null;
    connect(takeoffs.at(-1)!, finalRise.fromPort);
    connect(finalRise.toPort, finalIn);
    connect(finalOut, finalHeader.toPort);
    connect(lastTeeOut, finalHeader.fromPort);

    const rootPoint = { x: teePoints[0].x - 6, y: headerY, z: baseZ };
    if (!samePoint(rootPoint, input.ventStackTerminal)) return null;
    const rootTeeIn = ports.find((port) => port.id === "air-tee.1.run-in")!;
    const stack = put(pointPort("stack.terminal", "stack-terminal", "air", rootPoint, { x: 1, y: 0, z: 0 }));
    const stackPipe = addPipe("air-stack-connection", rootPoint, rootTeeIn.point, "dry-vent", 1.5);
    if (!stackPipe) return null;
    connect(stack, stackPipe.fromPort);
    connect(stackPipe.toPort, rootTeeIn);
  }

  return { ports, pipes, fittings, connections, fixtures: networkFixtures,
    terminals: { drainPortId: "main.terminal", airPortId: "stack.terminal", upstreamDrainPortId: "main.source" } };
}

function makeSearchTopology(fixtureInputs: SharedFixtureInput[], topology: CandidateData, tolerance: number): SearchTopology {
  return {
    id: topology.id,
    data: topology,
    dimensions: topology.junctionOrder.flatMap((id) => {
      const fixture = fixtureInputs.find((entry) => entry.id === id)!;
      const targetX = fixture.drainOutlet.x + Math.abs(fixture.drainOutlet.z);
      const targetY = fixture.drainOutlet.y - 0.25;
      return [
        { id: `station.${id}.x`, phase: "backbone" as const, ranges: [{ min: targetX - tolerance, max: targetX + tolerance }] },
        { id: `station.${id}.y`, phase: "backbone" as const, ranges: [{ min: targetY - 0.25, max: targetY + 0.25 }] },
      ];
    }),
  };
}

function proveCandidateBoxImpossible(box: RangeBox, topology: SearchTopology, input: PortNetworkSearchInput): string | undefined {
  const data = topologyData(topology);
  if (!data) return "Topology data is missing.";
  const fixtureMap = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const stationX = (id: string) => interval(box, `station.${id}.x`)!;
  const stationY = (id: string) => interval(box, `station.${id}.y`)!;
  for (const id of data.junctionOrder) {
    const fixture = fixtureMap.get(id)!;
    const x = stationX(id);
    const y = stationY(id);
    const nearestDx = x.max < fixture.drainOutlet.x ? fixture.drainOutlet.x - x.max
      : x.min > fixture.drainOutlet.x ? x.min - fixture.drainOutlet.x : 0;
    const horizontalRun = Math.hypot(nearestDx, fixture.drainOutlet.z);
    const maximumFall = fixture.drainOutlet.y - y.min;
    const requiredFall = horizontalRun * MIN_GRADE;
    if (maximumFall + EPS < requiredFall) {
      return `${id} branch has at most ${maximumFall.toFixed(3)} in fall; ${requiredFall.toFixed(3)} in is required at UPC 708.1 grade.`;
    }
  }
  for (let index = 0; index + 1 < data.junctionOrder.length; index++) {
    const upstreamId = data.junctionOrder[index];
    const downstreamId = data.junctionOrder[index + 1];
    const run = Math.max(0, stationX(downstreamId).min - stationX(upstreamId).max);
    const fall = stationY(upstreamId).max - stationY(downstreamId).min;
    if (fall + EPS < run * MIN_GRADE) {
      return `Main segment ${upstreamId} to ${downstreamId} has at most ${fall.toFixed(3)} in fall; ${ (run * MIN_GRADE).toFixed(3)} in is required at UPC 708.1 grade.`;
    }
  }
  const lastId = data.junctionOrder.at(-1)!;
  const terminalRun = Math.max(0, input.mainDrainTerminal.point.x - stationX(lastId).max);
  const terminalFall = stationY(lastId).max - input.mainDrainTerminal.point.y;
  if (terminalFall + EPS < terminalRun * MIN_GRADE) {
    return `Main segment ${lastId} to drain terminal has at most ${terminalFall.toFixed(3)} in fall; ${(terminalRun * MIN_GRADE).toFixed(3)} in is required at UPC 708.1 grade.`;
  }
  return undefined;
}

/** Search the ordered trunk candidate family; the final oracle is the independent port checker. */
export function searchPortNetworks(input: PortNetworkSearchInput): PortNetworkSearchResult {
  const enumeration = enumerateSharedSegmentTopologies(input.fixtures, input.maxTopologies);
  const topologies = enumeration.topologies.map((topology) => makeSearchTopology(input.fixtures, topology, input.stationToleranceIn ?? 0.5));
  if (!topologies.length) {
    return { status: "budget_exhausted", enumeratedTopologies: 0, topologyEnumerationStatus: enumeration.status,
      stats: { boxesExamined: 0, rangesPruned: 0, candidateRoutes: 0, checkerRejected: 0, coarseBoxes: 0, refinedBoxes: 0 },
      unresolvedBoxes: 1, checkerReasons: ["No topology was evaluated."] };
  }
  const result = searchBoundedRanges(topologies, { coarseStepIn: input.coarseStepIn, finalStepIn: 0.25, maxBoxes: input.maxBoxes }, {
    proveImpossible: (box, topology) => proveCandidateBoxImpossible(box, topology, input),
    materialize: (box, topology) => {
      const data = topologyData(topology);
      return data ? buildCandidate(input, data, box) : null;
    },
    verify: (network) => {
      const checked = checkPortNetwork(network);
      const reasons = checked.violations.map((finding) => `${finding.rule}${finding.objectId ? `@${finding.objectId}` : ""}`);
      return {
        accepted: checked.violations.length === 0 && checked.unsupportedRules.length === 0,
        status: checked.status === "screened" || checked.status === "needs_review" ? checked.status : undefined,
        reasons: [...reasons, ...checked.unsupportedRules],
        warnings: checked.needsReview.map((finding) => `${finding.rule}${finding.objectId ? `@${finding.objectId}` : ""}`),
      };
    },
  });
  if (enumeration.status === "budget_exhausted" && result.status === "infeasible") {
    return { status: "budget_exhausted", stats: result.stats, unresolvedBoxes: Math.max(1, enumeration.omittedAtLeast),
      checkerReasons: result.blockingReasons, enumeratedTopologies: enumeration.topologies.length,
      topologyEnumerationStatus: enumeration.status };
  }
  return { ...result, enumeratedTopologies: enumeration.topologies.length, topologyEnumerationStatus: enumeration.status };
}
