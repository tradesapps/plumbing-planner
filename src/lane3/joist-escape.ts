import { PIPE_OD } from "../data/fittings";
import type { PortPoint } from "./port-network-checker";
import type { Lane3Site } from "./site";

const EPS = 1e-6;

export interface JoistLayout {
  spacing: "x" | "z";
  run: "x" | "z";
  pastMax: number;
  pastMin: number;
  /** Open intervals between joists on the spacing axis, expanded inward by the caller's margin. */
  bays: Array<{ min: number; max: number }>;
}

export interface JoistEscapePlan {
  /** World waypoints from the drop landing through the station. Elevations are filled by the caller. */
  waypoints: PortPoint[];
  station: PortPoint;
  horizontalIn: number;
}

function thinAxis(member: Lane3Site["members"][number]): "x" | "y" | "z" {
  const axes = ["x", "y", "z"] as const;
  return axes.reduce((best, axis) => {
    const span = member.box.max[axis] - member.box.min[axis];
    const bestSpan = member.box.max[best] - member.box.min[best];
    return span < bestSpan - EPS ? axis : best;
  });
}

/** Joist bays exist only when at least two joists leave a gap the trunk can sit in. */
export function joistLayout(site: Lane3Site | undefined, margin = 0): JoistLayout | undefined {
  const joists = (site?.members ?? []).filter((member) => member.kind === "joist");
  if (joists.length < 2) return undefined;
  const spacing = thinAxis(joists[0]);
  if (spacing === "y") return undefined;
  if (joists.some((joist) => thinAxis(joist) !== spacing)) return undefined;
  const run = spacing === "x" ? "z" : "x";
  const sorted = joists.map((joist) => ({ min: joist.box.min[spacing], max: joist.box.max[spacing] }))
    .sort((left, right) => left.min - right.min || left.max - right.max);
  const bays: Array<{ min: number; max: number }> = [];
  for (let index = 0; index + 1 < sorted.length; index++) {
    const min = sorted[index].max + margin;
    const max = sorted[index + 1].min - margin;
    if (min < max - 0.5) bays.push({ min, max });
  }
  if (!bays.length) return undefined;
  return {
    spacing,
    run,
    pastMax: Math.max(...joists.map((joist) => joist.box.max[run])),
    pastMin: Math.min(...joists.map((joist) => joist.box.min[run])),
    bays,
  };
}

function segmentHitsExpandedBox(from: PortPoint, to: PortPoint, min: PortPoint, max: PortPoint): boolean {
  let low = 0;
  let high = 1;
  const delta = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  for (const axis of ["x", "y", "z"] as const) {
    if (Math.abs(delta[axis]) <= EPS) {
      if (from[axis] < min[axis] - EPS || from[axis] > max[axis] + EPS) return false;
      continue;
    }
    let near = (min[axis] - from[axis]) / delta[axis];
    let far = (max[axis] - from[axis]) / delta[axis];
    if (near > far) [near, far] = [far, near];
    low = Math.max(low, near);
    high = Math.min(high, far);
    if (low > high + EPS) return false;
  }
  return true;
}

function pipeRadius(sizeIn: number): number {
  return (PIPE_OD[sizeIn as keyof typeof PIPE_OD] ?? sizeIn) / 2;
}

/** True when the straight branch centerline meets a joist away from an opening that can hold the pipe. */
export function branchNeedsJoistEscape(site: Lane3Site, from: PortPoint, to: PortPoint, sizeIn: number): boolean {
  const layout = joistLayout(site, 0);
  if (!layout) return false;
  const radius = pipeRadius(sizeIn);
  for (const joist of site.members.filter((member) => member.kind === "joist")) {
    const expanded = {
      min: { x: joist.box.min.x - radius, y: joist.box.min.y - radius, z: joist.box.min.z - radius },
      max: { x: joist.box.max.x + radius, y: joist.box.max.y + radius, z: joist.box.max.z + radius },
    };
    if (!segmentHitsExpandedBox(from, to, expanded.min, expanded.max)) continue;
    const axis = thinAxis(joist);
    const delta = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    if (Math.abs(delta[axis]) <= EPS) return true;
    const plane = (joist.box.min[axis] + joist.box.max[axis]) / 2;
    const t = (plane - from[axis]) / delta[axis];
    if (t < -EPS || t > 1 + EPS) return true;
    const hit = { x: from.x + delta.x * t, y: from.y + delta.y * t, z: from.z + delta.z * t };
    const cross = (["x", "y", "z"] as const).filter((coord) => coord !== axis);
    const fitsHole = site.openings.some((opening) => opening.status === "existing" && opening.memberId === joist.id &&
      opening.axis === axis && opening.diameterIn + EPS >= radius * 2 &&
      Math.hypot(hit[cross[0]] - opening.center[cross[0]], hit[cross[1]] - opening.center[cross[1]]) <=
        opening.diameterIn / 2 - radius + EPS);
    if (!fitsHole) return true;
  }
  return false;
}

function pushPoint(points: PortPoint[], point: PortPoint): void {
  const previous = points[points.length - 1];
  if (!previous || Math.hypot(previous.x - point.x, previous.y - point.y, previous.z - point.z) > 0.5) {
    points.push(point);
  }
}

/**
 * Walk a branch out of its joist bay, past the framed floor, and into the trunk
 * bay with a final 45-degree approach. Returns undefined when the straight line
 * does not need a detour or the framing does not form joist bays.
 */
export function planJoistBayEscape(site: Lane3Site, drop: PortPoint, station: PortPoint,
  terminal: PortPoint, sizeIn: number, laneIndex: number, clearanceIn: number): JoistEscapePlan | undefined {
  const radius = pipeRadius(sizeIn);
  const margin = radius + Math.max(0, clearanceIn);
  const layout = joistLayout(site, margin);
  if (!layout || !branchNeedsJoistEscape(site, drop, station, sizeIn)) return undefined;
  const { spacing, run } = layout;
  const downstream = terminal[run] >= (layout.pastMin + layout.pastMax) / 2 ? 1 : -1;
  const pitch = Math.max(3, radius * 2 + clearanceIn + 1);
  const laneRun = downstream > 0
    ? layout.pastMax + margin + 0.75 + laneIndex * pitch
    : layout.pastMin - margin - 0.75 - laneIndex * pitch;
  const trunkSpacing = terminal[spacing];
  const towardTrunk = Math.abs(trunkSpacing - drop[spacing]) <= EPS
    ? 1 : Math.sign(trunkSpacing - drop[spacing]);
  const span = Math.max(3, radius * 2);
  const stationRun = laneRun + downstream * span;
  const approachSpacing = trunkSpacing - towardTrunk * span;
  const landing: PortPoint = { ...drop, y: drop.y };
  const exitBay: PortPoint = { ...landing, [run]: laneRun };
  const approach: PortPoint = { ...exitBay, [spacing]: approachSpacing };
  const destination: PortPoint = { ...approach, [spacing]: trunkSpacing, [run]: stationRun };
  const waypoints: PortPoint[] = [];
  pushPoint(waypoints, landing);
  pushPoint(waypoints, exitBay);
  pushPoint(waypoints, approach);
  pushPoint(waypoints, destination);
  if (waypoints.length < 2) return undefined;
  let horizontalIn = 0;
  for (let index = 1; index < waypoints.length; index++) {
    horizontalIn += Math.hypot(waypoints[index].x - waypoints[index - 1].x, waypoints[index].z - waypoints[index - 1].z);
  }
  if (horizontalIn <= EPS) return undefined;
  return { waypoints, station: destination, horizontalIn };
}

/** Largest quarter-inch opening that contains the pipe and stays within an optional structural maximum. */
export function legalOpeningDiameter(pipeDiameter: number, clearanceIn: number, maxDiameter?: number): number | undefined {
  if (!Number.isFinite(pipeDiameter) || pipeDiameter <= 0) return undefined;
  let diameter = Math.ceil((pipeDiameter + Math.max(0, clearanceIn) - EPS) * 4) / 4;
  if (maxDiameter !== undefined && diameter > maxDiameter + EPS) {
    diameter = Math.floor((maxDiameter + EPS) * 4) / 4;
  }
  if (diameter + EPS < pipeDiameter) return undefined;
  return diameter;
}

export function studBoreLimit(depthIn: number, bearing: boolean): number {
  return depthIn * (bearing ? 0.4 : 0.6);
}
