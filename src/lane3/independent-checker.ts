import { checkUPC708Grade } from "./upc/grade-708";

/**
 * Independent replay for the lane3 search experiment.
 *
 * This module intentionally imports no route-generation, geometry, or code-rule
 * helpers. It accepts plain serialized coordinates and raw job dimensions, then
 * recomputes the checks below. It reports `screened`, never code-compliant;
 * UPC venting, trap-arm, fittings, and several structural cases remain outside
 * this first checker increment.
 */

export type Point3 = { x: number; y: number; z: number };
export type Service = "drain" | "vent";

export interface CheckJob {
  terminals: { drain: string; vent: string };
  fixtures: { id: string; drainNode: string; ventNode: string }[];
  outsideDiameterIn: Record<string, number>;
  rules: {
    minimumPipeClearanceIn: number;
    minimumFramingClearanceIn?: number;
    allowProposedOpenings?: boolean;
  };
  framingObstacles?: { id: string; min: Point3; max: Point3; penetrationAxis?: "x" | "y" | "z" }[];
  openings?: {
    id: string;
    memberId: string;
    diameterIn: number;
    centerDepthIn: number;
    alongIn: number;
    axis: "x" | "y" | "z";
    center: Point3;
    status: "existing" | "proposed";
  }[];
  /** UPC 708.1's 1% exception is limited to impractical 4-inch+ runs with AHJ approval. */
  impracticalFourInchSlopeException?: boolean;
  approvedFourInchSlopeException?: boolean;
  structuralMembers?: {
    id: string;
    kind: "joist" | "stud";
    depthIn: number;
    bearing: boolean;
  }[];
}

export interface CandidateRoute {
  nodes: { id: string; point: Point3 }[];
  segments: {
    id: string;
    from: string;
    to: string;
    size: string | number;
    services: Service[];
    drainFlow?: [string, string];
  }[];
  penetrations?: {
    id: string;
    openingId: string;
    segmentId: string;
  }[];
}

export interface CheckFinding {
  rule: string;
  objectId?: string;
  severity: "violation" | "warning";
  message: string;
  measured?: number;
  required?: number;
}

export interface IndependentCheck {
  status: "screened" | "rejected";
  violations: CheckFinding[];
  warnings: CheckFinding[];
  unverified: string[];
}

const unverifiedRules = [
  "UPC drainage fixture-unit and pipe-capacity tables",
  "UPC trap-arm lengths and complete vent sizing/arrangement requirements",
  "UPC wet-vent eligibility, including clothes-washer discharge, pending the adopted Washington clause",
  "fitting type, orientation, catalog body, and center-to-end dimensions",
  "valid openings through framing, engineered joist hole charts, stud edge/placement rules, and framing-member rules",
  "cleanout, support, and access requirements",
];

function finitePoint(point: Point3): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y) && Number.isFinite(point.z);
}

function distance(a: Point3, b: Point3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

function dot(a: Point3, b: Point3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function subtract(a: Point3, b: Point3): Point3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

/** Minimum centerline distance between two finite 3D segments. */
function segmentDistance(p1: Point3, q1: Point3, p2: Point3, q2: Point3): number {
  const d1 = subtract(q1, p1);
  const d2 = subtract(q2, p2);
  const r = subtract(p1, p2);
  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);
  let s = 0;
  let t = 0;
  const epsilon = 1e-12;

  if (a <= epsilon && e <= epsilon) return distance(p1, p2);
  if (a <= epsilon) {
    t = Math.max(0, Math.min(1, f / e));
  } else {
    const c = dot(d1, r);
    if (e <= epsilon) {
      s = Math.max(0, Math.min(1, -c / a));
    } else {
      const b = dot(d1, d2);
      const denominator = a * e - b * b;
      if (denominator > epsilon) s = Math.max(0, Math.min(1, (b * f - c * e) / denominator));
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.max(0, Math.min(1, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.max(0, Math.min(1, (b - c) / a));
      }
    }
  }
  const delta = {
    x: r.x + s * d1.x - t * d2.x,
    y: r.y + s * d1.y - t * d2.y,
    z: r.z + s * d1.z - t * d2.z,
  };
  return Math.hypot(delta.x, delta.y, delta.z);
}

function distanceToBox(point: Point3, min: Point3, max: Point3): number {
  const dx = Math.max(min.x - point.x, 0, point.x - max.x);
  const dy = Math.max(min.y - point.y, 0, point.y - max.y);
  const dz = Math.max(min.z - point.z, 0, point.z - max.z);
  return Math.hypot(dx, dy, dz);
}

/** Exact piecewise-quadratic minimum distance from a finite segment to an AABB. */
function segmentBoxDistance(a: Point3, b: Point3, min: Point3, max: Point3): number {
  const direction = subtract(b, a);
  const cuts = [0, 1];
  for (const axis of ["x", "y", "z"] as const) {
    if (Math.abs(direction[axis]) <= 1e-12) continue;
    for (const boundary of [min[axis], max[axis]]) {
      const t = (boundary - a[axis]) / direction[axis];
      if (t > 0 && t < 1) cuts.push(t);
    }
  }
  cuts.sort((left, right) => left - right);
  const pointAt = (t: number): Point3 => ({
    x: a.x + direction.x * t,
    y: a.y + direction.y * t,
    z: a.z + direction.z * t,
  });
  let best = Math.min(distanceToBox(pointAt(0), min, max), distanceToBox(pointAt(1), min, max));
  for (let index = 0; index < cuts.length - 1; index++) {
    const lowT = cuts[index];
    const highT = cuts[index + 1];
    const middle = pointAt((lowT + highT) / 2);
    let quadratic = 0;
    let linear = 0;
    for (const axis of ["x", "y", "z"] as const) {
      let boundary: number | undefined;
      if (middle[axis] < min[axis]) boundary = min[axis];
      else if (middle[axis] > max[axis]) boundary = max[axis];
      if (boundary === undefined) continue;
      quadratic += direction[axis] * direction[axis];
      linear += direction[axis] * (a[axis] - boundary);
    }
    const stationary = quadratic > 1e-12 ? -linear / quadratic : lowT;
    const nearestT = Math.max(lowT, Math.min(highT, stationary));
    best = Math.min(best, distanceToBox(pointAt(nearestT), min, max));
  }
  return best;
}

function passesThroughDeclaredOpening(
  a: Point3,
  b: Point3,
  pipeRadius: number,
  obstacle: { min: Point3; max: Point3; penetrationAxis?: "x" | "y" | "z" },
  hole: NonNullable<CheckJob["openings"]>[number],
): boolean {
  const axis = obstacle.penetrationAxis;
  if (!axis || hole.axis !== axis || !hole.center || !finitePoint(hole.center) ||
      !Number.isFinite(hole.diameterIn) || hole.diameterIn <= 0 || hole.diameterIn / 2 <= pipeRadius) return false;

  const direction = subtract(b, a);
  const length = distance(a, b);
  if (length <= 1e-9 || Math.abs(direction[axis]) / length < Math.cos(Math.PI / 36)) return false;
  if (hole.center[axis] < obstacle.min[axis] - 1e-7 || hole.center[axis] > obstacle.max[axis] + 1e-7) return false;

  let enter = (obstacle.min[axis] - a[axis]) / direction[axis];
  let leave = (obstacle.max[axis] - a[axis]) / direction[axis];
  if (enter > leave) [enter, leave] = [leave, enter];
  if (enter < -1e-7 || leave > 1 + 1e-7) return false;

  const otherAxes = (["x", "y", "z"] as const).filter((value) => value !== axis);
  const allowance = hole.diameterIn / 2 - pipeRadius;
  for (const t of [Math.max(0, enter), Math.min(1, leave)]) {
    const offset = Math.hypot(
      a[otherAxes[0]] + direction[otherAxes[0]] * t - hole.center[otherAxes[0]],
      a[otherAxes[1]] + direction[otherAxes[1]] * t - hole.center[otherAxes[1]],
    );
    if (offset > allowance + 1e-7) return false;
  }
  return true;
}

function reachable(graph: Map<string, string[]>, start: string, target: string): boolean {
  const queue = [start];
  const seen = new Set<string>();
  while (queue.length) {
    const node = queue.shift();
    if (node === undefined || seen.has(node)) continue;
    if (node === target) return true;
    seen.add(node);
    queue.push(...(graph.get(node) ?? []));
  }
  return false;
}

function hasDrainCycle(graph: Map<string, string[]>): boolean {
  const active = new Set<string>();
  const done = new Set<string>();
  const visit = (node: string): boolean => {
    if (active.has(node)) return true;
    if (done.has(node)) return false;
    active.add(node);
    for (const next of graph.get(node) ?? []) if (visit(next)) return true;
    active.delete(node);
    done.add(node);
    return false;
  };
  for (const node of graph.keys()) if (visit(node)) return true;
  return false;
}

function hasUndirectedCycle(edges: [string, string][]): boolean {
  const parent = new Map<string, string>();
  const rootOf = (node: string): string => {
    const parentNode = parent.get(node);
    if (parentNode === undefined) {
      parent.set(node, node);
      return node;
    }
    if (parentNode === node) return node;
    const root = rootOf(parentNode);
    parent.set(node, root);
    return root;
  };
  for (const [a, b] of edges) {
    const rootA = rootOf(a);
    const rootB = rootOf(b);
    if (rootA === rootB) return true;
    parent.set(rootA, rootB);
  }
  return false;
}

export function checkCandidate(job: CheckJob, route: CandidateRoute): IndependentCheck {
  const violations: CheckFinding[] = [];
  const warnings: CheckFinding[] = [];
  const fail = (rule: string, message: string, objectId?: string, measured?: number, required?: number) =>
    violations.push({ rule, message, objectId, measured, required, severity: "violation" });
  const warn = (rule: string, message: string, objectId?: string, measured?: number, required?: number) =>
    warnings.push({ rule, message, objectId, measured, required, severity: "warning" });

  if (!route || !Array.isArray(route.nodes) || !Array.isArray(route.segments)) {
    return { status: "rejected", violations: [{ rule: "route format", severity: "violation", message: "Route nodes and segments must be arrays." }], warnings, unverified: unverifiedRules };
  }
  const nodes = new Map<string, Point3>();
  for (const row of route.nodes) {
    if (!row || typeof row.id !== "string" || !row.id || nodes.has(row.id) || !row.point || !finitePoint(row.point)) {
      fail("route format", "Node IDs must be unique and points finite.", row?.id);
      continue;
    }
    nodes.set(row.id, { x: row.point.x, y: row.point.y, z: row.point.z });
  }
  if (!nodes.has(job.terminals.drain) || !nodes.has(job.terminals.vent)) {
    fail("terminal nodes", "The route must contain both declared terminal nodes.");
  }

  const drainGraph = new Map<string, string[]>();
  const ventGraph = new Map<string, string[]>();
  const ventLinks: [string, string][] = [];
  const segmentIds = new Set<string>();
  const validSegments: { segment: CandidateRoute["segments"][number]; a: Point3; b: Point3; radius: number }[] = [];
  for (const segment of route.segments) {
    const a = nodes.get(segment.from);
    const b = nodes.get(segment.to);
    const outside = job.outsideDiameterIn[String(segment.size)];
    if (!segment.id || segmentIds.has(segment.id) || !a || !b || !Number.isFinite(outside) || outside <= 0 ||
        !Array.isArray(segment.services) || !segment.services.length ||
        segment.services.some((service) => service !== "drain" && service !== "vent")) {
      fail("route format", "Segment IDs, endpoints, services, or pipe sizes are invalid.", segment.id);
      continue;
    }
    segmentIds.add(segment.id);
    validSegments.push({ segment, a, b, radius: outside / 2 });
    if (segment.services.includes("drain")) {
      const flow = segment.drainFlow;
      if (!flow || flow.length !== 2 || !nodes.has(flow[0]) || !nodes.has(flow[1]) ||
          new Set(flow).size !== 2 || !new Set([segment.from, segment.to]).has(flow[0]) ||
          !new Set([segment.from, segment.to]).has(flow[1])) {
        fail("drain flow", "Every drainage segment needs a direction between its endpoints.", segment.id);
      } else {
        drainGraph.set(flow[0], [...(drainGraph.get(flow[0]) ?? []), flow[1]]);
        const grade = checkUPC708Grade({ from: nodes.get(flow[0])!, to: nodes.get(flow[1])!, nominalSizeIn: segment.size }, job);
        if (!grade.passes) {
          fail("minimum drain grade", "Drain segment does not meet UPC 708.1 minimum grade.", segment.id, grade.actualFallIn, grade.requiredFallIn);
        }
      }
    } else if (segment.drainFlow !== undefined) {
      fail("service direction", "A non-drain segment may not declare drain flow.", segment.id);
    }
    if (segment.services.includes("vent")) {
      ventGraph.set(segment.from, [...(ventGraph.get(segment.from) ?? []), segment.to]);
      ventGraph.set(segment.to, [...(ventGraph.get(segment.to) ?? []), segment.from]);
      ventLinks.push([segment.from, segment.to]);
    }
  }

  if (hasDrainCycle(drainGraph)) fail("drain network tree", "Drainage flow contains a directed cycle.");
  for (const [node, downstream] of drainGraph) {
    if (downstream.length > 1) {
      fail("drain network tree", "A drainage node splits into multiple downstream paths.", node, downstream.length, 1);
    }
  }
  for (const row of validSegments) {
    if (!row.segment.services.includes("drain") || !row.segment.drainFlow) continue;
    const [upstream] = row.segment.drainFlow;
    if (!reachable(drainGraph, upstream, job.terminals.drain)) {
      fail("drain connectivity", "A drainage segment does not lead to the declared main terminal.", row.segment.id);
    }
  }
  if (hasUndirectedCycle(ventLinks)) fail("vent network tree", "Vent piping contains a loop.");
  for (const [a, b] of ventLinks) {
    if (!reachable(ventGraph, a, job.terminals.vent) || !reachable(ventGraph, b, job.terminals.vent)) {
      fail("vent connectivity", "A vent segment is outside the network connected to the declared stack.", `${a}/${b}`);
    }
  }
  for (const fixture of job.fixtures) {
    if (!reachable(drainGraph, fixture.drainNode, job.terminals.drain)) {
      fail("drain connectivity", `Fixture ${fixture.id} has no directed drain path to the main.`, fixture.id);
    }
    if (!reachable(ventGraph, fixture.ventNode, job.terminals.vent)) {
      fail("vent connectivity", `Fixture ${fixture.id} has no vent path to the stack.`, fixture.id);
    }
  }

  for (let i = 0; i < validSegments.length; i++) {
    for (let j = i + 1; j < validSegments.length; j++) {
      const left = validSegments[i];
      const right = validSegments[j];
      if ([left.segment.from, left.segment.to].some((node) => node === right.segment.from || node === right.segment.to)) continue;
      const gap = segmentDistance(left.a, left.b, right.a, right.b) - left.radius - right.radius;
      if (gap < -1e-7) {
        fail("pipe collision", "Two unconnected pipe bodies overlap.", `${left.segment.id}/${right.segment.id}`, gap, 0);
      } else if (gap < job.rules.minimumPipeClearanceIn - 1e-7) {
        warn("pipe clearance", "Pipe bodies are closer than the preferred clearance.", `${left.segment.id}/${right.segment.id}`, gap, job.rules.minimumPipeClearanceIn);
      }
    }
  }

  const members = new Map((job.structuralMembers ?? []).map((member) => [member.id, member]));
  const openingsById = new Map<string, NonNullable<CheckJob["openings"]>[number]>();
  for (const opening of job.openings ?? []) {
    const validOpening = opening && typeof opening.id === "string" && opening.id.length > 0 &&
      typeof opening.memberId === "string" && members.has(opening.memberId) &&
      Number.isFinite(opening.diameterIn) && opening.diameterIn > 0 &&
      Number.isFinite(opening.centerDepthIn) && Number.isFinite(opening.alongIn) &&
      ["x", "y", "z"].includes(opening.axis) && finitePoint(opening.center) &&
      (opening.status === "existing" || opening.status === "proposed");
    if (!validOpening || openingsById.has(opening.id)) {
      fail("opening input", "Framing openings need unique IDs and valid raw geometry.", opening?.id);
      continue;
    }
    openingsById.set(opening.id, opening);
  }

  const usedOpenings = new Map<string, NonNullable<CheckJob["openings"]>[number]>();
  const openingUseIds = new Set<string>();
  for (const use of route.penetrations ?? []) {
    const opening = openingsById.get(use.openingId);
    if (!use.id || openingUseIds.has(use.id) || !opening || !segmentIds.has(use.segmentId)) {
      fail("opening reference", "A route penetration must reference a declared opening and route segment.", use.id);
      continue;
    }
    openingUseIds.add(use.id);
    if (usedOpenings.has(opening.id)) {
      fail("opening reuse", "One physical opening cannot host multiple pipe crossings.", opening.id);
      continue;
    }
    if (opening.status === "proposed" && !job.rules.allowProposedOpenings) {
      fail("proposed opening not allowed", "A new framing opening requires explicit project-change opt-in.", opening.id);
      continue;
    }
    if (opening.status === "proposed") {
      warn("proposed framing opening", "This route requires a new, explicitly proposed framing opening.", opening.id);
    }
    usedOpenings.set(opening.id, opening);
  }

  const obstacleIds = new Set<string>();
  if (job.rules.minimumFramingClearanceIn !== undefined &&
      (!Number.isFinite(job.rules.minimumFramingClearanceIn) || job.rules.minimumFramingClearanceIn < 0)) {
    fail("framing clearance input", "Requested framing clearance must be finite and non-negative.");
  }
  for (const obstacle of job.framingObstacles ?? []) {
    const validAxis = obstacle?.penetrationAxis === undefined || ["x", "y", "z"].includes(obstacle.penetrationAxis);
    const validBounds = obstacle && typeof obstacle.id === "string" && obstacle.id.length > 0 &&
      finitePoint(obstacle.min) && finitePoint(obstacle.max) &&
      obstacle.min.x <= obstacle.max.x && obstacle.min.y <= obstacle.max.y && obstacle.min.z <= obstacle.max.z && validAxis;
    if (!validBounds || obstacleIds.has(obstacle.id)) {
      fail("framing obstacle data", "Framing obstacles need a unique ID and finite ordered bounds.", obstacle?.id);
      continue;
    }
    obstacleIds.add(obstacle.id);
    for (const row of validSegments) {
      const gap = segmentBoxDistance(row.a, row.b, obstacle.min, obstacle.max) - row.radius;
      if (gap < -1e-7) {
        const opening = [...usedOpenings.values()].find((item) => item.memberId === obstacle.id &&
          (route.penetrations ?? []).some((use) => use.openingId === item.id && use.segmentId === row.segment.id) &&
          passesThroughDeclaredOpening(row.a, row.b, row.radius, obstacle, item));
        const passesOpening = opening !== undefined;
        if (opening) usedOpenings.delete(opening.id);
        if (!passesOpening) {
          fail("framing collision", "Pipe body intersects a framing solid without a geometrically valid declared opening.", `${row.segment.id}/${obstacle.id}`, gap, 0);
        }
      } else if (gap < (job.rules.minimumFramingClearanceIn ?? 0) - 1e-7) {
        warn("framing clearance", "Pipe body is closer to framing than the requested clearance.", `${row.segment.id}/${obstacle.id}`, gap, job.rules.minimumFramingClearanceIn);
      }
    }
  }

  for (const unused of usedOpenings.values()) {
    if (obstacleIds.has(unused.memberId)) {
      fail("opening not used", "A referenced framing opening does not match a segment crossing.", unused.id);
    }
  }

  const holesByMember = new Map<string, NonNullable<CheckJob["openings"]>>();
  for (const opening of [...openingsById.values()].filter((item) => (route.penetrations ?? []).some((use) => use.openingId === item.id))) {
    const member = members.get(opening.memberId);
    if (!member) {
      fail("structural opening data", "Penetration is missing valid member geometry.", opening.id);
      continue;
    }
    if (member.kind === "joist") {
      const maxDiameter = member.depthIn / 3;
      if (opening.diameterIn > maxDiameter + 1e-7) {
        fail("joist hole diameter", "Joist hole exceeds one-third of member depth.", opening.id, opening.diameterIn, maxDiameter);
      }
      const edgeClearance = Math.min(opening.centerDepthIn, member.depthIn - opening.centerDepthIn) - opening.diameterIn / 2;
      if (edgeClearance < 2 - 1e-7) {
        fail("joist hole edge distance", "Joist hole is less than 2 inches clear of a top or bottom edge.", opening.id, edgeClearance, 2);
      }
    } else {
      const limit = member.depthIn * (member.bearing ? 0.4 : 0.6);
      if (opening.diameterIn > limit + 1e-7) {
        fail("stud hole diameter", "Stud hole exceeds the configured bearing/non-bearing fraction.", opening.id, opening.diameterIn, limit);
      }
    }
    holesByMember.set(opening.memberId, [...(holesByMember.get(opening.memberId) ?? []), opening]);
  }
  for (const [memberId, holes] of holesByMember) {
    const member = members.get(memberId);
    if (member?.kind !== "joist") continue;
    for (let i = 0; i < holes.length; i++) {
      for (let j = i + 1; j < holes.length; j++) {
        const centerGap = Math.hypot(holes[i].alongIn - holes[j].alongIn, holes[i].centerDepthIn - holes[j].centerDepthIn);
        const required = holes[i].diameterIn / 2 + holes[j].diameterIn / 2 + 2;
        if (centerGap < required - 1e-7) {
          fail("joist hole separation", "Joist openings leave less than 2 inches of wood between them.", `${holes[i].id}/${holes[j].id}`, centerGap, required);
        }
      }
    }
  }

  return { status: violations.length ? "rejected" : "screened", violations, warnings, unverified: unverifiedRules };
}
