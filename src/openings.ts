import { holeDiameter, PIPE_OD } from "./data/fittings";
import { crossesJoist, joistClearBand } from "./envelope";
import { joistCenters, joistDepth, joistThickness, perpAxis, studCenters, wallCenterPerp, wallThickness } from "./framing";
import { dist, v } from "./geom";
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

/** Where a run's centerline passes through the subfloor. */
export function subfloorCrossings(project: Project): FloorCrossing[] {
  const top = subfloorTopIn(project);
  const bottom = project.floor.topIn;
  const out: FloorCrossing[] = [];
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
      out.push({
        x: a.x + (b.x - a.x) * clamped,
        z: a.z + (b.z - a.z) * clamped,
        runId: run.id,
        service: run.service,
      });
    }
  }
  return out;
}

export interface PlateHole {
  x: number;
  z: number;
  runId: string;
  service: "drain" | "vent" | "supply";
}

/** Centerline crossings of the bottom plate, under the wall. */
export function platePenetrations(project: Project): PlateHole[] {
  const low = subfloorTopIn(project);
  const high = plateTopIn(project);
  const mid = (low + high) / 2;
  const out: PlateHole[] = [];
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
      out.push({ x: point.x, z: point.z, runId: run.id, service: run.service });
    }
  }
  return out;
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
      return distToSegment(item.center, a, b) <= item.diameterIn / 2 + 0.35;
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
        problems.push(holeProblem(hole, `${where} is ${hole.diameterIn.toFixed(2)}" across. A bored hole in this joist stays within one-third of the ${depth}" depth (${maxDia.toFixed(2)}").`));
      }
      const edgeTop = top - (hole.center.y + radius);
      const edgeBottom = hole.center.y - radius - bottom;
      const edge = Math.min(edgeTop, edgeBottom);
      if (edge < 2 - 1e-6) {
        problems.push(holeProblem(hole, `${where} leaves ${edge.toFixed(2)}" to the ${edgeTop < edgeBottom ? "top" : "bottom"} of the joist. Bored holes stay 2" off those edges.`));
      }
    } else if (hole.member === "stud") {
      const ratio = hole.diameterIn / studDepth;
      if (ratio > 0.6 + 1e-6) {
        problems.push(holeProblem(hole, `${where} is ${(ratio * 100).toFixed(0)}% of the ${studDepth}" stud. The bore limit is 60%.`));
      }
      const edge = studDepth / 2 - radius;
      if (edge < 0.625 - 1e-6) {
        problems.push(holeProblem(hole, `${where} leaves ${Math.max(0, edge).toFixed(2)}" to the face of the stud. Bored holes stay 5/8" off the edge.`));
      }
      const above = hole.center.y - radius - plate;
      if (above < clearance - 1e-6) {
        problems.push(holeProblem(hole, `${where} is ${above.toFixed(2)}" above the bottom plate. The minimum clearance is ${clearance.toFixed(0)}".`));
      }
    } else if (hole.member === "bottom-plate") {
      const above = hole.center.y - radius - plate;
      if (above < clearance - 1e-6) {
        problems.push(holeProblem(hole, `${where} is ${above.toFixed(2)}" above the bottom plate. The minimum clearance is ${clearance.toFixed(0)}".`));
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
  return { id: `existing:${hole.id}:${message.slice(0, 24)}`, severity: "fail", message, sectionId: "openings" };
}

function holeLabel(hole: ExistingHole): string {
  const name =
    hole.member === "bottom-plate" ? "Bottom plate hole" : hole.member === "top-plate" ? "Top plate hole" : hole.member === "subfloor" ? "Subfloor hole" : `${hole.member[0].toUpperCase()}${hole.member.slice(1)} ${hole.index || ""}`.trim();
  return `Existing ${name.toLowerCase()} (${hole.diameterIn.toFixed(2)}")`;
}

function distToSegment(point: Vec3, a: Vec3, b: Vec3): number {
  const ab = v(b.x - a.x, b.y - a.y, b.z - a.z);
  const len2 = ab.x * ab.x + ab.y * ab.y + ab.z * ab.z;
  if (len2 < 1e-8) return dist(point, a);
  const t = Math.max(0, Math.min(1, ((point.x - a.x) * ab.x + (point.y - a.y) * ab.y + (point.z - a.z) * ab.z) / len2));
  return dist(point, v(a.x + ab.x * t, a.y + ab.y * t, a.z + ab.z * t));
}
