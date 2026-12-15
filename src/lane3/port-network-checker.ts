import { checkUPC708Grade } from "./upc/grade-708";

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
  type: "wye" | "vent-takeoff" | "elbow";
  ports: { portId: string; role: string }[];
}

export interface NetworkConnection {
  aPortId: string;
  bPortId: string;
}

export interface NetworkFixture {
  id: string;
  type: string;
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
  terminals: { drainPortId: string; airPortId: string };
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
  status: "screened" | "rejected" | "needs_review";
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

  const ports = new Map<string, NetworkPort>();
  for (const port of network.ports) {
    const axisLength = port?.axis && finitePoint(port.axis) ? length(port.axis) : 0;
    if (!port || typeof port.id !== "string" || !port.id || ports.has(port.id) ||
        typeof port.componentId !== "string" || !port.componentId || !port.role ||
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
        const upstreamPoint = ports.get(upstream)!.point;
        const downstreamPoint = ports.get(downstream)!.point;
        const grade = checkUPC708Grade({ from: upstreamPoint, to: downstreamPoint, nominalSizeIn: pipe.sizeIn });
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
    if (pipe.service === "dry-vent" || pipe.service === "wet-vent") {
      addUndirected(air, airGraph, pipe.fromPortId, pipe.toPortId);
      if (pipe.service === "dry-vent") addUndirected([], dryRiseGraph, pipe.fromPortId, pipe.toPortId);
    }
    if (pipe.service === "wet-vent") {
      review("wet-vent eligibility", "Wet-vent code eligibility is not established by the current adopted-code input; this route cannot be marked as a pass.", pipe.id);
      const flow = pipe.drainFlow;
      if (pipe.sizeIn === 2 && flow) {
        // A 2-inch wet-vent pipe is explicitly present in both derived graphs.
        if (!drain.some(([from, to]) => from === root(flow[0]) && to === root(flow[1])) ||
            !air.some(([aPort, bPort]) => new Set([aPort, bPort]).has(root(pipe.fromPortId)) && new Set([aPort, bPort]).has(root(pipe.toPortId)))) {
          fail("wet-vent dual service", "A 2-inch wet-vent pipe carrying water must be represented in both the drain and air graphs.", pipe.id);
        }
      }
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

  const fittingIds = new Set<string>();
  const fittingPortIds = new Set<string>();
  for (const fitting of network.fittings) {
    if (!fitting || !fitting.id || fittingIds.has(fitting.id)) {
      fail("fitting data", "Fitting IDs must be non-empty and unique.", fitting?.id);
      continue;
    }
    fittingIds.add(fitting.id);
    const byRole = new Map<string, string>();
    for (const entry of fitting.ports ?? []) {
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
      if ([runIn, runOut, branch].some((id) => serviceAtPort.get(id) === "wet-vent")) {
        airPorts = [runIn, runOut, branch];
      }
      const downstreamAxis = normalized(ports.get(runOut)!.axis);
      for (const inlet of [runIn, branch]) {
        const incomingFlow = ports.get(inlet)!.axis;
        const downstreamAlignment = -dot(normalized(incomingFlow), downstreamAxis);
        if (downstreamAlignment <= EPS) {
          fail("wye downstream orientation", "Wye inlets must direct flow toward the run-out port.", fitting.id, downstreamAlignment, 0);
        }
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
      drainPaths = [[inlet, outlet]];
      if ([inlet, outlet].some((id) => ["dry-vent", "wet-vent"].includes(serviceAtPort.get(id) ?? ""))) {
        airPorts = [inlet, outlet];
      }
      addUndirected([], dryRiseGraph, inlet, outlet);
    } else {
      fail("fitting type", "The independent checker does not recognize this fitting type.", fitting.id);
      continue;
    }
    for (const [from, to] of drainPaths) {
      addDirected(drainGraph, from, to);
      drain.push([root(from), root(to)]);
    }
    if (fitting.type !== "vent-takeoff" && airPorts.length > 1) {
      for (let index = 1; index < airPorts.length; index++) addUndirected(air, airGraph, airPorts[0], airPorts[index]);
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

  const drainTerminal = ports.has(network.terminals?.drainPortId) ? root(network.terminals.drainPortId) : "";
  const airTerminal = ports.has(network.terminals?.airPortId) ? root(network.terminals.airPortId) : "";
  if (!drainTerminal || !airTerminal) fail("network terminals", "The network needs declared drain and air terminal ports.");
  for (const fixture of network.fixtures) {
    if (!fixture || !fixture.id || !ports.has(fixture.drainPortId) || !ports.has(fixture.airPortId) ||
        !["dry", "wet"].includes(fixture.ventMode) ||
        !Number.isFinite(fixture.floodRimElevationIn)) {
      fail("fixture ports", "Each fixture needs declared drain and air ports and a finite flood-rim elevation.", fixture?.id);
      continue;
    }
    if (!drainTerminal || !connected(canonicalDrain, root(fixture.drainPortId), drainTerminal)) {
      fail("drain connectivity", "Fixture drain port has no directed path to the declared main terminal.", fixture.id);
    }
    if (!airTerminal || !connected(canonicalAir, root(fixture.airPortId), airTerminal)) {
      fail("air connectivity", "Fixture air port has no path to the declared stack terminal.", fixture.id);
    }
    if (fixture.ventMode === "wet") {
      review("wet-vent eligibility", "This fixture relies on a wet vent; applicable UPC eligibility remains unverified.", fixture.id);
      if (/washer|clothes/i.test(fixture.type)) {
        const unsupported = "UPC clothes-washer discharge into a wet-vented section is unsupported until the Washington-adopted UPC clause is confirmed.";
        if (!unsupportedRules.includes(unsupported)) unsupportedRules.push(unsupported);
      }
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
        if (!seen.has(next)) pending.push(next);
      }
    }
    if (!reachedAboveRim) {
      fail("UPC 905 dry vent rise to flood rim", "Dry vent does not rise to above the flood-rim elevation before leaving the rise path.", fixture.id, undefined, rim);
    }
  }

  for (const pipe of network.pipes.filter((item) => item.service === "wet-vent" && item.drainFlow)) {
    if (pipe.drainFlow && !connected(canonicalDrain, root(pipe.drainFlow[1]), drainTerminal)) {
      fail("wet-vent drain tie-in", "Wet-vent flow must continue through the drain graph to the main terminal.", pipe.id);
    }
  }

  const status = violations.length ? "rejected" : needsReview.length ? "needs_review" : "screened";
  return { status, violations, warnings, needsReview, unsupportedRules, graphs: { drain, air } };
}
