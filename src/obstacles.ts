import { PIPE_OD } from "./data/fittings";
import { joistCenters, joistDepth, joistThickness, perpAxis } from "./framing";
import { box, v } from "./geom";
import type { BuiltRun, FramingObstacle, Nominal, Project, Vec3 } from "./types";
import { parseFeet } from "./units";

/** Authored blocking or strongback. Elevations are measured from the joists, not the finished floor. */
export interface ObstacleInput {
  id: string;
  kind: "blocking" | "strongback";
  /** Center along the joist run, in the same feet-or-inches text as the other coordinates. 72" is mid-span of a 12' joist that starts at the wall. */
  along: string;
  /**
   * 1-based bays, counting from the first joist. Empty or omitted spans every bay.
   * Thomas can narrow this when the piece does not cross the whole floor.
   */
  bays?: number[];
  /** Inches above the joist bottom. A flat 2x4 is 1.5. */
  heightFromBottomIn: number;
  /** Inches along the joist. A flat 2x4's face is 3.5. */
  thicknessIn: number;
  /** The router may take it out. That is an amber structural change, not a free pass. */
  removable?: boolean;
}

export interface ObstaclePassage {
  sourceId: string;
  label: string;
  runId: string;
  point: Vec3;
  centerY: number;
  limitY: number;
  /** Positive when the centerline clears the piece and the pipe clearance. */
  marginIn: number;
  radiusIn: number;
}

export interface DownstreamPiece {
  runId: string;
  planIn: number;
  fallIn: number;
  slopeInPerFt: number;
  from: Vec3;
  to: Vec3;
}

/** Inches above the joist top. An explicit joist measurement wins. Otherwise the legacy finished-floor value is read at this subfloor thickness. */
export function fromJoistIn(explicit: string | undefined, legacyFinishedFloor: string, subfloorIn: number): number {
  if (explicit && explicit.trim()) {
    const parsed = parseFeet(explicit);
    if (parsed !== null) return parsed * 12;
  }
  const parsed = parseFeet(legacyFinishedFloor);
  return (parsed ?? 0) * 12 + subfloorIn;
}

export function inchesField(inches: number): string {
  const rounded = Math.round(inches * 1000) / 1000;
  return `${rounded}"`;
}

export function activeObstacles(project: Project): FramingObstacle[] {
  return (project.obstacles ?? []).filter((item) => item.removed !== true);
}

/** Lowest centerline that keeps the outside of this radius above the piece, plus the pipe clearance. */
export function lowestCenterY(project: Project, obstacle: FramingObstacle, radiusIn: number): number {
  const bottom = project.floor.topIn - joistDepth(project.floor);
  return bottom + obstacle.heightFromBottomIn + project.pipeClearanceIn + radiusIn;
}

/** Outside bottom of a pipe whose centerline is on that limit. */
export function lowestOutsideY(project: Project, obstacle: FramingObstacle): number {
  const bottom = project.floor.topIn - joistDepth(project.floor);
  return bottom + obstacle.heightFromBottomIn + project.pipeClearanceIn;
}

export function resolveObstacles(project: Project, inputs: ObstacleInput[]): FramingObstacle[] {
  const floor = project.floor;
  const centers = joistCenters(floor);
  const half = joistThickness(floor) / 2;
  const bottom = floor.topIn - joistDepth(floor);
  const axis = floor.runAxis;
  const perp = perpAxis(axis);
  const bays: { index: number; low: number; high: number }[] = [];
  for (let i = 0; i < centers.length - 1; i++) {
    const low = centers[i] + half;
    const high = centers[i + 1] - half;
    if (high > low + 0.2) bays.push({ index: i, low, high });
  }
  const out: FramingObstacle[] = [];
  for (const input of inputs) {
    const alongFt = parseFeet(input.along);
    if (alongFt === null || !(input.heightFromBottomIn > 0) || !(input.thicknessIn > 0)) continue;
    const alongIn = alongFt * 12;
    const chosen = input.bays?.length ? bays.filter((bay) => input.bays?.includes(bay.index + 1)) : bays;
    for (const bay of chosen) {
      const min = v(0, bottom, 0);
      const max = v(0, bottom + input.heightFromBottomIn, 0);
      min[axis] = alongIn - input.thicknessIn / 2;
      max[axis] = alongIn + input.thicknessIn / 2;
      min[perp] = bay.low;
      max[perp] = bay.high;
      const kind = input.kind === "strongback" ? "Strongback" : "Blocking";
      out.push({
        id: `${input.id}-bay-${bay.index + 1}`,
        sourceId: input.id,
        kind: input.kind,
        label: `${kind} at ${alongIn.toFixed(0)}" along, bay ${bay.index + 1}`,
        alongIn,
        thicknessIn: input.thicknessIn,
        heightFromBottomIn: input.heightFromBottomIn,
        bay: bay.index,
        removable: input.removable === true,
        removed: false,
        box: box(min, max),
      });
    }
  }
  return out;
}

/** A run down the middle of a bay is a line, not a slab. A point inside the interval still crosses. */
function rangesOverlap(a0: number, a1: number, b0: number, b1: number): boolean {
  const lo = Math.min(a0, a1);
  const hi = Math.max(a0, a1);
  const boxLo = Math.min(b0, b1);
  const boxHi = Math.max(b0, b1);
  if (hi - lo < 0.2) return lo >= boxLo - 0.35 && hi <= boxHi + 0.35;
  return Math.min(hi, boxHi) - Math.max(lo, boxLo) > 0.15;
}

function yAt(a: Vec3, b: Vec3, axis: "x" | "z", at: number): number {
  const d = b[axis] - a[axis];
  if (Math.abs(d) < 1e-6) return Math.min(a.y, b.y);
  const t = Math.max(0, Math.min(1, (at - a[axis]) / d));
  return a.y + (b.y - a.y) * t;
}

/**
 * Every drain that crosses a piece in plan. Margin is the centerline against the
 * lowest centerline that clears the wood and the pipe clearance. Hubs use the
 * radius the caller measured at the crossing.
 */
export function obstaclePassages(
  project: Project,
  built: BuiltRun[],
  radiusAt: (run: BuiltRun, at: Vec3) => number,
): ObstaclePassage[] {
  const axis = project.floor.runAxis;
  const perp = perpAxis(axis);
  const passages: ObstaclePassage[] = [];
  for (const obstacle of activeObstacles(project)) {
    const along0 = obstacle.alongIn - obstacle.thicknessIn / 2;
    const along1 = obstacle.alongIn + obstacle.thicknessIn / 2;
    for (const run of built) {
      if (run.spec.service !== "drain") continue;
      let worst: ObstaclePassage | undefined;
      for (let i = 1; i < run.spec.points.length; i++) {
        const a = run.spec.points[i - 1];
        const b = run.spec.points[i];
        if (!rangesOverlap(a[perp], b[perp], obstacle.box.min[perp], obstacle.box.max[perp])) continue;
        if (!rangesOverlap(a[axis], b[axis], along0, along1)) continue;
        const entry = Math.max(Math.min(a[axis], b[axis]), along0);
        const exit = Math.min(Math.max(a[axis], b[axis]), along1);
        const yEntry = yAt(a, b, axis, entry);
        const yExit = yAt(a, b, axis, exit);
        const centerY = Math.min(yEntry, yExit);
        const point = {
          x: a.x + (b.x - a.x) * 0.5,
          y: centerY,
          z: a.z + (b.z - a.z) * 0.5,
        };
        point[axis] = centerY === yEntry ? entry : exit;
        const radiusIn = radiusAt(run, point);
        const limitY = lowestCenterY(project, obstacle, radiusIn);
        const passage: ObstaclePassage = {
          sourceId: obstacle.sourceId,
          label: obstacle.label,
          runId: run.spec.id,
          point,
          centerY,
          limitY,
          marginIn: centerY - limitY,
          radiusIn,
        };
        if (!worst || passage.marginIn < worst.marginIn) worst = passage;
      }
      if (worst) passages.push(worst);
    }
  }
  return passages;
}

export function barrelRadius(size: Nominal): number {
  return PIPE_OD[size] / 2;
}

/**
 * Hold a drain above every piece it crosses, and lift the downstream run with it
 * so the slope past the piece does not get steeper to sneak back down through it.
 * The existing main is not moved. Returns false when a lift would have to climb.
 */
export function liftOverObstacles(project: Project): boolean {
  const axis = project.floor.runAxis;
  const obstacles = [...activeObstacles(project)].sort((a, b) => a.alongIn - b.alongIn);
  let changed = false;
  for (const run of project.runs) {
    if (run.service !== "drain" || run.id === "main-drain") continue;
    for (const obstacle of obstacles) {
      const lifted = liftPoints(run.points, obstacle, axis, lowestCenterY(project, obstacle, barrelRadius(run.size)));
      if (!lifted) continue;
      run.points = lifted;
      changed = true;
    }
    if (changed) snapEndToMain(project, run.points);
  }
  return changed;
}

function liftPoints(points: Vec3[], obstacle: FramingObstacle, axis: "x" | "z", limitY: number): Vec3[] | null {
  const perp = perpAxis(axis);
  const along0 = obstacle.alongIn - obstacle.thicknessIn / 2;
  const along1 = obstacle.alongIn + obstacle.thicknessIn / 2;
  let from = -1;
  let need = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!rangesOverlap(a[perp], b[perp], obstacle.box.min[perp], obstacle.box.max[perp])) continue;
    if (!rangesOverlap(a[axis], b[axis], along0, along1)) continue;
    const entry = Math.max(Math.min(a[axis], b[axis]), along0);
    const exit = Math.min(Math.max(a[axis], b[axis]), along1);
    const low = Math.min(yAt(a, b, axis, entry), yAt(a, b, axis, exit));
    if (low >= limitY - 0.01) continue;
    need = Math.max(need, limitY - low);
    const start = Math.min(a[axis], b[axis]) >= along0 - 0.2 ? i - 1 : i;
    from = from < 0 ? start : Math.min(from, start);
  }
  if (from < 0 || need <= 0.01) return null;
  if (from > 0) {
    const room = points[from - 1].y - points[from].y;
    if (need > room + 1e-6) return null;
  }
  return points.map((point, index) => (index >= from ? { ...point, y: point.y + need } : { ...point }));
}

function snapEndToMain(project: Project, points: Vec3[]): void {
  const main = project.runs.find((run) => run.id === "main-drain");
  const end = points[points.length - 1];
  const prev = points[points.length - 2];
  if (!main || !end || !prev || main.points.length < 2) return;
  const mainY = mainCenterY(main.points, end);
  const gap = Math.hypot(end.x - closestPlan(main.points, end).x, end.z - closestPlan(main.points, end).z);
  if (gap > 2 || end.y <= mainY + 0.05) return;
  if (mainY > prev.y + 0.05) return;
  end.y = mainY;
}

function closestPlan(points: Vec3[], at: Vec3): Vec3 {
  let best = points[0];
  let gap = Infinity;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const ab2 = abx * abx + abz * abz;
    const t = ab2 < 1e-8 ? 0 : Math.max(0, Math.min(1, ((at.x - a.x) * abx + (at.z - a.z) * abz) / ab2));
    const point = v(a.x + abx * t, a.y + (b.y - a.y) * t, a.z + abz * t);
    const here = Math.hypot(at.x - point.x, at.z - point.z);
    if (here < gap) {
      gap = here;
      best = point;
    }
  }
  return best;
}

function mainCenterY(points: Vec3[], at: Vec3): number {
  return closestPlan(points, at).y;
}

/** Drainage pieces whose midpoint is downstream of the piece, along the joist. */
export function segmentsPast(project: Project, points: Vec3[], runId: string, station: number): DownstreamPiece[] {
  const axis = project.floor.runAxis;
  const out: DownstreamPiece[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const plan = Math.hypot(b.x - a.x, b.z - a.z);
    if (plan < 1) continue;
    const mid = (a[axis] + b[axis]) / 2;
    if (mid < station - 0.05) continue;
    const fall = a.y - b.y;
    out.push({
      runId,
      planIn: plan,
      fallIn: fall,
      slopeInPerFt: fall / (plan / 12),
      from: { ...a },
      to: { ...b },
    });
  }
  return out;
}

export function lowestPast(points: Vec3[], axis: "x" | "z", station: number): number | undefined {
  let low: number | undefined;
  for (const point of points) {
    if (point[axis] < station - 0.2) continue;
    low = low === undefined ? point.y : Math.min(low, point.y);
  }
  return low;
}
