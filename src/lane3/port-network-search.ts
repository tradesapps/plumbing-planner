import { searchBoundedRanges, type BoundedSearchResult, type RangeBox, type SearchTopology } from "./bounded-search";
import { checkPortNetwork, type NetworkFitting, type NetworkPipeService, type NetworkPort, type PortNetwork, type PortPoint } from "./port-network-checker";
import { enumerateSharedSegmentTopologies, type SharedFixtureInput, type SharedSegmentTopology } from "./shared-segment-topologies";

const MIN_GRADE = 1 / 48;
const FINAL_STEP_IN = 0.25;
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
function samePoint(a: PortPoint, b: PortPoint): boolean { return length(vector(a, b)) <= EPS; }
function pointPort(id: string, componentId: string, role: string, point: PortPoint, axis: PortPoint): NetworkPort {
  return { id, componentId, role, point: { ...point }, axis: unit(axis) };
}

function topologyData(topology: SearchTopology): CandidateData | undefined {
  return topology.data as CandidateData | undefined;
}

function interval(box: RangeBox, id: string): { min: number; max: number } | undefined {
  return box[id];
}

function candidateStations(
  input: PortNetworkSearchInput,
  topology: CandidateData,
  box: RangeBox,
): Map<string, PortPoint> | undefined {
  const fixtures = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const stations = new Map<string, PortPoint>();
  for (let index = topology.junctionOrder.length - 1; index >= 0; index--) {
    const id = topology.junctionOrder[index];
    const fixture = fixtures.get(id);
    const xRange = interval(box, `station.${id}.x`);
    const yRange = interval(box, `station.${id}.y`);
    if (!fixture || !xRange || !yRange) return undefined;
    const x = (xRange.min + xRange.max) / 2;
    const horizontal = Math.hypot(x - fixture.drainOutlet.x, fixture.drainOutlet.z);
    if (!Number.isFinite(horizontal) || horizontal <= EPS) return undefined;
    const minimumFall = horizontal * MIN_GRADE;
    const maximumFall = horizontal;
    const branchMinimumY = fixture.drainOutlet.y - maximumFall;
    const branchMaximumY = fixture.drainOutlet.y - minimumFall;
    const downstream = index + 1 < topology.junctionOrder.length
      ? stations.get(topology.junctionOrder[index + 1])!
      : input.mainDrainTerminal.point;
    const minimumTrunkY = downstream.y + Math.max(0, downstream.x - x) * MIN_GRADE;
    const desiredY = Math.min(branchMaximumY, Math.max(branchMinimumY, minimumTrunkY));
    const y = Math.max(yRange.min, Math.min(yRange.max, desiredY));
    if (y < branchMinimumY - EPS || y > branchMaximumY + EPS || y + EPS < minimumTrunkY) return undefined;
    stations.set(id, { x, y, z: 0 });
  }
  return stations;
}

function buildCandidate(
  input: PortNetworkSearchInput,
  topology: CandidateData,
  box: RangeBox,
): PortNetwork | null {
  const fixtures = new Map(input.fixtures.map((fixture) => [fixture.id, fixture]));
  const stations = candidateStations(input, topology, box);
  if (!stations) return null;
  for (const fixture of input.fixtures) {
    if (!Number.isFinite(fixture.drainOutlet.x) || !Number.isFinite(fixture.drainOutlet.y) ||
        !Number.isFinite(fixture.drainOutlet.z) || !Number.isFinite(fixture.floodRimElevationIn)) return null;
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
  const firstFixture = fixtures.get(topology.junctionOrder[0])!;
  const sourceRun = Math.hypot(orderedStations[0].x - firstFixture.drainOutlet.x,
    orderedStations[0].z - firstFixture.drainOutlet.z);
  if (sourceRun <= EPS) return null;
  const sourcePoint = { x: orderedStations[0].x - sourceRun, y: orderedStations[0].y + sourceRun * MIN_GRADE, z: orderedStations[0].z };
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

  const wyePorts = new Map<string, { runIn: NetworkPort; runOut: NetworkPort; branch: NetworkPort }>();
  for (let fixtureIndex = 0; fixtureIndex < topology.junctionOrder.length; fixtureIndex++) {
    const id = topology.junctionOrder[fixtureIndex];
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
    const nextId = topology.junctionOrder[fixtureIndex + 1];
    const sharedVentService: NetworkPipeService = nextId && topology.ventModes[nextId] === "wet" ? "wet-vent" : "drain";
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
      const second = addPipe(`arm.${id}.downstream`, takeoffCenter, point, sharedVentService, fixture.sizeIn ?? 2);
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
    const nextId = topology.junctionOrder[index + 1];
    // The trunk segment before each wet branch carries air from the upstream
    // dry vent as well as drainage. Segments after the final wet tie-in remain
    // ordinary drainage, so a later dry-vented washer can join downstream.
    const service: NetworkPipeService = nextId && topology.ventModes[nextId] === "wet" ? "wet-vent" : "drain";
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
  if (dryIds.length) {
    const headerY = Math.max(
      input.ventStackTerminal.y,
      ...input.fixtures.map((fixture) => fixture.floodRimElevationIn + FINAL_STEP_IN),
    );
    const takeoffs = new Map(dryIds.map((id) => [id,
      ports.find((port) => port.id === `takeoff.${id}.vent`)!,
    ]));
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
          branchAxis = { x: 0, y: -1, z: 0 };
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
    const stackTerminal = put(pointPort("stack.terminal", "stack-terminal", "air", input.ventStackTerminal,
      input.ventStackTerminal.y < headerY - EPS ? { x: 0, y: 1, z: 0 } :
        opposite(stackJunction.branch?.axis ?? stackJunction.inlet!.axis)));
    if (input.ventStackTerminal.y < headerY - EPS) {
      const rise = addPipe("air-stack-rise", input.ventStackTerminal, stackNode.point, "dry-vent", 1.5);
      if (!rise) return null;
      connect(stackTerminal, rise.fromPort);
      connect(rise.toPort, stackJunction.branch ?? stackJunction.inlet!);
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
  return {
    id: topology.id,
    data: topology,
    dimensions: topology.junctionOrder.flatMap((id) => {
      const fixture = input.fixtures.find((entry) => entry.id === id)!;
      const targetX = fixture.drainOutlet.x + Math.abs(fixture.drainOutlet.z);
      const xRange = { min: targetX - tolerance, max: targetX + tolerance };
      const nearestDx = xRange.min > fixture.drainOutlet.x ? xRange.min - fixture.drainOutlet.x
        : xRange.max < fixture.drainOutlet.x ? fixture.drainOutlet.x - xRange.max : 0;
      const farthestDx = Math.max(Math.abs(xRange.min - fixture.drainOutlet.x), Math.abs(xRange.max - fixture.drainOutlet.x));
      const minimumHorizontal = Math.hypot(nearestDx, fixture.drainOutlet.z);
      const maximumHorizontal = Math.hypot(farthestDx, fixture.drainOutlet.z);
      const branchMinimumY = fixture.drainOutlet.y - maximumHorizontal;
      const branchMaximumY = fixture.drainOutlet.y - minimumHorizontal * MIN_GRADE;
      const minimumRunToTerminal = Math.max(0, input.mainDrainTerminal.point.x - xRange.max);
      const yMinimum = Math.max(branchMinimumY,
        input.mainDrainTerminal.point.y + minimumRunToTerminal * MIN_GRADE);
      const yMaximum = branchMaximumY;
      return [
        { id: `station.${id}.x`, phase: "backbone" as const, ranges: [xRange] },
        { id: `station.${id}.y`, phase: "backbone" as const,
          ranges: [{ min: yMinimum <= yMaximum ? yMinimum : yMaximum, max: yMaximum }] },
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
  const stationTolerance = input.stationToleranceIn ?? input.coarseStepIn / 2;
  const topologies = enumeration.topologies.map((topology) => makeSearchTopology(input, topology, stationTolerance));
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
    },
  });
  if (enumeration.status === "budget_exhausted" &&
      (result.status === "infeasible" || result.status === "unsupported")) {
    const checkerReasons = result.status === "infeasible"
      ? result.blockingReasons
      : result.unsupportedRules;
    return { status: "budget_exhausted", stats: result.stats, unresolvedBoxes: Math.max(1, enumeration.omittedAtLeast),
      checkerReasons, enumeratedTopologies: enumeration.topologies.length,
      topologyEnumerationStatus: enumeration.status };
  }
  return { ...result, enumeratedTopologies: enumeration.topologies.length, topologyEnumerationStatus: enumeration.status };
}
