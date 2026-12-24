import { checkUPC708Grade, type Grade708Context } from "./upc/grade-708";
import { hubOutsideDiameter, PIPE_OD } from "../data/fittings";
import { asNominal, LANE3_DFU, minimumDrainSizeForLoad, UPC_TRAP_ARM } from "./dwv-code";
import { fittingHubFaces, measurePipeMakeups, MIN_PHYSICAL_STUB_IN } from "./fitting-hub-faces";
import type { Lane3Modification, Lane3Opening, Lane3Site } from "./site";
import type { Material, Member } from "../types";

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
  /** Existing or explicitly proposed openings for structural members crossed by this pipe. */
  penetrations?: Array<{ memberId: string; openingId: string }>;
}

export interface NetworkFitting {
  id: string;
  type: "wye" | "vent-takeoff" | "elbow" | "tee" | "p-trap";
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
  flexIn?: number;
  originalDrainPoint?: PortPoint;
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
  /** Proposed structural openings and priced physical changes used by search tiers. */
  proposedOpenings?: Lane3Site["openings"];
  modifications?: Lane3Modification[];
  /** Drain-service pipes explicitly used as supplemental air paths by an attached dry vent. */
  supplementalVentPipeIds?: string[];
  /** Level dry-vent runs explicitly routed inside one existing joist bay. */
  joistSpaceVentPipeIds?: string[];
  /** Dry-vent segments using the labeled yellow 30-degree allowance below the flood rim. */
  yellowVentPipeIds?: string[];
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

function pointDistance(a: PortPoint, b: PortPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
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

function pointBoxDistance(point: PortPoint, min: PortPoint, max: PortPoint): number {
  return Math.hypot(Math.max(min.x - point.x, 0, point.x - max.x),
    Math.max(min.y - point.y, 0, point.y - max.y), Math.max(min.z - point.z, 0, point.z - max.z));
}

function pointSegmentDistance(point: PortPoint, start: PortPoint, end: PortPoint): number {
  const direction = { x: end.x - start.x, y: end.y - start.y, z: end.z - start.z };
  const denominator = dot(direction, direction);
  const t = denominator > EPS * EPS
    ? Math.max(0, Math.min(1, dot({ x: point.x - start.x, y: point.y - start.y, z: point.z - start.z }, direction) / denominator))
    : 0;
  return length({ x: start.x + direction.x * t - point.x,
    y: start.y + direction.y * t - point.y, z: start.z + direction.z * t - point.z });
}

/** Return the minimum distance and closest parameters on two finite pipe axes. */
function segmentSegmentDistance(a0: PortPoint, a1: PortPoint, b0: PortPoint, b1: PortPoint):
  { distance: number; a: number; b: number } {
  const u = { x: a1.x - a0.x, y: a1.y - a0.y, z: a1.z - a0.z };
  const v = { x: b1.x - b0.x, y: b1.y - b0.y, z: b1.z - b0.z };
  const w = { x: a0.x - b0.x, y: a0.y - b0.y, z: a0.z - b0.z };
  const aa = dot(u, u);
  const bb = dot(u, v);
  const cc = dot(v, v);
  const dd = dot(u, w);
  const ee = dot(v, w);
  if (aa <= EPS * EPS) return { distance: pointSegmentDistance(a0, b0, b1), a: 0, b: cc > EPS * EPS ? Math.max(0, Math.min(1, ee / cc)) : 0 };
  if (cc <= EPS * EPS) return { distance: pointSegmentDistance(b0, a0, a1), a: Math.max(0, Math.min(1, -dd / aa)), b: 0 };
  const denominator = aa * cc - bb * bb;
  let s = denominator > EPS * EPS ? Math.max(0, Math.min(1, (bb * ee - cc * dd) / denominator)) : 0;
  let t = (bb * s + ee) / cc;
  if (t < 0) { t = 0; s = Math.max(0, Math.min(1, -dd / aa)); }
  else if (t > 1) { t = 1; s = Math.max(0, Math.min(1, (bb - dd) / aa)); }
  const pa = { x: a0.x + u.x * s, y: a0.y + u.y * s, z: a0.z + u.z * s };
  const pb = { x: b0.x + v.x * t, y: b0.y + v.y * t, z: b0.z + v.z * t };
  return { distance: length({ x: pa.x - pb.x, y: pa.y - pb.y, z: pa.z - pb.z }), a: s, b: t };
}

/**
 * Independently checks clearance between non-connected pipe/fitting bodies.
 * Fittings use a conservative spherical envelope based on the largest generic
 * hub OD attached to the fitting. The model has no catalog-specific fitting
 * body extents yet. Only an explicit port connection or shared fitting exempts
 * the intended endpoint contact.
 */
function checkPipeAndFittingClearance(network: PortNetwork, ports: Map<string, NetworkPort>,
  fail: (rule: string, message: string, objectId?: string, measured?: number, required?: number) => void): void {
  const portFit = new Map<string, string>();
  for (const fitting of network.fittings) for (const entry of fitting.ports) portFit.set(entry.portId, fitting.id);
  const connectedPorts = new Map<string, Set<string>>();
  for (const connection of network.connections) {
    if (!ports.has(connection.aPortId) || !ports.has(connection.bPortId)) continue;
    const a = connectedPorts.get(connection.aPortId) ?? new Set<string>();
    const b = connectedPorts.get(connection.bPortId) ?? new Set<string>();
    a.add(connection.bPortId);
    b.add(connection.aPortId);
    connectedPorts.set(connection.aPortId, a);
    connectedPorts.set(connection.bPortId, b);
  }
  const directlyConnected = (a: string, b: string): boolean => connectedPorts.get(a)?.has(b) ?? false;
  const pipeEndpointOwner = new Map<string, { pipeId: string; end: "from" | "to" }>();
  const pipeById = new Map(network.pipes.map((pipe) => [pipe.id, pipe]));
  for (const pipe of network.pipes) {
    pipeEndpointOwner.set(pipe.fromPortId, { pipeId: pipe.id, end: "from" });
    pipeEndpointOwner.set(pipe.toPortId, { pipeId: pipe.id, end: "to" });
  }
  const directPipeJoints = new Set<string>();
  for (const connection of network.connections) {
    const left = pipeEndpointOwner.get(connection.aPortId);
    const right = pipeEndpointOwner.get(connection.bPortId);
    if (left && right && left.pipeId !== right.pipeId) {
      directPipeJoints.add([left.pipeId, right.pipeId].sort().join("\u0000"));
    }
  }
  const fittingParent = new Map(network.fittings.map((fitting) => [fitting.id, fitting.id]));
  const fittingRoot = (id: string): string => {
    const parent = fittingParent.get(id);
    if (parent === undefined || parent === id) return id;
    const root = fittingRoot(parent);
    fittingParent.set(id, root);
    return root;
  };
  // Only fittings directly joined to other fittings belong to one assembly.
  // Do not union through pipes: that would make every fitting in a whole DWV
  // tree one clearance-exempt component and hide remote crossings.
  for (const connection of network.connections) {
    const a = portFit.get(connection.aPortId);
    const b = portFit.get(connection.bPortId);
    if (!a || !b) continue;
    const left = fittingRoot(a);
    const right = fittingRoot(b);
    if (left !== right) fittingParent.set(left, right);
  }
  const fittingAssembliesAtPipeEndpoint = (portId: string, maxPipeRun = 0): Set<string> => {
    const result = new Set<string>();
    const distanceTo = new Map<string, number>([[portId, 0]]);
    const queue = [portId];
    for (let index = 0; index < queue.length; index++) {
      const current = queue[index];
      const distance = distanceTo.get(current) ?? Infinity;
      const ownFitting = portFit.get(current);
      if (ownFitting) result.add(fittingRoot(ownFitting));
      for (const neighbor of connectedPorts.get(current) ?? []) {
        const fitting = portFit.get(neighbor);
        if (fitting) result.add(fittingRoot(fitting));
        // Pipe-to-pipe joints carry a local fitting assembly across a short
        // intervening pipe, but never through a long run or the whole network.
        if (pipeEndpointOwner.has(neighbor) && distance < (distanceTo.get(neighbor) ?? Infinity) - EPS) {
          distanceTo.set(neighbor, distance);
          queue.push(neighbor);
        }
      }
      const owner = pipeEndpointOwner.get(current);
      const pipe = owner ? pipeById.get(owner.pipeId) : undefined;
      if (!owner || !pipe) continue;
      const nextDistance = distance + length({
        x: (ports.get(pipe.fromPortId)?.point.x ?? 0) - (ports.get(pipe.toPortId)?.point.x ?? 0),
        y: (ports.get(pipe.fromPortId)?.point.y ?? 0) - (ports.get(pipe.toPortId)?.point.y ?? 0),
        z: (ports.get(pipe.fromPortId)?.point.z ?? 0) - (ports.get(pipe.toPortId)?.point.z ?? 0),
      });
      if (nextDistance > maxPipeRun + EPS) continue;
      const opposite = owner.end === "from" ? pipe.toPortId : pipe.fromPortId;
      if (nextDistance < (distanceTo.get(opposite) ?? Infinity) - EPS) {
        distanceTo.set(opposite, nextDistance);
        queue.push(opposite);
      }
    }
    return result;
  };
  // Adjacent fittings joined by a nipple shorter than one generic hub OD form
  // a local fitting assembly. This does not connect the rest of their pipe
  // runs for clearance purposes; exemptions below are limited to the joint.
  for (const pipe of network.pipes) {
    const [from, to] = [pipe.fromPortId, pipe.toPortId];
    const fromFits = fittingAssembliesAtPipeEndpoint(from);
    const toFits = fittingAssembliesAtPipeEndpoint(to);
    const a = ports.get(from)?.point;
    const b = ports.get(to)?.point;
    if (!fromFits.size || !toFits.size || !a || !b ||
        length({ x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }) >
          hubOutsideDiameter(pipe.sizeIn as keyof typeof PIPE_OD) + EPS) continue;
    for (const left of fromFits) for (const right of toFits) {
      const leftRoot = fittingRoot(left);
      const rightRoot = fittingRoot(right);
      if (leftRoot !== rightRoot) fittingParent.set(leftRoot, rightRoot);
    }
  }
  // All fitting unions are complete. Reuse the endpoint sets for this
  // network only. The earlier union pass must always read live roots.
  const endpointCache = new Map<string, Set<string>>();
  const endpointFits = (portId: string) => {
    let result = endpointCache.get(portId);
    if (!result) {
      result = fittingAssembliesAtPipeEndpoint(portId);
      endpointCache.set(portId, result);
    }
    return result;
  };
  const relatedPort = (a: string, b: string): boolean => {
    if (!ports.has(a) || !ports.has(b)) return false;
    if (directlyConnected(a, b)) return true;
    const leftFit = portFit.get(a);
    const rightFit = portFit.get(b);
    if (leftFit && rightFit && fittingRoot(leftFit) === fittingRoot(rightFit)) return true;
    return [...endpointFits(a)].some((fitId) => endpointFits(b).has(fitId));
  };
  // pipeClearanceIn is the configured gap to framing members. The pipe/fitting
  // rule rejects physical outside-diameter overlap; it does not invent an
  // additional spacing code between parallel services.
  const requiredGap = 0;
  const endpoints = (pipe: NetworkPipe) => [pipe.fromPortId, pipe.toPortId] as const;
  const nearestEndpointAssemblies = (pipe: NetworkPipe, parameter: number): Set<string> => {
    const from = ports.get(pipe.fromPortId)?.point;
    const to = ports.get(pipe.toPortId)?.point;
    if (!from || !to) return new Set();
    const run = length({ x: to.x - from.x, y: to.y - from.y, z: to.z - from.z });
    if (run <= EPS) return new Set();
    // The generic fitting envelope extends one hub outside diameter along its
    // connected pipe. A half-diameter window falsely reports collisions at
    // elbows and wyes whose bodies are longer than their port-center radius.
    const fromLimit = hubOutsideDiameter(pipe.sizeIn as keyof typeof PIPE_OD) / run;
    const toLimit = fromLimit;
    const result = new Set<string>();
    if (parameter <= fromLimit + EPS) {
      for (const fit of fittingAssembliesAtPipeEndpoint(pipe.fromPortId,
        hubOutsideDiameter(pipe.sizeIn as keyof typeof PIPE_OD))) result.add(fit);
    }
    if (1 - parameter <= toLimit + EPS) {
      for (const fit of fittingAssembliesAtPipeEndpoint(pipe.toPortId,
        hubOutsideDiameter(pipe.sizeIn as keyof typeof PIPE_OD))) result.add(fit);
    }
    return result;
  };
  const joinedAtClosestPoint = (a: NetworkPipe, b: NetworkPipe,
    closest: { a: number; b: number }): boolean => {
    const directPair = directPipeJoints.has([a.id, b.id].sort().join("\u0000"));
    if (directPair) {
      const aPort = closest.a <= EPS ? a.fromPortId : 1 - closest.a <= EPS ? a.toPortId : undefined;
      const bPort = closest.b <= EPS ? b.fromPortId : 1 - closest.b <= EPS ? b.toPortId : undefined;
      if ((closest.a <= EPS || 1 - closest.a <= EPS) && (closest.b <= EPS || 1 - closest.b <= EPS) && aPort && bPort &&
          directlyConnected(aPort, bPort)) {
        const aPoint = ports.get(aPort)?.point;
        const bPoint = ports.get(bPort)?.point;
        if (aPoint && bPoint && length({ x: aPoint.x - bPoint.x, y: aPoint.y - bPoint.y,
          z: aPoint.z - bPoint.z }) <= EPS) return true;
      }
    }
    const aFits = nearestEndpointAssemblies(a, closest.a);
    const bFits = nearestEndpointAssemblies(b, closest.b);
    return [...aFits].some((fit) => bFits.has(fit));
  };

  for (let first = 0; first < network.pipes.length; first++) {
    const a = network.pipes[first];
    const aFrom = ports.get(a.fromPortId)?.point;
    const aTo = ports.get(a.toPortId)?.point;
    if (!aFrom || !aTo) continue;
    const aRadius = pipeOutsideDiameter(a.sizeIn) / 2;
    for (let second = first + 1; second < network.pipes.length; second++) {
      const b = network.pipes[second];
      const bFrom = ports.get(b.fromPortId)?.point;
      const bTo = ports.get(b.toPortId)?.point;
      if (!bFrom || !bTo) continue;
      const closest = segmentSegmentDistance(aFrom, aTo, bFrom, bTo);
      const clearance = closest.distance - aRadius - pipeOutsideDiameter(b.sizeIn) / 2;
      if (clearance < requiredGap - EPS && !joinedAtClosestPoint(a, b, closest)) {
        fail("pipe clearance", "Non-connected pipe outside-diameter envelopes collide or violate the requested pipe clearance.",
          `${a.id}/${b.id}`, clearance, requiredGap);
      }
    }
  }

  const fittingCenter = (fitting: NetworkFitting): PortPoint | undefined => {
    const points = fitting.ports.map((entry) => ports.get(entry.portId)?.point)
      .filter((point): point is PortPoint => !!point);
    if (!points.length) return undefined;
    return points.reduce((center, point) => ({ x: center.x + point.x / points.length,
      y: center.y + point.y / points.length, z: center.z + point.z / points.length }), { x: 0, y: 0, z: 0 });
  };
  const fittingRadius = (fitting: NetworkFitting): number => Math.max(0, ...network.pipes
    .filter((pipe) => endpoints(pipe).some((id) => fitting.ports.some((entry) => relatedPort(id, entry.portId))))
    .map((pipe) => hubOutsideDiameter(pipe.sizeIn as keyof typeof PIPE_OD) / 2));
  // A fitting's radius is invariant across the pairwise clearance checks.
  const radii = new Map(network.fittings.map((fit) => [fit, fittingRadius(fit)]));
  const fittingPipeJoints = new Set<string>();
  const fittingPairKey = (left: string, right: string) => [left, right].sort().join("\u0000");
  for (const pipe of network.pipes) {
    const fromFits = fittingAssembliesAtPipeEndpoint(pipe.fromPortId);
    const toFits = fittingAssembliesAtPipeEndpoint(pipe.toPortId);
    for (const left of fromFits) for (const right of toFits) {
      if (left === right) continue;
      fittingPipeJoints.add(fittingPairKey(left, right));
    }
  }
  for (const fitting of network.fittings) {
    const center = fittingCenter(fitting);
    if (!center) continue;
    const radius = radii.get(fitting)!;
    for (const pipe of network.pipes) {
      const from = ports.get(pipe.fromPortId)?.point;
      const to = ports.get(pipe.toPortId)?.point;
      if (!from || !to) continue;
      const delta = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
      const runSquared = dot(delta, delta);
      if (runSquared <= EPS * EPS) continue;
      const parameter = Math.max(0, Math.min(1, dot({ x: center.x - from.x, y: center.y - from.y,
        z: center.z - from.z }, delta) / runSquared));
      const fittingRootId = fittingRoot(fitting.id);
      const localFits = nearestEndpointAssemblies(pipe, parameter);
      if (localFits.has(fittingRootId)) continue;
      if ([...localFits].some((localFit) => fittingPipeJoints.has(fittingPairKey(fittingRootId, localFit)))) continue;
      const nearest = { x: from.x + delta.x * parameter, y: from.y + delta.y * parameter,
        z: from.z + delta.z * parameter };
      const clearance = length({ x: center.x - nearest.x, y: center.y - nearest.y, z: center.z - nearest.z }) - radius - pipeOutsideDiameter(pipe.sizeIn) / 2;
      if (clearance < requiredGap - EPS) {
        fail("fitting clearance", "A non-connected pipe intersects or violates clearance from a fitting envelope.",
          `${fitting.id}/${pipe.id}`, clearance, requiredGap);
      }
    }
  }
  for (let first = 0; first < network.fittings.length; first++) {
    const a = network.fittings[first];
    const aCenter = fittingCenter(a);
    if (!aCenter) continue;
    for (let second = first + 1; second < network.fittings.length; second++) {
      const b = network.fittings[second];
      const shareJoint = fittingRoot(a.id) === fittingRoot(b.id) ||
        fittingPipeJoints.has([fittingRoot(a.id), fittingRoot(b.id)].sort().join("\u0000"));
      if (shareJoint) continue;
      const bCenter = fittingCenter(b);
      if (!bCenter) continue;
      const clearance = length({ x: aCenter.x - bCenter.x, y: aCenter.y - bCenter.y, z: aCenter.z - bCenter.z }) -
        radii.get(a)! - radii.get(b)!;
      if (clearance < requiredGap - EPS) {
        fail("fitting clearance", "Non-connected fitting envelopes collide or violate the requested fitting clearance.",
          `${a.id}/${b.id}`, clearance, requiredGap);
      }
    }
  }
}

/** Exact segment-to-AABB distance, duplicated here to keep the checker independent. */
function segmentBoxDistance(a: PortPoint, b: PortPoint, min: PortPoint, max: PortPoint): number {
  const direction = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const cuts = [0, 1];
  for (const axis of ["x", "y", "z"] as const) {
    if (Math.abs(direction[axis]) <= 1e-12) continue;
    for (const boundary of [min[axis], max[axis]]) {
      const t = (boundary - a[axis]) / direction[axis];
      if (t > 0 && t < 1) cuts.push(t);
    }
  }
  cuts.sort((left, right) => left - right);
  const pointAt = (t: number): PortPoint => ({ x: a.x + direction.x * t, y: a.y + direction.y * t, z: a.z + direction.z * t });
  let best = Math.min(pointBoxDistance(a, min, max), pointBoxDistance(b, min, max));
  for (let index = 0; index < cuts.length - 1; index++) {
    const low = cuts[index];
    const high = cuts[index + 1];
    const middle = pointAt((low + high) / 2);
    let quadratic = 0;
    let linear = 0;
    for (const axis of ["x", "y", "z"] as const) {
      const boundary = middle[axis] < min[axis] ? min[axis] : middle[axis] > max[axis] ? max[axis] : undefined;
      if (boundary === undefined) continue;
      quadratic += direction[axis] * direction[axis];
      linear += direction[axis] * (a[axis] - boundary);
    }
    const stationary = quadratic > 1e-12 ? -linear / quadratic : low;
    best = Math.min(best, pointBoxDistance(pointAt(Math.max(low, Math.min(high, stationary))), min, max));
  }
  return best;
}

function pipeOutsideDiameter(size: number): number {
  return PIPE_OD[size as keyof typeof PIPE_OD] ?? size;
}

function openingsOverlap(a: Lane3Opening, b: Lane3Opening): boolean {
  if (a.axis !== b.axis) return false;
  const planeAxes = (["x", "y", "z"] as const).filter((axis) => axis !== a.axis);
  const centerGap = Math.hypot(a.center[planeAxes[0]] - b.center[planeAxes[0]],
    a.center[planeAxes[1]] - b.center[planeAxes[1]]);
  return centerGap < (a.diameterIn + b.diameterIn) / 2 - EPS;
}

function acrossWallAxis(site: Lane3Site): "x" | "z" {
  if (site.wallAlong === "x") return "z";
  if (site.wallAlong === "z") return "x";
  const plate = site.members.find((member) => member.kind === "plate");
  if (!plate) return "z";
  const xSpan = plate.box.max.x - plate.box.min.x;
  const zSpan = plate.box.max.z - plate.box.min.z;
  return zSpan <= xSpan ? "z" : "x";
}

function wallBumpOuts(network: PortNetwork): Lane3Modification[] {
  return (network.modifications ?? []).filter((modification) =>
    modification.kind === "bump-out" && modification.yellowLabel === "wall-bump-out" &&
    modification.amountIn <= 3.5 + EPS && modification.from && modification.to);
}

function bumpOutCoversBox(modification: Lane3Modification, min: PortPoint, max: PortPoint): boolean {
  return !!modification.from && !!modification.to &&
    (["x", "y", "z"] as const).every((axis) =>
      modification.from![axis] <= min[axis] + EPS && modification.to![axis] >= max[axis] - EPS);
}

function protrusionCovered(
  network: PortNetwork,
  site: Lane3Site,
  min: PortPoint,
  max: PortPoint,
  breakoutDepthIn: number,
): boolean {
  if (!site.constraints.allowBumpOut) return false;
  return wallBumpOuts(network).some((modification) =>
    bumpOutCoversBox(modification, min, max) && modification.amountIn + EPS >= breakoutDepthIn);
}

function openingContains(original: Lane3Opening, enlarged: Lane3Opening): boolean {
  if (original.memberId !== enlarged.memberId || original.axis !== enlarged.axis) return false;
  if (enlarged.diameterIn + EPS < original.diameterIn) return false;
  const axes = (["x", "y", "z"] as const).filter((axis) => axis !== original.axis);
  const centerShift = Math.hypot(enlarged.center[axes[0]] - original.center[axes[0]],
    enlarged.center[axes[1]] - original.center[axes[1]]);
  return centerShift <= (enlarged.diameterIn - original.diameterIn) / 2 + EPS;
}

function openingsMatch(a: Lane3Opening, b: Lane3Opening): boolean {
  return a.id === b.id && a.memberId === b.memberId && a.memberKind === b.memberKind &&
    a.axis === b.axis && a.status === b.status && Math.abs(a.diameterIn - b.diameterIn) <= EPS &&
    pointDistance(a.center, b.center) <= EPS;
}

function holeClaimKinds(kind: Lane3Modification["kind"]): boolean {
  return kind === "move-hole" || kind === "enlarge-hole" || kind === "bracketed-enlarge-hole";
}

function modificationForOpening(modifications: Lane3Modification[], openingId: string): Lane3Modification | undefined {
  return modifications.find((modification) =>
    modification.openingId === openingId || modification.openingIds?.includes(openingId));
}

function clipUnitInterval(start: number, end: number, min: number, max: number): [number, number] | undefined {
  const delta = end - start;
  if (Math.abs(delta) <= EPS) {
    return start >= min - EPS && start <= max + EPS ? [0, 1] : undefined;
  }
  const tMin = (min - start) / delta;
  const tMax = (max - start) / delta;
  const t0 = Math.max(0, Math.min(tMin, tMax));
  const t1 = Math.min(1, Math.max(tMin, tMax));
  return t0 <= t1 + EPS ? [t0, t1] : undefined;
}

function intersectUnitIntervals(a: [number, number], b: [number, number]): [number, number] | undefined {
  const t0 = Math.max(a[0], b[0]);
  const t1 = Math.min(a[1], b[1]);
  return t0 <= t1 + EPS ? [t0, t1] : undefined;
}

function joistStructuralLimits(
  opening: Lane3Opening,
  member: Member,
  fail: (rule: string, message: string, objectId?: string, measured?: number, required?: number) => void,
  review: (rule: string, message: string, objectId?: string) => void,
  modification?: Lane3Modification,
): void {
  const maxDiameter = member.depthIn / 3;
  if (opening.diameterIn > maxDiameter + EPS && modification?.kind !== "bracketed-enlarge-hole") {
    fail("joist hole diameter", "Joist opening exceeds one-third of the member depth.", opening.id, opening.diameterIn, maxDiameter);
  } else if (opening.diameterIn > maxDiameter + EPS && modification?.kind === "bracketed-enlarge-hole") {
    review("yellow metal-bracket hole", "This enlarged joist opening exceeds depth/3 and requires a designed metal reinforcement bracket.", opening.id);
  }
  const fromBottom = opening.center.y - member.box.min.y;
  const edgeClearance = Math.min(fromBottom, member.depthIn - fromBottom) - opening.diameterIn / 2;
  if (edgeClearance < 2 - EPS) {
    fail("joist hole edge distance", "Joist opening has less than 2 inches of clearance from a top or bottom edge.", opening.id, edgeClearance, 2);
  }
  const horizontalAxis = (["x", "y", "z"] as const).find((axis) => axis !== opening.axis && axis !== "y");
  if (opening.status === "proposed" && horizontalAxis &&
      (opening.center[horizontalAxis] - opening.diameterIn / 2 < member.box.min[horizontalAxis] - EPS ||
      opening.center[horizontalAxis] + opening.diameterIn / 2 > member.box.max[horizontalAxis] + EPS)) {
    fail("joist hole horizontal bounds", "Joist opening must fit within the member's horizontal span.", opening.id);
  }
}

function sisterId(memberId: string, side: -1 | 1): string {
  return `${memberId}:sister:${side < 0 ? "negative" : "positive"}`;
}

/** Independently materialize the physical 1.5-inch sister from the priced change. */
function sisterMember(member: Member, side: -1 | 1, along: "x" | "z"): Member {
  const min = { ...member.box.min };
  const max = { ...member.box.max };
  if (side < 0) {
    min[along] = member.box.min[along] - 1.5;
    max[along] = member.box.min[along];
  } else {
    min[along] = member.box.max[along];
    max[along] = member.box.max[along] + 1.5;
  }
  return { ...member, id: sisterId(member.id, side), label: `${member.label} sister (${side < 0 ? "-" : "+"}${along})`,
    box: { min, max }, thicknessIn: 1.5 };
}

function boxesOverlapInterior(a: Member["box"], b: Member["box"]): boolean {
  return (["x", "y", "z"] as const).every((axis) =>
    a.min[axis] < b.max[axis] - EPS && a.max[axis] > b.min[axis] + EPS);
}

function checkSiteOpenings(
  site: Lane3Site,
  network: PortNetwork,
  ports: Map<string, NetworkPort>,
  fail: (rule: string, message: string, objectId?: string, measured?: number, required?: number) => void,
  warn: (rule: string, message: string, objectId?: string, measured?: number, required?: number) => void,
  review: (rule: string, message: string, objectId?: string) => void,
): void {
  if (!site || !Array.isArray(site.members) || !Array.isArray(site.openings) ||
      (network.proposedOpenings !== undefined && !Array.isArray(network.proposedOpenings)) ||
      (network.modifications !== undefined && !Array.isArray(network.modifications))) {
    fail("site framing data", "Site members and openings must be arrays.");
    return;
  }
  const proposedOpenings = network.proposedOpenings ?? [];
  const modifications = network.modifications ?? [];
  for (const opening of proposedOpenings) {
    if (!opening) continue;
    const siteMatch = site.openings.find((candidate) => candidate && openingsMatch(candidate, opening));
    if (siteMatch) continue;
    if (opening.status !== "proposed") {
      fail("opening status",
        "Only the site may establish existing openings. A route-supplied opening must be proposed.",
        opening.id);
      continue;
    }
    if (!modificationForOpening(modifications, opening.id)) {
      fail("proposed opening not allowed",
        "A proposed opening needs an explicitly priced, permitted modification.", opening.id);
    }
  }
  const holeClaims = modifications.filter((modification) => modification && holeClaimKinds(modification.kind));
  const claimsByOriginal = new Map<string, Lane3Modification[]>();
  for (const modification of holeClaims) {
    const originalId = modification.replacesOpeningId;
    if (!originalId) {
      if (modification.kind === "enlarge-hole" || modification.kind === "bracketed-enlarge-hole") {
        fail("hole enlargement replacement",
          "An enlarge-hole change must name the original opening it replaces.", modification.id);
      }
      continue;
    }
    claimsByOriginal.set(originalId, [...(claimsByOriginal.get(originalId) ?? []), modification]);
  }
  const enlargeReplacedOpeningIds = new Set<string>();
  for (const [originalId, claims] of claimsByOriginal) {
    const original = site.openings.find((opening) => opening.id === originalId);
    if (claims.length !== 1) {
      fail("hole replacement competition",
        "Competing move-hole or enlarge-hole changes cannot claim the same original opening.",
        originalId, claims.length, 1);
      continue;
    }
    const modification = claims[0];
    if (modification.kind === "move-hole") continue;
    const replacementId = modification.openingId;
    const replacement = replacementId
      ? proposedOpenings.find((opening) => opening.id === replacementId && opening.status === "proposed")
      : undefined;
    if (!original || !replacementId || replacementId === originalId || !replacement) {
      fail("hole enlargement replacement",
        "An enlarge-hole change must name a distinct proposed replacement opening that contains the original hole.",
        modification.id);
      continue;
    }
    if (!openingContains(original, replacement)) {
      fail("hole enlargement containment", "An enlarged opening must contain the complete original hole.",
        replacement.id);
      continue;
    }
    enlargeReplacedOpeningIds.add(originalId);
  }
  // A drilled hole stays in the joist after a move-hole. Keep the abandoned
  // opening for spacing and structural checks. Enlargements replace the
  // original only after a unique, present, containing replacement is validated.
  const allOpenings = [...site.openings.filter((opening) => !opening || !enlargeReplacedOpeningIds.has(opening.id)),
    ...proposedOpenings];
  const bumpOuts = modifications.filter((modification) => modification.kind === "bump-out");
  for (const modification of bumpOuts) {
    if (!modification.from || !modification.to || !finitePoint(modification.from) || !finitePoint(modification.to) ||
        (["x", "y", "z"] as const).some((axis) => modification.from![axis] > modification.to![axis] + EPS) ||
        modification.amountIn <= 0 || modification.tier !== 1 ||
        (modification.yellowLabel === "wall-bump-out" && modification.amountIn > 3.5 + EPS)) {
      fail("bump-out geometry", "A yellow bump-out needs finite ordered bounds and a positive Tier 1 extent.", modification.id);
      continue;
    }
    if (modification.yellowLabel === "wall-bump-out" && !site.constraints.allowBumpOut) {
      fail("bump-out permission", "A wall bump-out is not permitted by the site constraints.", modification.id);
      continue;
    }
    warn("bump-out requires field review", "The route uses a sized yellow soffit/chase envelope; verify its construction and concealed-service clearances in the field.", modification.id);
    if (modification.yellowLabel === "wall-bump-out") {
      review("yellow wall bump-out", "The route uses a wall chase within the declared 3.5-inch allowance; verify framing and finish details in the field.", modification.id);
    }
  }
  const floor = site.members.find((member) => member.kind === "subfloor");
  const joists = site.members.filter((member) => member.kind === "joist");
  if (floor && joists.length) {
    const extents = (member: Lane3Site["members"][number]) => [
      member.box.max.x - member.box.min.x, member.box.max.y - member.box.min.y,
      member.box.max.z - member.box.min.z,
    ];
    const firstExtents = extents(joists[0]);
    const thinIndex = firstExtents.indexOf(Math.min(...firstExtents));
    const spacingAxis = (["x", "y", "z"] as const)[thinIndex];
    const runAxis = spacingAxis === "x" ? "z" : "x";
    const portById = new Map(network.ports.map((port) => [port.id, port]));
    const floorMin = floor.box.min[runAxis];
    const floorMax = floor.box.max[runAxis];
    for (const pipe of network.pipes.filter((item) => !item.id.startsWith("main."))) {
      const from = portById.get(pipe.fromPortId)?.point;
      const to = portById.get(pipe.toPortId)?.point;
      if (!from || !to) continue;
      const segments: Array<[PortPoint, PortPoint]> = [];
      const a = from[runAxis];
      const b = to[runAxis];
      const interpolate = (at: number): PortPoint => {
        const t = (at - a) / (b - a);
        return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t,
          z: from.z + (to.z - from.z) * t };
      };
      if (a < floorMin - EPS || b < floorMin - EPS) {
        segments.push(a < floorMin - EPS && b < floorMin - EPS ? [from, to]
          : a < floorMin - EPS ? [from, interpolate(floorMin)] : [interpolate(floorMin), to]);
      }
      if (a > floorMax + EPS || b > floorMax + EPS) {
        segments.push(a > floorMax + EPS && b > floorMax + EPS ? [from, to]
          : a > floorMax + EPS ? [from, interpolate(floorMax)] : [interpolate(floorMax), to]);
      }
      if (!segments.length) continue;
      const radius = (PIPE_OD[pipe.sizeIn as keyof typeof PIPE_OD] ?? pipe.sizeIn) / 2 + site.pipeClearanceIn;
      for (const [start, end] of segments) {
        const min = { x: Math.min(start.x, end.x) - radius, y: Math.min(start.y, end.y) - radius,
          z: Math.min(start.z, end.z) - radius };
        const max = { x: Math.max(start.x, end.x) + radius, y: Math.max(start.y, end.y) + radius,
          z: Math.max(start.z, end.z) + radius };
        const covered = bumpOuts.some((modification) => modification.from && modification.to &&
          ["x", "y", "z"].every((axis) => modification.from![axis as keyof PortPoint] <= min[axis as keyof PortPoint] + EPS &&
            modification.to![axis as keyof PortPoint] >= max[axis as keyof PortPoint] - EPS));
        if (!covered) fail("out-of-floor route", "A non-main pipe leaves the framed floor without a containing declared bump-out envelope.", pipe.id);
      }
    }
  }
  const sisters: Member[] = [];
  for (const modification of modifications) {
    if (modification?.kind !== "stud-sister") continue;
    const original = site.members.find((member) => member.id === modification.memberId);
    if (!original || original.kind !== "stud" || original.bearing || !site.wallAlong ||
        (modification.sisterSide !== -1 && modification.sisterSide !== 1) ||
        modification.tier !== 1 || Math.abs(modification.amountIn - 1.5) > EPS) {
      fail("stud sister geometry", "A stud-sister change must add a 1.5-inch sister beside a declared non-bearing stud.", modification?.id);
      continue;
    }
    const sister = sisterMember(original, modification.sisterSide, site.wallAlong);
    const acrossWall = site.wallAlong === "x" ? "z" : "x";
    const wallPlates = site.members.filter((member) => member.kind === "plate" &&
      member.box.min[acrossWall] < sister.box.max[acrossWall] - EPS &&
      member.box.max[acrossWall] > sister.box.min[acrossWall] + EPS);
    if (wallPlates.length && !wallPlates.some((plate) =>
      sister.box.min[site.wallAlong!] >= plate.box.min[site.wallAlong!] - EPS &&
      sister.box.max[site.wallAlong!] <= plate.box.max[site.wallAlong!] + EPS)) {
      fail("stud sister wall bounds", "A stud sister must remain within the wall plate's horizontal bounds.", modification.id);
    }
    const overlappingMembers = site.members.filter((member) => member.id !== original.id &&
      boxesOverlapInterior(sister.box, member.box));
    if (overlappingMembers.length || sisters.some((other) => boxesOverlapInterior(sister.box, other.box))) {
      fail("stud sister overlap", "A stud sister cannot overlap other framing members.", modification.id);
    }
    sisters.push(sister);
  }
  const allMembers = [...site.members.filter(Boolean), ...sisters];
  const memberById = new Map(allMembers.map((member) => [member.id, member]));
  const openingById = new Map(allOpenings.filter(Boolean).map((opening) => [opening.id, opening]));
  const modificationByOpening = new Map<string, Lane3Modification>();
  for (const modification of modifications.filter(Boolean)) {
    for (const openingId of new Set([...(modification.openingId ? [modification.openingId] : []),
      ...(modification.openingIds ?? [])])) modificationByOpening.set(openingId, modification);
  }
  const modificationIds = new Set(modifications.filter(Boolean).map((modification) => modification.id));
  if (memberById.size !== allMembers.length || openingById.size !== allOpenings.length ||
      modificationIds.size !== modifications.length || modifications.some((modification) => !modification ||
        !modification.id || !Number.isFinite(modification.amountIn) || modification.amountIn < 0 ||
        !Number.isFinite(modification.cost) || modification.cost < 0 ||
        ![1, 2].includes(modification.tier)) ||
      allMembers.some((member) => !member || !member.box ||
        !finitePoint(member.box.min) || !finitePoint(member.box.max) ||
        ["x", "y", "z"].some((axis) => member.box.min[axis as keyof PortPoint] > member.box.max[axis as keyof PortPoint])) ||
      allOpenings.some((opening) => !opening || !opening.id || !opening.memberId || !opening.center ||
        !finitePoint(opening.center) || !Number.isFinite(opening.diameterIn) || opening.diameterIn <= 0)) {
    fail("site framing data", "Site members and openings need unique IDs and finite ordered geometry.");
    return;
  }

  for (const fixture of network.fixtures) {
    const outlet = ports.get(fixture.drainPortId)?.point;
    const moves = modifications.filter((modification) => modification.kind === "move-outlet" &&
      modification.fixtureId === fixture.id);
    if (!outlet) continue;
    const originalPoint = site.fixtureOutletPoints?.[fixture.id] ?? fixture.originalDrainPoint;
    const flexLimit = site.fixtureFlexIn?.[fixture.id] ?? fixture.flexIn;
    if (!originalPoint) {
      if (moves.length) fail("outlet movement", "A move-outlet change needs the original fixture outlet point.", fixture.id);
      continue;
    }
    if (fixture.originalDrainPoint && site.fixtureOutletPoints?.[fixture.id] &&
        pointDistance(fixture.originalDrainPoint, originalPoint) > EPS) {
      fail("outlet movement", "The candidate's original outlet point differs from the trusted JobInput anchor.", fixture.id);
    }
    const moveDistance = pointDistance(originalPoint, outlet);
    if (moveDistance <= EPS) {
      if (moves.length) fail("outlet movement", "An unchanged fixture outlet must not carry a move-outlet change.", fixture.id);
      continue;
    }
    if (moves.length !== 1 || !Number.isFinite(flexLimit) || flexLimit! <= 0) {
      fail("outlet movement", "A shifted outlet needs one priced move within the declared fixture allowance.", fixture.id,
        moveDistance, flexLimit);
      continue;
    }
    const move = moves[0];
    if (move.tier !== 1 || move.amountIn + EPS < moveDistance || moveDistance > flexLimit! + EPS ||
        !move.from || !move.to || pointDistance(move.from, originalPoint) > EPS ||
        pointDistance(move.to, outlet) > EPS || Math.abs(move.amountIn - moveDistance) > EPS || move.cost <= 0) {
      fail("outlet movement", "A move-outlet change must match the declared points, allowance, and positive Tier 1 price.",
        fixture.id, moveDistance, flexLimit);
    }
  }

  const openingUseCount = new Map<string, number>();
  for (const pipe of network.pipes) {
    const from = ports.get(pipe.fromPortId)?.point;
    const to = ports.get(pipe.toPortId)?.point;
    if (!from || !to) continue;
    const radius = pipeOutsideDiameter(pipe.sizeIn) / 2;
    const references = pipe.penetrations ?? [];
    const referencedMembers = new Set<string>();
    for (const use of references) {
      const opening = openingById.get(use.openingId);
      const member = memberById.get(use.memberId);
      if (!opening || !member || opening.memberId !== member.id || opening.memberKind !== member.kind ||
          referencedMembers.has(member.id)) {
        fail("opening reference", "A penetration must identify one existing opening in a declared member.", `${pipe.id}/${use.openingId}`);
        continue;
      }
      referencedMembers.add(member.id);
      openingUseCount.set(opening.id, (openingUseCount.get(opening.id) ?? 0) + 1);
      if (opening.status === "proposed") {
        const modification = modificationByOpening.get(opening.id);
        const sisteredMember = modification?.kind === "stud-sister" && modification.memberId && modification.sisterSide
          ? sisterId(modification.memberId, modification.sisterSide) : undefined;
        const permitted = modification?.kind === "enlarge-hole" || modification?.kind === "bracketed-enlarge-hole" ||
          (modification?.kind === "move-hole" && member.kind === "joist") ||
          (modification?.kind === "stud-sister" && member.kind === "stud" &&
            (member.id === modification.memberId || member.id === sisteredMember) &&
            site.constraints.allowStudPenetrations) ||
          (modification?.kind === "stud-bore" && member.kind === "stud" && site.constraints.allowStudPenetrations) ||
          (modification?.kind === "plate-bore" && member.kind === "plate" &&
            (member.id === "plate-bottom" || (member.id.startsWith("plate-top-") && pipe.service === "dry-vent")) &&
            site.constraints.allowStudPenetrations) ||
          (modification?.kind === "subfloor-bore" && member.kind === "subfloor" && (() => {
            const fixtureId = pipe.id.startsWith("drop.") ? pipe.id.slice("drop.".length)
              : pipe.id.startsWith("dry-rise.") ? pipe.id.slice("dry-rise.".length)
                : pipe.id.startsWith("joist-space-vent.") ? pipe.id.slice("joist-space-vent.".length) : "";
            // Wall-outlet drops may need a priced opening to reach the framed
            // floor; dry-vent joist runs may need one to enter the wall
            // cavity. Keep the exception tied to the physical pipe and outlet.
            return !!fixtureId && (site.fixtureOutlets[fixtureId] === "wall" ||
              ((pipe.id.startsWith("dry-rise.") || pipe.id.startsWith("joist-space-vent.")) &&
                site.fixtureOutlets[fixtureId] === "floor"));
          })()) ||
          (modification?.kind === "joist-bore" && member.kind === "joist" && site.constraints.allowJoistPenetrations);
        if (!permitted || modification?.tier !== (modification.kind === "joist-bore" ? 2 : 1)) {
          fail("proposed opening not allowed", "A proposed opening needs an explicitly priced, permitted modification.", opening.id);
          continue;
        }
        warn("physical modification", `${modification.kind} is included at cost ${modification.cost}.`, opening.id, modification.cost);
      } else if (opening.status !== "existing") {
        fail("opening status", "Opening status must be existing or proposed.", opening.id);
        continue;
      }
      if (opening.diameterIn + EPS < radius * 2) {
        fail("opening too small", "The opening is smaller than the pipe outside diameter.", opening.id, opening.diameterIn, radius * 2);
      }
      const modification = modificationByOpening.get(opening.id);
      if (modification?.kind === "enlarge-hole" || modification?.kind === "bracketed-enlarge-hole") {
        const original = site.openings.find((candidate) => candidate.id === modification.replacesOpeningId);
        const axes = (["x", "y", "z"] as const).filter((candidate) => candidate !== opening.axis);
        const centerShift = original ? Math.hypot(opening.center[axes[0]] - original.center[axes[0]],
          opening.center[axes[1]] - original.center[axes[1]]) : Number.POSITIVE_INFINITY;
        const containmentAllowance = original ? (opening.diameterIn - original.diameterIn) / 2 : -Infinity;
        if (!original || original.memberId !== member.id || original.axis !== opening.axis ||
            opening.diameterIn + EPS < original.diameterIn || centerShift > containmentAllowance + EPS) {
          fail("hole enlargement containment", "An enlarged opening must contain the complete original hole.", opening.id,
            centerShift, containmentAllowance);
        }
      }
      if (modification?.kind === "move-hole") {
        const original = site.openings.find((candidate) => candidate.id === modification.replacesOpeningId);
        const movedDistance = original ? pointDistance(original.center, opening.center) : Number.POSITIVE_INFINITY;
        if (!original || member.kind !== "joist" || original.memberId !== member.id || original.axis !== opening.axis ||
            Math.abs(original.diameterIn - opening.diameterIn) > EPS || movedDistance <= EPS ||
            !modification.from || !modification.to || pointDistance(modification.from, original.center) > EPS ||
            pointDistance(modification.to, opening.center) > EPS || Math.abs(modification.amountIn - movedDistance) > EPS ||
            modification.cost <= 0 || network.pipes.some((candidate) => candidate.penetrations?.some((use) =>
              use.openingId === original.id))) {
          fail("hole relocation", "A moved joist hole must preserve its diameter, stay in the same member, and replace every use of its old location.", opening.id);
        } else if (!openingsOverlap(original, opening) && !site.constraints.allowJoistPenetrations) {
          fail("move-hole new penetration",
            "Moving a joist hole to a non-overlapping location drills a new penetration; local reuse is limited to an overlapping enlargement or shift of the existing hole.",
            opening.id, movedDistance, (original.diameterIn + opening.diameterIn) / 2);
        }
      }
      const extents = [member.box.max.x - member.box.min.x, member.box.max.y - member.box.min.y,
        member.box.max.z - member.box.min.z];
      const minAxis = (["x", "y", "z"] as const).reduce((best, axis, index, all) =>
        extents[all.indexOf(best)] <= extents[index] ? best : axis, "x" as const);
      if (opening.axis !== minAxis) {
        fail("opening axis", "The opening axis must pass through the member's thinnest dimension.", opening.id);
      }
      const vector = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
      const magnitude = length(vector);
      const alignment = magnitude > EPS ? Math.abs(vector[opening.axis]) / magnitude : 0;
      const yellowDiagonalVent = pipe.service === "dry-vent" && (network.yellowVentPipeIds ?? []).includes(pipe.id) && member.kind === "subfloor" &&
        alignment + EPS >= Math.cos(60 * Math.PI / 180);
      if (yellowDiagonalVent) {
        review("yellow subfloor vent opening", "A diagonal dry-vent subfloor crossing is part of a yellow alternative.", pipe.id);
      }
      if (alignment < Math.cos(10 * Math.PI / 180) && !yellowDiagonalVent) {
        fail("opening orientation", "The pipe must cross the structural member approximately along its opening axis.", pipe.id, alignment, Math.cos(10 * Math.PI / 180));
      } else if (Math.abs(vector[opening.axis]) > EPS) {
        const plane = (member.box.min[opening.axis] + member.box.max[opening.axis]) / 2;
        const t = (plane - from[opening.axis]) / vector[opening.axis];
        const hit = { x: from.x + vector.x * t, y: from.y + vector.y * t, z: from.z + vector.z * t };
        const offsets = (["x", "y", "z"] as const).filter((axis) => axis !== opening.axis);
        const centerOffset = Math.hypot(hit[offsets[0]] - opening.center[offsets[0]], hit[offsets[1]] - opening.center[offsets[1]]);
        const allowance = opening.diameterIn / 2 - radius;
        if (t < -EPS || t > 1 + EPS || centerOffset > allowance + EPS) {
          fail("hole center mismatch", "The pipe centerline does not pass through the declared opening with outside-diameter clearance.",
            `${pipe.id}/${opening.id}`, centerOffset, allowance);
        }
      }
      if (member.kind === "joist") {
        joistStructuralLimits(opening, member, fail, review, modification);
      } else if (member.kind === "stud") {
        const maxDiameter = member.depthIn * (member.bearing ? 0.4 : 0.6);
        const sisterModification = modifications.find((candidate) => candidate?.kind === "stud-sister" &&
          (candidate.memberId === member.id ||
            (candidate.memberId && candidate.sisterSide && sisterId(candidate.memberId, candidate.sisterSide) === member.id)));
        const sisterPair = sisterModification && (() => {
          const originalId = sisterModification.memberId!;
          const siblingId = sisterId(originalId, sisterModification.sisterSide!);
          const openingIds = new Set([...(sisterModification.openingId ? [sisterModification.openingId] : []),
            ...(sisterModification.openingIds ?? [])]);
          const mate = allOpenings.find((candidate) => candidate.memberId === (member.id === originalId ? siblingId : originalId) &&
            openingIds.has(candidate.id) && openingIds.has(opening.id) &&
            candidate.status === "proposed" && Math.abs(candidate.diameterIn - opening.diameterIn) <= EPS &&
            candidate.axis === opening.axis);
          const mateMember = mate ? memberById.get(mate.memberId) : undefined;
          const pipeCenterlineOffset = (entry: NonNullable<typeof mate>, structuralMember: Member): number[] | undefined => {
            const from = ports.get(pipe.fromPortId)?.point;
            const to = ports.get(pipe.toPortId)?.point;
            if (!from || !to) return undefined;
            const delta = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
            if (Math.abs(delta[entry.axis]) <= EPS) return undefined;
            const plane = (structuralMember.box.min[entry.axis] + structuralMember.box.max[entry.axis]) / 2;
            const t = (plane - from[entry.axis]) / delta[entry.axis];
            if (t < -EPS || t > 1 + EPS) return undefined;
            return (["x", "y", "z"] as const).filter((axis) => axis !== entry.axis)
              .map((axis) => entry.center[axis] - (from[axis] + delta[axis] * t));
          };
          const centerOffset = pipeCenterlineOffset(opening, member);
          const mateOffset = mate && mateMember ? pipeCenterlineOffset(mate, mateMember) : undefined;
          const aligned = !!centerOffset && !!mateOffset && centerOffset.length === mateOffset.length &&
            centerOffset.every((offset, index) => Math.abs(offset - mateOffset[index]) <= EPS);
          const pipeUsesPair = !!mate && pipe.penetrations?.some((use) =>
            use.memberId === member.id && use.openingId === opening.id) === true &&
            pipe.penetrations?.some((use) => use.memberId === mate.memberId && use.openingId === mate.id) === true;
          if (!mate || !aligned || !pipeUsesPair) {
            fail("stud sister paired bore", "A full-size bore through a sistered stud requires aligned paired openings, both declared by this modification and this pipe.", pipe.id);
          }
          const original = site.members.find((candidate) => candidate.id === originalId);
          return !!mate && aligned && pipeUsesPair && !original?.bearing && !member.bearing &&
            opening.diameterIn <= member.depthIn - 1 + EPS;
        })();
        if (opening.diameterIn > maxDiameter + EPS && !sisterPair) {
          fail("stud hole diameter", "Stud opening exceeds the bearing/non-bearing width fraction.", opening.id, opening.diameterIn, maxDiameter);
        }
      }
    }

    for (const member of allMembers) {
      const clearance = segmentBoxDistance(from, to, member.box.min, member.box.max) - radius;
      if (clearance < -EPS && !referencedMembers.has(member.id)) {
        fail("framing collision", "Pipe intersects a structural member without a declared opening.", `${pipe.id}/${member.id}`, clearance, 0);
      } else if (clearance >= -EPS && clearance < site.pipeClearanceIn - EPS && !referencedMembers.has(member.id)) {
        fail("framing clearance", "Pipe is closer to framing than the requested clearance.", `${pipe.id}/${member.id}`, clearance, site.pipeClearanceIn);
      }
    }
  }

  // Fittings are represented by their physical center points in this model.
  // Check those points against sister geometry too; a bore through the sistered
  // stud pair is allowed only when an adjacent pipe declares both openings.
  for (const fitting of network.fittings) {
    const fittingPorts = fitting.ports.map((entry) => ports.get(entry.portId)).filter((port): port is NetworkPort => !!port);
    if (!fittingPorts.length) continue;
    const point = fittingPorts[0].point;
    const connectedPipeIds = new Set(network.pipes.filter((pipe) => fitting.ports.some((entry) =>
      entry.portId === pipe.fromPortId || entry.portId === pipe.toPortId)).map((pipe) => pipe.id));
    const pipeRadius = Math.max(0, ...network.pipes.filter((pipe) => connectedPipeIds.has(pipe.id))
      .map((pipe) => pipeOutsideDiameter(pipe.sizeIn) / 2));
    for (const sister of sisters) {
      const clearance = pointBoxDistance(point, sister.box.min, sister.box.max) - pipeRadius;
      const passesSisterBore = network.pipes.some((pipe) => connectedPipeIds.has(pipe.id) &&
        pipe.penetrations?.some((use) => use.memberId === sister.id));
      if (clearance < -EPS && !passesSisterBore) {
        fail("framing collision", "Fitting intersects sister framing without a declared bore.", `${fitting.id}/${sister.id}`, clearance, 0);
      }
    }
  }

  for (const [openingId, count] of openingUseCount) {
    if (count > 1) fail("opening reuse", "One physical opening cannot serve multiple pipe penetrations.", openingId, count, 1);
  }

  const movePairs = new Set((network.modifications ?? [])
    .filter((modification) => modification.kind === "move-hole" && modification.replacesOpeningId && modification.openingId)
    .map((modification) => [modification.replacesOpeningId!, modification.openingId!].sort().join("\u0000")));
  for (const opening of allOpenings.filter((item) => item.memberKind === "joist")) {
    const member = memberById.get(opening.memberId);
    if (!member) continue;
    if (!openingUseCount.has(opening.id)) {
      joistStructuralLimits(opening, member, fail, review, modificationByOpening.get(opening.id));
    }
    for (const other of allOpenings.filter((candidate) => candidate.memberId === opening.memberId && candidate.id > opening.id)) {
      const pairKey = [opening.id, other.id].sort().join("\u0000");
      if (movePairs.has(pairKey) && openingsOverlap(opening, other)) continue;
      const planeAxes = (["x", "y", "z"] as const).filter((axis) => axis !== opening.axis);
      const centerGap = Math.hypot(opening.center[planeAxes[0]] - other.center[planeAxes[0]],
        opening.center[planeAxes[1]] - other.center[planeAxes[1]]);
      const required = (opening.diameterIn + other.diameterIn) / 2 + 2;
      if (centerGap < required - EPS) {
        fail("joist hole separation", "Joist openings leave less than 2 inches of wood between them.", `${opening.id}/${other.id}`, centerGap, required);
      }
    }
  }

  checkWallAndOpeningContainment(site, network, ports, allOpenings, allMembers, fail);
}

function checkWallAndOpeningContainment(
  site: Lane3Site,
  network: PortNetwork,
  ports: Map<string, NetworkPort>,
  openings: Lane3Opening[],
  members: Member[],
  fail: (rule: string, message: string, objectId?: string, measured?: number, required?: number) => void,
): void {
  const memberById = new Map(members.map((member) => [member.id, member]));
  const across = acrossWallAxis(site);
  const plates = members.filter((member) => member.kind === "plate");
  const wallMin = plates.length ? Math.min(...plates.map((plate) => plate.box.min[across])) : undefined;
  const wallMax = plates.length ? Math.max(...plates.map((plate) => plate.box.max[across])) : undefined;
  const wallAlong = across === "z" ? "x" : "z";
  const wallAlongMin = plates.length ? Math.min(...plates.map((plate) => plate.box.min[wallAlong])) : undefined;
  const wallAlongMax = plates.length ? Math.max(...plates.map((plate) => plate.box.max[wallAlong])) : undefined;
  const wallYMin = plates.length ? Math.min(...plates.map((plate) => plate.box.min.y)) : undefined;
  const wallYMax = plates.length ? Math.max(...plates.map((plate) => plate.box.max.y)) : undefined;

  for (const opening of openings) {
    const member = memberById.get(opening.memberId);
    if (!member || (member.kind !== "plate" && member.kind !== "stud")) continue;
    const radius = opening.diameterIn / 2;
    const planeAxes = (["x", "y", "z"] as const).filter((axis) => axis !== opening.axis);
    let margin = Infinity;
    for (const axis of planeAxes) {
      margin = Math.min(margin,
        opening.center[axis] - member.box.min[axis] - radius,
        member.box.max[axis] - opening.center[axis] - radius);
    }
    if (margin >= -EPS) continue;
    const protrudeMin = { ...opening.center };
    const protrudeMax = { ...opening.center };
    for (const axis of planeAxes) {
      protrudeMin[axis] = opening.center[axis] - radius;
      protrudeMax[axis] = opening.center[axis] + radius;
    }
    if (!protrusionCovered(network, site, protrudeMin, protrudeMax, -margin)) {
      fail("wall face breakout",
        "An opening extends past the containing plate or stud face without a declared wall-bump-out covering the protrusion.",
        opening.id, margin, 0);
    }
  }

  if (wallMin === undefined || wallMax === undefined || wallAlongMin === undefined ||
      wallAlongMax === undefined || wallYMin === undefined || wallYMax === undefined) return;

  const pipeById = new Map(network.pipes.map((pipe) => [pipe.id, pipe]));
  const neighbors = connectedPipeNeighbors(network);
  const pending: string[] = [];
  for (const pipe of network.pipes) {
    const from = ports.get(pipe.fromPortId)?.point;
    const to = ports.get(pipe.toPortId)?.point;
    if (!from || !to) continue;
    const radius = pipeOutsideDiameter(pipe.sizeIn) / 2;
    const cavity = pipeInWallCavity(from, to, radius, wallYMin, wallYMax, wallAlong, wallAlongMin, wallAlongMax);
    if (cavity &&
        pipeOverlapsWallSlab(from, to, radius, across, wallMin, wallMax, cavity[0], cavity[1]) &&
        pipeProtrudesFromWall(from, to, radius, across, wallMin, wallMax, cavity[0], cavity[1]) &&
        pipeContactsFiniteWallFace(from, to, radius, across, wallMin, wallMax, wallAlong,
          wallAlongMin, wallAlongMax, wallYMin, wallYMax)) {
      pending.push(pipe.id);
    }
  }

  const seen = new Set<string>();
  const exteriorRun = new Set<string>();
  while (pending.length) {
    const pipeId = pending.pop()!;
    if (seen.has(pipeId)) continue;
    seen.add(pipeId);
    const pipe = pipeById.get(pipeId);
    const from = pipe ? ports.get(pipe.fromPortId)?.point : undefined;
    const to = pipe ? ports.get(pipe.toPortId)?.point : undefined;
    if (!pipe || !from || !to) continue;
    const radius = pipeOutsideDiameter(pipe.sizeIn) / 2;
    if (!pipeInWallCavity(from, to, radius, wallYMin, wallYMax, wallAlong, wallAlongMin, wallAlongMax)) continue;
    if (!pipeProtrudesFromWall(from, to, radius, across, wallMin, wallMax)) continue;
    exteriorRun.add(pipeId);
    for (const neighborId of neighbors.get(pipeId) ?? []) {
      if (seen.has(neighborId)) continue;
      const neighbor = pipeById.get(neighborId);
      if (!neighbor || neighbor.service !== pipe.service) continue;
      pending.push(neighborId);
    }
  }

  for (const pipeId of [...exteriorRun].sort()) {
    const pipe = pipeById.get(pipeId)!;
    const from = ports.get(pipe.fromPortId)!.point;
    const to = ports.get(pipe.toPortId)!.point;
    const radius = pipeOutsideDiameter(pipe.sizeIn) / 2;
    const bodyMin = {
      x: Math.min(from.x, to.x) - radius, y: Math.min(from.y, to.y) - radius, z: Math.min(from.z, to.z) - radius,
    };
    const bodyMax = {
      x: Math.max(from.x, to.x) + radius, y: Math.max(from.y, to.y) + radius, z: Math.max(from.z, to.z) + radius,
    };
    const low = Math.min(from[across], to[across]) - radius;
    const high = Math.max(from[across], to[across]) + radius;
    const depth = Math.max(wallMin - low, high - wallMax, 0);
    if (!protrusionCovered(network, site, bodyMin, bodyMax, depth)) {
      fail("wall face breakout",
        "Pipe outside diameter extends past the wall or plate face without a declared wall-bump-out covering the protrusion.",
        pipe.id, -depth, 0);
    }
  }
}

function pipeInWallCavity(
  from: PortPoint, to: PortPoint, radius: number, wallYMin: number, wallYMax: number,
  wallAlong: "x" | "z", wallAlongMin: number, wallAlongMax: number,
): [number, number] | undefined {
  const height = clipUnitInterval(from.y, to.y, wallYMin - radius, wallYMax + radius);
  const run = clipUnitInterval(from[wallAlong], to[wallAlong], wallAlongMin - radius, wallAlongMax + radius);
  if (!height || !run) return undefined;
  return intersectUnitIntervals(height, run);
}

function pipeAcrossSpan(
  from: PortPoint, to: PortPoint, across: "x" | "z", t0: number, t1: number,
): [number, number] {
  const start = from[across] + (to[across] - from[across]) * t0;
  const end = from[across] + (to[across] - from[across]) * t1;
  return [Math.min(start, end), Math.max(start, end)];
}

function pipeOverlapsWallSlab(
  from: PortPoint, to: PortPoint, radius: number, across: "x" | "z", wallMin: number, wallMax: number,
  t0 = 0, t1 = 1,
): boolean {
  const [centerLow, centerHigh] = pipeAcrossSpan(from, to, across, t0, t1);
  const low = centerLow - radius;
  const high = centerHigh + radius;
  return high >= wallMin - EPS && low <= wallMax + EPS;
}

function pipeProtrudesFromWall(
  from: PortPoint, to: PortPoint, radius: number, across: "x" | "z", wallMin: number, wallMax: number,
  t0 = 0, t1 = 1,
): boolean {
  const [centerLow, centerHigh] = pipeAcrossSpan(from, to, across, t0, t1);
  const low = centerLow - radius;
  const high = centerHigh + radius;
  return low < wallMin - EPS || high > wallMax + EPS;
}

function pipeContactsFiniteWallFace(
  from: PortPoint, to: PortPoint, radius: number, across: "x" | "z", wallMin: number, wallMax: number,
  wallAlong: "x" | "z", wallAlongMin: number, wallAlongMax: number, wallYMin: number, wallYMax: number,
): boolean {
  return [wallMin, wallMax].some((face) => {
    const min: PortPoint = { x: 0, y: wallYMin, z: 0 };
    const max: PortPoint = { x: 0, y: wallYMax, z: 0 };
    min[across] = face;
    max[across] = face;
    min[wallAlong] = wallAlongMin;
    max[wallAlong] = wallAlongMax;
    return segmentBoxDistance(from, to, min, max) < radius - EPS;
  });
}

function connectedPipeNeighbors(network: PortNetwork): Map<string, Set<string>> {
  const pipeByPort = new Map<string, string>();
  for (const pipe of network.pipes) {
    pipeByPort.set(pipe.fromPortId, pipe.id);
    pipeByPort.set(pipe.toPortId, pipe.id);
  }
  const mate = new Map<string, string>();
  for (const connection of network.connections) {
    mate.set(connection.aPortId, connection.bPortId);
    mate.set(connection.bPortId, connection.aPortId);
  }
  const fittingByPort = new Map<string, NetworkFitting>();
  for (const fitting of network.fittings) {
    for (const entry of fitting.ports) fittingByPort.set(entry.portId, fitting);
  }
  const neighbors = new Map<string, Set<string>>();
  const link = (a?: string, b?: string) => {
    if (!a || !b || a === b) return;
    const next = neighbors.get(a) ?? new Set<string>();
    next.add(b);
    neighbors.set(a, next);
  };
  for (const pipe of network.pipes) {
    for (const portId of [pipe.fromPortId, pipe.toPortId]) {
      const other = mate.get(portId);
      if (!other) continue;
      link(pipe.id, pipeByPort.get(other));
      const fitting = fittingByPort.get(other);
      if (!fitting) continue;
      for (const entry of fitting.ports) {
        link(pipe.id, pipeByPort.get(mate.get(entry.portId) ?? ""));
      }
    }
  }
  return neighbors;
}

const HORIZONTAL_VENT_SLOPE_IN_PER_FT = 0.25;

function checkFittingMakeup(
  network: PortNetwork,
  material: Material,
  fail: (rule: string, message: string, objectId?: string, measured?: number, required?: number) => void,
): void {
  const hubs = fittingHubFaces(network, material);
  for (const fittingId of hubs.unmatchedElbows) {
    fail("unresolved hub geometry",
      "An elbow could not be matched to a catalog bend, so hub faces cannot be measured.", fittingId);
  }
  for (const fittingId of hubs.unmatchedTraps) {
    fail("unresolved hub geometry",
      "A P-trap could not be matched to catalog geometry, so hub faces cannot be measured.", fittingId);
  }
  for (const piece of measurePipeMakeups(network, material)) {
    if (piece.gapIn === null) {
      if (piece.fromFittingId || piece.toFittingId) {
        fail("unresolved hub geometry",
          "Fitting hub faces could not be resolved, so the stub and makeup check cannot screen this pipe.",
          piece.pipeId);
      }
      continue;
    }
    const required = MIN_PHYSICAL_STUB_IN;
    if (piece.gapIn + EPS < required) {
      const fittings = [piece.fromFittingId, piece.toFittingId].filter(Boolean).join(" and ") || "its end connections";
      fail("fitting space",
        piece.gapIn < -EPS
          ? `Pipe ${piece.pipeId} has overlapping sockets between ${fittings}.`
          : `Pipe ${piece.pipeId} between ${fittings} leaves ${piece.gapIn.toFixed(3)}" of exposed stub, less than the ${required}" minimum makeup.`,
        piece.pipeId, piece.gapIn, required);
    }
  }
}

function airGraphNeighbors(network: PortNetwork): Map<string, Set<string>> {
  const neighbors = new Map<string, Set<string>>();
  const add = (a: string, b: string) => {
    const next = neighbors.get(a) ?? new Set<string>();
    next.add(b);
    neighbors.set(a, next);
  };
  for (const pipe of network.pipes) {
    if (pipe.service !== "dry-vent") continue;
    add(pipe.fromPortId, pipe.toPortId);
    add(pipe.toPortId, pipe.fromPortId);
  }
  for (const connection of network.connections) {
    add(connection.aPortId, connection.bPortId);
    add(connection.bPortId, connection.aPortId);
  }
  for (const fitting of network.fittings) {
    const ids = fitting.ports.map((entry) => entry.portId);
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        add(ids[i], ids[j]);
        add(ids[j], ids[i]);
      }
    }
  }
  return neighbors;
}

function airDistances(startIds: string[], neighbors: Map<string, Set<string>>): Map<string, number> {
  const distance = new Map<string, number>();
  const pending = [...startIds];
  for (const id of startIds) distance.set(id, 0);
  while (pending.length) {
    const current = pending.shift()!;
    const currentDistance = distance.get(current)!;
    for (const next of neighbors.get(current) ?? []) {
      if (distance.has(next)) continue;
      distance.set(next, currentDistance + 1);
      pending.push(next);
    }
  }
  return distance;
}

function dryVentDrainwardEnds(network: PortNetwork, ports: Map<string, NetworkPort>): Map<string, string> {
  const neighbors = airGraphNeighbors(network);
  const stackDistance = ports.has(network.terminals.airPortId)
    ? airDistances([network.terminals.airPortId], neighbors) : new Map<string, number>();
  const fixtureDistance = airDistances(
    network.fixtures.map((fixture) => fixture.airPortId).filter((id) => ports.has(id)), neighbors);
  const drainward = new Map<string, string>();
  for (const pipe of network.pipes) {
    if (pipe.service !== "dry-vent") continue;
    const fromStack = stackDistance.get(pipe.fromPortId);
    const toStack = stackDistance.get(pipe.toPortId);
    if (fromStack !== undefined && toStack !== undefined && fromStack !== toStack) {
      drainward.set(pipe.id, fromStack > toStack ? pipe.fromPortId : pipe.toPortId);
      continue;
    }
    const fromFixture = fixtureDistance.get(pipe.fromPortId);
    const toFixture = fixtureDistance.get(pipe.toPortId);
    if (fromFixture !== undefined && toFixture !== undefined && fromFixture !== toFixture) {
      drainward.set(pipe.id, fromFixture < toFixture ? pipe.fromPortId : pipe.toPortId);
    }
  }
  return drainward;
}

function checkHorizontalDryVentSlope(
  network: PortNetwork,
  ports: Map<string, NetworkPort>,
  fail: (rule: string, message: string, objectId?: string, measured?: number, required?: number) => void,
): void {
  const drainward = dryVentDrainwardEnds(network, ports);
  for (const pipe of network.pipes) {
    if (pipe.service !== "dry-vent") continue;
    const from = ports.get(pipe.fromPortId)?.point;
    const to = ports.get(pipe.toPortId)?.point;
    if (!from || !to) continue;
    const horizontal = Math.hypot(to.x - from.x, to.z - from.z);
    if (horizontal <= EPS) continue;
    const rise = Math.abs(to.y - from.y);
    if (rise + EPS >= horizontal) continue;
    const drainPortId = drainward.get(pipe.id);
    if (!drainPortId) {
      fail("horizontal dry vent slope",
        "A horizontal dry vent must be traceable through fittings to the stack or vented fixture.",
        pipe.id);
      continue;
    }
    const drainPoint = drainPortId === pipe.toPortId ? to : from;
    const stackPoint = drainPoint === from ? to : from;
    const slope = (stackPoint.y - drainPoint.y) / horizontal * 12;
    if (slope + EPS < HORIZONTAL_VENT_SLOPE_IN_PER_FT) {
      fail("horizontal dry vent slope",
        "A horizontal dry vent must slope at least 0.25 in/ft downward back toward the drain or fixture it vents.",
        pipe.id, slope, HORIZONTAL_VENT_SLOPE_IN_PER_FT);
    }
  }
}

function trapArmStartPort(network: PortNetwork, fixture: NetworkFixture, drainNext: Map<string, string[]>): string {
  const pending = [fixture.drainPortId];
  const seen = new Set<string>();
  while (pending.length) {
    const current = pending.shift()!;
    if (seen.has(current)) continue;
    seen.add(current);
    const trap = network.fittings.find((fitting) => fitting.type === "p-trap" &&
      fitting.ports.some((entry) => entry.portId === current));
    if (trap) return trap.ports.find((entry) => entry.role === "out")?.portId ?? current;
    for (const next of drainNext.get(current) ?? []) pending.push(next);
  }
  return fixture.drainPortId;
}

function trapArmEndPort(network: PortNetwork, fixture: NetworkFixture, startPortId: string,
  drainNext: Map<string, string[]>): string | undefined {
  const takeoff = network.fittings.find((fitting) => fitting.type === "vent-takeoff" &&
    fitting.ports.some((entry) => entry.role === "vent" &&
      (entry.portId === fixture.airPortId ||
        network.connections.some((connection) =>
          (connection.aPortId === fixture.airPortId && connection.bPortId === entry.portId) ||
          (connection.bPortId === fixture.airPortId && connection.aPortId === entry.portId)))));
  if (fixture.ventMode === "dry" && takeoff) {
    return takeoff.ports.find((entry) => entry.role === "drain-in")?.portId
      ?? takeoff.ports.find((entry) => entry.role === "drain-out")?.portId;
  }
  const pending = [startPortId];
  const seen = new Set<string>();
  while (pending.length) {
    const current = pending.shift()!;
    if (seen.has(current)) continue;
    seen.add(current);
    const fitting = network.fittings.find((candidate) => candidate.ports.some((entry) => entry.portId === current));
    if (fitting && (fitting.type === "wye" || fitting.type === "tee" || fitting.type === "vent-takeoff") &&
        current !== startPortId) {
      return current;
    }
    for (const next of drainNext.get(current) ?? []) pending.push(next);
  }
  return undefined;
}

function checkTrapArmsAndDfu(
  network: PortNetwork,
  ports: Map<string, NetworkPort>,
  fail: (rule: string, message: string, objectId?: string, measured?: number, required?: number) => void,
): void {
  const drainNext = new Map<string, string[]>();
  const addDrainEdge = (from: string, to: string) => {
    drainNext.set(from, [...(drainNext.get(from) ?? []), to]);
  };
  const fittingRole = new Map<string, string>();
  for (const fitting of network.fittings) {
    for (const entry of fitting.ports) fittingRole.set(entry.portId, entry.role);
  }
  const pipeUpstream = new Set(network.pipes.flatMap((pipe) => pipe.drainFlow ? [pipe.drainFlow[0]] : []));
  const pipeDownstream = new Set(network.pipes.flatMap((pipe) => pipe.drainFlow ? [pipe.drainFlow[1]] : []));
  const inletRoles = new Set(["in", "drain-in", "run-in", "branch-in"]);
  const outletRoles = new Set(["out", "drain-out", "run-out"]);
  for (const pipe of network.pipes) {
    if (!pipe.drainFlow) continue;
    addDrainEdge(pipe.drainFlow[0], pipe.drainFlow[1]);
  }
  for (const fitting of network.fittings) {
    if (fitting.type === "wye") {
      const runIn = fitting.ports.find((entry) => entry.role === "run-in")?.portId;
      const runOut = fitting.ports.find((entry) => entry.role === "run-out")?.portId;
      const branch = fitting.ports.find((entry) => entry.role === "branch-in")?.portId;
      if (runIn && runOut) addDrainEdge(runIn, runOut);
      if (branch && runOut) addDrainEdge(branch, runOut);
    } else if (fitting.type === "vent-takeoff" || fitting.type === "tee") {
      const drainIn = fitting.ports.find((entry) => entry.role === "drain-in" || entry.role === "run-in")?.portId;
      const drainOut = fitting.ports.find((entry) => entry.role === "drain-out" || entry.role === "run-out")?.portId;
      if (drainIn && drainOut) addDrainEdge(drainIn, drainOut);
    } else if (fitting.type === "elbow" || fitting.type === "p-trap") {
      const inlet = fitting.ports.find((entry) => entry.role === "in")?.portId;
      const outlet = fitting.ports.find((entry) => entry.role === "out")?.portId;
      if (inlet && outlet) addDrainEdge(inlet, outlet);
    }
  }
  for (const connection of network.connections) {
    const pairs: Array<[string, string]> = [[connection.aPortId, connection.bPortId], [connection.bPortId, connection.aPortId]];
    for (const [from, to] of pairs) {
      const fromRole = fittingRole.get(from);
      const toRole = fittingRole.get(to);
      const leavesTowardDrain = pipeDownstream.has(from) || (fromRole !== undefined && outletRoles.has(fromRole)) ||
        network.fixtures.some((fixture) => fixture.drainPortId === from);
      const entersDrain = pipeUpstream.has(to) || (toRole !== undefined && inletRoles.has(toRole)) ||
        to === network.terminals.drainPortId;
      if (leavesTowardDrain && entersDrain) addDrainEdge(from, to);
    }
  }

  for (const fixture of network.fixtures) {
    if (!ports.has(fixture.drainPortId)) continue;
    const startId = trapArmStartPort(network, fixture, drainNext);
    const endId = trapArmEndPort(network, fixture, startId, drainNext);
    if (!endId || !ports.has(startId) || !ports.has(endId)) continue;
    const pending: Array<{ portId: string; developed: number; fall: number; horizontal: number; sizeIn: number }> = [
      { portId: startId, developed: 0, fall: 0, horizontal: 0, sizeIn: 0 },
    ];
    const seen = new Set<string>();
    let reached: { developed: number; fall: number; horizontal: number; sizeIn: number } | undefined;
    while (pending.length) {
      const current = pending.shift()!;
      if (seen.has(current.portId)) continue;
      seen.add(current.portId);
      if (current.portId === endId) {
        reached = current;
        break;
      }
      for (const next of drainNext.get(current.portId) ?? []) {
        const from = ports.get(current.portId)?.point;
        const to = ports.get(next)?.point;
        if (!from || !to) continue;
        const pipe = network.pipes.find((candidate) =>
          (candidate.fromPortId === current.portId && candidate.toPortId === next) ||
          (candidate.toPortId === current.portId && candidate.fromPortId === next));
        const developed = pipe ? Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z) : 0;
        const horizontal = pipe ? Math.hypot(to.x - from.x, to.z - from.z) : 0;
        const fall = pipe ? Math.max(0, from.y - to.y) : 0;
        pending.push({
          portId: next,
          developed: current.developed + developed,
          fall: current.fall + fall,
          horizontal: current.horizontal + horizontal,
          sizeIn: pipe?.sizeIn ?? current.sizeIn,
        });
      }
    }
    if (!reached) continue;
    const size = asNominal(reached.sizeIn) ?? asNominal(LANE3_DFU[fixture.kind].trap) ?? 1.5;
    const maxLength = fixture.kind === "water-closet" ? UPC_TRAP_ARM.waterClosetMaxIn : UPC_TRAP_ARM.maxIn[size];
    const minLength = fixture.kind === "water-closet" ? 0 : 2 * size;
    if (reached.developed > maxLength + 0.5) {
      fail("trap arm length", "Trap-arm developed length exceeds the code maximum for this pipe size.",
        fixture.id, reached.developed, maxLength);
    } else if (fixture.kind !== "water-closet" && reached.developed + 0.2 < minLength) {
      fail("trap arm length", "Trap-arm developed length is shorter than twice the nominal pipe diameter.",
        fixture.id, reached.developed, minLength);
    }
    if (reached.fall > size + EPS) {
      fail("trap arm fall", "Trap-arm vertical fall exceeds one nominal pipe diameter.",
        fixture.id, reached.fall, size);
    }
    if (reached.horizontal > EPS) {
      const slope = reached.fall / reached.horizontal * 12;
      if (slope + EPS < 0.25) {
        fail("trap arm slope", "Trap-arm slope is flatter than 0.25 in/ft.", fixture.id, slope, 0.25);
      }
    }
  }

  const pipeLoad = new Map<string, { dfu: number; waterClosets: number; minDrain: number }>();
  const pipeByUpstream = new Map(network.pipes.filter((pipe) => pipe.drainFlow)
    .map((pipe) => [pipe.drainFlow![0], pipe] as const));
  for (const fixture of network.fixtures) {
    const entry = LANE3_DFU[fixture.kind] ?? LANE3_DFU.other;
    const pending = [fixture.drainPortId];
    const seen = new Set<string>();
    while (pending.length) {
      const current = pending.pop()!;
      if (seen.has(current)) continue;
      seen.add(current);
      const pipe = pipeByUpstream.get(current);
      if (pipe) {
        const load = pipeLoad.get(pipe.id) ?? { dfu: 0, waterClosets: 0, minDrain: 0 };
        load.dfu += entry.dfu;
        load.minDrain = Math.max(load.minDrain, entry.minDrain);
        if (fixture.kind === "water-closet") load.waterClosets += 1;
        pipeLoad.set(pipe.id, load);
      }
      for (const next of drainNext.get(current) ?? []) pending.push(next);
    }
  }
  for (const pipe of network.pipes) {
    if (pipe.service !== "drain" && pipe.service !== "wet-vent") continue;
    const load = pipeLoad.get(pipe.id);
    if (!load) continue;
    const from = ports.get(pipe.fromPortId)?.point;
    const to = ports.get(pipe.toPortId)?.point;
    const vertical = !!from && !!to && Math.hypot(to.x - from.x, to.z - from.z) <= EPS;
    const tableSize = minimumDrainSizeForLoad(load.dfu, load.waterClosets, vertical);
    if (tableSize === undefined) {
      fail("drain DFU size",
        `Drain load of ${load.dfu} DFU` +
          (load.waterClosets ? ` and ${load.waterClosets} water closet(s)` : "") +
          " exceeds UPC Table 703.2 capacity for the available pipe sizes.",
        pipe.id, load.dfu, vertical ? 256 : 216);
      continue;
    }
    const required = Math.max(load.minDrain, tableSize);
    if (pipe.sizeIn + EPS < required) {
      fail("drain DFU size",
        `Drain or wet-vent pipe is smaller than the minimum for its ${load.dfu} DFU load` +
          (load.waterClosets ? ` and ${load.waterClosets} water closet(s)` : "") + ".",
        pipe.id, pipe.sizeIn, required);
    }
  }
}

/**
 * Independently derive service graphs from physical ports, pipe service, and
 * fitting passages. This module consumes serialized geometry only and imports
 * no candidate-generation or router code.
 */
export function checkPortNetwork(network: PortNetwork, site?: Lane3Site, material: Material = "ABS"): PortNetworkCheck {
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
      !network.terminals ||
      (network.supplementalVentPipeIds !== undefined && !Array.isArray(network.supplementalVentPipeIds)) ||
      (network.joistSpaceVentPipeIds !== undefined && !Array.isArray(network.joistSpaceVentPipeIds)) ||
      (network.yellowVentPipeIds !== undefined && !Array.isArray(network.yellowVentPipeIds))) {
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
  const supplementalVentPipeIds = new Set(network.supplementalVentPipeIds ?? []);
  const joistSpaceVentPipeIds = new Set(network.joistSpaceVentPipeIds ?? []);
  const yellowVentPipeIds = new Set(network.yellowVentPipeIds ?? []);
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

  for (const pipeId of supplementalVentPipeIds) {
    const pipe = network.pipes.find((candidate) => candidate?.id === pipeId);
    const attachedToTakeoff = !!pipe && network.fittings.some((fitting) => fitting?.type === "vent-takeoff" &&
      fitting.ports.some((entry) => (entry.role === "drain-in" || entry.role === "drain-out") &&
        [pipe.fromPortId, pipe.toPortId].some((portId) => root(portId) === root(entry.portId))));
    if (!pipe || pipe.service !== "drain" || pipe.sizeIn + EPS < 2 || !attachedToTakeoff) {
      fail("supplemental vent pipe", "A supplemental vent must be a 2-inch-or-larger drain pipe attached to a vent takeoff.", pipeId);
      continue;
    }
    addUndirected(air, airGraph, pipe.fromPortId, pipe.toPortId);
  }
  for (const pipeId of yellowVentPipeIds) {
    const pipe = network.pipes.find((candidate) => candidate?.id === pipeId);
    if (!pipe || pipe.service !== "dry-vent") {
      fail("yellow vent declaration", "A yellow vent declaration must name an existing dry-vent segment.", pipeId);
      continue;
    }
    review("yellow dry vent angle", "This dry-vent segment uses the 30-degree yellow allowance and is not a clean code pass.", pipeId);
  }
  for (const pipeId of joistSpaceVentPipeIds) {
    const pipe = network.pipes.find((candidate) => candidate?.id === pipeId);
    const from = pipe ? ports.get(pipe.fromPortId)?.point : undefined;
    const to = pipe ? ports.get(pipe.toPortId)?.point : undefined;
    const joists = (site?.members ?? []).filter((member) => member.kind === "joist");
    const spans = (member: Member) => ({ x: member.box.max.x - member.box.min.x,
      y: member.box.max.y - member.box.min.y, z: member.box.max.z - member.box.min.z });
    const spacingAxis = joists.length ? (["x", "y", "z"] as const).reduce((best, axis) =>
      spans(joists[0])[axis] < spans(joists[0])[best] ? axis : best, "x" as const) : undefined;
    const runAxis = spacingAxis === "x" ? "z" : "x";
    const margins = pipe ? (pipeOutsideDiameter(pipe.sizeIn) / 2 + (site?.pipeClearanceIn ?? 0)) : Infinity;
    const ordered = spacingAxis ? joists.map((member) => ({ min: member.box.min[spacingAxis], max: member.box.max[spacingAxis] }))
      .sort((a, b) => a.min - b.min) : [];
    const bayContains = spacingAxis && from && to && ordered.some((left, index) => {
      const right = ordered[index + 1];
      return !!right && Math.abs(from[spacingAxis] - to[spacingAxis]) <= EPS &&
        from[spacingAxis] >= left.max + margins - EPS && from[spacingAxis] <= right.min - margins + EPS;
    });
    const runBounds = joists.length ? {
      min: Math.min(...joists.map((member) => member.box.min[runAxis])),
      max: Math.max(...joists.map((member) => member.box.max[runAxis])),
    } : undefined;
    const yBounds = joists.length ? {
      min: Math.max(...joists.map((member) => member.box.min.y)),
      max: Math.min(...joists.map((member) => member.box.max.y)),
    } : undefined;
    const joistSpaceFixture = pipeId.startsWith("joist-space-vent.")
      ? network.fixtures.find((fixture) => fixture?.id === pipeId.slice("joist-space-vent.".length)) : undefined;
    if (!pipe || pipe.service !== "dry-vent" || !from || !to || !spacingAxis || !bayContains ||
        Math.abs(from[runAxis] - to[runAxis]) <= EPS || !runBounds || !yBounds ||
        Math.min(from[runAxis], to[runAxis]) < runBounds.min - EPS || Math.max(from[runAxis], to[runAxis]) > runBounds.max + EPS ||
        Math.min(from.y, to.y) < yBounds.min - EPS || Math.max(from.y, to.y) > yBounds.max + EPS ||
        (yellowVentPipeIds.has(pipeId)
          ? Math.atan2(Math.abs(to.y - from.y), Math.abs(to[runAxis] - from[runAxis])) + EPS < Math.PI / 6 ||
            !joistSpaceFixture || Math.max(from.y, to.y) >= joistSpaceFixture.floodRimElevationIn + 6 - EPS
          : to.y - from.y + EPS < Math.abs(to[runAxis] - from[runAxis]))) {
      fail("joist-space vent run", "A declared joist-space vent must be a dry-vent pipe contained in one existing joist bay.", pipeId);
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
      if (fitting.type !== "elbow" && fitting.type !== "p-trap") continue;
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
      const yellowTakeoff = network.pipes.some((pipe) => pipe.service === "dry-vent" && yellowVentPipeIds.has(pipe.id) &&
        [pipe.fromPortId, pipe.toPortId].some((portId) => root(portId) === root(vent)) &&
        network.fixtures.some((fixture) => fixture && root(fixture.airPortId) === root(vent) &&
          ports.get(vent)!.point.y < fixture.floodRimElevationIn + 6 - EPS));
      if (ventAxis.y <= EPS || (ventAxis.y + EPS < ventHorizontal && !(yellowTakeoff && ventAxis.y + EPS >= 0.5))) {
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
    } else if (fitting.type === "p-trap") {
      const inlet = byRole.get("in");
      const outlet = byRole.get("out");
      if (byRole.size !== 2 || !inlet || !outlet) {
        fail("p-trap port roles", "A P-trap needs exactly in and out ports.", fitting.id);
        continue;
      }
      if ([inlet, outlet].some((id) => drainFittingNodes.has(root(id)))) {
        drainPaths = [[inlet, outlet]];
      }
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
        if (representative && nextRepresentative && dryPipe &&
            representative.point.y <= rim + EPS) {
          const rise = nextRepresentative.point.y - representative.point.y;
          const horizontal = Math.hypot(nextRepresentative.point.x - representative.point.x, nextRepresentative.point.z - representative.point.z);
          const yellowShallowRise = yellowVentPipeIds.has(dryPipe.id) &&
            Math.max(representative.point.y, nextRepresentative.point.y) < fixture.floodRimElevationIn + 6 - EPS &&
            rise > EPS && Math.atan2(rise, horizontal) + EPS >= Math.PI / 6;
          if (rise < -EPS || (rise + EPS < horizontal && !yellowShallowRise)) {
            fail("UPC 905 dry vent rise", "Dry vent segments must rise at 45 degrees or steeper until above the flood rim unless explicitly labeled as a yellow 30-degree alternative.", dryPipe.id, rise - horizontal, 0);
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

  checkPipeAndFittingClearance(network, ports, fail);
  if (material !== "ABS" && material !== "PVC") {
    unsupportedRules.push(`Pipe material ${String(material)} is unsupported for catalog hub measurements.`);
  }
  checkFittingMakeup(network, material === "PVC" ? "PVC" : "ABS", fail);
  checkHorizontalDryVentSlope(network, ports, fail);
  checkTrapArmsAndDfu(network, ports, fail);
  if (site) checkSiteOpenings(site, network, ports, fail, warn, review);

  const status = violations.length ? "rejected" : unsupportedRules.length ? "unsupported" : needsReview.length ? "needs_review" : "screened";
  return { status, violations, warnings, needsReview, unsupportedRules, graphs: { drain, air } };
}
