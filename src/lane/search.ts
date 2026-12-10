import { BASE_WEIGHTS, type CostWeights } from "../cost";
import { holeDiameter, hubOutsideDiameter, PIPE_OD } from "../data/fittings";
import { skewCost } from "../dwv/square";
import { segmentProximity } from "../geom";
import type { Nominal, Vec3 } from "../types";
import type { LaneEdge, LaneGraph, LaneNode } from "./graph";

/** A pipe already in the building. Later lanes have to stay outside its body plus the clearance. */
export interface PipeBody {
  a: Vec3;
  b: Vec3;
  radius: number;
}

export interface SearchOpts {
  service: "drain" | "vent";
  size: Nominal;
  holeClearance: number;
  allowJoist: boolean;
  allowStud: boolean;
  /** Floor drains stay in the joist bays. Wall drains may run across the studs. */
  allowWall: boolean;
  penalties: Map<string, number>;
  /** Edges a pipe already owns. A later run may end on that pipe, but it may not travel along it. */
  occupied: Set<string>;
  /** A dry vent may not travel horizontally below this elevation. */
  minHorizontalY?: number;
  /** A vent that can already join another vent pays this to open a new tie at the stack. */
  stackTiePenalty?: number;
  /** A vent may walk the joist bay toward the wall before it rises. The rise itself is only at the plate. */
  approachWall?: boolean;
  /**
   * The input's drain, in plan. A drain may run along the joists only on this line,
   * plus at most alongJoistIn inches while it is still off that line.
   */
  mainLineX?: number;
  /** Wall drops get one bay to reach the closet. A floor drain gets none: it crosses to the main. */
  alongJoistIn?: number;
  /** Placed pipe. An edge that would come inside radius + clearance is not a lane, unless it ends on that pipe. */
  bodies?: PipeBody[];
  clearance?: number;
  extra: LaneEdge[];
  goals: Set<string>;
  /** Absent uses the built-in costs. A weight set only changes which legal plan wins. */
  weights?: CostWeights;
  /**
   * An axis-aligned edge that crosses a joist, stud, or plate off square is not a lane.
   * A diagonal edge is expanded into axis runs before it is pipe, so the check is on the pipe.
   */
  /** Plan skew of this edge, in degrees. 0 when the edge is square. Priced, not refused. */
  skew?: (a: Vec3, b: Vec3) => number;
}

/** True when the segment stays radius + clearance off every body, or lands on one at an endpoint (a wye or a stack tie). */
export function clearsBodies(a: Vec3, b: Vec3, radius: number, bodies: PipeBody[], clearance: number): boolean {
  for (const body of bodies) {
    const prox = segmentProximity(a, b, body.a, body.b);
    if (prox.gap - radius - body.radius >= clearance - 1e-6) continue;
    const lands = (end: Vec3) => distPoint(prox.pointA, end) <= 0.55 && segmentProximity(body.a, body.b, end, end).gap <= body.radius + 0.45;
    if (lands(a) || lands(b)) continue;
    return false;
  }
  return true;
}

function distPoint(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

interface Prev {
  node: string;
  edge: LaneEdge;
  axis: string;
  /** Inches already run along the joists while off the main. */
  zRun: number;
  key: string;
}


function nodePoint(graph: LaneGraph, node: LaneNode): Vec3 {
  const y = node.y ?? (node.level === "joist" ? graph.floorTop - 4 : 0);
  return { x: node.x, y, z: node.z };
}

/** A vent pays this again for every stud it bores. Sharing a line that is already bored is cheaper. */

/**
 * Dijkstra over (node, incoming axis). A heading change is a fitting.
 * Joist bores cost more than stud bores. An existing hole is free.
 */
export function searchLane(graph: LaneGraph, start: string, opts: SearchOpts): { nodes: LaneNode[]; edges: LaneEdge[]; cost: number } | null {
  const extraOut = new Map<string, LaneEdge[]>();
  for (const edge of opts.extra) {
    extraOut.set(edge.a, [...(extraOut.get(edge.a) ?? []), edge]);
    extraOut.set(edge.b, [...(extraOut.get(edge.b) ?? []), edge]);
  }
  const neighbors = (id: string): LaneEdge[] => [...(graph.out.get(id) ?? []), ...(extraOut.get(id) ?? [])];
  const other = (edge: LaneEdge, id: string) => (edge.a === id ? edge.b : edge.a);

  const best = new Map<string, number>();
  const prev = new Map<string, Prev>();
  const heap: { cost: number; key: string; node: string; axis: string; zRun: number }[] = [];
  const push = (cost: number, node: string, axis: string, zRun: number, from?: Prev) => {
    const key = `${node}|${axis}|${Math.round(zRun)}`;
    const known = best.get(key);
    if (known !== undefined && known <= cost + 1e-6) return;
    best.set(key, cost);
    if (from) prev.set(key, from);
    heap.push({ cost, key, node, axis, zRun });
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].cost <= heap[i].cost) break;
      const swap = heap[parent];
      heap[parent] = heap[i];
      heap[i] = swap;
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (!last || !top) return undefined;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const left = i * 2 + 1;
        const right = left + 1;
        let small = i;
        if (left < heap.length && heap[left].cost < heap[small].cost) small = left;
        if (right < heap.length && heap[right].cost < heap[small].cost) small = right;
        if (small === i) break;
        const swap = heap[small];
        heap[small] = heap[i];
        heap[i] = swap;
        i = small;
      }
    }
    return top;
  };

  const weights = opts.weights ?? BASE_WEIGHTS;
  push(0, start, "-", 0);
  let found: { node: string; axis: string; cost: number; key: string } | undefined;
  let guard = 0;
  while (heap.length && guard < 80000) {
    guard += 1;
    const item = pop();
    if (!item) break;
    if (item.cost > (best.get(item.key) ?? Infinity) + 1e-6) continue;
    if (opts.goals.has(item.node) && item.node !== start) {
      found = item;
      break;
    }
    for (const edge of neighbors(item.node)) {
      if (edge.service !== "both" && edge.service !== opts.service) continue;
      if (opts.occupied.has(edge.id)) continue;
      if (!opts.allowWall) {
        const aw = graph.nodes.get(edge.a)?.level === "wall";
        const bw = graph.nodes.get(edge.b)?.level === "wall";
        if (aw || bw) continue;
      }
      const aNode = graph.nodes.get(edge.a);
      const bNode = graph.nodes.get(edge.b);
      // Along the joists, off the 3" main, a drain may take one short tie and then has to turn into that main.
      // The old search spent this budget on a second 2" line parallel to the main.
      const onMainLine = (node: LaneNode | undefined) => opts.mainLineX !== undefined && node !== undefined && Math.abs(node.x - opts.mainLineX) <= 2.5;
      let zRun = item.zRun;
      if (opts.service === "drain" && opts.mainLineX !== undefined && edge.axis === "z" && !onMainLine(aNode) && !onMainLine(bNode)) {
        zRun += edge.length;
        if (zRun > (opts.alongJoistIn ?? 0) + 1e-6) continue;
      }
      const joistApproach = opts.approachWall && aNode?.level === "joist" && bNode?.level === "joist";
      if (opts.service === "vent" && edge.axis !== "y" && opts.minHorizontalY !== undefined && !joistApproach) {
        const ay = aNode?.y ?? 0;
        const by = bNode?.y ?? 0;
        if (ay < opts.minHorizontalY - 0.2 || by < opts.minHorizontalY - 0.2) continue;
      }
      const nextId = other(edge, item.node);
      if (opts.bodies?.length && aNode && bNode) {
        const here = graph.nodes.get(item.node);
        const there = graph.nodes.get(nextId);
        if (here && there) {
          const a = nodePoint(graph, here);
          const b = nodePoint(graph, there);
          const radius = PIPE_OD[opts.size] / 2;
          const clearance = opts.clearance ?? 0.25;
          // Joist nodes have no elevation until a drain is assigned. A plan check still
          // keeps this edge off a pipe already in the bay. Landing on that pipe is a wye.
          const clear = here.y !== undefined && there.y !== undefined ? clearsBodies(a, b, radius, opts.bodies, clearance) : true;
          if (!clear) continue;
          // A heading change is a fitting. The hub is wider than the barrel the edge just cleared.
          if (here.y !== undefined && there.y !== undefined && item.axis !== "-" && item.axis !== edge.axis) {
            const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
            const step = Math.min(2.75, len);
            if (step > 0.4) {
              const hub = {
                x: a.x + ((b.x - a.x) / len) * step,
                y: a.y + ((b.y - a.y) / len) * step,
                z: a.z + ((b.z - a.z) / len) * step,
              };
              if (!clearsBodies(a, hub, hubOutsideDiameter(opts.size) / 2, opts.bodies, clearance)) continue;
            }
          }
        }
      }
      const need = holeDiameter(opts.size, opts.holeClearance);
      const usable = edge.portals.filter((portal) => portal.diameter + 1e-6 >= need).length;
      const newBores = edge.joists - Math.min(edge.joists, usable);
      if (newBores > 0 && !opts.allowJoist) continue;
      if (edge.studs > 0 && !opts.allowStud) continue;
      let skewDeg = 0;
      if (opts.skew && aNode && bNode) {
        const a = nodePoint(graph, aNode);
        const b = nodePoint(graph, bNode);
        const moved = [Math.abs(b.x - a.x) > 0.4, Math.abs(b.y - a.y) > 0.4, Math.abs(b.z - a.z) > 0.4].filter(Boolean).length;
        if (moved <= 1) skewDeg = opts.skew(a, b);
      }
      const next = nextId;
      if (onMainLine(graph.nodes.get(next))) zRun = 0;
      if (!graph.nodes.has(next) && next !== start) {
        if (!opts.extra.some((extra) => extra.a === next || extra.b === next)) continue;
      }
      let cost = item.cost + edge.length * weights.laneLength + (opts.penalties.get(edge.id) ?? 0);
      if (item.axis !== "-" && item.axis !== edge.axis) cost += weights.laneFitting;
      cost += edge.studs * weights.stud;
      cost += Math.max(0, newBores) * weights.laneBore;
      if (edge.kind === "drop") cost += weights.plate;
      cost += skewCost(skewDeg);
      if (opts.service === "vent") {
        cost += edge.studs * weights.ventBore;
        if (edge.kind === "tie" && opts.stackTiePenalty) cost += opts.stackTiePenalty;
        if (edge.axis === "y" && opts.minHorizontalY !== undefined) {
          const low = Math.min(aNode?.y ?? 0, bNode?.y ?? 0);
          const high = Math.max(aNode?.y ?? 0, bNode?.y ?? 0);
          cost += Math.max(0, high - Math.max(low, opts.minHorizontalY)) * weights.ventClimb;
        }
      }
      push(cost, next, edge.axis, zRun, { node: item.node, edge, axis: item.axis, zRun: item.zRun, key: item.key });
    }
  }
  if (!found) return null;

  const nodes: LaneNode[] = [];
  const used: LaneEdge[] = [];
  let key: string | undefined = found.key;
  const seen = new Set<string>();
  while (key && !seen.has(key)) {
    seen.add(key);
    const nodeId = key.split("|").slice(0, -2).join("|");
    const node = graph.nodes.get(nodeId);
    if (node) nodes.push(node);
    const step = prev.get(key);
    if (!step) break;
    used.push(step.edge);
    key = step.key;
  }
  return { nodes: nodes.reverse(), edges: used.reverse(), cost: found.cost };
}
