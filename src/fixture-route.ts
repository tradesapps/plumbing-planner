import { crossesJoist, joistClearBand } from "./envelope";
import { PIPE_OD } from "./data/fittings";
import { joistCenters, joistThickness, perpAxis, studCenters, wallCenterPerp } from "./framing";
import { dist, v } from "./geom";
import type { FixtureKind, Nominal, PlannerProblem, Project, Vec3 } from "./types";

export interface Lane {
  y: number;
  r: number;
  x0: number;
  x1: number;
  z: number;
}

interface Bay {
  axis: "x" | "z";
  low: number;
  high: number;
}

export interface FixtureRouteInput {
  project: Project;
  fixtureId: string;
  name: string;
  kind: FixtureKind;
  at: Vec3;
  floodRimIn: number;
  drainSize: Nominal;
  ventSize: Nominal;
  mainStart: Vec3;
  mainEnd: Vec3;
  verticalMain: boolean;
  lanes: Lane[];
}

export interface FixtureRoute {
  drain: Vec3[];
  vent: Vec3[];
  ventTie: Vec3;
  armFrom: Vec3;
  problems: PlannerProblem[];
  failed: boolean;
}

const TAN22 = Math.tan((22.5 * Math.PI) / 180);

export function designFixtureRoute(input: FixtureRouteInput): FixtureRoute {
  const problems: PlannerProblem[] = [];
  const fail = (message: string, severity: "fail" | "warn" = "fail"): FixtureRoute => {
    problems.push({ id: `${input.fixtureId}:${problems.length}`, severity, message, fixtureId: input.fixtureId, sectionId: "fixtures" });
    return { drain: [], vent: [], ventTie: input.at, armFrom: input.at, problems, failed: true };
  };

  const outside = outsideReason(input);
  if (outside) return fail(outside);

  const floorFixture = input.kind === "water-closet" || input.kind === "bathtub" || input.at.y <= 1;
  const slope = input.project.slopeInPerFt;
  const wallZ = wallCenterPerp(input.project.wall);
  const drainR = PIPE_OD[input.drainSize] / 2;
  const ventR = PIPE_OD[input.ventSize] / 2;
  const allowJoist = input.project.constraints?.allowJoistPenetrations === true;
  const allow16 = input.project.constraints?.allowSixteenthBends === true;
  const bay = nearestBay(input.project, input.at, drainR);

  const drain: Vec3[] = [];
  let armFrom: Vec3;
  let ventTie: Vec3;

  if (input.kind === "water-closet") {
    const drop = dropPlan(input, bay, drainR, allowJoist);
    if (!drop) {
      return fail(
        `${input.name} sits on a joist. The closet bend can't drop into a bay without a joist penetration. Turn on Allow joist penetrations, or move the fixture into a bay.`,
      );
    }
    drain.push(v(drop.x, 0, drop.z));
    const band = joistClearBand(input.project, input.drainSize);
    if (!band) return fail(`${input.name}: a ${input.drainSize}" pipe does not fit in the joist depth, so the slope can't be met.`);
    pushVert(drain, band.high);
    armFrom = { ...drain[0] };
    ventTie = extendFloor(drain, input, drop.bay, band, wallZ, slope, drainR);
  } else if (floorFixture) {
    const drop = dropPlan(input, bay, drainR, allowJoist);
    if (!drop) {
      return fail(
        `${input.name} sits on a joist. The trap can't drop into a bay without a joist penetration. Turn on Allow joist penetrations, or move the fixture into a bay.`,
      );
    }
    const band = joistClearBand(input.project, input.drainSize);
    if (!band) return fail(`${input.name}: a ${input.drainSize}" pipe does not fit in the joist depth, so the slope can't be met.`);
    const dip = 3;
    if (band.high - dip < band.low - 0.05) {
      return fail(`${input.name}: the P-trap doesn't fit in the joist depth, so the slope can't be met under the floor.`);
    }
    drain.push(v(drop.x, 0, drop.z));
    pushVert(drain, band.high);
    const toward = Math.sign(wallZ - drop.z) || -1;
    const runAxis = input.project.floor.runAxis;
    const u = 3.2;
    if (runAxis === "z") pushSlope(drain, drop.x, drop.z + toward * u, slope);
    else pushSlope(drain, drop.x + toward * u, drop.z, slope);
    pushVert(drain, band.high - dip);
    if (runAxis === "z") pushSlope(drain, drop.x, drop.z, slope);
    else pushSlope(drain, drop.x, drop.z, slope);
    pushVert(drain, last(drain).y + dip * 0.65);
    armFrom = { ...last(drain) };
    ventTie = extendFloor(drain, input, drop.bay, band, wallZ, slope, drainR);
  } else {
    const trap = wallTrap(input, wallZ, slope);
    problems.push(...trap.problems);
    drain.push(...trap.points);
    armFrom = trap.armFrom;
    const toward = Math.sign(wallZ - last(drain).z) || -1;
    const underMain = !input.verticalMain && planDist(last(drain), onMain(input, last(drain))) < 8;
    if (underMain) {
      const arm = Math.max(trapMin(input.drainSize) + 1, 4);
      pushSlope(drain, last(drain).x, last(drain).z + toward * arm, slope);
      ventTie = { ...last(drain) };
      const tie = onMain(input, last(drain));
      pushVert(drain, tie.y);
      drain[drain.length - 1] = v(tie.x, tie.y, tie.z);
    } else {
      if (Math.abs(last(drain).z - wallZ) > 0.35) pushSlope(drain, last(drain).x, wallZ, slope);
      ventTie = { ...last(drain) };
      const stack = stackTarget(input);
      const lane = reserveY(input.lanes, last(drain).y - 4, drainR, last(drain).x, stack.x, wallZ, true);
      if (Math.abs(lane - last(drain).y) > 0.3) pushVert(drain, lane);
      pushToStack(drain, stack, wallZ, slope, allow16);
    }
  }

  const vent: Vec3[] = [{ ...ventTie }];
  const ventTop = Math.max(ventTie.y + 2, input.floodRimIn + 6);
  const airX = airPlan(input).x;
  const airZ = airPlan(input).z;
  const ventLane = reserveY(input.lanes, ventTop, ventR, ventTie.x, airX, wallZ, false);
  const rise = Math.max(ventLane, ventTie.y) - ventTie.y;
  const plan = Math.hypot(airX - ventTie.x, airZ - ventTie.z);
  const run22 = rise / TAN22;
  if (allow16 && rise > 3 && plan > run22 + 2) {
    const dirX = plan > 0.1 ? (airX - ventTie.x) / plan : 0;
    const dirZ = plan > 0.1 ? (airZ - ventTie.z) / plan : 0;
    vent.push(v(ventTie.x + dirX * run22, ventTie.y + rise, ventTie.z + dirZ * run22));
  } else if (rise > 0.3) {
    pushVert(vent, ventTie.y + rise);
  }
  pushLevel(vent, airX, airZ);

  const joistProblem = penetrationProblem(input, drain, vent, allowJoist);
  if (joistProblem) problems.push(joistProblem);
  const studProblem = studProblemFor(input, drain, vent);
  if (studProblem) problems.push(studProblem);

  return { drain: clean(drain), vent: clean(vent), ventTie, armFrom, problems, failed: false };
}

function extendFloor(
  drain: Vec3[],
  input: FixtureRouteInput,
  bay: Bay | null,
  band: { low: number; high: number },
  wallZ: number,
  slope: number,
  radius: number,
): Vec3 {
  const here = last(drain);
  const stack = stackTarget(input);
  const sameBay = bay && inBay(bay, stack);
  if (!input.verticalMain) {
    const tie = onMain(input, here);
    if (!bay || inBay(bay, tie) || input.project.constraints?.allowJoistPenetrations) {
      pushTurn(drain, tie.x, tie.z, slope, band);
      const arrived = last(drain);
      if (arrived.y > tie.y + 0.2) pushVert(drain, tie.y);
      drain[drain.length - 1] = { ...tie };
      return { ...here };
    }
  }
  if (sameBay && input.verticalMain) {
    pushTurn(drain, stack.x, stack.z, slope, band);
    return { ...last(drain) };
  }
  const riseZ = bay && bay.axis === "z" ? clamp(wallZ, bay.low, bay.high) : wallZ;
  const riseX = bay && bay.axis === "x" ? clamp(here.x, bay.low, bay.high) : here.x;
  if (bay && bay.axis === "z" && (riseZ < bay.low - 0.05 || riseZ > bay.high + 0.05)) {
    pushTurn(drain, stack.x, clamp(here.z, bay.low, bay.high), slope, band);
    return { ...here };
  }
  pushTurn(drain, riseX, riseZ, slope, band);
  const tie = { ...last(drain) };
  const shifted = shiftInBay(bay, "x", tie.x, Math.max(4, radius + PIPE_OD[input.ventSize] / 2 + 0.75));
  if (Math.abs(shifted - tie.x) > 0.4) {
    const jog = Math.max(band.low, tie.y - 2);
    if (tie.y - jog > 0.4) pushVert(drain, jog);
    pushSlope(drain, shifted, tie.z, slope);
  }
  const lane = reserveY(input.lanes, Math.max(8, band.high + 14), radius, last(drain).x, stack.x, wallZ, true);
  pushVert(drain, lane);
  pushToStack(drain, stack, wallZ, slope, false);
  return tie;
}

function wallTrap(
  input: FixtureRouteInput,
  wallZ: number,
  slope: number,
): { points: Vec3[]; armFrom: Vec3; armEnd: Vec3; problems: PlannerProblem[] } {
  const problems: PlannerProblem[] = [];
  const at = input.at;
  const toward = Math.sign(wallZ - at.z) || -1;
  const points: Vec3[] = [v(at.x, at.y, at.z)];
  let weir = Math.max(10, at.y - 8);
  if (input.kind === "clothes-washer") {
    weir = at.y - 30;
    if (weir < 6) weir = 6;
    if (weir > 18) weir = 18;
    const stand = at.y - weir;
    if (stand < 17.9 || stand > 42.1) {
      problems.push({
        id: `${input.fixtureId}:standpipe`,
        severity: "fail",
        fixtureId: input.fixtureId,
        sectionId: "fixtures",
        message: `${input.name}: the standpipe is ${stand.toFixed(0)}" above the trap. The UPC band is 18" to 42", and the trap weir wants to sit 6" to 18" above the floor.`,
      });
    }
  }
  const dip = Math.min(3, Math.max(2, weir - 2));
  pushVert(points, weir + 1.2);
  const u = Math.min(3.4, Math.max(2.2, Math.abs(wallZ - at.z) * 0.45));
  pushSlope(points, at.x, at.z + toward * u, slope);
  pushVert(points, Math.max(1.2, weir - dip));
  pushSlope(points, at.x, at.z, slope);
  pushVert(points, weir);
  const armFrom = { ...last(points) };
  return { points, armFrom, armEnd: armFrom, problems };
}

function pushToStack(points: Vec3[], stack: Vec3, wallZ: number, slope: number, allow16: boolean): void {
  const here = last(points);
  if (allow16) {
    const plan = Math.abs(stack.x - here.x);
    const rise = Math.min(6, plan * TAN22);
    if (rise > 1 && here.y - rise > 2) {
      const dir = Math.sign(stack.x - here.x) || 1;
      const run = rise / TAN22;
      if (run < plan - 1) {
        points.push(v(here.x + dir * run, here.y - rise, here.z));
      }
    }
  }
  pushSlope(points, stack.x, wallZ, slope);
  if (Math.abs(last(points).z - stack.z) > 0.4) pushSlope(points, stack.x, stack.z, slope);
  const end = last(points);
  points[points.length - 1] = v(stack.x, end.y, stack.z);
}

function pushTurn(points: Vec3[], x: number, z: number, slope: number, band: { low: number; high: number } | null): void {
  const here = last(points);
  const dx = Math.abs(x - here.x);
  const dz = Math.abs(z - here.z);
  if (dx > 0.4 && dz > 0.4) {
    const leg = Math.min(dx, dz);
    if (leg >= 1.2) {
      const ix = here.x + Math.sign(x - here.x) * leg;
      const iz = here.z + Math.sign(z - here.z) * leg;
      pushSlope(points, ix, iz, slope);
      pushSlope(points, x, z, slope);
      return;
    }
    const jog = band ? Math.max(band.low, here.y - 2) : here.y - 3;
    if (here.y - jog > 0.4) pushVert(points, jog);
  }
  pushSlope(points, x, z, slope);
}

function stackTarget(input: FixtureRouteInput): Vec3 {
  if (input.verticalMain) return v(input.mainStart.x, input.mainStart.y, input.mainStart.z);
  return onMain(input, input.at);
}

function onMain(input: FixtureRouteInput, near: Vec3): Vec3 {
  const start = input.mainStart;
  const end = input.mainEnd;
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const plan2 = dx * dx + dz * dz;
  if (plan2 < 1e-8) return { ...start };
  const t = Math.max(0, Math.min(1, ((near.x - start.x) * dx + (near.z - start.z) * dz) / plan2));
  return v(start.x + dx * t, start.y + (end.y - start.y) * t, start.z + dz * t);
}

function airPlan(input: FixtureRouteInput): Vec3 {
  const air = input.project.runs.find((run) => run.id === "air-stack");
  return air?.points[0] ?? v(input.mainStart.x, 0, wallCenterPerp(input.project.wall));
}

function outsideReason(input: FixtureRouteInput): string | null {
  const wall = input.project.wall;
  const x0 = wall.startIn;
  const x1 = wall.startIn + wall.lengthIn;
  const depth = input.project.floor.runAxis === "z" ? input.project.floor.runEndIn : spanZ(input.project);
  if (input.at.x < x0 - 1 || input.at.x > x1 + 1) {
    return `${input.name} is outside the wall. Its X is ${(input.at.x / 12).toFixed(1)} ft and the wall runs from ${(x0 / 12).toFixed(1)} ft to ${(x1 / 12).toFixed(1)} ft.`;
  }
  if (input.at.z < -1 || input.at.z > depth + 1) {
    return `${input.name} is outside the floor. Its Y is ${(input.at.z / 12).toFixed(1)} ft and the floor reaches ${(depth / 12).toFixed(1)} ft.`;
  }
  return null;
}

function spanZ(project: Project): number {
  if (project.floor.runAxis === "z") return project.floor.runEndIn;
  const centers = joistCenters(project.floor);
  if (!centers.length) return project.floor.runEndIn;
  return Math.max(...centers) + project.floor.spacingIn / 2;
}

function dropPlan(
  input: FixtureRouteInput,
  bay: Bay | null,
  radius: number,
  allowJoist: boolean,
): { x: number; z: number; bay: Bay | null } | null {
  void radius;
  if (bay && inBay(bay, input.at)) return { x: input.at.x, z: input.at.z, bay };
  if (!bay) return allowJoist ? { x: input.at.x, z: input.at.z, bay: null } : null;
  const shifted = bay.axis === "x" ? clamp(input.at.x, bay.low, bay.high) : input.at.x;
  const shiftZ = bay.axis === "z" ? clamp(input.at.z, bay.low, bay.high) : input.at.z;
  const shift = bay.axis === "x" ? Math.abs(shifted - input.at.x) : Math.abs(shiftZ - input.at.z);
  if (shift > 3 && !allowJoist) return null;
  return { x: shifted, z: shiftZ, bay };
}

function nearestBay(project: Project, at: Vec3, radius: number): Bay | null {
  const floor = project.floor;
  const axis = perpAxis(floor.runAxis);
  const half = joistThickness(floor) / 2;
  const centers = joistCenters(floor);
  let best: Bay | null = null;
  let bestShift = Infinity;
  for (let i = 0; i < centers.length - 1; i++) {
    const low = centers[i] + half + radius;
    const high = centers[i + 1] - half - radius;
    if (high <= low + 0.2) continue;
    const bay = { axis, low, high };
    const value = at[axis];
    const shift = value < low ? low - value : value > high ? value - high : 0;
    if (shift < bestShift) {
      bestShift = shift;
      best = bay;
    }
  }
  return best;
}

function inBay(bay: Bay, point: Vec3): boolean {
  return point[bay.axis] >= bay.low - 0.08 && point[bay.axis] <= bay.high + 0.08;
}

function shiftInBay(bay: Bay | null, axis: "x" | "z", value: number, delta: number): number {
  if (!bay || bay.axis !== axis) return value;
  if (value + delta <= bay.high) return value + delta;
  if (value - delta >= bay.low) return value - delta;
  return clamp(value, bay.low, bay.high);
}

function reserveY(lanes: Lane[], preferred: number, radius: number, x0: number, x1: number, z: number, drain: boolean): number {
  const step = 6;
  const ceiling = drain ? preferred + 0.4 : 100;
  const lowest = drain ? radius + 2.5 : 4;
  const order: number[] = [];
  const start = drain ? Math.min(Math.max(preferred, lowest), 36) : preferred;
  order.push(start);
  for (let i = 1; i <= 10; i++) {
    if (drain) order.push(start - i * step);
    order.push(start + i * step);
    if (!drain) order.push(start - i * step);
  }
  for (const y of order) {
    if (y < lowest || y > 100 || y > ceiling) continue;
    const clash = lanes.some(
      (lane) =>
        Math.abs(lane.z - z) < 2 &&
        overlap(lane.x0, lane.x1, x0, x1) &&
        Math.abs(lane.y - y) < lane.r + radius + 1.25,
    );
    if (!clash) {
      lanes.push({ y, r: radius, x0: Math.min(x0, x1), x1: Math.max(x0, x1), z });
      return y;
    }
  }
  const fallback = Math.max(start, lowest);
  lanes.push({ y: fallback, r: radius, x0: Math.min(x0, x1), x1: Math.max(x0, x1), z });
  return fallback;
}

function overlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return Math.min(Math.max(a0, a1), Math.max(b0, b1)) - Math.max(Math.min(a0, a1), Math.min(b0, b1)) > 0.5;
}

function penetrationProblem(input: FixtureRouteInput, drain: Vec3[], vent: Vec3[], allowJoist: boolean): PlannerProblem | null {
  if (allowJoist) return null;
  const runs = [
    { points: drain, size: input.drainSize, label: "drain" },
    { points: vent, size: input.ventSize, label: "vent" },
  ];
  for (const run of runs) {
    for (let i = 1; i < run.points.length; i++) {
      if (crossesJoist(input.project, run.points[i - 1], run.points[i], run.size)) {
        return {
          id: `${input.fixtureId}:joist`,
          severity: "fail",
          fixtureId: input.fixtureId,
          sectionId: "fixtures",
          message: `${input.name}: the ${run.label} passes through a joist. Allow joist penetrations is off, so this run has to stay in its bay.`,
        };
      }
    }
  }
  return null;
}

function studProblemFor(input: FixtureRouteInput, drain: Vec3[], vent: Vec3[]): PlannerProblem | null {
  if (input.project.constraints?.allowStudPenetrations !== false) return null;
  const centers = studCenters(input.project.wall);
  const half = 0.75;
  const hits = (points: Vec3[]) => {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      if (Math.abs(a.x - b.x) < 0.4) continue;
      if (a.y < 1 && b.y < 1) continue;
      const lo = Math.min(a.x, b.x);
      const hi = Math.max(a.x, b.x);
      if (centers.some((center) => center + half > lo + 0.3 && center - half < hi - 0.3)) return true;
    }
    return false;
  };
  if (hits(drain) || hits(vent)) {
    return {
      id: `${input.fixtureId}:stud`,
      severity: "fail",
      fixtureId: input.fixtureId,
      sectionId: "fixtures",
      message: `${input.name} can't reach the stack without a stud or plate penetration. Allow stud penetrations is off.`,
    };
  }
  return null;
}

function trapMin(size: Nominal): number {
  if (size <= 1.25) return 2.5;
  if (size <= 1.5) return 3;
  if (size <= 2) return 4;
  return 6;
}

function pushSlope(points: Vec3[], x: number, z: number, slope: number): void {
  const here = last(points);
  const plan = Math.hypot(x - here.x, z - here.z);
  push(points, v(x, here.y - (plan / 12) * slope, z));
}

function pushLevel(points: Vec3[], x: number, z: number): void {
  const here = last(points);
  push(points, v(x, here.y, z));
}

function pushVert(points: Vec3[], y: number): void {
  const here = last(points);
  push(points, v(here.x, y, here.z));
}

function push(points: Vec3[], point: Vec3): void {
  const here = points[points.length - 1];
  if (!here || dist(here, point) > 0.15) points.push(point);
}

function last(points: Vec3[]): Vec3 {
  return points[points.length - 1];
}

function clean(points: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (const point of points) {
    const prev = out[out.length - 1];
    if (!prev || dist(prev, point) > 0.15) out.push({ ...point });
  }
  return out;
}

function planDist(a: Vec3, b: Vec3): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}
