import { PIPE_OD } from "./data/fittings";
import { wallTopIn } from "./framing";
import { segmentProximity } from "./geom";
import type { Project, RunSpec, Vec3 } from "./types";

export type VentEnd = "drain" | "vent" | "stack" | "roof";

/** How close two centerlines have to be before a vent end counts as connected. */
function joinLimit(a: RunSpec, b: RunSpec): number {
  return Math.max(1.25, PIPE_OD[a.size] / 2 + PIPE_OD[b.size] / 2 + 0.35);
}

function gapToRun(points: Vec3[], point: Vec3): number {
  let best = Infinity;
  if (points.length === 1) {
    const only = points[0];
    return Math.hypot(point.x - only.x, point.y - only.y, point.z - only.z);
  }
  for (let i = 1; i < points.length; i++) {
    const gap = segmentProximity(points[i - 1], points[i], point, point).gap;
    if (gap < best) best = gap;
  }
  return best;
}

/**
 * What a vent endpoint lands on.
 * A drain is the trap or branch it serves. Another vent, the stack, or open air above the roof are the other legal ends.
 */
export function ventEndpointKind(project: Project, run: RunSpec, point: Vec3): VentEnd | null {
  const air = project.runs.find((item) => item.id === "air-stack");
  if (air && air.points.length >= 2 && gapToRun(air.points, point) <= joinLimit(run, air)) return "stack";
  if (point.y >= wallTopIn(project) - 1) return "roof";
  for (const other of project.runs) {
    if (other.id === run.id || other.points.length < 2) continue;
    if (gapToRun(other.points, point) > joinLimit(run, other)) continue;
    if (other.service === "drain") return "drain";
    if (other.service === "vent" && other.id !== "air-stack") return "vent";
  }
  return null;
}

export interface OpenVentEnd {
  id: string;
  name: string;
  /** Missing when this end does not land on a drain, another vent, the stack, or open air. */
  start: VentEnd | null;
  end: VentEnd | null;
}

/** Vent runs with an end that lands on nothing. The air stack is the destination, not a branch. */
export function openVentEnds(project: Project): OpenVentEnd[] {
  const open: OpenVentEnd[] = [];
  for (const run of project.runs) {
    if (run.service !== "vent" || run.id === "air-stack" || run.points.length < 2) continue;
    const start = ventEndpointKind(project, run, run.points[0]);
    const end = ventEndpointKind(project, run, run.points[run.points.length - 1]);
    if (start && end) continue;
    open.push({ id: run.id, name: run.name, start, end });
  }
  return open;
}
