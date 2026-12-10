import type { Analysis, Nominal, Project, Vec3 } from "../types";

/** What a node is in the routed DWV, independent of how the router searched. */
export type DwvKind = "fixture" | "fitting" | "pipe" | "penetration" | "main" | "stack" | "terminal";

export type DwvRole = "drain" | "vent";

export type PipeOrientation = "vertical" | "horizontal" | "45";

export interface DwvNode {
  id: string;
  kind: DwvKind;
  role: DwvRole;
  name: string;
  runId?: string;
  fixtureId?: string;
  size?: Nominal;
  lengthIn?: number;
  slopeInPerFt?: number;
  orientation?: PipeOrientation;
  a?: Vec3;
  b?: Vec3;
  at?: Vec3;
  /** san-tee, wye, combo, 45, 90, coupling, trap, flange, closet-bend, cleanout. */
  fitting?: string;
  dirClass?: string;
  /** bottom-plate, top-plate, stud, joist, subfloor. */
  member?: string;
  memberLabel?: string;
  existing?: boolean;
  holeId?: string;
}

export interface DwvEdge {
  id: string;
  from: string;
  to: string;
  role: DwvRole;
}

/** One rule result. Red and amber are the ones the check table counts. */
export interface GraphHit {
  ruleId: string;
  title: string;
  status: "pass" | "amber" | "red";
  explanation: string;
  nodeIds: string[];
  /** True when the classic rule engine already checked this. */
  classic: boolean;
  section: string;
}

/** The routed system as a directed graph. Drain edges follow the flow. Vent edges run from the drain connection toward the terminal. */
export interface DwvGraph {
  nodes: DwvNode[];
  edges: DwvEdge[];
}

export function orientationOf(a: Vec3, b: Vec3): PipeOrientation {
  const plan = Math.hypot(b.x - a.x, b.z - a.z);
  const rise = Math.abs(b.y - a.y);
  if (plan < 0.45 && rise >= plan) return "vertical";
  if (rise < 0.45 && plan >= rise) return "horizontal";
  const angle = (Math.atan2(rise, Math.max(plan, 0.01)) * 180) / Math.PI;
  if (angle >= 32 && angle <= 58) return "45";
  return angle > 58 ? "vertical" : "horizontal";
}

function fittingName(catalogId: string, kind?: string): string {
  const id = kind ?? catalogId;
  if (id.includes("san")) return "san-tee";
  if (id.includes("combo")) return "combo";
  if (id.includes("wye")) return "wye";
  if (id.includes("eighth") || id.includes("45")) return "45";
  if (id.includes("quarter") || id.includes("long-sweep") || id === "90") return "90";
  if (id.includes("sixteenth") || id.includes("22")) return "22.5";
  if (id.includes("trap")) return "trap";
  if (id.includes("flange")) return "flange";
  if (id.includes("closet")) return "closet-bend";
  if (id.includes("coupling") || id.includes("hub") || id.includes("bushing") || id.includes("reducer")) return "coupling";
  if (id.includes("cleanout")) return "cleanout";
  return id;
}

function near(a: Vec3, b: Vec3, limit = 2.5): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= limit;
}

/** Build the DWV graph from a finished route. The search graph is not an input. */
export function buildDwvGraph(project: Project, analysis: Pick<Analysis, "built" | "holes">): DwvGraph {
  const nodes: DwvNode[] = [];
  const edges: DwvEdge[] = [];
  let edgeCount = 0;
  const link = (from: string, to: string, role: DwvRole) => {
    if (!from || !to || from === to) return;
    if (edges.some((edge) => edge.from === from && edge.to === to && edge.role === role)) return;
    edges.push({ id: `e${edgeCount++}`, from, to, role });
  };

  nodes.push({ id: "main", kind: "main", role: "drain", name: "Main drain", runId: "main-drain" });
  nodes.push({ id: "stack", kind: "stack", role: "vent", name: "Stack", runId: "air-stack" });
  const stackRun = project.runs.find((run) => run.id === "air-stack");
  const terminalAt = stackRun?.points.reduce((top, point) => (point.y > top.y ? point : top), stackRun.points[0]);
  if (terminalAt) {
    nodes.push({ id: "terminal", kind: "terminal", role: "vent", name: "Vent terminal", runId: "air-stack", at: terminalAt });
    link("stack", "terminal", "vent");
  }

  const pipeByRun = new Map<string, string[]>();
  for (const built of analysis.built) {
    const run = built.spec;
    const role: DwvRole = run.service;
    const ids: string[] = [];
    built.segments.forEach((segment, index) => {
      const plan = Math.hypot(segment.b.x - segment.a.x, segment.b.z - segment.a.z);
      const drop = segment.a.y - segment.b.y;
      const node: DwvNode = {
        id: segment.id,
        kind: "pipe",
        role,
        name: `${run.size}" ${run.name}`,
        runId: run.id,
        size: segment.size,
        lengthIn: Math.hypot(segment.b.x - segment.a.x, segment.b.y - segment.a.y, segment.b.z - segment.a.z),
        slopeInPerFt: plan > 0.5 ? (drop / plan) * 12 : undefined,
        orientation: orientationOf(segment.a, segment.b),
        a: segment.a,
        b: segment.b,
      };
      nodes.push(node);
      ids.push(segment.id);
      const previous = ids[index - 1];
      if (!previous) return;
      const joint = segment.a;
      const fitting = built.fittings.find((item) => near(item.at, joint, 1.6) && item.catalogId !== "existing-hole");
      if (fitting && !nodes.some((item) => item.id === fitting.id)) {
        nodes.push({
          id: fitting.id,
          kind: "fitting",
          role,
          name: fittingName(fitting.catalogId, fitting.kind),
          runId: run.id,
          fitting: fittingName(fitting.catalogId, fitting.kind),
          dirClass: fitting.dirClass,
          at: fitting.at,
          size: run.size,
        });
        link(previous, fitting.id, role);
        link(fitting.id, segment.id, role);
      } else if (fitting) {
        link(previous, fitting.id, role);
        link(fitting.id, segment.id, role);
      } else {
        link(previous, segment.id, role);
      }
    });
    for (const fitting of built.fittings) {
      if (fitting.catalogId === "existing-hole" || nodes.some((item) => item.id === fitting.id)) continue;
      nodes.push({
        id: fitting.id,
        kind: "fitting",
        role,
        name: fittingName(fitting.catalogId, fitting.kind),
        runId: run.id,
        fitting: fittingName(fitting.catalogId, fitting.kind),
        dirClass: fitting.dirClass,
        at: fitting.at,
        size: run.size,
      });
      const first = ids[0];
      if (first && (fitting.role === "trap" || fitting.role === "flange" || fitting.catalogId.includes("trap") || fitting.catalogId.includes("flange"))) {
        link(fitting.id, first, role);
      }
    }
    pipeByRun.set(run.id, ids);
    if (run.id === "main-drain" && ids[0]) link("main", ids[0], "drain");
    if (run.id === "air-stack" && ids[0]) link("stack", ids[0], "vent");
  }

  for (const hole of analysis.holes) {
    if (hole.memberKind === "blocking") continue;
    const member = hole.memberKind === "plate" ? (hole.center.y > 12 ? "top-plate" : "bottom-plate") : hole.memberKind;
    const existing = (project.existingHoles ?? []).find(
      (item) => Math.hypot(item.center.x - hole.center.x, item.center.y - hole.center.y, item.center.z - hole.center.z) < 1.5,
    );
    const id = `pen:${hole.id}`;
    const run = project.runs.find((item) => item.id === hole.runId);
    nodes.push({
      id,
      kind: "penetration",
      role: hole.service,
      name: `${existing ? "existing" : "new"} ${member} ${hole.memberLabel}`,
      runId: hole.runId,
      member,
      memberLabel: hole.memberLabel,
      existing: Boolean(existing),
      holeId: existing?.id ?? hole.id,
      at: hole.center,
      size: hole.size,
    });
    if (hole.segmentId) link(hole.segmentId, id, hole.service);
    if (member === "top-plate" && run?.service === "vent") link(id, "terminal", "vent");
  }

  for (const built of analysis.built) {
    const run = built.spec;
    const ids = pipeByRun.get(run.id) ?? [];
    const lastId = ids[ids.length - 1];
    const last = run.points[run.points.length - 1];
    if (!lastId || !last) continue;
    if (run.service === "drain" && run.id !== "main-drain") {
      const host = analysis.built.find((other) => {
        if (other.spec.id === run.id || other.spec.service !== "drain") return false;
        return other.segments.some((segment) => near(segment.a, last, 3) || near(segment.b, last, 3) || pointNearSegment(last, segment.a, segment.b, 2.2));
      });
      const hostPipe = host?.segments.find(
        (segment) => near(segment.a, last, 3) || near(segment.b, last, 3) || pointNearSegment(last, segment.a, segment.b, 2.2),
      );
      if (host?.spec.id === "main-drain") link(lastId, "main", "drain");
      else if (hostPipe) link(lastId, hostPipe.id, "drain");
    }
    if (run.service === "vent" && run.id !== "air-stack") {
      const onStack = stackRun?.points.some((point) => near(point, last, 3.5)) || (stackRun && pointNearPolyline(last, stackRun.points, 2.2));
      if (onStack) link(lastId, "stack", "vent");
      else {
        const host = analysis.built.find((other) => {
          if (other.spec.id === run.id || other.spec.service !== "vent") return false;
          return other.segments.some((segment) => pointNearSegment(last, segment.a, segment.b, 2.2));
        });
        const hostPipe = host?.segments.find((segment) => pointNearSegment(last, segment.a, segment.b, 2.2));
        if (hostPipe) link(lastId, hostPipe.id, "vent");
      }
    }
  }

  for (const fixture of project.fixtures) {
    const id = `fix:${fixture.id}`;
    nodes.push({
      id,
      kind: "fixture",
      role: "drain",
      name: fixture.name,
      fixtureId: fixture.id,
      runId: fixture.drainRunId,
      at: project.runs.find((run) => run.id === fixture.drainRunId)?.points[0],
    });
    const drainPipes = pipeByRun.get(fixture.drainRunId) ?? [];
    const trap = nodes.find((node) => node.runId === fixture.drainRunId && (node.fitting === "trap" || node.fitting === "flange" || node.fitting === "closet-bend"));
    if (trap) link(id, trap.id, "drain");
    else if (drainPipes[0]) link(id, drainPipes[0], "drain");
    const ventPipes = fixture.ventRunId ? (pipeByRun.get(fixture.ventRunId) ?? []) : [];
    if (ventPipes[0]) link(id, ventPipes[0], "vent");
  }

  return { nodes, edges };
}

export function nodeById(graph: DwvGraph, id: string): DwvNode | undefined {
  return graph.nodes.find((node) => node.id === id);
}

/** Follow directed edges. Fixture nodes may leave on either role. */
export function reaches(graph: DwvGraph, startId: string, role: DwvRole, done: (node: DwvNode) => boolean): boolean {
  const seen = new Set<string>();
  const queue = [startId];
  while (queue.length) {
    const id = queue.shift();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const node = nodeById(graph, id);
    if (!node) continue;
    if (id !== startId && done(node)) return true;
    for (const edge of graph.edges) {
      if (edge.from !== id) continue;
      if (node.kind !== "fixture" && edge.role !== role) continue;
      if (node.kind === "fixture" && edge.role !== role) continue;
      queue.push(edge.to);
    }
  }
  return false;
}

export function downstream(graph: DwvGraph, id: string): DwvNode[] {
  const out: DwvNode[] = [];
  for (const edge of graph.edges) {
    if (edge.from !== id) continue;
    const node = nodeById(graph, edge.to);
    if (node) out.push(node);
  }
  return out;
}

/** Children for the tree. A root expands along its edges, and a pipe also shows runs that tie into it. */
export interface DwvTree {
  id: string;
  name: string;
  kind: DwvKind;
  status: "pass" | "amber" | "red";
  runId?: string;
  children: DwvTree[];
}

/** Folder tree from a root. Cycles are cut. Depth stays small enough to draw. */
export function buildTree(
  graph: DwvGraph,
  statusFor: (id: string) => "pass" | "amber" | "red",
  rootId: string,
  seen = new Set<string>(),
  depth = 0,
): DwvTree | undefined {
  const node = nodeById(graph, rootId);
  if (!node || seen.has(rootId) || depth > 14) return undefined;
  seen.add(rootId);
  const children: DwvTree[] = [];
  for (const child of treeChildren(graph, rootId)) {
    const branch = buildTree(graph, statusFor, child.id, seen, depth + 1);
    if (branch) children.push(branch);
  }
  return { id: node.id, name: node.name, kind: node.kind, status: statusFor(node.id), runId: node.runId, children };
}

export function treeChildren(graph: DwvGraph, id: string): DwvNode[] {
  const seen = new Set<string>();
  const out: DwvNode[] = [];
  const add = (node: DwvNode | undefined) => {
    if (!node || node.id === id || seen.has(node.id)) return;
    seen.add(node.id);
    out.push(node);
  };
  for (const node of downstream(graph, id)) add(node);
  for (const edge of graph.edges) {
    if (edge.to !== id) continue;
    add(nodeById(graph, edge.from));
  }
  return out;
}

export function formatGraph(graph: DwvGraph): string {
  const lines: string[] = [];
  for (const node of graph.nodes) {
    const where = node.a && node.b ? ` (${node.a.x.toFixed(1)},${node.a.y.toFixed(1)},${node.a.z.toFixed(1)}) → (${node.b.x.toFixed(1)},${node.b.y.toFixed(1)},${node.b.z.toFixed(1)})` : node.at ? ` @ (${node.at.x.toFixed(1)},${node.at.y.toFixed(1)},${node.at.z.toFixed(1)})` : "";
    const extra = [
      node.orientation,
      node.lengthIn !== undefined ? `${node.lengthIn.toFixed(1)}"` : "",
      node.slopeInPerFt !== undefined ? `${node.slopeInPerFt.toFixed(3)} in/ft` : "",
      node.existing ? "existing" : "",
      node.member ?? "",
    ]
      .filter(Boolean)
      .join(" ");
    lines.push(`${node.kind}\t${node.role}\t${node.id}\t${node.name}${extra ? ` ${extra}` : ""}${where}`);
  }
  lines.push("");
  for (const edge of graph.edges) lines.push(`${edge.role}\t${edge.from} → ${edge.to}`);
  return lines.join("\n");
}

function pointNearSegment(p: Vec3, a: Vec3, b: Vec3, limit: number): boolean {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  const t = len2 < 1e-8 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / len2));
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t), p.z - (a.z + abz * t)) <= limit;
}

function pointNearPolyline(p: Vec3, points: Vec3[], limit: number): boolean {
  for (let i = 1; i < points.length; i++) if (pointNearSegment(p, points[i - 1], points[i], limit)) return true;
  return false;
}
