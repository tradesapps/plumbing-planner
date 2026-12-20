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

/** Run-axis span of the subfloor, or of the joists when the floor has no subfloor. */
export function framedRunBounds(site: Lane3Site): { axis: "x" | "z"; min: number; max: number } | undefined {
  const layout = joistLayout(site, 0);
  const subfloor = site.members.find((member) => member.kind === "subfloor");
  if (layout && subfloor) return { axis: layout.run, min: subfloor.box.min[layout.run], max: subfloor.box.max[layout.run] };
  if (layout) return { axis: layout.run, min: layout.pastMin, max: layout.pastMax };
  if (!subfloor) return undefined;
  const spanX = subfloor.box.max.x - subfloor.box.min.x;
  const spanZ = subfloor.box.max.z - subfloor.box.min.z;
  const axis = spanZ >= spanX ? "z" : "x";
  return { axis, min: subfloor.box.min[axis], max: subfloor.box.max[axis] };
}

function insideFramedRun(site: Lane3Site, point: PortPoint): boolean {
  const bounds = framedRunBounds(site);
  if (!bounds) return true;
  return point[bounds.axis] >= bounds.min - EPS && point[bounds.axis] <= bounds.max + EPS;
}

/**
 * Walk a branch out of its joist bay and into the trunk bay with a final
 * 45-degree approach. A waypoint outside the framed floor is rejected: the
 * main's declared terminal may leave the floor, a branch may not.
 */
export function planJoistBayEscape(site: Lane3Site, drop: PortPoint, station: PortPoint,
  terminal: PortPoint, sizeIn: number, laneIndex: number, clearanceIn: number,
  allowBumpOutEndRun = false): JoistEscapePlan | undefined {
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
  if (waypoints.length < 2 || (!allowBumpOutEndRun && waypoints.some((point) => !insideFramedRun(site, point)))) return undefined;
  let horizontalIn = 0;
  for (let index = 1; index < waypoints.length; index++) {
    horizontalIn += Math.hypot(waypoints[index].x - waypoints[index - 1].x, waypoints[index].z - waypoints[index - 1].z);
  }
  if (horizontalIn <= EPS) return undefined;
  return { waypoints, station: destination, horizontalIn };
}

export interface HoleChainFit {
  openingId: string;
  diameterIn: number;
  reused: boolean;
}

/**
 * Route a branch along a collinear run of existing joist holes, then turn 45°
 * into the trunk. A hole is reused when the minimum-grade centerline already
 * fits, and enlarged only up to the joist's depth and edge limits. A chain
 * that cannot cover every crossed joist, or whose grade line leaves those
 * limits, is refused. The caller must not fall through to a path outside the
 * framed floor.
 */
export function planCollinearHoleBranch(site: Lane3Site, drop: PortPoint, trunk: PortPoint,
  terminal: PortPoint, sizeIn: number): (JoistEscapePlan & { openings: HoleChainFit[] }) | undefined {
  const layout = joistLayout(site, 0);
  if (!layout) return undefined;
  const od = pipeRadius(sizeIn) * 2;
  const { spacing, run } = layout;
  const towardTrunk = trunk[spacing] - drop[spacing];
  if (Math.abs(towardTrunk) <= 1) return undefined;
  const crossed = site.members.filter((member) => member.kind === "joist" && thinAxis(member) === spacing &&
    ((member.box.min[spacing] > Math.min(drop[spacing], trunk[spacing]) + EPS &&
      member.box.max[spacing] < Math.max(drop[spacing], trunk[spacing]) - EPS)));
  if (!crossed.length) return undefined;
  const clusters = new Map<string, typeof site.openings>();
  for (const opening of site.openings) {
    if (opening.status !== "existing" || opening.axis !== spacing) continue;
    const member = crossed.find((joist) => joist.id === opening.memberId);
    if (!member) continue;
    // Hole centers need not share an elevation: a minimum-grade line can
    // thread a chain of offset enlargements. Group by the across-bay lane;
    // elevation compatibility is solved as a linked range below.
    const key = `${Math.round(opening.center[run])}`;
    const group = clusters.get(key) ?? [];
    group.push(opening);
    clusters.set(key, group);
  }
  let best: { openings: HoleChainFit[]; waypoints: PortPoint[]; station: PortPoint; horizontalIn: number } | undefined;
  for (const group of clusters.values()) {
    const byJoist = new Map<string, (typeof group)[number]>();
    for (const opening of group) if (!byJoist.has(opening.memberId)) byJoist.set(opening.memberId, opening);
    if (crossed.some((joist) => !byJoist.has(joist.id))) continue;
    const ordered = [...byJoist.values()].sort((left, right) =>
      Math.abs(left.center[spacing] - drop[spacing]) - Math.abs(right.center[spacing] - drop[spacing]));
    const last = ordered[ordered.length - 1];
    const holeRun = last.center[run];
    const sign = Math.sign(trunk[run] - holeRun) || Math.sign(terminal[run] - holeRun) || 1;
    const station: PortPoint = { ...trunk, [run]: holeRun + sign * Math.abs(trunk[spacing] - last.center[spacing]) };
    if (!insideFramedRun(site, station) || !insideFramedRun(site, { ...drop, [run]: holeRun })) continue;
    const approach = Math.abs(station[run] - holeRun);
    const stationToTerminal = Math.hypot(terminal[spacing] - station[spacing], terminal[run] - station[run]);
    const minimumStationY = terminal.y + stationToTerminal / 48;
    const samples: Array<{ opening: (typeof ordered)[number]; rise: number; existing: number;
      enlarged: number; maxDiameter: number }> = [];
    let path = approach;
    let possible = true;
    for (let index = ordered.length - 1; index >= 0; index--) {
      const opening = ordered[index];
      const member = crossed.find((joist) => joist.id === opening.memberId)!;
      const capacity = joistOpeningCapacity(member, opening, od);
      if (capacity === undefined) { possible = false; break; }
      const maxDiameter = capacity;
      samples.push({
        opening, rise: path / 48,
        existing: Math.max(0, opening.diameterIn / 2 - od / 2),
        // The enlarged circle must contain the original hole, but its center
        // may move. The resulting centerline window is the center shift plus
        // the pipe's radial clearance inside that enlarged circle.
        enlarged: Math.max(0, maxDiameter - (opening.diameterIn + od) / 2),
        maxDiameter,
      });
      if (index > 0) path += Math.abs(opening.center[spacing] - ordered[index - 1].center[spacing]);
    }
    if (!possible || !samples.length) continue;
    let low = minimumStationY;
    let high = Number.POSITIVE_INFINITY;
    const fits: HoleChainFit[] = [];
    for (const sample of samples) {
      const window = sample.enlarged;
      low = Math.max(low, sample.opening.center.y - window - sample.rise);
      high = Math.min(high, sample.opening.center.y + window - sample.rise);
    }
    if (low > high + EPS) continue;
    const stationY = low;
    for (const sample of samples) {
      const centerline = stationY + sample.rise;
      const offset = Math.abs(centerline - sample.opening.center.y);
      if (offset <= sample.existing + EPS) fits.push({ openingId: sample.opening.id, diameterIn: sample.opening.diameterIn, reused: true });
      else fits.push({ openingId: sample.opening.id,
        diameterIn: Math.min(sample.maxDiameter, Math.max(od,
          (sample.opening.diameterIn + od) / 2 + offset)), reused: false });
    }
    const landing: PortPoint = { ...drop, [run]: holeRun, y: drop.y };
    const waypoints: PortPoint[] = [];
    pushPoint(waypoints, { ...drop });
    pushPoint(waypoints, landing);
    for (const opening of ordered) {
      const sample = samples.find((item) => item.opening.id === opening.id)!;
      pushPoint(waypoints, { ...opening.center, y: stationY + sample.rise });
    }
    pushPoint(waypoints, { ...station, y: stationY });
    let horizontalIn = 0;
    for (let index = 1; index < waypoints.length; index++) {
      horizontalIn += Math.hypot(waypoints[index].x - waypoints[index - 1].x, waypoints[index].z - waypoints[index - 1].z);
    }
    if (horizontalIn <= EPS) continue;
    if (!best || fits.length > best.openings.length) {
      best = { openings: fits, waypoints, station: { ...station, y: stationY }, horizontalIn };
    }
  }
  return best;
}

export function joistOpeningCapacity(member: Lane3Site["members"][number], opening: Lane3Site["openings"][number],
  pipeOd: number): number | undefined {
  const fromBottom = opening.center.y - member.box.min.y;
  const fromTop = member.box.max.y - opening.center.y;
  const edge = Math.min(fromBottom, fromTop) - 2;
  if (edge <= pipeOd / 2) return undefined;
  const maximum = Math.min(member.depthIn / 3, edge * 2);
  return maximum + EPS < pipeOd ? undefined : maximum;
}

export interface ExistingHoleChainGradeWitness {
  openingIds: string[];
  firstOpeningId: string;
  requiredFirstCenterlineY: number;
  maximumFirstCenterlineY: number;
  shortfallIn: number;
  minimumNecessaryQuarterInDiameterIn: number;
  legalMaximumDiameterIn: number;
  optimisticPathLengthIn: number;
}

/**
 * Proves that a mandatory chain of existing joist holes cannot reach a fixed,
 * minimum-grade main. The bound is deliberately optimistic: between joists it
 * charges only the clear gap, and from the last opening to the main it uses
 * only projected distance, after giving the pipe the full structural opening
 * window in that direction. If even this shorter path needs a higher inlet
 * than the first hole can legally accommodate, every real route is impossible.
 *
 * This specialization applies to a straight existing main whose grade is
 * exactly the minimum grade and whose downstream direction lies beyond the
 * last hole. It does not prove anything about other hole chains or main runs.
 */
export function existingHoleChainGradeWitness(site: Lane3Site, openingIds: string[],
  mainStart: PortPoint, mainEnd: PortPoint, sizeIn: number, minimumGrade = 1 / 48):
  ExistingHoleChainGradeWitness | undefined {
  if (openingIds.length < 2 || !Number.isFinite(minimumGrade) || minimumGrade <= 0) return undefined;
  const openings = openingIds.map((id) => site.openings.find((opening) => opening.id === id));
  if (openings.some((opening) => !opening || opening.status !== "existing")) return undefined;
  const chain = openings as Lane3Site["openings"];
  const members = chain.map((opening) => site.members.find((member) => member.id === opening.memberId));
  if (members.some((member) => !member || member.kind !== "joist")) return undefined;
  const completeMembers = members as Array<NonNullable<(typeof members)[number]>>;
  const spacing = thinAxis(completeMembers[0]);
  if (spacing === "y" || chain.some((opening) => opening.axis !== spacing) ||
      completeMembers.some((member) => thinAxis(member) !== spacing)) return undefined;
  const mainVector = { x: mainEnd.x - mainStart.x, y: mainEnd.y - mainStart.y, z: mainEnd.z - mainStart.z };
  const mainRun = Math.hypot(mainVector.x, mainVector.z);
  if (mainRun <= EPS || Math.abs((mainStart.y - mainEnd.y) / mainRun - minimumGrade) > EPS) return undefined;
  const mainAxis = { x: mainVector.x / mainRun, y: 0, z: mainVector.z / mainRun };
  const od = pipeRadius(sizeIn) * 2;
  const windows = chain.map((opening, index) => {
    const member = completeMembers[index];
    const maximum = joistOpeningCapacity(member, opening, od);
    return maximum === undefined ? undefined : maximum - (opening.diameterIn + od) / 2;
  });
  if (windows.some((window) => window === undefined || window < -EPS)) return undefined;
  const completeWindows = windows as number[];
  const direction = Math.sign(chain[0].center[spacing] - chain.at(-1)!.center[spacing]);
  if (direction === 0 || chain.some((opening, index) => index > 0 &&
      direction * (opening.center[spacing] - chain[index - 1].center[spacing]) >= -EPS)) return undefined;
  let clearGapIn = 0;
  for (let index = 0; index + 1 < completeMembers.length; index++) {
    const upstream = completeMembers[index];
    const downstream = completeMembers[index + 1];
    const gap = direction > 0
      ? upstream.box.min[spacing] - downstream.box.max[spacing]
      : downstream.box.min[spacing] - upstream.box.max[spacing];
    if (gap < -EPS) return undefined;
    clearGapIn += Math.max(0, gap);
  }
  const last = chain.at(-1)!;
  const projectionToStart = (mainStart.x - last.center.x) * mainAxis.x +
    (mainStart.z - last.center.z) * mainAxis.z;
  const projectionToTerminal = (mainEnd.x - last.center.x) * mainAxis.x +
    (mainEnd.z - last.center.z) * mainAxis.z;
  if (projectionToStart <= completeWindows.at(-1)! + EPS ||
      projectionToTerminal <= projectionToStart + EPS) return undefined;
  const optimisticPathLengthIn = clearGapIn + projectionToTerminal - completeWindows.at(-1)!;
  const requiredFirstCenterlineY = mainEnd.y + minimumGrade * optimisticPathLengthIn;
  const maximumFirstCenterlineY = chain[0].center.y + completeWindows[0];
  const shortfallIn = requiredFirstCenterlineY - maximumFirstCenterlineY;
  if (shortfallIn <= EPS) return undefined;
  const minimumDiameter = requiredFirstCenterlineY - chain[0].center.y + (chain[0].diameterIn + od) / 2;
  const minimumNecessaryQuarterInDiameterIn = Math.ceil((minimumDiameter - EPS) * 4) / 4;
  return { openingIds: [...openingIds], firstOpeningId: chain[0].id, requiredFirstCenterlineY,
    maximumFirstCenterlineY, shortfallIn, minimumNecessaryQuarterInDiameterIn,
    legalMaximumDiameterIn: joistOpeningCapacity(completeMembers[0], chain[0], od)!,
    optimisticPathLengthIn };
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
