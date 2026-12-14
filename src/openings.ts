import { designGrade, GRADE_EPSILON, QUARTER_PER_FOOT } from "./dwv/slope";
import { catalogHubOutsideDiameter, holeDiameter, hubOutsideDiameter, PIPE_OD } from "./data/fittings";
import { crossesJoist, joistClearBand } from "./envelope";
import { joistCenters, joistDepth, joistThickness, perpAxis, studCenters, wallCenterPerp, wallThickness } from "./framing";
import { dist, segmentProximity, v } from "./geom";
import type { BumpOut, DrainOutlet, ExistingHole, FixtureKind, JoistChoice, Nominal, PlannerProblem, Project, Vec3 } from "./types";
import { subfloorTopIn } from "./units";

/** Nominal furring, thinnest first: 1x, 2x2, 2x3, 2x4. */
const FURRING_IN = [0.75, 1.5, 2.5, 3.5];

export function defaultOutlet(kind: FixtureKind): DrainOutlet {
  if (kind === "bathtub" || kind === "shower" || kind === "water-closet" || kind === "floor-drain") return "floor";
  return "wall";
}

export function effectiveJoist(project: Project, choice: JoistChoice | undefined): boolean {
  if (project.routeOptions?.joistRelief) return true;
  if (choice === "allow") return true;
  if (choice === "deny") return false;
  return project.constraints?.allowJoistPenetrations === true;
}

/**
 * A new joist bore is allowed only when this layout turned joist relief on, or the job
 * switch is on and this fixture did not deny it. A fixture set to "allow" does not
 * override a job switch that is off: that switch is the hard rule.
 */
export function newJoistBoresAllowed(project: Project, fixtureAllows: boolean): boolean {
  if (project.routeOptions?.joistRelief) return true;
  if (project.constraints?.allowJoistPenetrations !== true) return false;
  return fixtureAllows;
}

export interface FreshJoistBore {
  center: number;
  /** 1-based joist number, matching the member label. */
  index: number;
  /** Existing hole on this joist nearest the crossing, when the joist has one. */
  holeId?: string;
  /** Inches from that hole's center to where the pipe actually crosses. */
  missIn?: number;
}

/** Joists this polyline cuts where the centerline is not inside an existing hole big enough for the pipe. */
export function freshJoistBores(project: Project, points: Vec3[], size: Nominal): FreshJoistBore[] {
  const axis = perpAxis(project.floor.runAxis);
  const along = project.floor.runAxis;
  const half = joistThickness(project.floor) / 2;
  const radius = PIPE_OD[size] / 2;
  const need = holeDiameter(size, project.holeClearanceIn);
  const bottom = project.floor.topIn - joistDepth(project.floor);
  const top = project.floor.topIn;
  const centers = joistCenters(project.floor);
  const found: FreshJoistBore[] = [];
  const seen = new Set<number>();
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const midY = (a.y + b.y) / 2;
    if (midY > top - 0.15 || midY < bottom - 0.15) continue;
    for (const center of centers) {
      if (seen.has(center)) continue;
      const travel = Math.abs(b[axis] - a[axis]);
      const cuts =
        travel < 0.35
          ? Math.abs(a[axis] - center) < half + radius - 0.08
          : Math.max(a[axis], b[axis]) + radius > center - half + 0.08 && Math.min(a[axis], b[axis]) - radius < center + half - 0.08;
      if (!cuts) continue;
      const span = b[axis] - a[axis];
      const t = Math.abs(span) < 0.35 ? 0 : Math.max(0, Math.min(1, (center - a[axis]) / span));
      const yAt = a.y + (b.y - a.y) * t;
      const alongAt = a[along] + (b[along] - a[along]) * t;
      const fits = (project.existingHoles ?? []).some((item) => {
        if (item.member !== "joist") return false;
        if (Math.abs(item.center[axis] - center) > half + 0.5) return false;
        if (item.diameterIn + 1e-6 < need) return false;
        return Math.abs(yAt - item.center.y) <= 0.5 && Math.abs(alongAt - item.center[along]) <= 0.5;
      });
      if (fits) continue;
      seen.add(center);
      const nearest = (project.existingHoles ?? [])
        .filter((item) => item.member === "joist" && Math.abs(item.center[axis] - center) <= half + 0.5)
        .map((item) => ({ item, miss: Math.hypot(yAt - item.center.y, alongAt - item.center[along]) }))
        .sort((p, q) => p.miss - q.miss)[0];
      found.push({ center, index: centers.indexOf(center) + 1, holeId: nearest?.item.id, missIn: nearest?.miss });
    }
  }
  return found;
}

/**
 * Put the centerline through every existing hole the run already crosses in plan.
 * Returns null when a crossed joist has no hole, or when the holes sit below the tie
 * and the run would have to climb. Holes drilled at one height stay level; the slope
 * rule marks that amber instead of throwing the route away.
 */
export function gradeOntoExistingHoles(project: Project, points: Vec3[], size: Nominal): Vec3[] | null {
  if (points.length < 2) return points.map((point) => ({ ...point }));
  if (!freshJoistBores(project, points, size).length) return points.map((point) => ({ ...point }));
  const axis = perpAxis(project.floor.runAxis);
  const along = project.floor.runAxis;
  const half = joistThickness(project.floor) / 2;
  const radius = PIPE_OD[size] / 2;
  const need = holeDiameter(size, project.holeClearanceIn);
  const bottom = project.floor.topIn - joistDepth(project.floor);
  const top = project.floor.topIn;
  const pins: { station: number; y: number }[] = [];
  const stations = [0];
  let station = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const plan = Math.hypot(b.x - a.x, b.z - a.z);
    const midY = (a.y + b.y) / 2;
    if (midY <= top - 0.15 && midY >= bottom - 0.15) {
      for (const center of joistCenters(project.floor)) {
        const travel = Math.abs(b[axis] - a[axis]);
        const cuts =
          travel < 0.35
            ? Math.abs(a[axis] - center) < half + radius - 0.08
            : Math.max(a[axis], b[axis]) + radius > center - half + 0.08 && Math.min(a[axis], b[axis]) - radius < center + half - 0.08;
        if (!cuts) continue;
        const span = b[axis] - a[axis];
        const t = Math.abs(span) < 0.35 ? 0 : Math.max(0, Math.min(1, (center - a[axis]) / span));
        const alongAt = a[along] + (b[along] - a[along]) * t;
        const hole = (project.existingHoles ?? []).find(
          (item) =>
            item.member === "joist" &&
            Math.abs(item.center[axis] - center) <= half + 0.5 &&
            item.diameterIn + 1e-6 >= need &&
            Math.abs(alongAt - item.center[along]) <= 0.5,
        );
        if (!hole) return null;
        pins.push({ station: station + plan * t, y: hole.center.y });
      }
    }
    station += plan;
    stations.push(station);
  }
  if (!pins.length) return null;
  pins.push({ station, y: points[points.length - 1].y });
  pins.sort((p, q) => p.station - q.station);
  const merged: { station: number; y: number }[] = [];
  for (const pin of pins) {
    const last = merged[merged.length - 1];
    if (last && Math.abs(last.station - pin.station) < 0.2) {
      if (Math.abs(last.y - pin.y) > 0.05) return null;
      continue;
    }
    merged.push(pin);
  }
  const yAt = (at: number) => {
    let prev = merged[0];
    if (at <= prev.station) return prev.y;
    for (const pin of merged) {
      if (at <= pin.station) {
        const span = pin.station - prev.station;
        const t = span < 1e-6 ? 0 : (at - prev.station) / span;
        return prev.y + (pin.y - prev.y) * t;
      }
      prev = pin;
    }
    return merged[merged.length - 1].y;
  };
  const out = points.map((point, index) => (point.y > top + 0.4 ? { ...point } : { ...point, y: yAt(stations[index]) }));
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1];
    const b = out[i];
    if (a.y > top + 0.4 && b.y > top + 0.4) continue;
    const planIn = Math.hypot(b.x - a.x, b.z - a.z);
    if (planIn < 0.5) continue;
    const fall = a.y - b.y;
    if (fall < -0.05) return null;
  }
  return out;
}

export function holeClearanceIn(project: Project): number {
  const asked = project.constraints?.minHoleClearanceAbovePlateIn ?? 2;
  return Math.max(1, asked);
}

export function plateTopIn(project: Project): number {
  return subfloorTopIn(project) + 1.5;
}

/** Lowest centerline for a horizontal hole that clears the bottom plate. */
export function minHoleCenterY(project: Project, size: Nominal): number {
  const radius = holeDiameter(size, project.holeClearanceIn) / 2;
  return plateTopIn(project) + holeClearanceIn(project) + radius;
}

/**
 * Extra wall depth so a bored hole keeps a 5/8" edge and stays within 60% of the stud.
 * Zero when the pipe already fits a 2x wall of this thickness.
 */
export function furringExtra(project: Project, size: Nominal): number {
  const diameter = holeDiameter(size, project.holeClearanceIn);
  const thick = wallThickness(project.wall);
  const needed = Math.max(diameter, diameter + 1.25, diameter / 0.6);
  const extra = needed - thick;
  if (extra <= 0.05) return 0;
  return FURRING_IN.find((nominal) => nominal + 1e-6 >= extra) ?? FURRING_IN[FURRING_IN.length - 1];
}

/** Centerline in the wall. With bump-out on, a pipe that does not fit shifts toward the room. */
export function cavityCenterZ(project: Project, size: Nominal): number {
  const face = project.wall.faceIn;
  const thick = wallThickness(project.wall);
  const radius = PIPE_OD[size] / 2;
  let z = wallCenterPerp(project.wall);
  if (project.constraints?.allowBumpOut) {
    const extra = furringExtra(project, size);
    if (extra > 0) {
      const holeR = holeDiameter(size, project.holeClearanceIn) / 2;
      z = Math.max(z, holeR + 0.625);
    }
  }
  const low = face + radius;
  const high = face + thick - radius + (project.constraints?.allowBumpOut ? furringExtra(project, size) : 0);
  z = Math.max(low, Math.min(high, z));
  if (perpAxis(project.floor.runAxis) === "z") {
    const half = joistThickness(project.floor) / 2;
    for (const center of joistCenters(project.floor)) {
      if (Math.abs(z - center) < half + radius - 0.05) {
        const nudged = center + (half + radius + 0.2);
        if (nudged <= high) z = nudged;
      }
    }
  }
  return z;
}

export function planBumpOuts(project: Project): BumpOut[] {
  if (!project.constraints?.allowBumpOut) return [];
  const face = project.wall.faceIn;
  const thick = wallThickness(project.wall);
  const boxes: BumpOut[] = [];
  for (const run of project.runs) {
    const extra = furringExtra(project, run.size);
    if (extra <= 0) continue;
    for (let i = 1; i < run.points.length; i++) {
      const a = run.points[i - 1];
      const b = run.points[i];
      const midY = (a.y + b.y) / 2;
      if (midY < subfloorTopIn(project) - 0.5) continue;
      const midZ = (a.z + b.z) / 2;
      if (midZ < face - 1 || midZ > face + thick + extra + 1) continue;
      const radius = holeDiameter(run.size, project.holeClearanceIn) / 2;
      const x0 = Math.min(a.x, b.x) - radius - 1;
      const x1 = Math.max(a.x, b.x) + radius + 1;
      const y0 = Math.min(a.y, b.y) - radius - 1;
      const y1 = Math.max(a.y, b.y) + radius + 1;
      const same = boxes.find(
        (box) =>
          Math.abs(box.depthIn - extra) < 0.05 &&
          box.x1 >= x0 - 2 &&
          box.x0 <= x1 + 2 &&
          box.y1 >= y0 - 2 &&
          box.y0 <= y1 + 2,
      );
      if (same) {
        same.x0 = Math.min(same.x0, x0);
        same.x1 = Math.max(same.x1, x1);
        same.y0 = Math.min(same.y0, y0);
        same.y1 = Math.max(same.y1, y1);
      } else {
        boxes.push({
          id: `bump-${boxes.length + 1}`,
          label: run.name,
          x0,
          x1,
          y0,
          y1,
          z0: face + thick,
          z1: face + thick + extra,
          depthIn: extra,
          lengthIn: 0,
          heightIn: 0,
        });
      }
    }
  }
  for (const box of boxes) {
    box.lengthIn = box.x1 - box.x0;
    box.heightIn = box.y1 - box.y0;
    box.z1 = box.z0 + box.depthIn;
  }
  return boxes;
}

export interface FloorCrossing {
  x: number;
  z: number;
  runId: string;
  service: "drain" | "vent" | "supply";
}

/** Where a run's centerline passes through the subfloor. A hub face inside the sheet is still one hole. */
export function subfloorCrossings(project: Project): FloorCrossing[] {
  const top = subfloorTopIn(project);
  const bottom = project.floor.topIn;
  const out: Array<FloorCrossing & BoreHit> = [];
  for (const run of project.runs) {
    if (run.id === "main-drain" || run.id === "air-stack") continue;
    for (let i = 1; i < run.points.length; i++) {
      const a = run.points[i - 1];
      const b = run.points[i];
      const low = Math.min(a.y, b.y);
      const high = Math.max(a.y, b.y);
      if (high < bottom - 0.05 || low > top + 0.05) continue;
      if (Math.abs(b.y - a.y) < 0.2) continue;
      const t = (top - a.y) / (b.y - a.y);
      const clamped = Math.max(0, Math.min(1, t));
      const x = a.x + (b.x - a.x) * clamped;
      const z = a.z + (b.z - a.z) * clamped;
      out.push({
        x,
        z,
        runId: run.id,
        service: run.service,
        member: "subfloor",
        at: { x, y: top, z },
        size: run.size,
      });
    }
  }
  return mergeBores(project, out).map(({ x, z, runId, service }) => ({ x, z, runId, service }));
}

export interface PlateHole {
  x: number;
  z: number;
  runId: string;
  service: "drain" | "vent" | "supply";
}

/** Centerline crossings of the bottom plate, under the wall. A hub face inside the plate is still one hole. */
export function platePenetrations(project: Project): PlateHole[] {
  const low = subfloorTopIn(project);
  const high = plateTopIn(project);
  const mid = (low + high) / 2;
  const out: Array<PlateHole & BoreHit> = [];
  for (const run of project.runs) {
    if (run.id === "air-stack") continue;
    for (let i = 1; i < run.points.length; i++) {
      const a = run.points[i - 1];
      const b = run.points[i];
      if (Math.abs(b.y - a.y) < 0.2) continue;
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      if (y1 < low - 0.05 || y0 > high + 0.05) continue;
      const t = (mid - a.y) / (b.y - a.y);
      if (t < -0.02 || t > 1.02) continue;
      const point = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      if (!underWall(project, point)) continue;
      out.push({
        x: point.x,
        z: point.z,
        runId: run.id,
        service: run.service,
        member: "bottom-plate",
        at: { x: point.x, y: mid, z: point.z },
        size: run.size,
      });
    }
  }
  return mergeBores(project, out).map(({ x, z, runId, service }) => ({ x, z, runId, service }));
}

/** A catalog hub face, or any other split, of one connected path through one member. */
interface BoreHit {
  member: string;
  runId: string;
  at: Vec3;
  size: Nominal;
}

/** Hub outside diameter. Catalog sizes when that toggle is on, otherwise the generic hub. */
function hubSpan(project: Project, size: Nominal): number {
  if (project.catalogFittings === true) return catalogHubOutsideDiameter(size, project.material) ?? hubOutsideDiameter(size);
  return hubOutsideDiameter(size);
}

/**
 * Hits of one connected centerline through the same member, no farther apart than the hub
 * outside diameter, are one hole. Distance is measured in space and along the pipe, so two
 * branches that only meet farther downstream stay two holes.
 */
export function mergeBores<T extends BoreHit>(project: Project, items: T[], prefer?: (kept: T, next: T) => T): T[] {
  const along = pathGap(project);
  const kept: T[] = [];
  for (const item of items) {
    const index = kept.findIndex((other) => {
      if (other.member !== item.member) return false;
      const span = Math.max(hubSpan(project, other.size), hubSpan(project, item.size));
      if (dist(other.at, item.at) > span + 1e-6) return false;
      const gap = along(other.runId, other.at, item.runId, item.at);
      return gap !== null && gap <= span + 1e-6;
    });
    if (index < 0) {
      kept.push(item);
      continue;
    }
    if (prefer) kept[index] = prefer(kept[index], item);
  }
  return kept;
}

/** Shortest travel along centerlines that share an endpoint, from one point to another. */
function pathGap(project: Project): (runA: string, atA: Vec3, runB: string, atB: Vec3) => number | null {
  const runs = project.runs.filter((run) => run.points.length >= 2);
  const byId = new Map(runs.map((run) => [run.id, run]));
  const length = new Map(runs.map((run) => [run.id, runLength(run.points)]));
  const startOf = (id: string) => `${id}:0`;
  const endOf = (id: string) => `${id}:1`;
  const edges = new Map<string, { to: string; w: number }[]>();
  const link = (from: string, to: string, w: number) => {
    const list = edges.get(from) ?? [];
    list.push({ to, w });
    edges.set(from, list);
  };
  for (const run of runs) {
    const span = length.get(run.id) ?? 0;
    link(startOf(run.id), endOf(run.id), span);
    link(endOf(run.id), startOf(run.id), span);
  }
  for (let i = 0; i < runs.length; i++) {
    for (let j = i + 1; j < runs.length; j++) {
      const left = runs[i];
      const right = runs[j];
      const endsL = [left.points[0], left.points[left.points.length - 1]];
      const endsR = [right.points[0], right.points[right.points.length - 1]];
      for (let p = 0; p < 2; p++) {
        for (let q = 0; q < 2; q++) {
          const hop = dist(endsL[p], endsR[q]);
          if (hop > 0.75) continue;
          const from = p === 0 ? startOf(left.id) : endOf(left.id);
          const to = q === 0 ? startOf(right.id) : endOf(right.id);
          link(from, to, hop);
          link(to, from, hop);
        }
      }
    }
  }
  return (runA, atA, runB, atB) => {
    const a = byId.get(runA);
    const b = byId.get(runB);
    if (!a || !b) return null;
    const stationA = stationOf(a.points, atA);
    const stationB = stationOf(b.points, atB);
    if (runA === runB) return Math.abs(stationA - stationB);
    const lenA = length.get(runA) ?? 0;
    const lenB = length.get(runB) ?? 0;
    const best = new Map<string, number>();
    const queue: { key: string; d: number }[] = [
      { key: startOf(runA), d: stationA },
      { key: endOf(runA), d: Math.max(0, lenA - stationA) },
    ];
    for (const seed of queue) best.set(seed.key, seed.d);
    while (queue.length) {
      queue.sort((p, q) => p.d - q.d);
      const current = queue.shift();
      if (!current || current.d > (best.get(current.key) ?? Infinity) + 1e-9) continue;
      for (const edge of edges.get(current.key) ?? []) {
        const next = current.d + edge.w;
        if (next + 1e-6 >= (best.get(edge.to) ?? Infinity)) continue;
        best.set(edge.to, next);
        queue.push({ key: edge.to, d: next });
      }
    }
    const viaStart = (best.get(startOf(runB)) ?? Infinity) + stationB;
    const viaEnd = (best.get(endOf(runB)) ?? Infinity) + Math.max(0, lenB - stationB);
    const answer = Math.min(viaStart, viaEnd);
    return Number.isFinite(answer) ? answer : null;
  };
}

function runLength(points: Vec3[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += dist(points[i - 1], points[i]);
  return total;
}

function stationOf(points: Vec3[], at: Vec3): number {
  let walked = 0;
  let best = 0;
  let gap = Infinity;
  for (let i = 1; i < points.length; i++) {
    const step = dist(points[i - 1], points[i]);
    const prox = segmentProximity(points[i - 1], points[i], at, at);
    if (prox.gap < gap) {
      gap = prox.gap;
      best = walked + Math.min(step, dist(points[i - 1], prox.pointA));
    }
    walked += step;
  }
  return best;
}

export function underWall(project: Project, point: { x: number; z: number }): boolean {
  const face = project.wall.faceIn;
  const thick = wallThickness(project.wall);
  const along = point.x;
  return (
    point.z >= face - 0.4 &&
    point.z <= face + thick + 0.4 &&
    along >= project.wall.startIn - 1 &&
    along <= project.wall.startIn + project.wall.lengthIn + 1
  );
}

export function segmentUsesExistingHole(project: Project, a: Vec3, b: Vec3, size: Nominal): boolean {
  if (!crossesJoist(project, a, b, size)) return false;
  const need = holeDiameter(size, project.holeClearanceIn);
  const axis = perpAxis(project.floor.runAxis);
  const half = joistThickness(project.floor) / 2;
  for (const center of joistCenters(project.floor)) {
    const hits =
      Math.abs(b[axis] - a[axis]) < 0.35
        ? Math.abs(a[axis] - center) < half + PIPE_OD[size] / 2
        : Math.min(a[axis], b[axis]) - PIPE_OD[size] / 2 < center + half &&
          Math.max(a[axis], b[axis]) + PIPE_OD[size] / 2 > center - half;
    if (!hits) continue;
    const hole = (project.existingHoles ?? []).find((item) => {
      if (item.member !== "joist") return false;
      if (Math.abs(item.center[axis] - center) > half + 0.5) return false;
      if (item.diameterIn + 1e-6 < need) return false;
      const span = b[axis] - a[axis];
      const t = Math.abs(span) < 0.35 ? 0 : (center - a[axis]) / span;
      const clamped = Math.max(0, Math.min(1, t));
      const yAt = a.y + (b.y - a.y) * clamped;
      const along = project.floor.runAxis;
      const alongAt = a[along] + (b[along] - a[along]) * clamped;
      return Math.abs(yAt - item.center.y) <= 0.5 && Math.abs(alongAt - item.center[along]) <= 0.5;
    });
    if (!hole) return false;
  }
  return true;
}

/** Joists a segment would cut, in travel order. */
export function joistsOnSegment(project: Project, a: Vec3, b: Vec3, size: Nominal): number[] {
  const axis = perpAxis(project.floor.runAxis);
  const half = joistThickness(project.floor) / 2;
  const radius = PIPE_OD[size] / 2;
  const hits: { center: number; at: number }[] = [];
  for (const center of joistCenters(project.floor)) {
    const lo = Math.min(a[axis], b[axis]) - radius;
    const hi = Math.max(a[axis], b[axis]) + radius;
    if (hi > center - half + 0.08 && lo < center + half - 0.08) hits.push({ center, at: center });
  }
  hits.sort((p, q) => Math.sign(b[axis] - a[axis]) * (p.at - q.at));
  return hits.map((hit) => hit.center);
}

export function fittingHole(project: Project, joistCenter: number, size: Nominal, near: Vec3): ExistingHole | null {
  const need = holeDiameter(size, project.holeClearanceIn);
  const axis = perpAxis(project.floor.runAxis);
  const half = joistThickness(project.floor) / 2;
  const band = joistClearBand(project, size);
  let best: ExistingHole | null = null;
  let bestDist = Infinity;
  for (const hole of project.existingHoles ?? []) {
    if (hole.member !== "joist") continue;
    if (Math.abs(hole.center[axis] - joistCenter) > half + 0.6) continue;
    if (hole.diameterIn + 1e-6 < need) continue;
    if (band && (hole.center.y < band.low - 0.4 || hole.center.y > band.high + 0.4)) continue;
    const gap = Math.hypot(hole.center.x - near.x, hole.center.z - near.z);
    if (gap < bestDist) {
      bestDist = gap;
      best = hole;
    }
  }
  return best && bestDist < 36 ? best : null;
}

export function undersizedHole(project: Project, joistCenter: number, size: Nominal, near: Vec3): ExistingHole | null {
  const need = holeDiameter(size, project.holeClearanceIn);
  const axis = perpAxis(project.floor.runAxis);
  const half = joistThickness(project.floor) / 2;
  for (const hole of project.existingHoles ?? []) {
    if (hole.member !== "joist") continue;
    if (Math.abs(hole.center[axis] - joistCenter) > half + 0.6) continue;
    if (hole.diameterIn + 1e-6 >= need) continue;
    if (Math.hypot(hole.center.x - near.x, hole.center.z - near.z) > 36) continue;
    return hole;
  }
  return null;
}

export function holeLimitProblems(project: Project): PlannerProblem[] {
  const problems: PlannerProblem[] = [];
  const depth = joistDepth(project.floor);
  const top = project.floor.topIn;
  const bottom = top - depth;
  const studDepth = wallThickness(project.wall);
  const clearance = holeClearanceIn(project);
  const plate = plateTopIn(project);
  for (const hole of project.existingHoles ?? []) {
    const where = holeLabel(hole);
    const radius = hole.diameterIn / 2;
    if (hole.member === "joist") {
      const maxDia = depth / 3;
      if (hole.diameterIn > maxDia + 1e-6) {
        problems.push(holeProblem(hole, `${where} is existing, ${hole.diameterIn.toFixed(2)}" across, outside new-work rules.`));
      }
      const edgeTop = top - (hole.center.y + radius);
      const edgeBottom = hole.center.y - radius - bottom;
      const edge = Math.min(edgeTop, edgeBottom);
      if (edge < 2 - 1e-6) {
        const side = edgeTop < edgeBottom ? "top" : "bottom";
        problems.push(holeProblem(hole, `${where} is existing, ${edge.toFixed(2)}" from the ${side}, outside new-work rules.`));
      }
    } else if (hole.member === "stud") {
      const ratio = hole.diameterIn / studDepth;
      if (ratio > 0.6 + 1e-6) {
        problems.push(holeProblem(hole, `${where} is existing, ${(ratio * 100).toFixed(0)}% of the stud, outside new-work rules.`));
      }
      const edge = studDepth / 2 - radius;
      if (edge < 0.625 - 1e-6) {
        problems.push(holeProblem(hole, `${where} is existing, ${Math.max(0, edge).toFixed(2)}" from the face, outside new-work rules.`));
      }
      const above = hole.center.y - radius - plate;
      if (above < clearance - 1e-6) {
        problems.push(holeProblem(hole, `${where} is existing, ${above.toFixed(2)}" above the plate, outside new-work rules.`));
      }
    } else if (hole.member === "bottom-plate") {
      const above = hole.center.y - radius - plate;
      if (above < clearance - 1e-6) {
        problems.push(holeProblem(hole, `${where} is existing, ${above.toFixed(2)}" above the plate, outside new-work rules.`));
      }
    }
  }
  return problems;
}

export function memberCenters(project: Project, member: ExistingHole["member"]): number[] {
  if (member === "joist") return joistCenters(project.floor);
  if (member === "stud") return studCenters(project.wall);
  return [];
}

function holeProblem(hole: ExistingHole, message: string): PlannerProblem {
  return { id: `existing:${hole.id}:${message.slice(0, 24)}`, severity: "info", message, sectionId: "openings" };
}

function holeLabel(hole: ExistingHole): string {
  const name =
    hole.member === "bottom-plate" ? "Bottom plate hole" : hole.member === "top-plate" ? "Top plate hole" : hole.member === "subfloor" ? "Subfloor hole" : `${hole.member[0].toUpperCase()}${hole.member.slice(1)} ${hole.index || ""}`.trim();
  return `Existing ${name.toLowerCase()} (${hole.diameterIn.toFixed(2)}")`;
}

/** A new pipe whose centerline passes through an existing hole that cannot take the pipe or the hub. */
export function pipeThroughSmallHole(project: Project): PlannerProblem[] {
  const problems: PlannerProblem[] = [];
  const seen = new Set<string>();
  for (const run of project.runs) {
    if (run.existing || run.points.length < 2) continue;
    const need = holeDiameter(run.size, project.holeClearanceIn);
    for (let i = 1; i < run.points.length; i++) {
      const a = run.points[i - 1];
      const b = run.points[i];
      for (const hole of project.existingHoles ?? []) {
        if (hole.diameterIn + 1e-6 >= need) continue;
        const key = `${hole.id}:${run.id}`;
        if (seen.has(key)) continue;
        if (distToSegment(hole.center, a, b) > hole.diameterIn / 2 + 0.35) continue;
        seen.add(key);
        const where = hole.index ? `joist ${hole.index}` : hole.member;
        problems.push({
          id: `existing-small:${hole.id}:${run.id}`,
          severity: "fail",
          message: `Existing hole ${hole.id} on ${where} is ${hole.diameterIn.toFixed(2)}" and the ${run.size}" ${run.name} needs ${need.toFixed(2)}".`,
          sectionId: "openings",
        });
      }
    }
  }
  return problems;
}

/** Center-to-end of a long-sweep. The hub, not the barrel, occupies this much of the centerline. */
function hubReach(size: Nominal): number {
  if (size >= 4) return 4.94;
  if (size >= 3) return 4.06;
  if (size >= 2) return 3.25;
  return 2.75;
}

/**
 * The trap outlet is often closer to the joist than a long-sweep is long.
 * Swing the outlet into the open bay, then come back through the drilled holes
 * on a 45 so the hub stays in the bay and the barrel is what crosses the wood.
 * Returns null when that geometry is not available; the caller keeps the other route.
 */
function threadMeasuredHoles(
  project: Project,
  run: { points: Vec3[]; size: Nominal; armFrom?: Vec3 },
  cut: number,
  ahead: ExistingHole[],
  dir: number,
  perp: "x" | "z",
  axis: "x" | "z",
  line: number,
  land: Vec3,
): Vec3[] | null {
  const inlet = run.points[0];
  const arm = run.points[cut];
  if (!inlet || !arm) return null;
  const spread = Math.hypot(arm.x - inlet.x, arm.z - inlet.z);
  if (spread < 1) return null;
  const wood = joistThickness(project.floor) / 2;
  const reach = hubReach(run.size) + 0.45;
  const first = ahead[0];
  const face = first.center[perp] - dir * wood;
  const room = (arm[perp] - face) * -dir;
  if (room >= reach && Math.abs(arm[axis] - line) <= 0.5) return null;
  if (Math.abs(inlet[axis] - line) > 0.5) return null;
  const outletPerp = inlet[perp] - dir * spread;
  const centers = joistCenters(project.floor);
  if (centers.some((center) => Math.abs(center - outletPerp) <= wood + PIPE_OD[run.size] / 2)) return null;
  const points = run.points.slice(0, cut + 1).map((point) => ({ ...point }));
  for (const point of points) {
    if (Math.hypot(point.x - arm.x, point.z - arm.z) > 0.45) continue;
    point[perp] = outletPerp;
    point[axis] = line;
  }
  const outlet = points[points.length - 1];
  const span = Math.abs(outlet[perp] - first.center[perp]);
  if (span + 0.05 < reach * 2) return null;
  const side = line >= project.wall.faceIn ? 1 : -1;
  const eighth = 1.7;
  // Step off the hole line, run back past the trap inlet, then a 45 through the first hole.
  // Each of those legs is at least a long-sweep, so the turn is a legal 90 rather than a 135.
  const corner: Vec3 = { ...outlet };
  corner[axis] = outlet[axis] + side * (span - reach);
  const knee: Vec3 = { ...corner };
  knee[perp] = outlet[perp] + dir * reach;
  const farFace = first.center[perp] + dir * wood;
  const turnPerp = farFace + dir * (reach / Math.SQRT2);
  const turn: Vec3 = { ...knee };
  turn[perp] = turnPerp;
  turn[axis] = knee[axis] + Math.sign(line - knee[axis]) * Math.abs(turnPerp - knee[perp]);
  const holeHit: Vec3 = { ...turn };
  holeHit[perp] = first.center[perp];
  holeHit[axis] = first.center[axis];
  const back: Vec3 = { ...turn };
  back[axis] = line;
  back[perp] = turn[perp] + dir * Math.abs(line - turn[axis]);
  const plan: Vec3[] = [outlet, corner, knee, holeHit, turn, back];
  let cursor = back;
  for (const hole of ahead.slice(1)) {
    const at: Vec3 = { ...cursor };
    at[perp] = hole.center[perp];
    at[axis] = line;
    plan.push(at);
    cursor = at;
  }
  const exit: Vec3 = { ...plan[plan.length - 1] };
  exit[perp] = ahead[ahead.length - 1].center[perp] + dir * (wood + eighth);
  plan.push(exit);
  const dx = land[perp] - exit[perp];
  const dz = land[axis] - exit[axis];
  const leg = Math.min(Math.abs(dx), Math.abs(dz));
  if (leg > 0.5) {
    const mid: Vec3 = { ...exit };
    mid[perp] = exit[perp] + Math.sign(dx) * leg;
    mid[axis] = exit[axis] + Math.sign(dz) * leg;
    plan.push(mid);
  }
  plan.push({ ...land });
  const slack = 0.5;
  const holeAt = (at: Vec3) =>
    ahead.find((hole) => Math.abs(at[perp] - hole.center[perp]) < 0.4 && Math.abs(at[axis] - hole.center[axis]) < 0.4);
  let lead = 0;
  for (let i = 1; i < plan.length; i++) {
    lead += Math.hypot(plan[i][perp] - plan[i - 1][perp], plan[i][axis] - plan[i - 1][axis]);
    if (holeAt(plan[i])) break;
  }
  let tail = 0;
  let seenHole = false;
  for (let i = 1; i < plan.length; i++) {
    const step = Math.hypot(plan[i][perp] - plan[i - 1][perp], plan[i][axis] - plan[i - 1][axis]);
    if (holeAt(plan[i - 1])) seenHole = true;
    if (seenHole) tail += step;
  }
  const top = first.center.y + slack;
  const holeY = Math.min(top, Math.max(first.center.y - slack, land.y + (tail / 12) * designGrade(project)));
  const grade = tail > 1 ? (holeY - land.y) / (tail / 12) : designGrade(project);
  if (project.profile === "upc-wa" ? grade + GRADE_EPSILON < QUARTER_PER_FOOT : grade + 1e-4 < 0.2) return null;
  const used = holeY + (lead / 12) * grade;
  if (used > outlet.y + 0.05) return null;
  const out: Vec3[] = points.slice(0, -1).map((point) => ({ ...point }));
  out.push({ ...outlet });
  if (outlet.y > used + 0.08) out.push({ ...outlet, y: used });
  let walked = 0;
  for (let i = 1; i < plan.length; i++) {
    walked += Math.hypot(plan[i][perp] - plan[i - 1][perp], plan[i][axis] - plan[i - 1][axis]);
    const y = used - (walked / 12) * grade;
    const at = holeAt(plan[i]);
    if (at && (y < at.center.y - slack - 0.02 || y > at.center.y + slack + 0.02)) return null;
    const next: Vec3 = { ...plan[i], y };
    const prev = out[out.length - 1];
    if (Math.hypot(prev.x - next.x, prev.y - next.y, prev.z - next.z) < 0.35) continue;
    out.push(next);
  }
  for (let i = cut + 1; i < out.length; i++) {
    const planIn = Math.hypot(out[i].x - out[i - 1].x, out[i].z - out[i - 1].z);
    if (planIn > 0.4 && out[i].y > out[i - 1].y + 0.08) return null;
  }
  run.armFrom = { ...out[cut] };
  return out;
}

/**
 * Shift a drain onto a line of existing joist holes when that line is already next to the trap.
 * The centerline goes through each hole that is large enough. A hole that is too small is left alone
 * so the run does not bore it on purpose.
 */
export function steerOntoExistingHoles(project: Project): boolean {
  const holes = (project.existingHoles ?? []).filter((hole) => hole.member === "joist");
  const main = project.runs.find((run) => run.id === "main-drain");
  if (!holes.length || !main || main.points.length < 2) return false;
  const axis = project.floor.runAxis;
  const perp = perpAxis(axis);
  const slope = designGrade(project);
  let changed = false;
  for (const run of project.runs) {
    if (run.existing || run.service !== "drain" || run.id === "main-drain" || run.id.includes("cleanout")) continue;
    if (run.points.length < 3) continue;
    const cut = armCut(run);
    const arm = run.points[cut];
    const near = holes.filter((hole) => Math.abs(hole.center[axis] - arm[axis]) <= 8);
    if (!near.length) continue;
    const line = near.reduce((sum, hole) => sum + hole.center[axis], 0) / near.length;
    const land = projectOnto(main.points[0], main.points[main.points.length - 1], arm);
    const dir = Math.sign(land[perp] - arm[perp]) || -1;
    const need = holeDiameter(run.size, project.holeClearanceIn);
    const ahead = near
      .filter((hole) => Math.abs(hole.center[axis] - line) <= 2.5)
      .filter((hole) => (hole.center[perp] - arm[perp]) * dir > 1)
      .filter((hole) => hole.diameterIn + 1e-6 >= need)
      .sort((a, b) => (a.center[perp] - b.center[perp]) * dir);
    if (!ahead.length) continue;
    // A hole added on the same line can make the run to the main flatter than 1/5 in/ft.
    // Drop the downstream holes until the grade holds, so the ones that fit are still used.
    let threaded: Vec3[] | null = null;
    for (let count = ahead.length; count >= 1 && !threaded; count--) {
      threaded = threadMeasuredHoles(project, run, cut, ahead.slice(0, count), dir, perp, axis, line, land);
    }
    if (threaded) {
      run.points = threaded;
      changed = true;
      continue;
    }
    const points = run.points.slice(0, cut + 1).map((point) => ({ ...point }));
    const pushPt = (point: Vec3) => {
      const prev = points[points.length - 1];
      if (Math.hypot(prev.x - point.x, prev.y - point.y, prev.z - point.z) < 0.35) return;
      points.push(point);
    };
    const first = ahead[0];
    const lastHole = ahead[ahead.length - 1];
    const half = joistThickness(project.floor) / 2 + PIPE_OD[run.size] / 2 + 0.4;
    let prev = points[points.length - 1];
    if (Math.abs(prev[axis] - line) > 0.45) {
      const step = Math.abs(line - prev[axis]);
      const corner: Vec3 = { ...prev, y: prev.y - (step / 12) * slope };
      corner[axis] = line;
      pushPt(corner);
      prev = points[points.length - 1];
    }
    const centers = joistCenters(project.floor);
    const nextJoist = centers.filter((center) => (center - lastHole.center[perp]) * dir > 0.8).sort((a, b) => (a - b) * dir)[0];
    const bayAt = nextJoist === undefined ? lastHole.center[perp] + dir * 8 : (lastHole.center[perp] + nextJoist) / 2;
    const idealEntry = first.center[perp] - dir * (half + 2.5);
    const entryPerp = (idealEntry - prev[perp]) * dir > 0.4 ? idealEntry : prev[perp];
    const exitPerp = lastHole.center[perp] + dir * half;
    const runLen =
      Math.abs(exitPerp - entryPerp) + Math.abs(bayAt - exitPerp) + Math.abs(land[axis] - line) + Math.abs(land[perp] - bayAt);
    const startY = land.y + (runLen / 12) * slope;
    if (startY > prev.y + 0.05) continue;
    const roomFor = (hole: { diameterIn: number }) => Math.max(0, (hole.diameterIn - need) / 2);
    const onSlope = (hole: { center: Vec3 }) => startY - (Math.abs(hole.center[perp] - entryPerp) / 12) * slope;
    const slopeFits = ahead.every((hole) => Math.abs(onSlope(hole) - hole.center.y) <= roomFor(hole) + 0.05);
    const entry: Vec3 = { ...prev };
    entry[perp] = entryPerp;
    entry[axis] = line;
    entry.y = prev.y - (Math.abs(entryPerp - prev[perp]) / 12) * slope;
    const holeY = ahead[0].center.y + (Math.abs(ahead[0].center[perp] - entryPerp) / 12) * slope;
    const crossY = slopeFits ? startY : holeY;
    if (crossY > prev.y + 0.05 || entry.y < crossY - 0.05) continue;
    const usable = slopeFits
      ? ahead
      : ahead.filter((hole) => Math.abs(hole.center.y - (crossY - (Math.abs(hole.center[perp] - entryPerp) / 12) * slope)) <= roomFor(hole) + 0.05);
    if (!usable.length) continue;
    pushPt(entry);
    if (points[points.length - 1].y > crossY + 0.08) pushPt({ ...entry, y: crossY });
    let crossed: Vec3 = points[points.length - 1];
    for (const hole of usable) {
      const at: Vec3 = { ...crossed };
      at[perp] = hole.center[perp];
      at[axis] = line;
      at.y = slopeFits ? onSlope(hole) : hole.center.y;
      pushPt(at);
      crossed = points[points.length - 1];
    }
    const exit: Vec3 = { ...crossed };
    exit[perp] = exitPerp;
    exit[axis] = line;
    exit.y = crossed.y - (Math.abs(exitPerp - crossed[perp]) / 12) * slope;
    pushPt(exit);
    if (!slopeFits && points[points.length - 1].y > startY + 0.08) {
      pushPt({ ...points[points.length - 1], y: Math.max(startY, land.y) });
    }
    prev = points[points.length - 1];
    if ((bayAt - prev[perp]) * dir > 0.4) {
      const step = Math.abs(bayAt - prev[perp]);
      const bay: Vec3 = { ...prev, y: prev.y - (step / 12) * slope };
      bay[perp] = bayAt;
      pushPt(bay);
      prev = points[points.length - 1];
    }
    if (Math.abs(land[axis] - prev[axis]) > 0.45) {
      const step = Math.abs(land[axis] - prev[axis]);
      const at: Vec3 = { ...prev, y: prev.y - (step / 12) * slope };
      at[axis] = land[axis];
      pushPt(at);
      prev = points[points.length - 1];
    }
    if (Math.abs(land[perp] - prev[perp]) > 0.45) {
      const step = Math.abs(land[perp] - prev[perp]);
      const at: Vec3 = { ...prev, y: prev.y - (step / 12) * slope };
      at[perp] = land[perp];
      pushPt(at);
      prev = points[points.length - 1];
    }
    if (prev.y > land.y + 0.35) pushPt({ ...land });
    else if (Math.abs(prev.y - land.y) <= 1.25 && prev.y + 0.05 >= land.y) points[points.length - 1] = { ...land };
    let climb = false;
    for (let i = cut + 1; i < points.length; i++) {
      const plan = Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
      if (plan > 0.4 && points[i].y > points[i - 1].y + 0.08) climb = true;
    }
    if (climb || points.length < 2) continue;
    run.points = points;
    changed = true;
  }
  return changed;
}

function armCut(run: { points: Vec3[]; armFrom?: Vec3 }): number {
  if (run.armFrom) {
    let best = 0;
    let gap = Infinity;
    run.points.forEach((point, index) => {
      const d = Math.hypot(point.x - run.armFrom!.x, point.y - run.armFrom!.y, point.z - run.armFrom!.z);
      if (d < gap) {
        gap = d;
        best = index;
      }
    });
    if (gap < 1.2) return best;
  }
  return Math.min(run.points.length - 2, 4);
}

function projectOnto(start: Vec3, end: Vec3, near: Vec3): Vec3 {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const plan2 = dx * dx + dz * dz;
  if (plan2 < 1e-8) return { ...start };
  const t = Math.max(0, Math.min(1, ((near.x - start.x) * dx + (near.z - start.z) * dz) / plan2));
  return v(start.x + dx * t, start.y + (end.y - start.y) * t, start.z + dz * t);
}

function distToSegment(point: Vec3, a: Vec3, b: Vec3): number {
  const ab = v(b.x - a.x, b.y - a.y, b.z - a.z);
  const len2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
  if (len2 < 1e-8) return dist(point, a);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * ab.x + (point.y - a.y) * ab.y + (point.z - a.z) * ab.z) / len2));
  return dist(point, v(a.x + ab.x * t, a.y + ab.y * t, a.z + ab.z * t));
}
