import { PIPE_OD } from "../data/fittings";
import { joistCenters, joistThickness, studCenters } from "../framing";
import { cavityCenterZ } from "../openings";
import type { Nominal, Project, Vec3 } from "../types";
import { subfloorTopIn } from "../units";

/** One place a pipe is allowed to be. The centerline stays out of the wood except on a bore edge. */
export interface LaneNode {
  id: string;
  x: number;
  z: number;
  /** Set on wall and stack nodes. Joist nodes get a height in the solver. */
  y?: number;
  level: "joist" | "wall" | "stack";
  bay: string;
  /** This joist node sits on the existing main. */
  onMain?: boolean;
  mainY?: number;
}

export type EdgeKind = "along" | "cross" | "riser" | "drop" | "tie" | "rise";

export interface LaneEdge {
  id: string;
  a: string;
  b: string;
  axis: "x" | "y" | "z";
  length: number;
  kind: EdgeKind;
  /** Joist centers this edge cuts. */
  joists: number;
  /** Stud centers this edge cuts. */
  studs: number;
  /** Existing holes on the joists this edge cuts, at this station. The search keeps the ones the pipe fits. */
  portals: { id: string; diameter: number }[];
  service: "drain" | "vent" | "both";
}

export interface LaneGraph {
  nodes: Map<string, LaneNode>;
  edges: LaneEdge[];
  /** Adjacency including both directions. */
  out: Map<string, LaneEdge[]>;
  cavityZ: number;
  /** Finished-floor elevation. A vent's 45° into the wall starts at or below this. */
  floorTop: number;
  /** Wall height where a drain may run across studs, just above the plate. */
  drainHeight: number;
  ventHeights: number[];
  stackX: number;
  stackZ: number;
  mainX: number;
  mainZ0: number;
  mainZ1: number;
}

export interface GraphDemand {
  at: Vec3;
  outlet: "wall" | "floor";
  size: Nominal;
  floodRimIn: number;
}

/** Plan distance from a point to a segment. */
function pointSegmentGap(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const dx = bx - ax;
  const dz = bz - az;
  const len = dx * dx + dz * dz;
  const t = len < 1e-9 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function q(n: number): number {
  return Math.round(n * 20) / 20;
}

function keyOf(level: string, x: number, z: number, y?: number): string {
  const height = y === undefined ? "" : `:${q(y)}`;
  return `${level}:${q(x)}:${q(z)}${height}`;
}

/** Stud bays and the x stations that keep a pipe's outside off the stud face. */
function wallStations(project: Project, size: Nominal): { x: number; bay: string }[] {
  const centers = studCenters(project.wall).slice().sort((a, b) => a - b);
  const half = 0.75;
  const radius = PIPE_OD[size] / 2;
  const clear = project.constraints?.minPipeToStudClearanceIn ?? 1;
  const out: { x: number; bay: string }[] = [];
  for (let i = 0; i < centers.length - 1; i++) {
    const low = centers[i] + half + radius + clear;
    const high = centers[i + 1] - half - radius - clear;
    if (!(high > low + 0.2)) continue;
    const bay = `the bay between stud ${i + 1} @ ${centers[i]}" and stud ${i + 2} @ ${centers[i + 1]}"`;
    const xs = [low, (low + high) / 2, high];
    for (const x of xs) out.push({ x: q(x), bay });
  }
  return dedupeStations(out);
}

function joistStations(project: Project, size: Nominal): { x: number; bay: string }[] {
  const centers = joistCenters(project.floor).slice().sort((a, b) => a - b);
  const half = joistThickness(project.floor) / 2;
  const radius = PIPE_OD[size] / 2;
  const gap = 0.15;
  const out: { x: number; bay: string }[] = [];
  for (let i = 0; i < centers.length - 1; i++) {
    const low = centers[i] + half + radius + gap;
    const high = centers[i + 1] - half - radius - gap;
    if (!(high > low + 0.2)) continue;
    const bay = `the bay between joist ${i + 1} and joist ${i + 2}`;
    for (const x of [low, (low + high) / 2, high]) out.push({ x: q(x), bay });
  }
  return dedupeStations(out);
}

function dedupeStations(items: { x: number; bay: string }[]): { x: number; bay: string }[] {
  const seen = new Set<string>();
  const out: { x: number; bay: string }[] = [];
  for (const item of items) {
    const key = `${item.x}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out.sort((a, b) => a.x - b.x);
}

/** An x under the wall where a riser hub clears the stack and the jog off the main is long enough to keep. */
function plateRiseX(project: Project, stackX: number, stackZ: number, cavityZ: number, wallSize: Nominal, mainX: number | undefined): number | undefined {
  const zGap = Math.abs(cavityZ - stackZ);
  const need = PIPE_OD[2] / 2 + (PIPE_OD[wallSize] / 2 + 0.25) + project.pipeClearanceIn;
  const needX = zGap >= need ? 0 : Math.sqrt(need * need - zGap * zGap);
  const x = q(Math.max(stackX + needX + 0.15, (mainX ?? stackX) + 2));
  const radius = PIPE_OD[wallSize] / 2;
  if (inJoistWood(project, x, radius)) return undefined;
  if (studCenters(project.wall).some((center) => Math.abs(center - x) < 0.75 + radius)) return undefined;
  return x;
}

function bayOf(stations: { x: number; bay: string }[], x: number): string {
  let best = stations[0];
  let gap = Infinity;
  for (const station of stations) {
    const d = Math.abs(station.x - x);
    if (d < gap) {
      gap = d;
      best = station;
    }
  }
  return best?.bay ?? `x ${x.toFixed(1)}"`;
}

function joistsBetween(project: Project, x0: number, x1: number): number[] {
  const lo = Math.min(x0, x1);
  const hi = Math.max(x0, x1);
  return joistCenters(project.floor).filter((center) => center > lo + 0.35 && center < hi - 0.35);
}

function studsBetween(project: Project, x0: number, x1: number): number[] {
  const lo = Math.min(x0, x1);
  const hi = Math.max(x0, x1);
  return studCenters(project.wall).filter((center) => center > lo + 0.35 && center < hi - 0.35);
}

function holesOnJoists(project: Project, joists: number[], z: number): { id: string; diameter: number }[] {
  const half = joistThickness(project.floor) / 2;
  const found: { id: string; diameter: number }[] = [];
  for (const center of joists) {
    const hole = (project.existingHoles ?? []).find((item) => {
      if (item.member !== "joist") return false;
      if (Math.abs(item.center.x - center) > half + 0.4) return false;
      return Math.abs(item.center.z - z) <= 0.5;
    });
    if (hole) found.push({ id: hole.id, diameter: hole.diameterIn });
  }
  return found;
}

function inJoistWood(project: Project, x: number, radius: number): boolean {
  const half = joistThickness(project.floor) / 2;
  return joistCenters(project.floor).some((center) => Math.abs(x - center) < half + radius - 0.05);
}

/**
 * Lanes from the framing: stud-bay risers, wall horizontals, the drop straight
 * through the plate, joist-bay runs, and joist crossings. Existing holes are free.
 */
export function buildLaneGraph(project: Project, demands: GraphDemand[]): LaneGraph {
  const joistSize = demands.reduce<Nominal>((max, demand) => (PIPE_OD[demand.size] > PIPE_OD[max] ? demand.size : max), 1.5);
  // Wall lanes are sized for the pipes that travel the wall. A floor fixture's larger
  // pipe does not widen every stud bay, or the drop into the joist bay under the wall disappears.
  const wallDemands = demands.filter((demand) => demand.outlet === "wall");
  const wallSize = (wallDemands.length ? wallDemands : demands).reduce<Nominal>(
    (max, demand) => (PIPE_OD[demand.size] > PIPE_OD[max] ? demand.size : max),
    1.5,
  );
  const nodes = new Map<string, LaneNode>();
  const edges: LaneEdge[] = [];
  const cavityZ = q(cavityCenterZ(project, wallSize));
  const plateTop = subfloorTopIn(project) + 1.5;
  const clearAbove = Math.max(1, project.constraints?.minHoleClearanceAbovePlateIn ?? 2);
  // The bore is the hub plus the layout clearance. Size the lane for that, or the hole bottom misses the 2" above the plate.
  const drainHeight = q(plateTop + clearAbove + PIPE_OD[wallSize] / 2 + 0.25 + project.holeClearanceIn);
  const ventHeights = [...new Set(demands.map((demand) => q(demand.floodRimIn + 6)))].sort((a, b) => a - b);
  const stack = project.runs.find((run) => run.id === "air-stack");
  const main = project.runs.find((run) => run.id === "main-drain");
  const stackX = stack?.points[0]?.x ?? project.stack.alongIn;
  const stackZ = stack?.points[0]?.z ?? 0;
  const mainA = main?.points[0];
  const mainB = main?.points[main.points.length - 1] ?? mainA;

  const walls = wallStations(project, wallSize);
  const joists = joistStations(project, joistSize);
  // A vertical in the cavity at the stack's own x runs beside the stack and clashes with it.
  // The tie is a short horizontal from the nearest lane that clears the stack.
  if (stack) {
    const stackSize = (stack.size as Nominal) ?? 2;
    const keepOff = PIPE_OD[stackSize] / 2 + PIPE_OD[wallSize] / 2 + 0.35;
    for (let i = walls.length - 1; i >= 0; i--) {
      if (Math.abs(walls[i].x - stackX) < keepOff - 1e-6) walls.splice(i, 1);
    }
  }
  if (mainA && !inJoistWood(project, mainA.x, PIPE_OD[joistSize] / 2)) {
    const mainX = q(mainA.x);
    const near = joists.find((station) => Math.abs(station.x - mainX) < 6);
    if (near) near.x = mainX;
    else joists.push({ x: mainX, bay: bayOf(joists, mainX) });
  }
  walls.sort((a, b) => a.x - b.x);
  // A drop through the plate lands on a joist-bay lane at the same x, so every wall station
  // that clears the joists is also a joist station.
  for (const station of walls) {
    if (inJoistWood(project, station.x, PIPE_OD[wallSize] / 2)) continue;
    if (!joists.some((item) => Math.abs(item.x - station.x) < 0.15)) joists.push({ x: station.x, bay: bayOf(joists, station.x) });
  }
  joists.sort((a, b) => a.x - b.x);
  if (mainA) {
    // A second pipe has to stand off the main by the two outside radii plus clearance.
    // Wiping every lane within 4" left only the main's own x, so every branch stacked on it.
    const keep = PIPE_OD[(main?.size as Nominal) ?? 3] / 2 + PIPE_OD[joistSize] / 2 + Math.max(project.pipeClearanceIn, 0.25);
    for (let i = joists.length - 1; i >= 0; i--) {
      const gap = Math.abs(joists[i].x - mainA.x);
      if (gap > 0.3 && gap < keep) joists.splice(i, 1);
    }
  }

  const zs = new Set<number>([cavityZ]);
  for (const demand of demands) if (demand.outlet === "floor") zs.add(q(demand.at.z));
  if (mainA && mainB) {
    zs.add(q(mainA.z));
    zs.add(q(mainB.z));
  }
  // A hole that already sits on a lane is a portal on that lane. A hole the finished
  // 45 passes through, off those lanes, stays a portal for the drawn pipe. Adding its
  // depth as a new lane pulls the last joist crossing onto the fitting.
  for (const hole of project.existingHoles ?? []) {
    if (hole.member !== "joist") continue;
    const z = q(hole.center.z);
    if ([...zs].some((station) => Math.abs(station - z) <= 0.5)) zs.add(z);
  }
  const zList = [...zs].sort((a, b) => a - b);

  const add = (node: LaneNode) => {
    nodes.set(node.id, node);
    return node;
  };

  for (const station of joists) {
    for (const z of zList) {
      add({
        id: keyOf("joist", station.x, z),
        x: station.x,
        z,
        level: "joist",
        bay: station.bay,
      });
    }
  }
  const heights = [drainHeight, ...ventHeights.filter((height) => height > drainHeight + 0.4)];
  for (const station of walls) {
    if (inJoistWood(project, station.x, PIPE_OD[wallSize] / 2)) continue;
    for (const y of heights) {
      add({
        id: keyOf("wall", station.x, cavityZ, y),
        x: station.x,
        z: cavityZ,
        y,
        level: "wall",
        bay: station.bay,
      });
    }
  }
  for (const y of ventHeights) {
    add({
      id: keyOf("stack", stackX, stackZ, y),
      x: q(stackX),
      z: q(stackZ),
      y,
      level: "stack",
      bay: bayOf(walls, stackX),
    });
  }
  // The turn up into the wall is a fitting, so the riser has to clear the stack by the hub, not the barrel.
  // One extra plate crossing in the stack's own joist bay, only at the wall, gives a rise that the barrel lane at the main cannot.
  const riseX = plateRiseX(project, stackX, stackZ, cavityZ, wallSize, mainA?.x);
  if (riseX !== undefined && !nodes.has(keyOf("joist", riseX, cavityZ))) {
    const bay = bayOf(joists, riseX);
    add({ id: keyOf("joist", riseX, cavityZ), x: riseX, z: cavityZ, level: "joist", bay });
    for (const y of heights) {
      add({ id: keyOf("wall", riseX, cavityZ, y), x: riseX, z: cavityZ, y, level: "wall", bay });
    }
    walls.push({ x: riseX, bay });
    walls.sort((a, b) => a.x - b.x);
  }

  if (mainA && mainB) {
    for (const node of nodes.values()) {
      if (node.level !== "joist") continue;
      if (Math.abs(node.x - mainA.x) > 0.45) continue;
      const span = mainB.z - mainA.z;
      const t = Math.abs(span) < 1e-6 ? 0 : (node.z - mainA.z) / span;
      if (t < -0.02 || t > 1.02) continue;
      node.onMain = true;
      node.mainY = mainA.y + (mainB.y - mainA.y) * Math.max(0, Math.min(1, t));
    }
  }

  const link = (a: LaneNode, b: LaneNode, partial: Omit<LaneEdge, "id" | "a" | "b" | "length"> & { length?: number }) => {
    if (a.id === b.id) return;
    const length = partial.length ?? Math.hypot(b.x - a.x, b.z - a.z, (b.y ?? 0) - (a.y ?? 0));
    const id = a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
    if (edges.some((edge) => edge.id === id)) return;
    edges.push({ ...partial, id, a: a.id, b: b.id, length: Math.max(length, 0.2) });
  };

  const joistNodes = [...nodes.values()].filter((node) => node.level === "joist");
  const byX = new Map<number, LaneNode[]>();
  for (const node of joistNodes) {
    const list = byX.get(node.x) ?? [];
    list.push(node);
    byX.set(node.x, list);
  }
  for (const list of byX.values()) {
    list.sort((a, b) => a.z - b.z);
    for (let i = 1; i < list.length; i++) {
      link(list[i - 1], list[i], { axis: "z", kind: "along", joists: 0, studs: 0, portals: [], service: "both" });
    }
  }
  for (const z of zList) {
    const row = joistNodes.filter((node) => node.z === z).sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) {
      // The stack drops through the joists. A lane that passes it at cavity depth is the pipe inside the stack.
      if (stack && Math.abs(z - cavityZ) < 0.4) {
        const stackR = PIPE_OD[(stack.size as Nominal) ?? 2] / 2;
        const need = PIPE_OD[joistSize] / 2 + stackR + 0.75;
        const gap = pointSegmentGap(stackX, stackZ, row[i - 1].x, row[i - 1].z, row[i].x, row[i].z);
        if (gap < need) continue;
      }
      const crossed = joistsBetween(project, row[i - 1].x, row[i].x);
      const portals = holesOnJoists(project, crossed, z);
      link(row[i - 1], row[i], {
        axis: "x",
        kind: crossed.length ? "cross" : "along",
        joists: crossed.length,
        studs: 0,
        portals,
        service: crossed.length ? "drain" : "both",
      });
    }
  }

  const wallNodes = [...nodes.values()].filter((node) => node.level === "wall");
  for (const y of heights) {
    const row = wallNodes.filter((node) => node.y === y).sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) {
      const lo = Math.min(row[i - 1].x, row[i].x);
      const hi = Math.max(row[i - 1].x, row[i].x);
      // Passing the stack at cavity depth puts the pipe through the stack. The tie edge ends on it instead.
      if (stack && lo < stackX - 0.2 && hi > stackX + 0.2) continue;
      const studs = studsBetween(project, row[i - 1].x, row[i].x);
      const vent = y > drainHeight + 0.4;
      link(row[i - 1], row[i], {
        axis: "x",
        kind: studs.length ? "cross" : "along",
        joists: 0,
        studs: studs.length,
        portals: [],
        service: vent ? "vent" : "drain",
      });
    }
  }
  const byWallX = new Map<number, LaneNode[]>();
  for (const node of wallNodes) {
    const list = byWallX.get(node.x) ?? [];
    list.push(node);
    byWallX.set(node.x, list);
  }
  for (const list of byWallX.values()) {
    list.sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
    for (let i = 1; i < list.length; i++) {
      link(list[i - 1], list[i], { axis: "y", kind: "riser", joists: 0, studs: 0, portals: [], service: "vent" });
    }
    const low = list.find((node) => node.y === drainHeight);
    const landing = joistNodes.find((node) => node.x === list[0].x && node.z === cavityZ);
    if (low && landing) {
      link(low, landing, {
        axis: "y",
        kind: "drop",
        joists: 0,
        studs: 0,
        portals: [],
        service: "both",
        length: Math.max(8, Math.abs((low.y ?? 0) - (project.floor.topIn - 4))),
      });
    }
  }

  for (const y of ventHeights) {
    const stackNode = nodes.get(keyOf("stack", stackX, stackZ, y));
    if (!stackNode) continue;
    // Tie the nearest wall node that was actually built. A station dropped because it
    // sits in a joist or against the stack must not hide the next bay's tie.
    const atY = [...nodes.values()].filter((node) => node.level === "wall" && node.y === y);
    const left = atY.filter((node) => node.x <= stackX + 0.05).sort((a, b) => b.x - a.x)[0];
    const right = atY.filter((node) => node.x >= stackX - 0.05).sort((a, b) => a.x - b.x)[0];
    for (const wall of [left, right]) {
      if (!wall) continue;
      link(wall, stackNode, { axis: Math.abs(wall.x - stackNode.x) > Math.abs(wall.z - stackNode.z) ? "x" : "z", kind: "tie", joists: 0, studs: 0, portals: [], service: "vent" });
    }
  }

  const out = new Map<string, LaneEdge[]>();
  for (const edge of edges) {
    out.set(edge.a, [...(out.get(edge.a) ?? []), edge]);
    out.set(edge.b, [...(out.get(edge.b) ?? []), edge]);
  }
  return {
    nodes,
    edges,
    out,
    cavityZ,
    floorTop: project.floor.topIn,
    drainHeight,
    ventHeights,
    stackX: q(stackX),
    stackZ: q(stackZ),
    mainX: q(mainA?.x ?? 0),
    mainZ0: q(mainA?.z ?? 0),
    mainZ1: q(mainB?.z ?? 0),
  };
}

export function nearestNode(graph: LaneGraph, level: LaneNode["level"], x: number, z: number, y?: number): LaneNode | undefined {
  let best: LaneNode | undefined;
  let gap = Infinity;
  for (const node of graph.nodes.values()) {
    if (node.level !== level) continue;
    if (y !== undefined && node.y !== undefined && Math.abs(node.y - y) > 0.6) continue;
    const d = Math.hypot(node.x - x, node.z - z);
    if (d < gap) {
      gap = d;
      best = node;
    }
  }
  return best;
}

/** A horizontal vent lane just above a drain that stands in the wall, so a later vent can join without climbing over it. */
export function insertVentHeight(graph: LaneGraph, project: Project, yRaw: number): void {
  const y = q(yRaw);
  if (graph.ventHeights.some((height) => Math.abs(height - y) < 1)) return;
  const walls = [...graph.nodes.values()].filter((node) => node.level === "wall");
  const xs = [...new Set(walls.map((node) => node.x))].sort((a, b) => a - b);
  if (!xs.length) return;
  const created: LaneNode[] = [];
  for (const x of xs) {
    const id = keyOf("wall", x, graph.cavityZ, y);
    if (graph.nodes.has(id)) continue;
    const sample = walls.find((node) => node.x === x);
    const node: LaneNode = { id, x, z: graph.cavityZ, y, level: "wall", bay: sample?.bay ?? "" };
    graph.nodes.set(id, node);
    created.push(node);
  }
  const stackId = keyOf("stack", graph.stackX, graph.stackZ, y);
  if (!graph.nodes.has(stackId)) {
    graph.nodes.set(stackId, { id: stackId, x: graph.stackX, z: graph.stackZ, y, level: "stack", bay: "" });
  }
  const addEdge = (edge: LaneEdge) => {
    if (graph.edges.some((item) => item.id === edge.id)) return;
    graph.edges.push(edge);
    graph.out.set(edge.a, [...(graph.out.get(edge.a) ?? []), edge]);
    graph.out.set(edge.b, [...(graph.out.get(edge.b) ?? []), edge]);
  };
  const dropSpanning = (low: LaneNode, high: LaneNode) => {
    const id = low.id < high.id ? `${low.id}|${high.id}` : `${high.id}|${low.id}`;
    const edge = graph.edges.find((item) => item.id === id && item.axis === "y");
    if (!edge) return;
    graph.edges = graph.edges.filter((item) => item !== edge);
    for (const key of [edge.a, edge.b]) graph.out.set(key, (graph.out.get(key) ?? []).filter((item) => item !== edge));
  };
  for (const node of created) {
    const column = walls.filter((item) => item.x === node.x && item.y !== undefined).sort((a, b) => (a.y ?? 0) - (b.y ?? 0));
    const below = [...column].reverse().find((item) => (item.y ?? 0) < y - 0.4);
    const above = column.find((item) => (item.y ?? 0) > y + 0.4);
    if (below && above) dropSpanning(below, above);
    for (const neighbor of [below, above]) {
      if (!neighbor) continue;
      const id = node.id < neighbor.id ? `${node.id}|${neighbor.id}` : `${neighbor.id}|${node.id}`;
      addEdge({
        id,
        a: node.id,
        b: neighbor.id,
        axis: "y",
        length: Math.max(Math.abs((neighbor.y ?? y) - y), 0.2),
        kind: "riser",
        joists: 0,
        studs: 0,
        portals: [],
        service: "vent",
      });
    }
  }
  const row = created.slice().sort((a, b) => a.x - b.x);
  for (let i = 1; i < row.length; i++) {
    const lo = Math.min(row[i - 1].x, row[i].x);
    const hi = Math.max(row[i - 1].x, row[i].x);
    if (lo < graph.stackX - 0.2 && hi > graph.stackX + 0.2) continue;
    const studs = studsBetween(project, row[i - 1].x, row[i].x);
    const id = row[i - 1].id < row[i].id ? `${row[i - 1].id}|${row[i].id}` : `${row[i].id}|${row[i - 1].id}`;
    addEdge({
      id,
      a: row[i - 1].id,
      b: row[i].id,
      axis: "x",
      length: Math.max(Math.abs(row[i].x - row[i - 1].x), 0.2),
      kind: studs.length ? "cross" : "along",
      joists: 0,
      studs: studs.length,
      portals: [],
      service: "vent",
    });
  }
  const stackNode = graph.nodes.get(stackId);
  if (stackNode) {
    const left = xs.filter((x) => x <= graph.stackX).sort((a, b) => b - a)[0];
    const right = xs.filter((x) => x >= graph.stackX).sort((a, b) => a - b)[0];
    for (const x of [left, right]) {
      if (x === undefined) continue;
      const wall = created.find((node) => node.x === x) ?? graph.nodes.get(keyOf("wall", x, graph.cavityZ, y));
      if (!wall) continue;
      const id = wall.id < stackNode.id ? `${wall.id}|${stackNode.id}` : `${stackNode.id}|${wall.id}`;
      addEdge({
        id,
        a: wall.id,
        b: stackNode.id,
        axis: Math.abs(wall.x - stackNode.x) > Math.abs(wall.z - stackNode.z) ? "x" : "z",
        length: Math.max(Math.hypot(wall.x - stackNode.x, wall.z - stackNode.z), 0.2),
        kind: "tie",
        joists: 0,
        studs: 0,
        portals: [],
        service: "vent",
      });
    }
  }
  graph.ventHeights = [...graph.ventHeights, y].sort((a, b) => a - b);
}

export function studBayName(project: Project, x: number): string {
  const centers = studCenters(project.wall).slice().sort((a, b) => a - b);
  for (let i = 0; i < centers.length - 1; i++) {
    if (x >= centers[i] - 0.2 && x <= centers[i + 1] + 0.2) {
      return `the bay between stud ${i + 1} @ ${centers[i]}" and stud ${i + 2} @ ${centers[i + 1]}"`;
    }
  }
  return `x ${x.toFixed(1)}"`;
}
