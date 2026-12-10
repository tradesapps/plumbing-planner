import type { Analysis, BranchRoll, Nominal, Project, Vec3 } from "../types";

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
  /** san-tee, wye, combo, 1/8 bend, long-sweep 90, short sweep, vent 90, P-trap, flange, closet-bend, cleanout. */
  fitting?: string;
  dirClass?: string;
  /** Tee, wye, or combo: host axis, branch direction, and roll about the run. */
  roll?: BranchRoll;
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
  const id = kind && kind !== "elbow" && kind !== "branch" ? kind : catalogId;
  if (id.includes("san")) return "san-tee";
  if (id.includes("combo")) return "combo";
  if (id.includes("wye")) return "wye";
  if (id.includes("eighth") || id === "45") return "1/8 bend";
  if (id.includes("vent-ell") || id.includes("vent ell")) return "vent 90";
  if (id.includes("long-sweep")) return "long-sweep 90";
  if (id.includes("quarter") || id === "90") return "short sweep";
  if (id.includes("sixteenth") || id.includes("22")) return "1/16 bend";
  if (id.includes("trap")) return "P-trap";
  if (id.includes("flange")) return "flange";
  if (id.includes("closet")) return "closet-bend";
  if (id.includes("coupling") || id.includes("hub") || id.includes("bushing") || id.includes("reducer")) return "coupling";
  if (id.includes("cleanout")) return "cleanout";
  return id;
}

function collinearRun(a: Vec3, b: Vec3, c: Vec3, d: Vec3): boolean {
  if (Math.hypot(b.x - c.x, b.y - c.y, b.z - c.z) > 0.4) return false;
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const cdx = d.x - c.x;
  const cdy = d.y - c.y;
  const cdz = d.z - c.z;
  const lab = Math.hypot(abx, aby, abz);
  const lcd = Math.hypot(cdx, cdy, cdz);
  if (lab < 0.15 || lcd < 0.15) return true;
  return (abx * cdx + aby * cdy + abz * cdz) / (lab * lcd) > 0.992;
}

function near(a: Vec3, b: Vec3, limit = 2.5): boolean {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= limit;
}

/**
 * The fitting that belongs at this end of the segment.
 * A segment shorter than the old 1.6" search also reaches the fitting at the other
 * end, and find() returns that one first. The pipe is then linked out of the fitting
 * and straight back into it.
 */
function jointFitting<T extends { at: Vec3; catalogId: string }>(fittings: T[], at: Vec3, other: Vec3): T | undefined {
  let best: T | undefined;
  let bestD = Infinity;
  for (const item of fittings) {
    if (item.catalogId === "existing-hole") continue;
    const here = Math.hypot(item.at.x - at.x, item.at.y - at.y, item.at.z - at.z);
    const there = Math.hypot(item.at.x - other.x, item.at.y - other.y, item.at.z - other.z);
    if (here > 1.6 || here >= there - 1e-6) continue;
    if (here < bestD) {
      best = item;
      bestD = here;
    }
  }
  return best;
}

/** Undirected cycles in the pipe and fitting network. A fixture's drain and vent are not a loop. */
export function pipeCycles(graph: DwvGraph): DwvNode[][] {
  const physical = new Set(graph.nodes.filter((node) => node.kind === "pipe" || node.kind === "fitting").map((node) => node.id));
  const adj = new Map<string, { to: string; id: string }[]>();
  const joined = new Set<string>();
  const headed = new Set<string>();
  const addUndirected = (edgeId: string, a: string, b: string) => {
    for (const [from, to] of [
      [a, b],
      [b, a],
    ] as const) {
      const list = adj.get(from) ?? [];
      list.push({ to, id: edgeId });
      adj.set(from, list);
    }
  };
  for (const edge of graph.edges) {
    if (!physical.has(edge.from) || !physical.has(edge.to)) continue;
    const key = [edge.from, edge.to].sort().join("~");
    const dir = `${edge.from}~${edge.to}`;
    if (!joined.has(key)) {
      joined.add(key);
      headed.add(dir);
      addUndirected(edge.id, edge.from, edge.to);
      continue;
    }
    // The other run links back across the same joint. That is not a second pipe.
    if (headed.has(`${edge.to}~${edge.from}`) && !headed.has(dir)) continue;
    headed.add(dir);
    addUndirected(`${edge.id}#2`, edge.from, edge.to);
  }
  const seen = new Set<string>();
  const cycles: string[][] = [];
  const walk = (id: string, parentEdge: string, stack: string[]) => {
    seen.add(id);
    stack.push(id);
    for (const next of adj.get(id) ?? []) {
      if (next.id === parentEdge) continue;
      if (stack.includes(next.to)) {
        const at = stack.indexOf(next.to);
        // Two edges between the same pair is a loop, the same as a longer circuit.
        if (stack.length - at >= 2) cycles.push(stack.slice(at));
        continue;
      }
      if (seen.has(next.to)) continue;
      walk(next.to, next.id, stack);
    }
    stack.pop();
  };
  for (const id of physical) if (!seen.has(id)) walk(id, "", []);
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const unique: DwvNode[][] = [];
  const sigs = new Set<string>();
  for (const cycle of cycles) {
    const sig = cycle.slice().sort().join("|");
    if (sigs.has(sig)) continue;
    sigs.add(sig);
    unique.push(cycle.map((id) => byId.get(id)!).filter(Boolean));
  }
  return unique;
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
  const segmentNode = new Map<string, string>();
  for (const built of analysis.built) {
    const run = built.spec;
    const role: DwvRole = run.service;
    const ids: string[] = [];
    let prevNode: DwvNode | undefined;
    for (const segment of built.segments) {
      const fitting = prevNode ? jointFitting(built.fittings, segment.a, segment.b) : undefined;
      if (
        prevNode?.a &&
        prevNode.b &&
        !fitting &&
        collinearRun(prevNode.a, prevNode.b, segment.a, segment.b)
      ) {
        prevNode.b = segment.b;
        const plan = Math.hypot(prevNode.b.x - prevNode.a.x, prevNode.b.z - prevNode.a.z);
        const drop = prevNode.a.y - prevNode.b.y;
        prevNode.lengthIn = Math.hypot(prevNode.b.x - prevNode.a.x, prevNode.b.y - prevNode.a.y, prevNode.b.z - prevNode.a.z);
        prevNode.slopeInPerFt = plan > 0.5 ? (drop / plan) * 12 : undefined;
        prevNode.orientation = orientationOf(prevNode.a, prevNode.b);
        segmentNode.set(segment.id, prevNode.id);
        continue;
      }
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
      segmentNode.set(segment.id, segment.id);
      if (prevNode) {
        const label = fitting ? fittingName(fitting.catalogId, fitting.kind) : "";
        if (fitting && !nodes.some((item) => item.id === fitting.id)) {
          nodes.push({
            id: fitting.id,
            kind: "fitting",
            role,
            name: label,
            runId: run.id,
            fitting: label,
            dirClass: fitting.dirClass,
            at: fitting.at,
            size: run.size,
            roll: fitting.roll,
          });
          link(prevNode.id, fitting.id, role);
          link(fitting.id, segment.id, role);
        } else if (fitting) {
          link(prevNode.id, fitting.id, role);
          link(fitting.id, segment.id, role);
        } else {
          link(prevNode.id, segment.id, role);
        }
      }
      prevNode = node;
    }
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
        roll: fitting.roll,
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
    const percent = hole.notes.join(" ").match(/(\d+(?:\.\d+)?)%/);
    const bore = existing ? `existing ${existing.id}` : "new bore";
    nodes.push({
      id,
      kind: "penetration",
      role: hole.service,
      name: `${member} ${hole.memberLabel}, ${bore}${percent ? `, ${percent[1]}% of the member` : ""}`,
      runId: hole.runId,
      member,
      memberLabel: hole.memberLabel,
      existing: Boolean(existing),
      holeId: existing?.id ?? hole.id,
      at: hole.center,
      size: hole.size,
    });
    if (hole.segmentId) link(segmentNode.get(hole.segmentId) ?? hole.segmentId, id, hole.service);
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
      else if (hostPipe) link(lastId, segmentNode.get(hostPipe.id) ?? hostPipe.id, "drain");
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
        if (hostPipe) link(lastId, segmentNode.get(hostPipe.id) ?? hostPipe.id, "vent");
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
    const trap = nodes.find((node) => node.runId === fixture.drainRunId && isTrapFitting(node.fitting));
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
  kind: DwvKind | "group";
  status: "pass" | "amber" | "red";
  runId?: string;
  children: DwvTree[];
}

/**
 * Folder tree that follows the pipe. A fitting's children are the branch that ties there and the
 * run that continues. A fixture opens into Drain and Vent. Cycles are cut.
 */
export function buildTree(
  graph: DwvGraph,
  statusFor: (id: string) => "pass" | "amber" | "red",
  rootId: string,
): DwvTree | undefined {
  const node = nodeById(graph, rootId);
  if (!node) return undefined;
  const tree =
    node.kind === "fixture"
      ? fixtureTree(graph, node)
      : node.kind === "stack" || node.kind === "main"
        ? trunkTree(graph, node)
        : walkDown(graph, node.id, node.role, new Set(), false);
  if (!tree) return undefined;
  rollStatus(tree, statusFor);
  return tree;
}

function fixtureTree(graph: DwvGraph, node: DwvNode): DwvTree {
  const drain = graph.edges.find((edge) => edge.from === node.id && edge.role === "drain");
  const vent = graph.edges.find((edge) => edge.from === node.id && edge.role === "vent");
  const drainWalk = drain ? walkDown(graph, drain.to, "drain", new Set([node.id]), true) : undefined;
  const ventWalk = vent ? walkDown(graph, vent.to, "vent", new Set([node.id]), true) : undefined;
  return {
    id: node.id,
    name: node.name,
    kind: "fixture",
    status: "pass",
    runId: node.runId,
    children: [
      { id: `${node.id}:drain`, name: "Drain", kind: "group", status: "pass", children: drainWalk ? [drainWalk] : [] },
      { id: `${node.id}:vent`, name: "Vent", kind: "group", status: "pass", children: ventWalk ? [ventWalk] : [] },
    ],
  };
}

function trunkTree(graph: DwvGraph, root: DwvNode): DwvTree {
  const role = root.kind === "stack" ? "vent" : "drain";
  const members = orderedPipes(graph, root.runId ?? "");
  if (root.kind === "stack" && members.length > 1) {
    const height = (item: DwvNode) => item.a?.y ?? item.b?.y ?? item.at?.y ?? 0;
    if (height(members[0]) < height(members[members.length - 1])) members.reverse();
  }
  const pipes = members.filter((member) => member.kind === "pipe");
  const branches = branchesInto(graph, root, pipes, role);
  const seen = new Set<string>([root.id]);
  const chain = members.length ? chainTree(graph, members, 0, role, branches, seen) : undefined;
  const loose = members.length ? [] : (branches.get(root.id) ?? []);
  const looseTrees = loose
    .map((id) => walkUp(graph, id, role, seen))
    .filter((item): item is DwvTree => Boolean(item));
  const terminal = root.kind === "stack" ? nodeById(graph, "terminal") : undefined;
  const children: DwvTree[] = [];
  if (terminal) children.push(leaf(terminal));
  if (chain) children.push(chain);
  children.push(...looseTrees);
  return { id: root.id, name: root.name, kind: root.kind, status: "pass", runId: root.runId, children };
}

function chainTree(
  graph: DwvGraph,
  pipes: DwvNode[],
  index: number,
  role: DwvRole,
  branches: Map<string, string[]>,
  seen: Set<string>,
): DwvTree | undefined {
  const pipe = pipes[index];
  if (!pipe || seen.has(pipe.id)) return undefined;
  seen.add(pipe.id);
  const rest = chainTree(graph, pipes, index + 1, role, branches, seen);
  const pens = sidePenetrations(graph, pipe.id, seen);
  const incoming = (branches.get(pipe.id) ?? [])
    .map((id) => walkUp(graph, id, role, seen))
    .filter((item): item is DwvTree => Boolean(item));
  const children: DwvTree[] = [...pens];
  if (incoming.length) {
    const title = incoming.length === 1 ? teeTitle(graph, incoming[0], role, pipe) : role === "vent" ? "san-tee" : "wye";
    children.push({
      id: `tee:${pipe.id}`,
      name: title,
      kind: "fitting",
      status: "pass",
      runId: pipe.runId,
      children: [...incoming, ...(rest ? [rest] : [])],
    });
  } else if (rest) {
    children.push(rest);
  }
  return { ...leaf(pipe), children };
}

function walkDown(graph: DwvGraph, id: string, role: DwvRole, seen: Set<string>, stopAtHub: boolean): DwvTree | undefined {
  if (seen.has(id) || seen.size > 80) return undefined;
  const node = nodeById(graph, id);
  if (!node) return undefined;
  seen.add(id);
  if (stopAtHub && (node.kind === "main" || node.kind === "stack" || node.kind === "terminal")) return leaf(node);
  if (node.kind === "penetration") return leaf(node);
  const children: DwvTree[] = [];
  for (const edge of graph.edges) {
    if (edge.from !== id || edge.role !== role) continue;
    const next = walkDown(graph, edge.to, role, seen, stopAtHub);
    if (next) children.push(next);
  }
  return { ...leaf(node), children };
}

function walkUp(graph: DwvGraph, id: string, role: DwvRole, seen: Set<string>): DwvTree | undefined {
  if (seen.has(id) || seen.size > 80) return undefined;
  const node = nodeById(graph, id);
  if (!node || node.kind === "main" || node.kind === "stack" || node.kind === "terminal") return undefined;
  seen.add(id);
  if (node.kind === "penetration") return leaf(node);
  const same: DwvTree[] = [];
  const other: DwvTree[] = [];
  for (const edge of graph.edges) {
    if (edge.to !== id || edge.role !== role) continue;
    const from = nodeById(graph, edge.from);
    if (!from || from.kind === "penetration" || from.kind === "main" || from.kind === "stack") continue;
    const child = walkUp(graph, from.id, role, seen);
    if (!child) continue;
    if (from.runId && node.runId && from.runId !== node.runId && from.kind !== "fixture") other.push(child);
    else same.push(child);
  }
  const children: DwvTree[] = [...same];
  if (other.length) {
    const title = other.length === 1 ? teeTitle(graph, other[0], role, node) : role === "vent" ? "san-tee" : "wye";
    children.push({ id: `tee:${id}`, name: title, kind: "fitting", status: "pass", runId: node.runId, children: other });
  }
  children.push(...sidePenetrations(graph, id, seen));
  return { ...leaf(node), children };
}

function sidePenetrations(graph: DwvGraph, id: string, seen: Set<string>): DwvTree[] {
  const out: DwvTree[] = [];
  for (const edge of graph.edges) {
    if (edge.from !== id || seen.has(edge.to)) continue;
    const node = nodeById(graph, edge.to);
    if (!node || node.kind !== "penetration") continue;
    seen.add(node.id);
    out.push(leaf(node));
  }
  return out;
}

function orderedPipes(graph: DwvGraph, runId: string): DwvNode[] {
  const members = graph.nodes.filter((node) => node.runId === runId && (node.kind === "pipe" || node.kind === "fitting"));
  const ids = new Set(members.map((member) => member.id));
  const start = members.find((member) => !graph.edges.some((edge) => edge.to === member.id && ids.has(edge.from)));
  const ordered: DwvNode[] = [];
  let cursor = start;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    ordered.push(cursor);
    const next = graph.edges
      .map((edge) => (edge.from === cursor?.id ? nodeById(graph, edge.to) : undefined))
      .find((node) => node && ids.has(node.id) && !seen.has(node.id));
    cursor = next;
  }
  for (const member of members) if (!seen.has(member.id)) ordered.push(member);
  return ordered;
}

function branchesInto(graph: DwvGraph, root: DwvNode, pipes: DwvNode[], role: DwvRole): Map<string, string[]> {
  const trunk = new Set(pipes.map((pipe) => pipe.id));
  const map = new Map<string, string[]>();
  const add = (hostId: string, fromId: string) => {
    const list = map.get(hostId) ?? [];
    if (!list.includes(fromId)) list.push(fromId);
    map.set(hostId, list);
  };
  for (const edge of graph.edges) {
    if (edge.role !== role) continue;
    const from = nodeById(graph, edge.from);
    const to = nodeById(graph, edge.to);
    if (!from || !to || from.kind === "fixture" || from.kind === "penetration") continue;
    if (from.runId && from.runId === root.runId) continue;
    if (trunk.has(to.id)) add(to.id, from.id);
    else if (to.id === root.id) {
      const host = pipes.length ? closestPipe(pipes, from) : undefined;
      add(host?.id ?? root.id, from.id);
    }
  }
  return map;
}

function closestPipe(pipes: DwvNode[], from: DwvNode): DwvNode | undefined {
  const y = from.b?.y ?? from.a?.y ?? from.at?.y;
  if (y === undefined) return pipes[0];
  let best = pipes[0];
  let gap = Infinity;
  for (const pipe of pipes) {
    const mid = ((pipe.a?.y ?? 0) + (pipe.b?.y ?? 0)) / 2;
    const here = Math.abs(mid - y);
    if (here < gap) {
      gap = here;
      best = pipe;
    }
  }
  return best;
}

function teeTitle(graph: DwvGraph, branch: DwvTree, role: DwvRole, pipe: DwvNode): string {
  const fixture = findFixture(branch);
  const fitting = findKind(branch, "fitting");
  const y = pipe.a?.y ?? pipe.b?.y ?? pipe.at?.y;
  const named = fitting?.name.replace(/,.*$/, "").trim();
  const kind = named && named !== fixture?.name ? named : role === "vent" ? "san-tee" : "combo";
  const who = fixture ? `${fixture.name} tie` : "branch";
  const roll = rollOn(graph, pipe);
  return `${kind}${roll} (${who}${y !== undefined ? `, ${Math.round(y)}"` : ""})`;
}

function rollOn(graph: DwvGraph, pipe: DwvNode): string {
  const fit = graph.nodes.find((node) => {
    if (!node.roll || !node.at) return false;
    if (pipe.a && pipe.b && pointNearSegment(node.at, pipe.a, pipe.b, 2.4)) return true;
    if (pipe.at && Math.hypot(node.at.x - pipe.at.x, node.at.y - pipe.at.y, node.at.z - pipe.at.z) < 2.4) return true;
    if (pipe.a && Math.hypot(node.at.x - pipe.a.x, node.at.y - pipe.a.y, node.at.z - pipe.a.z) < 2.4) return true;
    if (pipe.b && Math.hypot(node.at.x - pipe.b.x, node.at.y - pipe.b.y, node.at.z - pipe.b.z) < 2.4) return true;
    return false;
  });
  if (!fit?.roll) return "";
  return fit.roll.rollDeg < 0 ? `, rolled down ${Math.abs(fit.roll.rollDeg)}°` : `, rolled ${fit.roll.rollDeg}°`;
}

function isTrapFitting(fitting: string | undefined): boolean {
  return fitting === "P-trap" || fitting === "trap" || fitting === "flange" || fitting === "closet-bend";
}

function findKind(tree: DwvTree, kind: DwvTree["kind"]): DwvTree | undefined {
  if (tree.kind === kind) return tree;
  for (const child of tree.children) {
    const found = findKind(child, kind);
    if (found) return found;
  }
  return undefined;
}

function findFixture(tree: DwvTree): DwvTree | undefined {
  if (tree.kind === "fixture") return tree;
  for (const child of tree.children) {
    const found = findFixture(child);
    if (found) return found;
  }
  return undefined;
}

function leaf(node: DwvNode): DwvTree {
  return { id: node.id, name: labelOf(node), kind: node.kind, status: "pass", runId: node.runId, children: [] };
}

function labelOf(node: DwvNode): string {
  if (node.kind === "pipe") {
    const length = node.lengthIn !== undefined ? `${node.lengthIn.toFixed(1)}"` : "";
    const slope =
      node.orientation === "vertical" ? "vertical" : node.slopeInPerFt !== undefined ? `${node.slopeInPerFt.toFixed(2)} in/ft` : (node.orientation ?? "");
    return [node.name, length, slope].filter(Boolean).join(", ");
  }
  if (node.kind === "fitting") {
    const y = node.at ? `, ${Math.round(node.at.y)}"` : "";
    const roll = node.roll ? (node.roll.rollDeg < 0 ? `, rolled down ${Math.abs(node.roll.rollDeg)}°` : `, rolled ${node.roll.rollDeg}°`) : "";
    return `${node.fitting ?? node.name}${roll}${y}`;
  }
  return node.name;
}

function rollStatus(tree: DwvTree, statusFor: (id: string) => "pass" | "amber" | "red"): "pass" | "amber" | "red" {
  const own = statusFor(tree.id);
  let status = own;
  for (const child of tree.children) {
    const next = rollStatus(child, statusFor);
    status = worse(status, next);
  }
  tree.status = status;
  return status;
}

function worse(a: "pass" | "amber" | "red", b: "pass" | "amber" | "red"): "pass" | "amber" | "red" {
  if (a === "red" || b === "red") return "red";
  if (a === "amber" || b === "amber") return "amber";
  return "pass";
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
      node.roll ? `rolled ${node.roll.rollDeg}°` : "",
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
