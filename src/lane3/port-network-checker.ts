import { checkUPC708Grade, type Grade708Context } from "./upc/grade-708";

export interface PortPoint {
  x: number;
  y: number;
  z: number;
}

export interface NetworkPort {
  id: string;
  componentId: string;
  role: string;
  point: PortPoint;
  /** Unit vector pointing outward from the component at this port. */
  axis: PortPoint;
}

export type NetworkPipeService = "drain" | "dry-vent" | "wet-vent";

export interface NetworkPipe {
  id: string;
  fromPortId: string;
  toPortId: string;
  sizeIn: number;
  service: NetworkPipeService;
  /** Required for drain and wet-vent pipes; directed with drainage flow. */
  drainFlow?: [string, string];
}

export interface NetworkFitting {
  id: string;
  type: "wye" | "vent-takeoff" | "elbow" | "tee";
  ports: { portId: string; role: string }[];
}

export interface NetworkConnection {
  aPortId: string;
  bPortId: string;
}

export interface NetworkFixture {
  id: string;
  type: string;
  /** Explicit fixture class used for code rules that depend on fixture kind. */
  kind: "lavatory" | "water-closet" | "shower" | "clothes-washer" | "other";
  drainPortId: string;
  airPortId: string;
  ventMode: "dry" | "wet";
  floodRimElevationIn: number;
}

export interface PortNetwork {
  ports: NetworkPort[];
  pipes: NetworkPipe[];
  fittings: NetworkFitting[];
  /** Physical port-to-port joints; coordinates and opposing axes are checked. */
  connections: NetworkConnection[];
  fixtures: NetworkFixture[];
  terminals: { drainPortId: string; airPortId: string; upstreamDrainPortId?: string };
  /** Both facts are required before UPC 708.1 permits 1/8 in/ft on 4-inch-plus pipe. */
  grade708Exception?: Grade708Context;
}

export interface PortNetworkFinding {
  rule: string;
  objectId?: string;
  severity: "violation" | "warning" | "needs_review";
  message: string;
  measured?: number;
  required?: number;
}

export interface DerivedPortGraphs {
  /** Directed from upstream to downstream; shared wet-vent pipes appear here. */
  drain: Array<[string, string]>;
  /** Undirected in use; dry vents and wet-vent pipes appear here. */
  air: Array<[string, string]>;
}

export interface PortNetworkCheck {
  status: "screened" | "rejected" | "needs_review" | "unsupported";
  violations: PortNetworkFinding[];
  warnings: PortNetworkFinding[];
  needsReview: PortNetworkFinding[];
  unsupportedRules: string[];
  graphs: DerivedPortGraphs;
}

const EPS = 1e-7;
const AIR_FLOOR_RIM_CLEARANCE_IN = 0;

function finitePoint(point: PortPoint): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z);
}

function length(vector: PortPoint): number {
  return Math.hypot(vector.x, vector.y, vector.z);
}

function dot(a: PortPoint, b: PortPoint): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function normalized(vector: PortPoint): PortPoint {
  const magnitude = length(vector);
  return { x: vector.x / magnitude, y: vector.y / magnitude, z: vector.z / magnitude };
}

function samePoint(a: PortPoint, b: PortPoint): boolean {
  return length({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }) <= EPS;
}

function connected(graph: Map<string, Set<string>>, start: string, target: string): boolean {
  const pending = [start];
  const visited = new Set<string>();
  while (pending.length) {
    const current = pending.pop()!;
    if (current === target) return true;
    if (visited.has(current)) continue;
    visited.add(current);
    pending.push(...(graph.get(current) ?? []));
  }
  return false;
}

/**
 * Independently derive service graphs from physical ports, pipe service, and
 * fitting passages. This module consumes serialized geometry only and imports
 * no candidate-generation or router code.
 */
export function checkPortNetwork(network: PortNetwork): PortNetworkCheck {
  const violations: PortNetworkFinding[] = [];
  const warnings: PortNetworkFinding[] = [];
  const needsReview: PortNetworkFinding[] = [];
  const unsupportedRules: string[] = [];
  const fail = (rule: string, message: string, objectId?: string, measured?: number, required?: number) =>
    violations.push({ rule, message, objectId, measured, required, severity: "violation" });
  const warn = (rule: string, message: string, objectId?: string, measured?: number, required?: number) =>
    warnings.push({ rule, message, objectId, measured, required, severity: "warning" });
  const review = (rule: string, message: string, objectId?: string) =>
    needsReview.push({ rule, message, objectId, severity: "needs_review" });
  const emptyGraphs: DerivedPortGraphs = { drain: [], air: [] };

  if (!network || !Array.isArray(network.ports) || !Array.isArray(network.pipes) ||
      !Array.isArray(network.fittings) || !Array.isArray(network.connections) || !Array.isArray(network.fixtures) ||
      !network.terminals) {
    fail("port network format", "A port network needs ports, pipes, fittings, physical connections, and fixtures.");
    return { status: "rejected", violations, warnings, needsReview, unsupportedRules, graphs: emptyGraphs };
  }

  if (network.ports.some((entry) => !entry) || network.pipes.some((entry) => !entry) ||
      network.fittings.some((entry) => !entry || !Array.isArray(entry.ports) || entry.ports.some((port) => !port)) || network.connections.some((entry) => !entry) ||
      network.fixtures.some((entry) => !entry) || !network.terminals.drainPortId || !network.terminals.airPortId) {
    fail("port network format", "Network collections and terminal port IDs may not contain null or missing entries.");
    return { status: "rejected", violations, warnings, needsReview, unsupportedRules, graphs: emptyGraphs };
  }

  const ports = new Map<string, NetworkPort>();
  for (const port of network.ports) {
    const axisLength = port?.axis && finitePoint(port.axis) ? length(port.axis) : 0;
    if (!port || typeof port.id !== "string" || !port.id || ports.has(port.id) ||
        typeof port.componentId !== "string" || !port.componentId || typeof port.role !== "string" || !port.role ||
        !port.point || !finitePoint(port.point) || !port.axis || !finitePoint(port.axis) || axisLength < EPS || Math.abs(axisLength - 1) > 1e-3) {
      fail("port data", "Port IDs must be unique with finite points and unit outward axes.", port?.id, axisLength, 1);
      continue;
    }
    ports.set(port.id, port);
  }
  const parent = new Map([...ports.keys()].map((id) => [id, id]));
  const root = (id: string): string => {
    const up = parent.get(id);
    if (up === undefined) return id;
    if (up === id) return id;
    const value = root(up);
    parent.set(id, value);
    return value;
  };
  const union = (a: string, b: string) => {
    const rootA = root(a);
    const rootB = root(b);
    if (rootA !== rootB) parent.set(rootA, rootB);
  };
  const connectionUses = new Map<string, number>();
  for (const connection of network.connections) {
    const a = ports.get(connection?.aPortId);
    const b = ports.get(connection?.bPortId);
    if (!a || !b || a.id === b.id) {
      fail("port connection", "A physical connection must join two distinct declared ports.", connection?.aPortId);
      continue;
    }
    if (!samePoint(a.point, b.point)) {
      fail("port position", "Connected ports must occupy the same physical point.", `${a.id}/${b.id}`);
    }
    const opposingAxisDot = dot(normalized(a.axis), normalized(b.axis));
    if (opposingAxisDot > -0.9 + EPS) {
      fail("port orientation", "Connected port axes must face one another.", `${a.id}/${b.id}`, opposingAxisDot, -0.9);
    }
    connectionUses.set(a.id, (connectionUses.get(a.id) ?? 0) + 1);
    connectionUses.set(b.id, (connectionUses.get(b.id) ?? 0) + 1);
    union(a.id, b.id);
  }
  for (const port of ports.values()) {
    if (connectionUses.get(port.id) !== 1) {
      fail("port connection", "Every declared physical port must join exactly one other port.", port.id, connectionUses.get(port.id) ?? 0, 1);
    }
  }

  const pipeIds = new Set<string>();
  const drain: Array<[string, string]> = [];
  const air: Array<[string, string]> = [];
  const drainGraph = new Map<string, Set<string>>();
  const airGraph = new Map<string, Set<string>>();
  const dryRiseGraph = new Map<string, Set<string>>();
  const waterFlowEdges: Array<[string, string, string]> = [];
  const wetVentEdges: Array<[string, string, string]> = [];
  const fittingAirPassages: Array<{ type: NetworkFitting["type"]; ports: string[] }> = [];
  const addDirected = (graph: Map<string, Set<string>>, a: string, b: string) => {
    const from = root(a);
    const to = root(b);
    const next = graph.get(from) ?? new Set<string>();
    next.add(to);
    graph.set(from, next);
  };
  const addUndirected = (edges: Array<[string, string]>, graph: Map<string, Set<string>>, a: string, b: string) => {
    const from = root(a);
    const to = root(b);
    edges.push([from, to]);
    const nextFrom = graph.get(from) ?? new Set<string>();
    const nextTo = graph.get(to) ?? new Set<string>();
    nextFrom.add(to);
    nextTo.add(from);
    graph.set(from, nextFrom);
    graph.set(to, nextTo);
  };

  const endpointPortIsValid = (pipe: NetworkPipe, portId: string) => {
    const port = ports.get(portId);
    if (!port) return false;
    return port.componentId === pipe.id;
  };
  for (const pipe of network.pipes) {
    if (!pipe || !pipe.id || pipeIds.has(pipe.id) || !["drain", "dry-vent", "wet-vent"].includes(pipe.service) ||
        !Number.isFinite(pipe.sizeIn) || pipe.sizeIn <= 0 ||
        !endpointPortIsValid(pipe, pipe.fromPortId) || !endpointPortIsValid(pipe, pipe.toPortId) || pipe.fromPortId === pipe.toPortId) {
      fail("pipe data", "Pipe IDs, sizes, and endpoint ports must be valid and unique.", pipe?.id);
      continue;
    }
    pipeIds.add(pipe.id);
    const fromPoint = ports.get(pipe.fromPortId)!.point;
    const toPoint = ports.get(pipe.toPortId)!.point;
    const endpointVector = normalized({ x: toPoint.x - fromPoint.x, y: toPoint.y - fromPoint.y, z: toPoint.z - fromPoint.z });
    if (!Number.isFinite(endpointVector.x) || length({ x: toPoint.x - fromPoint.x, y: toPoint.y - fromPoint.y, z: toPoint.z - fromPoint.z }) < EPS) {
      fail("pipe port axes", "Pipe endpoints must be distinct so their axes can follow the pipe centerline.", pipe.id);
    } else {
      const fromAxisAlignment = dot(normalized(ports.get(pipe.fromPortId)!.axis), endpointVector);
      const toAxisAlignment = dot(normalized(ports.get(pipe.toPortId)!.axis), endpointVector);
      if (fromAxisAlignment > -0.99 || toAxisAlignment < 0.99) {
        fail("pipe port axes", "Pipe endpoint axes must align with the centerline and point outward from the pipe body.", pipe.id,
          Math.min(-fromAxisAlignment, toAxisAlignment), 0.99);
      }
    }
    if (pipe.service === "drain" || pipe.service === "wet-vent") {
      if (!pipe.drainFlow || pipe.drainFlow.length !== 2 ||
          new Set(pipe.drainFlow).size !== 2 ||
          !new Set([pipe.fromPortId, pipe.toPortId]).has(pipe.drainFlow[0]) ||
          !new Set([pipe.fromPortId, pipe.toPortId]).has(pipe.drainFlow[1])) {
        fail("drain direction", "Drain-carrying pipes need an explicit flow direction between their ports.", pipe.id);
      } else {
        const [upstream, downstream] = pipe.drainFlow;
        addDirected(drainGraph, upstream, downstream);
        drain.push([root(upstream), root(downstream)]);
        waterFlowEdges.push([root(upstream), root(downstream), pipe.id]);
        const upstreamPoint = ports.get(upstream)!.point;
        const downstreamPoint = ports.get(downstream)!.point;
        const grade = checkUPC708Grade({ from: upstreamPoint, to: downstreamPoint, nominalSizeIn: pipe.sizeIn }, network.grade708Exception);
        if (!grade.passes) {
          fail("minimum drain grade", "Drain-carrying pipe does not meet the UPC 708.1 minimum grade.", pipe.id, grade.actualFallIn, grade.requiredFallIn);
        }
        if (grade.horizontalRunIn > EPS && grade.actualFallIn / grade.horizontalRunIn * 12 > 0.5 + EPS) {
          warn("steep horizontal drain", "Horizontal drain slope exceeds 1/2 inch per foot.", pipe.id,
            grade.actualFallIn / grade.horizontalRunIn * 12, 0.5);
        }
        const horizontalRun = grade.horizontalRunIn;
        if (grade.actualFallIn > EPS && Math.atan2(grade.actualFallIn, horizontalRun) > Math.PI / 4 + EPS && horizontalRun > EPS) {
          fail("vertical drop representation", "A drain drop past 45 degrees must be represented as a vertical segment.", pipe.id,
            Math.atan2(grade.actualFallIn, horizontalRun) * 180 / Math.PI, 45);
        }
      }
    } else if (pipe.drainFlow !== undefined) {
      fail("drain direction", "A dry vent pipe may not declare drainage flow.", pipe.id);
    }
    if (pipe.service === "dry-vent") {
      addUndirected(air, airGraph, pipe.fromPortId, pipe.toPortId);
      addUndirected([], dryRiseGraph, pipe.fromPortId, pipe.toPortId);
    }
  }

  const serviceAtPort = new Map<string, NetworkPipeService>();
  for (const connection of network.connections) {
    const a = ports.get(connection.aPortId);
    const b = ports.get(connection.bPortId);
    if (a && b && pipeIds.has(a.componentId) && b.componentId !== a.componentId) {
      const pipe = network.pipes.find((item) => item.id === a.componentId);
      if (pipe) serviceAtPort.set(b.id, pipe.service);
    }
    if (a && b && pipeIds.has(b.componentId) && a.componentId !== b.componentId) {
      const pipe = network.pipes.find((item) => item.id === b.componentId);
      if (pipe) serviceAtPort.set(a.id, pipe.service);
    }
  }

  // A drain may pass through directly joined elbows with no pipe between
  // fittings. Track drain service by physical connection roots and propagate
  // it through each elbow before deriving directed drain paths.
  const drainFittingNodes = new Set([...serviceAtPort.entries()]
    .filter(([, service]) => service === "drain" || service === "wet-vent")
    .map(([portId]) => root(portId)));
  let elbowServiceChanged: boolean;
  do {
    elbowServiceChanged = false;
    for (const fitting of network.fittings) {
      if (fitting.type !== "elbow") continue;
      const inlet = fitting.ports.find((entry) => entry.role === "in")?.portId;
      const outlet = fitting.ports.find((entry) => entry.role === "out")?.portId;
      if (!inlet || !outlet) continue;
      const inletRoot = root(inlet);
      const outletRoot = root(outlet);
      if (drainFittingNodes.has(inletRoot) || drainFittingNodes.has(outletRoot)) {
        if (!drainFittingNodes.has(inletRoot)) {
          drainFittingNodes.add(inletRoot);
          elbowServiceChanged = true;
        }
        if (!drainFittingNodes.has(outletRoot)) {
          drainFittingNodes.add(outletRoot);
          elbowServiceChanged = true;
        }
      }
    }
  } while (elbowServiceChanged);

  const fittingIds = new Set<string>();
  const fittingPortIds = new Set<string>();
  for (const fitting of network.fittings) {
    if (!fitting || !fitting.id || fittingIds.has(fitting.id)) {
      fail("fitting data", "Fitting IDs must be non-empty and unique.", fitting?.id);
      continue;
    }
    fittingIds.add(fitting.id);
    const byRole = new Map<string, string>();
    for (const entry of fitting.ports) {
      const port = ports.get(entry.portId);
      if (!port || port.componentId !== fitting.id || !entry.role || byRole.has(entry.role) || fittingPortIds.has(entry.portId)) {
        fail("fitting ports", "Fitting ports must be unique declared ports owned by that fitting.", fitting.id);
        continue;
      }
      byRole.set(entry.role, entry.portId);
      fittingPortIds.add(entry.portId);
    }
    let drainPaths: Array<[string, string]> = [];
    let airPorts: string[] = [];
    if (fitting.type === "wye") {
      const runIn = byRole.get("run-in");
      const runOut = byRole.get("run-out");
      const branch = byRole.get("branch-in");
      if (byRole.size !== 3 || !runIn || !runOut || !branch) {
        fail("wye port roles", "A wye needs exactly run-in, run-out, and branch-in ports.", fitting.id);
        continue;
      }
      drainPaths = [[runIn, runOut], [branch, runOut]];
      fittingAirPassages.push({ type: fitting.type, ports: [runIn, runOut, branch] });
      const downstreamAxis = normalized(ports.get(runOut)!.axis);
      for (const inlet of [runIn, branch]) {
        const incomingFlow = ports.get(inlet)!.axis;
        const downstreamAlignment = -dot(normalized(incomingFlow), downstreamAxis);
        if (downstreamAlignment <= EPS) {
          fail("wye downstream orientation", "Wye inlets must direct flow toward the run-out port.", fitting.id, downstreamAlignment, 0);
        }
      }
      const runInAxis = normalized(ports.get(runIn)!.axis);
      const runAlignment = dot(runInAxis, downstreamAxis);
      if (runAlignment > -Math.cos(5 * Math.PI / 180)) {
        fail("wye run alignment", "Wye run-in and run-out axes must be collinear and point in opposite directions.", fitting.id, runAlignment, -1);
      }
      const branchAxis = normalized(ports.get(branch)!.axis);
      const branchAlignment = -dot(branchAxis, downstreamAxis);
      const branchAngle = Math.acos(Math.max(-1, Math.min(1, branchAlignment))) * 180 / Math.PI;
      if (Math.abs(branchAngle - 45) > 5) {
        fail("wye branch angle", "A wye branch must meet the run at approximately 45 degrees; tee-like geometry is unsupported.", fitting.id, branchAngle, 45);
      }
    } else if (fitting.type === "vent-takeoff") {
      const drainIn = byRole.get("drain-in");
      const drainOut = byRole.get("drain-out");
      const vent = byRole.get("vent");
      if (byRole.size !== 3 || !drainIn || !drainOut || !vent) {
        fail("vent takeoff ports", "A vent takeoff needs exactly drain-in, drain-out, and vent ports.", fitting.id);
        continue;
      }
      drainPaths = [[drainIn, drainOut]];
      airPorts = [drainIn, drainOut, vent];
      const drainCenterlineY = (ports.get(drainIn)!.point.y + ports.get(drainOut)!.point.y) / 2;
      const drainInAxis = normalized(ports.get(drainIn)!.axis);
      const drainOutAxis = normalized(ports.get(drainOut)!.axis);
      const drainAxisAlignment = dot(drainInAxis, drainOutAxis);
      if (drainAxisAlignment > -Math.cos(5 * Math.PI / 180)) {
        fail("vent takeoff drain axes", "Vent takeoff drain-in and drain-out axes must be collinear and oppose one another.", fitting.id,
          drainAxisAlignment, -1);
      }
      const ventAxis = normalized(ports.get(vent)!.axis);
      const ventHorizontal = Math.hypot(ventAxis.x, ventAxis.z);
      if (ventAxis.y <= EPS || ventAxis.y + EPS < ventHorizontal) {
        fail("vent takeoff axis", "Vent takeoff port must point upward at 45 degrees or steeper.", fitting.id, ventAxis.y - ventHorizontal, 0);
      }
      const takeoffY = ports.get(vent)!.point.y;
      if (takeoffY <= drainCenterlineY + EPS) {
        fail("UPC 905 dry vent takeoff height", "A dry vent takeoff must be above the drain centerline.", fitting.id, takeoffY - drainCenterlineY, 0);
      }
      addUndirected(air, airGraph, vent, drainIn);
      addUndirected(air, airGraph, vent, drainOut);
    } else if (fitting.type === "elbow") {
      const inlet = byRole.get("in");
      const outlet = byRole.get("out");
      if (byRole.size !== 2 || !inlet || !outlet) {
        fail("elbow port roles", "An elbow needs exactly in and out ports.", fitting.id);
        continue;
      }
      if ([inlet, outlet].some((id) => drainFittingNodes.has(root(id)))) {
        drainPaths = [[inlet, outlet]];
      }
      const inletAxis = normalized(ports.get(inlet)!.axis);
      const outletAxis = normalized(ports.get(outlet)!.axis);
      const elbowAxisAlignment = dot(inletAxis, outletAxis);
      if (Math.abs(elbowAxisAlignment) >= 0.99) {
        fail("elbow port axes", "Elbow port axes must describe a turn, not parallel or straight-through geometry.", fitting.id,
          elbowAxisAlignment, 0.99);
      }
      fittingAirPassages.push({ type: fitting.type, ports: [inlet, outlet] });
    } else if (fitting.type === "tee") {
      const runIn = byRole.get("run-in");
      const runOut = byRole.get("run-out");
      const branch = byRole.get("branch-in");
      if (byRole.size !== 3 || !runIn || !runOut || !branch) {
        fail("tee port roles", "An air tee needs exactly run-in, run-out, and branch-in ports.", fitting.id);
        continue;
      }
      const runAlignment = dot(normalized(ports.get(runIn)!.axis), normalized(ports.get(runOut)!.axis));
      if (runAlignment > -Math.cos(5 * Math.PI / 180)) {
        fail("tee run alignment", "Tee run ports must be collinear and oppose one another.", fitting.id, runAlignment, -1);
      }
      const branchAngle = Math.acos(Math.max(-1, Math.min(1,
        -dot(normalized(ports.get(branch)!.axis), normalized(ports.get(runOut)!.axis))))) * 180 / Math.PI;
      if (Math.abs(branchAngle - 90) > 5) {
        fail("tee branch angle", "An air tee branch must meet the run at approximately 90 degrees.", fitting.id, branchAngle, 90);
      }
      airPorts = [runIn, runOut, branch];
      fittingAirPassages.push({ type: fitting.type, ports: airPorts });
    } else {
      fail("fitting type", "The independent checker does not recognize this fitting type.", fitting.id);
      continue;
    }
    for (const [from, to] of drainPaths) {
      addDirected(drainGraph, from, to);
      drain.push([root(from), root(to)]);
    }
    if (fitting.type === "vent-takeoff") {
      for (let index = 1; index < airPorts.length; index++) addUndirected(air, airGraph, airPorts[0], airPorts[index]);
    }
  }

  const declaredDrainTerminal = ports.has(network.terminals.drainPortId) ? root(network.terminals.drainPortId) : "";
  const drainJoinForFixture = (fixture: NetworkFixture): string | undefined => {
    for (const fitting of network.fittings) {
      if (fitting?.type !== "wye") continue;
      const branch = fitting.ports.find((entry) => entry.role === "branch-in")?.portId;
      const runOut = fitting.ports.find((entry) => entry.role === "run-out")?.portId;
      if (branch && runOut && connected(drainGraph, root(fixture.drainPortId), root(branch))) return root(runOut);
    }
    return undefined;
  };
  const wetVentedFixtureIds = new Set<string>();
  for (const [upstream, downstream, pipeId] of waterFlowEdges) {
    let ventForAnotherFixture = false;
    for (const ventFixture of network.fixtures) {
      if (!ventFixture || ventFixture.ventMode !== "wet" || !ports.has(ventFixture.airPortId)) continue;
      const wetJoin = drainJoinForFixture(ventFixture);
      const otherFixtureUsesSegment = network.fixtures.some((drainFixture) =>
        !!drainFixture && drainFixture.id !== ventFixture.id && ports.has(drainFixture.drainPortId) &&
        connected(drainGraph, root(drainFixture.drainPortId), upstream));
      if (!otherFixtureUsesSegment) continue;
      const reachesTerminal = connected(drainGraph, downstream, declaredDrainTerminal);
      const legacyDownstreamMatch = connected(drainGraph, root(ventFixture.airPortId), upstream) && reachesTerminal;
      // The wet segment also includes drainage between an upstream dry
      // fixture's vent takeoff and the downstream wet fixture's wye. This
      // directed check walks from that segment toward the wet join, instead of
      // trying to walk backward from the wet fixture's drain branch.
      const pipe = network.pipes.find((item) => item.id === pipeId);
      const wetFixtureAirJoinsWye = !!wetJoin && connected(drainGraph, root(ventFixture.airPortId), wetJoin);
      const upstreamSharedMatch = pipe?.service === "wet-vent" && wetFixtureAirJoinsWye &&
        !!wetJoin && connected(drainGraph, downstream, wetJoin) && reachesTerminal;
      if (!legacyDownstreamMatch && !upstreamSharedMatch) continue;
      if (legacyDownstreamMatch && wetJoin) {
        const downstreamDryJoin = network.fixtures
          .filter((fixture) => fixture && fixture.id !== ventFixture.id && fixture.ventMode === "dry" && ports.has(fixture.drainPortId))
          .map(drainJoinForFixture)
          .find((join) => !!join && connected(drainGraph, wetJoin, join) && connected(drainGraph, join, upstream));
        if (downstreamDryJoin) continue;
      }
      wetVentedFixtureIds.add(ventFixture.id);
      ventForAnotherFixture = true;
    }
    if (ventForAnotherFixture) {
      wetVentEdges.push([upstream, downstream, pipeId]);
      review("wet-vent eligibility", "Topology shows this water-carrying segment also vents another fixture; adopted-code eligibility remains unverified.", pipeId);
      const pipe = network.pipes.find((item) => item.id === pipeId)!;
      addUndirected(air, airGraph, pipe.fromPortId, pipe.toPortId);
    }
  }
  for (const fixture of network.fixtures) {
    if (fixture?.ventMode === "wet" && !wetVentedFixtureIds.has(fixture.id)) {
      review("wet-vent topology", "The wet-vent input does not identify a shared segment serving another fixture; topology needs review.", fixture.id);
    }
  }
  const wetVentNodes = new Set(wetVentEdges.flatMap(([upstream, downstream]) => [upstream, downstream]));
  const waterPortNodes = new Set(waterFlowEdges.flatMap(([upstream, downstream]) => [upstream, downstream]));
  const airPassageNodes = new Set<string>([
    ...wetVentNodes,
    ...network.pipes.filter((pipe) => pipe?.service === "dry-vent")
      .flatMap((pipe) => [root(pipe.fromPortId), root(pipe.toPortId)]),
  ]);
  const dryRiseNodes = new Set(network.pipes.filter((pipe) => pipe?.service === "dry-vent")
    .flatMap((pipe) => [root(pipe.fromPortId), root(pipe.toPortId)]));
  let passagesChanged: boolean;
  do {
    passagesChanged = false;
    for (const passage of fittingAirPassages) {
      const passageRoots = passage.ports.map((id) => root(id));
      if (passageRoots.some((id) => airPassageNodes.has(id))) {
        for (const id of passageRoots) {
          if (!airPassageNodes.has(id)) {
            airPassageNodes.add(id);
            passagesChanged = true;
          }
        }
      }
      if (passage.type === "elbow" && passageRoots.some((id) => dryRiseNodes.has(id))) {
        for (const id of passageRoots) {
          if (!dryRiseNodes.has(id)) {
            dryRiseNodes.add(id);
            passagesChanged = true;
          }
        }
      }
    }
  } while (passagesChanged);
  for (const passage of fittingAirPassages) {
    const passageRoots = passage.ports.map((id) => root(id));
    if (passageRoots.some((id) => airPassageNodes.has(id))) {
      for (let index = 1; index < passage.ports.length; index++) {
        addUndirected(air, airGraph, passage.ports[0], passage.ports[index]);
      }
    }
    if (passage.type === "elbow" && passageRoots.some((id) => dryRiseNodes.has(id))) {
      addUndirected([], dryRiseGraph, passage.ports[0], passage.ports[1]);
    }
  }

  for (const port of ports.values()) {
    if (pipeIds.has(port.componentId) && !network.pipes.some((pipe) => pipe.id === port.componentId && [pipe.fromPortId, pipe.toPortId].includes(port.id))) {
      fail("orphan pipe port", "Every pipe-owned port must be one of that pipe's endpoints.", port.id);
    }
    if (fittingIds.has(port.componentId) && !fittingPortIds.has(port.id)) {
      fail("orphan fitting port", "Every fitting-owned port must be assigned a fitting role.", port.id);
    }
  }

  const canonicalDrain = new Map<string, Set<string>>();
  const canonicalAir = new Map<string, Set<string>>();
  for (const [from, targets] of drainGraph) {
    const canonicalFrom = root(from);
    const set = canonicalDrain.get(canonicalFrom) ?? new Set<string>();
    for (const target of targets) set.add(root(target));
    canonicalDrain.set(canonicalFrom, set);
  }
  for (const [from, targets] of airGraph) {
    const canonicalFrom = root(from);
    const set = canonicalAir.get(canonicalFrom) ?? new Set<string>();
    for (const target of targets) set.add(root(target));
    canonicalAir.set(canonicalFrom, set);
  }

  const drainTerminal = declaredDrainTerminal;
  const airTerminal = ports.has(network.terminals?.airPortId) ? root(network.terminals.airPortId) : "";
  if (!drainTerminal || !airTerminal) fail("network terminals", "The network needs declared drain and air terminal ports.");
  for (const fixture of network.fixtures) {
    if (!fixture || !fixture.id || !ports.has(fixture.drainPortId) || !ports.has(fixture.airPortId) ||
        !["dry", "wet"].includes(fixture.ventMode) ||
        !["lavatory", "water-closet", "shower", "clothes-washer", "other"].includes(fixture.kind) ||
        !Number.isFinite(fixture.floodRimElevationIn)) {
      fail("fixture ports", "Each fixture needs declared drain and air ports and a finite flood-rim elevation.", fixture?.id);
      continue;
    }
    if (!drainTerminal || !connected(canonicalDrain, root(fixture.drainPortId), drainTerminal)) {
      fail("drain connectivity", "Fixture drain port has no directed path to the declared main terminal.", fixture.id);
    }
    if ((!airTerminal || !connected(canonicalAir, root(fixture.airPortId), airTerminal)) && fixture.ventMode !== "wet") {
      fail("air connectivity", "Fixture air port has no path to the declared stack terminal.", fixture.id);
    }
    const drainElevation = ports.get(fixture.drainPortId)!.point.y;
    if (fixture.floodRimElevationIn <= drainElevation + EPS) {
      fail("fixture flood rim", "The flood rim must be above the fixture drain outlet elevation.", fixture.id,
        fixture.floodRimElevationIn - drainElevation, 0);
    }

    if (fixture.ventMode === "wet") {
      review("wet-vent eligibility", "This fixture relies on a wet vent; applicable UPC eligibility remains unverified.", fixture.id);
      const airPortIsDrain = root(fixture.airPortId) === root(fixture.drainPortId);
      const airPortIsTerminal = !!airTerminal && root(fixture.airPortId) === airTerminal;
      const airReachesStack = !!airTerminal && connected(canonicalAir, root(fixture.airPortId), airTerminal);
      if (airPortIsDrain || airPortIsTerminal || !airReachesStack) {
        review("wet-vent air path", "A wet-mode fixture has no verified air path from its vent connection to the declared stack terminal.", fixture.id);
      }
      continue;
    }

    if (root(fixture.airPortId) === root(fixture.drainPortId) || root(fixture.airPortId) === airTerminal ||
        waterPortNodes.has(root(fixture.airPortId))) {
      fail("fixture air port", "A fixture air port must be a vent junction, not its drain port or the air terminal.", fixture.id);
      continue;
    }

    const start = root(fixture.airPortId);
    const rim = fixture.floodRimElevationIn + AIR_FLOOR_RIM_CLEARANCE_IN;
    const pending = [start];
    const seen = new Set<string>();
    let reachedAboveRim = false;
    while (pending.length) {
      const at = pending.pop()!;
      if (seen.has(at)) continue;
      seen.add(at);
      const representative = [...ports.values()].find((port) => root(port.id) === at);
      if (representative && representative.point.y > rim + EPS) {
        reachedAboveRim = true;
        continue;
      }
      for (const next of dryRiseGraph.get(at) ?? []) {
        // Traverse each edge once, away from the takeoff. Evaluating a tree
        // edge again in reverse would turn a valid rise into a false descent.
        if (seen.has(next)) continue;
        const nextRepresentative = [...ports.values()].find((port) => root(port.id) === next);
        const dryPipe = network.pipes.find((pipe) => pipe.service === "dry-vent" &&
          new Set([root(pipe.fromPortId), root(pipe.toPortId)]).has(at) &&
          new Set([root(pipe.fromPortId), root(pipe.toPortId)]).has(next));
        if (representative && nextRepresentative && dryPipe && representative.point.y <= rim + EPS) {
          const rise = nextRepresentative.point.y - representative.point.y;
          const horizontal = Math.hypot(nextRepresentative.point.x - representative.point.x, nextRepresentative.point.z - representative.point.z);
          if (rise < -EPS || rise + EPS < horizontal) {
            fail("UPC 905 dry vent rise", "Dry vent segments must rise at 45 degrees or steeper until above the flood rim.", dryPipe.id, rise - horizontal, 0);
          }
        }
        pending.push(next);
      }
    }
    if (!reachedAboveRim) {
      fail("UPC 905 dry vent rise to flood rim", "Dry vent does not rise to above the flood-rim elevation before leaving the rise path.", fixture.id, undefined, rim);
    }
  }

  const fixtureDrainPorts = new Set<string>();
  const fixtureIds = new Set<string>();
  for (const fixture of network.fixtures) {
    if (!fixture || !ports.has(fixture.drainPortId)) continue;
    if (fixture.id && fixtureIds.has(fixture.id)) fail("duplicate fixture id", "Fixture IDs must be unique.", fixture.id);
    if (fixture.id) fixtureIds.add(fixture.id);
    const node = root(fixture.drainPortId);
    if (fixtureDrainPorts.has(node)) fail("duplicate fixture drain port", "Each fixture must have a distinct drain port.", fixture.id);
    fixtureDrainPorts.add(node);
  }

  for (const fixture of network.fixtures) {
    if (!fixture || fixture.kind !== "clothes-washer" || !ports.has(fixture.drainPortId)) continue;
    const startsAt = root(fixture.drainPortId);
    const throughWetVent = wetVentEdges.some(([upstream, downstream]) =>
      connected(canonicalDrain, startsAt, upstream) && connected(canonicalDrain, downstream, drainTerminal));
    if (throughWetVent) {
      const unsupported = "UPC clothes-washer discharge into a wet-vented section is unsupported until the Washington-adopted UPC clause is confirmed.";
      if (!unsupportedRules.includes(unsupported)) unsupportedRules.push(unsupported);
    }
  }

  for (const pipe of network.pipes) {
    if (pipe?.service === "wet-vent" && pipe.drainFlow &&
        !connected(canonicalDrain, root(pipe.drainFlow[1]), drainTerminal)) {
      fail("wet-vent drain tie-in", "A pipe declared as wet vent must continue through the drain graph to the main terminal.", pipe.id);
    }
  }

  const status = violations.length ? "rejected" : unsupportedRules.length ? "unsupported" : needsReview.length ? "needs_review" : "screened";
  return { status, violations, warnings, needsReview, unsupportedRules, graphs: { drain, air } };
}
