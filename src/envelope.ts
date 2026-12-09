import { PIPE_OD } from "./data/fittings";
import { joistCenters, joistDepth, joistThickness, perpAxis, wallThickness, wallTopIn } from "./framing";
import { dist, v } from "./geom";
import type { Nominal, Project, Vec3 } from "./types";
import { subfloorTopIn } from "./units";

export type SegmentClass = "vertical" | "horizontal" | "offset45" | "offset22" | "diagonal";

export interface FramingIssue {
  kind: "diagonal" | "outside";
  message: string;
}

const FIT = 0.08;

/** Vertical, horizontal at slope, or a 45-degree offset. Anything else is a diagonal. */
export function classifySegment(a: Vec3, b: Vec3): SegmentClass {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  const dz = Math.abs(b.z - a.z);
  const span = Math.max(dx, dy, dz, 1e-6);
  const flat = (n: number) => n <= Math.max(0.45, span * 0.06);
  const near = (p: number, q: number) => Math.abs(p - q) <= Math.max(0.45, span * 0.12);
  if (flat(dx) && flat(dz)) return "vertical";
  const slope = 1 / 12 + 0.04;
  if (flat(dz) && dx > 0.4 && dy / dx <= slope) return "horizontal";
  if (flat(dx) && dz > 0.4 && dy / dz <= slope) return "horizontal";
  if (flat(dy) && dx > 0.4 && dz > 0.4 && near(dx, dz)) return "offset45";
  if (flat(dz) && dx > 0.4 && dy > 0.4 && near(dx, dy)) return "offset45";
  if (flat(dx) && dz > 0.4 && dy > 0.4 && near(dz, dy)) return "offset45";
  const plan = Math.hypot(dx, dz);
  if (dx > 0.4 && dz > 0.4 && near(dx, dz) && plan > 0.4 && dy / plan <= slope) return "offset45";
  const tan22 = Math.tan((22.5 * Math.PI) / 180);
  const near22 = (rise: number, run: number) => Math.abs(rise - run * tan22) <= Math.max(0.5, run * 0.18);
  if (flat(dz) && dx > 0.4 && near22(dy, dx)) return "offset22";
  if (flat(dx) && dz > 0.4 && near22(dy, dz)) return "offset22";
  return "diagonal";
}

export function travelAxis(a: Vec3, b: Vec3): "x" | "y" | "z" {
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  const dz = Math.abs(b.z - a.z);
  if (dy >= dx && dy >= dz) return "y";
  if (dz >= dx) return "z";
  return "x";
}

/** Centerline band where a pipe's outside diameter fits between the joist bottom and the subfloor. */
export function joistClearBand(project: Project, size: Nominal): { low: number; high: number } | null {
  const radius = PIPE_OD[size] / 2;
  const bottom = project.floor.topIn - joistDepth(project.floor);
  const deck = project.floor.topIn;
  const inset = 1;
  const low = bottom + radius + inset;
  const high = deck - radius - inset;
  if (high < low - 1e-6) return null;
  return { low, high };
}

/** Shift a falling run so the whole pipe stays in the joist band when the fall fits. */
export function placeSlopedDrain(startY: number, fallIn: number, band: { low: number; high: number }): { startY: number; endY: number } {
  const fall = Math.max(0, fallIn);
  let start = startY;
  let end = startY - fall;
  if (end >= band.low - 1e-6 && start <= band.high + 1e-6) return { startY: start, endY: end };
  const shift = band.low - end;
  start += shift;
  end += shift;
  if (start > band.high + 1e-6) {
    start = band.high;
    end = band.high - fall;
  }
  return { startY: start, endY: end };
}

interface Box3 {
  min: Vec3;
  max: Vec3;
}

function wallBox(project: Project): Box3 {
  const wall = project.wall;
  const along = wall.along;
  const perp = perpAxis(along);
  const min = v(0, subfloorTopIn(project), 0);
  const max = v(0, wallTopIn(project), 0);
  min[along] = wall.startIn;
  max[along] = wall.startIn + wall.lengthIn;
  min[perp] = wall.faceIn;
  max[perp] = wall.faceIn + wallThickness(wall);
  return { min, max };
}

function joistBox(project: Project): Box3 {
  const floor = project.floor;
  const depth = joistDepth(floor);
  const thick = joistThickness(floor);
  const centers = joistCenters(floor);
  const spacing = perpAxis(floor.runAxis);
  const min = v(0, floor.topIn - depth, 0);
  const max = v(0, subfloorTopIn(project), 0);
  min[floor.runAxis] = floor.runStartIn;
  max[floor.runAxis] = floor.runEndIn;
  if (centers.length) {
    const bay = floor.spacingIn > 0 ? floor.spacingIn / 2 : thick / 2;
    min[spacing] = Math.min(...centers) - bay;
    max[spacing] = Math.max(...centers) + bay;
  }
  return { min, max };
}

function insideBox(point: Vec3, box: Box3, radius: number, travel: "x" | "y" | "z", yTop = box.max.y): boolean {
  for (const axis of ["x", "y", "z"] as const) {
    const inset = axis === travel ? 0 : radius;
    const lo = box.min[axis] + inset - FIT;
    const hi = (axis === "y" ? yTop : box.max[axis]) - inset + FIT;
    if (point[axis] < lo || point[axis] > hi) return false;
  }
  return true;
}

function inWall(project: Project, point: Vec3, radius: number, travel: "x" | "y" | "z"): boolean {
  const box = wallBox(project);
  if (insideBox(point, box, radius, travel)) return true;
  for (const bump of project.bumpOuts ?? []) {
    if (point.x < bump.x0 - 0.6 || point.x > bump.x1 + 0.6) continue;
    if (point.y < bump.y0 - 0.6 || point.y > bump.y1 + 0.6) continue;
    const furred = { min: { ...box.min }, max: { ...box.max } };
    furred.max.z = Math.max(furred.max.z, bump.z1);
    if (insideBox(point, furred, radius, travel)) return true;
  }
  return false;
}

function inJoists(project: Project, point: Vec3, radius: number, travel: "x" | "y" | "z"): boolean {
  const box = joistBox(project);
  const yTop = travel === "y" ? box.max.y : project.floor.topIn;
  return insideBox(point, box, radius, travel, yTop);
}

function fits(project: Project, point: Vec3, radius: number, travel: "x" | "y" | "z"): boolean {
  return inWall(project, point, radius, travel) || inJoists(project, point, radius, travel);
}

function nearExisting(project: Project, point: Vec3): boolean {
  for (const run of project.runs) {
    if (!run.existing) continue;
    const radius = PIPE_OD[run.size] / 2 + 0.75;
    for (let i = 1; i < run.points.length; i++) {
      if (dist(point, closest(run.points[i - 1], run.points[i], point)) <= radius) return true;
    }
  }
  return false;
}

function closest(a: Vec3, b: Vec3, point: Vec3): Vec3 {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const len2 = abx * abx + aby * aby + abz * abz;
  if (len2 < 1e-8) return a;
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * abx + (point.y - a.y) * aby + (point.z - a.z) * abz) / len2));
  return v(a.x + abx * t, a.y + aby * t, a.z + abz * t);
}

function segmentOutside(project: Project, a: Vec3, b: Vec3, radius: number, allowPastFloor: boolean): boolean {
  const travel = travelAxis(a, b);
  const steps = Math.max(2, Math.ceil(dist(a, b)));
  const axis = project.floor.runAxis;
  const bottom = project.floor.topIn - joistDepth(project.floor);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const point = v(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
    if (allowPastFloor && point[axis] > project.floor.runEndIn - 0.5) {
      if (point.y < bottom - 1) return true;
      continue;
    }
    if (!fits(project, point, radius, travel)) {
      // The last few inches may land on an existing stack that sits on the wall line.
      if (nearExisting(project, b) && dist(point, b) <= 4) continue;
      if (nearExisting(project, a) && dist(point, a) <= 4) continue;
      return true;
    }
  }
  return false;
}

function nearFixture(point: Vec3, fixtures: Vec3[]): boolean {
  return fixtures.some(
    (fixture) => Math.hypot(point.x - fixture.x, point.z - fixture.z) <= 144 && point.y >= -2 && point.y <= fixture.y + 48,
  );
}

/**
 * A run stays in the stud cavity or the joist depth, and the pipe's outside diameter has to fit.
 * The trap, standpipe, and the arm that reaches the framing may cross the room.
 * After the pipe enters the framing, it stays there. A 45° or 22.5° offset is not a wild diagonal.
 */
export function framingIssues(
  project: Project,
  points: Vec3[],
  size: Nominal,
  fixtures: Vec3[],
  allowPastFloor = false,
): FramingIssue[] {
  const radius = PIPE_OD[size] / 2;
  const issues: FramingIssue[] = [];
  let diagonal = false;
  let outside = false;
  let entered = false;
  if (points.length > 1) entered = fits(project, points[0], radius, travelAxis(points[0], points[1]));
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (dist(a, b) < 0.2) continue;
    const kind = classifySegment(a, b);
    const intoExisting = dist(a, b) <= 8 && (nearExisting(project, a) || nearExisting(project, b));
    if (kind === "diagonal" && !intoExisting) diagonal = true;
    const travel = travelAxis(a, b);
    const aIn = fits(project, a, radius, travel);
    const bIn = fits(project, b, radius, travel);
    if (!entered) {
      if (!aIn && bIn) {
        entered = true;
        if (kind === "diagonal" || dist(a, b) > 144 || !nearFixture(a, fixtures)) outside = true;
      } else if (aIn && bIn) {
        entered = true;
        if (segmentOutside(project, a, b, radius, allowPastFloor)) outside = true;
      } else if (aIn && !bIn) {
        if (!(allowPastFloor && b[project.floor.runAxis] > project.floor.runEndIn - 0.5)) outside = true;
        entered = true;
      } else if (kind === "diagonal" || dist(a, b) > 144 || (!nearFixture(a, fixtures) && !nearFixture(b, fixtures))) {
        outside = true;
      }
    } else if (segmentOutside(project, a, b, radius, allowPastFloor)) {
      outside = true;
    }
  }
  if (diagonal) {
    issues.push({
      kind: "diagonal",
      message:
        "This run uses a diagonal that is not a 45° or 22.5° fitting offset. Drains and vents run vertical or horizontal, with drains at the job slope.",
    });
  }
  if (outside) {
    issues.push({
      kind: "outside",
      message:
        "This run leaves the framing. Keep the pipe in the stud cavity or in the joist depth, and keep the outside diameter inside that zone. The trap and its arm may cross the room until the pipe enters that zone.",
    });
  }
  return issues;
}

/** A horizontal pipe in the joist depth whose body passes through joist wood. */
export function crossesJoist(project: Project, a: Vec3, b: Vec3, size: Nominal): boolean {
  const radius = PIPE_OD[size] / 2;
  const bottom = project.floor.topIn - joistDepth(project.floor);
  const top = project.floor.topIn;
  const midY = (a.y + b.y) / 2;
  if (midY > top - 0.15 || midY < bottom - 0.15) return false;
  const axis = perpAxis(project.floor.runAxis);
  const half = joistThickness(project.floor) / 2;
  const travel = Math.abs(b[axis] - a[axis]);
  for (const center of joistCenters(project.floor)) {
    if (travel < 0.35) {
      if (Math.abs(a[axis] - center) < half + radius - 0.08) return true;
    } else {
      const segLo = Math.min(a[axis], b[axis]) - radius;
      const segHi = Math.max(a[axis], b[axis]) + radius;
      if (segHi > center - half + 0.08 && segLo < center + half - 0.08) return true;
    }
  }
  return false;
}
