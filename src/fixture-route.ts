import { crossesJoist, joistClearBand } from "./envelope";
import { PIPE_OD } from "./data/fittings";
import { joistCenters, joistThickness, perpAxis, studCenters, wallCenterPerp, wallThickness } from "./framing";
import { dist, v } from "./geom";
import {
  cavityCenterZ,
  fittingHole,
  joistsOnSegment,
  minHoleCenterY,
  segmentUsesExistingHole,
  undersizedHole,
} from "./openings";
import type { DrainOutlet, FixtureKind, Nominal, PlannerProblem, Project, Vec3 } from "./types";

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
  outlet: DrainOutlet;
  at: Vec3;
  floodRimIn: number;
  drainSize: Nominal;
  ventSize: Nominal;
  mainStart: Vec3;
  mainEnd: Vec3;
  verticalMain: boolean;
  allowJoist: boolean;
  lanes: Lane[];
}

export interface FixtureRoute {
  drain: Vec3[];
  vent: Vec3[];
  ventTie: Vec3;
  armFrom: Vec3;
  problems: PlannerProblem[];
  failed: boolean;
  omitTrap: boolean;
  /** Dashed finish trap. Not part of the run. */
  guide?: { label: string; points: Vec3[] };
  washerBox?: { label: string; min: Vec3; max: Vec3 };
}

export function designFixtureRoute(input: FixtureRouteInput): FixtureRoute {
  const problems: PlannerProblem[] = [];
  const fail = (message: string): FixtureRoute => {
    problems.push(problem(input, message));
    return { drain: [], vent: [], ventTie: input.at, armFrom: input.at, problems, failed: true, omitTrap: true };
  };
  const outside = outsideReason(input);
  if (outside) return fail(outside);

  if (input.kind === "clothes-washer" && input.outlet === "wall") return routeWasher(input, problems);
  if (input.outlet === "floor") return routeFloor(input, problems);
  return routeStub(input, problems);
}

function routeWasher(input: FixtureRouteInput, problems: PlannerProblem[]): FixtureRoute {
  const wallZ = cavityCenterZ(input.project, input.drainSize);
  const face = input.project.wall.faceIn + wallThickness(input.project.wall);
  const bay = bayAt(input.project, input.at.x, input.drainSize);
  const xBay = bay ? clamp(input.at.x, bay.low, bay.high) : input.at.x;
  const outletY = 42;
  const weir = Math.max(6, Math.min(18, minHoleCenterY(input.project, input.drainSize) + 1.25));
  const stand = outletY - weir;
  if (stand < 18 || stand > 42) {
    problems.push(problem(input, `${input.name}: the standpipe is ${stand.toFixed(0)}" above the trap. The UPC band is 18" to 42".`));
  }
  const drain: Vec3[] = [];
  push(drain, v(xBay, outletY, face));
  push(drain, v(xBay, outletY, wallZ));
  const seal = 2.4;
  const span = bay ? Math.min(3.2, (bay.high - bay.low) * 0.45) : 3;
  const away = xBay - span >= (bay?.low ?? xBay - span) ? -1 : 1;
  push(drain, v(xBay, weir + 1.1, wallZ));
  pushSlope(drain, xBay + away * span, wallZ, input.project.slopeInPerFt);
  pushVert(drain, Math.max(minHoleCenterY(input.project, input.drainSize), weir - seal));
  pushSlope(drain, xBay, wallZ, input.project.slopeInPerFt);
  pushVert(drain, weir);
  const armFrom = { ...last(drain) };
  const next = nextBayCenter(input, xBay, input.drainSize);
  pushSlope(drain, next, wallZ, input.project.slopeInPerFt);
  const tee = { ...last(drain) };
  const vent = buildVent(input, tee, wallZ, problems);
  dropThroughPlate(input, drain, problems);
  const washerBox = {
    label: "Washer box",
    min: v(xBay - 4.5, 39.5, face - 0.4),
    max: v(xBay + 4.5, 48, face + 0.35),
  };
  return finish(input, drain, vent, tee, armFrom, problems, false, undefined, washerBox);
}

function routeStub(input: FixtureRouteInput, problems: PlannerProblem[]): FixtureRoute {
  const wallZ = cavityCenterZ(input.project, input.drainSize);
  const face = input.project.wall.faceIn + wallThickness(input.project.wall);
  const stubY = Math.max(19, minHoleCenterY(input.project, input.drainSize));
  const minArm = input.drainSize <= 1.25 ? 2.5 : input.drainSize <= 1.5 ? 3 : input.drainSize <= 2 ? 4 : 6;
  const roomZ = Math.max(face + 1.25, wallZ + minArm);
  const drain: Vec3[] = [];
  push(drain, v(input.at.x, stubY, roomZ));
  pushSlope(drain, input.at.x, wallZ, input.project.slopeInPerFt);
  const armFrom = { ...drain[0] };
  const tee = { ...last(drain) };
  const vent = buildVent(input, tee, wallZ, problems);
  const dropTo = Math.max(minHoleCenterY(input.project, input.drainSize), tee.y - 3);
  if (tee.y - dropTo > 0.4) pushVert(drain, dropTo);
  if (input.verticalMain) {
    runInWall(input, drain, wallZ);
  } else {
    dropThroughPlate(input, drain, problems);
  }
  const guide = {
    label: "under sink (later)",
    points: [
      v(input.at.x, stubY, face + 1.25),
      v(input.at.x, stubY, face + 4.2),
      v(input.at.x, stubY - 2.6, face + 4.2),
      v(input.at.x + 2.8, stubY - 2.6, face + 4.2),
      v(input.at.x + 2.8, stubY, face + 4.2),
    ],
  };
  return finish(input, drain, vent, tee, armFrom, problems, true, guide);
}

function routeFloor(input: FixtureRouteInput, problems: PlannerProblem[]): FixtureRoute {
  const drainR = PIPE_OD[input.drainSize] / 2;
  const bay = nearestBay(input.project, input.at, drainR);
  const drop = dropPlan(input, bay, input.allowJoist);
  if (!drop) {
    problems.push(
      problem(
        input,
        `${input.name} sits on a joist. The drop can't enter a bay without a joist penetration. Allow joist penetrations for this fixture, or move it into a bay.`,
      ),
    );
    return { drain: [], vent: [], ventTie: input.at, armFrom: input.at, problems, failed: true, omitTrap: true };
  }
  const band = joistClearBand(input.project, input.drainSize);
  if (!band) {
    problems.push(problem(input, `${input.name}: a ${input.drainSize}" pipe does not fit in the joist depth.`));
    return { drain: [], vent: [], ventTie: input.at, armFrom: input.at, problems, failed: true, omitTrap: true };
  }
  const drain: Vec3[] = [v(drop.x, 0, drop.z)];
  pushVert(drain, band.high);
  const armFrom = { ...drain[0] };
  if (input.kind !== "water-closet") {
    const dip = 2.6;
    if (band.high - dip < band.low - 0.05) {
      problems.push(problem(input, `${input.name}: the P-trap doesn't fit in the joist depth.`));
    } else {
      const runAxis = input.project.floor.runAxis;
      const toward = Math.sign((runAxis === "z" ? wallCenterPerp(input.project.wall) : stackTarget(input).x) - (runAxis === "z" ? drop.z : drop.x)) || -1;
      const u = 3;
      if (runAxis === "z") pushSlope(drain, drop.x, drop.z + toward * u, input.project.slopeInPerFt);
      else pushSlope(drain, drop.x + toward * u, drop.z, input.project.slopeInPerFt);
      pushVert(drain, band.high - dip);
      if (runAxis === "z") pushSlope(drain, drop.x, drop.z, input.project.slopeInPerFt);
      else pushSlope(drain, drop.x, drop.z, input.project.slopeInPerFt);
      pushVert(drain, Math.min(band.high, last(drain).y + dip * 0.7));
    }
  }
  const wallZ = cavityCenterZ(input.project, input.ventSize);
  runInBay(input, drain, drop.bay, band, wallZ, problems);
  const ventTie = { ...last(drain) };
  let vent: Vec3[] = [];
  if (underWallPoint(input, ventTie)) {
    vent = buildVent(input, ventTie, wallZ, problems);
  } else {
    problems.push(problem(input, `${input.name} has no legal vent. The dry vent has to rise in the stud cavity, and this bay does not reach the wall.`));
  }
  return finish(input, drain, vent, ventTie, armFrom, problems, input.kind === "water-closet");
}

function finish(
  input: FixtureRouteInput,
  drain: Vec3[],
  vent: Vec3[],
  ventTie: Vec3,
  armFrom: Vec3,
  problems: PlannerProblem[],
  omitTrap: boolean,
  guide?: { label: string; points: Vec3[] },
  washerBox?: { label: string; min: Vec3; max: Vec3 },
): FixtureRoute {
  const joist = penetrationProblem(input, drain, vent);
  if (joist) problems.push(joist);
  const stud = studProblemFor(input, drain, vent);
  if (stud) problems.push(stud);
  const illegal = illegalVent(input, vent);
  if (illegal) problems.push(illegal);
  return {
    drain: clean(drain),
    vent: clean(vent),
    ventTie,
    armFrom,
    problems,
    failed: drain.length < 2,
    omitTrap,
    guide,
    washerBox,
  };
}

/** Vertical rise in the wall, then one horizontal at or above the flood rim plus 6". */
function buildVent(input: FixtureRouteInput, tie: Vec3, wallZ: number, problems: PlannerProblem[]): Vec3[] {
  const rim = input.floodRimIn + 6;
  const air = airPlan(input);
  const face = input.project.wall.faceIn;
  const thick = wallThickness(input.project.wall);
  const radius = PIPE_OD[input.ventSize] / 2;
  const inside = (z: number) => z >= face + radius - 0.2 && z <= face + thick - radius + 0.35;
  const z = inside(tie.z) ? tie.z : inside(wallZ) ? wallZ : tie.z;
  if (!inside(z)) {
    problems.push(problem(input, `${input.name} has no legal vent. The rise would leave the stud cavity.`));
    return [];
  }
  const vent: Vec3[] = [{ x: tie.x, y: tie.y, z }];
  const lane = reserveY(input.lanes, Math.max(rim, tie.y), radius, tie.x, air.x, z, false, rim);
  if (lane > tie.y + 0.25) pushVert(vent, lane);
  else if (tie.y + 0.2 < rim) {
    problems.push(problem(input, `${input.name} has no legal vent. A dry vent has to rise 6" above the flood rim before it can turn.`));
    return [];
  }
  if (Math.abs(air.x - last(vent).x) > 0.35) pushLevel(vent, air.x, z);
  if (Math.abs(air.z - z) > 0.35) {
    if (inside(air.z)) pushLevel(vent, air.x, air.z);
    else problems.push(problem(input, `${input.name}: the air stack is outside the stud cavity, so the vent stops at the wall.`));
  }
  return vent;
}

function illegalVent(input: FixtureRouteInput, vent: Vec3[]): PlannerProblem | null {
  const rim = input.floodRimIn + 6;
  const face = input.project.wall.faceIn;
  const thick = wallThickness(input.project.wall);
  const radius = PIPE_OD[input.ventSize] / 2;
  const floor = input.project.floor.topIn;
  for (let i = 1; i < vent.length; i++) {
    const a = vent[i - 1];
    const b = vent[i];
    const vertical = Math.abs(b.x - a.x) < 0.45 && Math.abs(b.z - a.z) < 0.45;
    const low = Math.min(a.y, b.y);
    if (!vertical && low < rim - 0.15) {
      return problem(input, `${input.name}: the dry vent turns horizontal ${ (rim - low).toFixed(1) }" below 6" over the flood rim. Below that height the vent has to rise in the wall.`);
    }
    for (const point of [a, b]) {
      if (point.y > floor + 0.6 && (point.z < face + radius - 0.3 || point.z > face + thick - radius + 0.3)) {
        return problem(input, `${input.name}: the vent leaves the stud cavity above the floor. Vent pipe stays in the wall.`);
      }
    }
    const midY = (a.y + b.y) / 2;
    const joistTop = input.project.floor.topIn;
    const joistBottom = joistTop - 9;
    if (!vertical && midY < joistTop - 0.2 && midY > joistBottom) {
      return problem(input, `${input.name}: a dry vent runs horizontally in the joists. The vent has to rise in the wall first.`);
    }
  }
  return null;
}

function runInWall(input: FixtureRouteInput, drain: Vec3[], wallZ: number): void {
  const stack = stackTarget(input);
  const floor = Math.max(last(drain).y, minHoleCenterY(input.project, input.drainSize));
  const lane = reserveY(input.lanes, floor, PIPE_OD[input.drainSize] / 2, last(drain).x, stack.x, wallZ, true, minHoleCenterY(input.project, input.drainSize));
  if (Math.abs(lane - last(drain).y) > 0.3) pushVert(drain, lane);
  const dz = stack.z - wallZ;
  const runX = Math.abs(stack.x - last(drain).x);
  const slope = input.project.slopeInPerFt;
  if (Math.abs(dz) >= 0.35 && runX > Math.abs(dz) + 1.2) {
    const dir = Math.sign(stack.x - last(drain).x) || 1;
    pushSlope(drain, stack.x - dir * Math.abs(dz), wallZ, slope);
    pushSlope(drain, stack.x, stack.z, slope);
  } else {
    pushSlope(drain, stack.x, Math.abs(dz) < 0.35 ? stack.z : wallZ, slope);
  }
  const end = last(drain);
  drain[drain.length - 1] = v(stack.x, end.y, end.z);
}

function dropThroughPlate(input: FixtureRouteInput, drain: Vec3[], problems: PlannerProblem[]): void {
  const band = joistClearBand(input.project, input.drainSize);
  const here = last(drain);
  const targetY = band ? band.high : input.project.floor.topIn - 2;
  if (here.y - targetY > 0.4) pushVert(drain, targetY);
  const bend = 3.2;
  const stack = stackTarget(input);
  const landed = last(drain);
  const dx = stack.x - landed.x;
  const dz = stack.z - landed.z;
  if (Math.abs(dx) >= Math.abs(dz) && Math.abs(dx) > 0.8) {
    push(drain, v(landed.x + Math.sign(dx) * bend, landed.y - bend, landed.z));
  } else if (Math.abs(dz) > 0.8) {
    push(drain, v(landed.x, landed.y - bend, landed.z + Math.sign(dz) * bend));
  }
  runUnderFloor(input, drain, problems);
}

function runUnderFloor(input: FixtureRouteInput, drain: Vec3[], problems: PlannerProblem[]): void {
  const stack = stackTarget(input);
  const here = last(drain);
  if (reachThroughHoles(input, drain, stack, problems)) return;
  const free = input.project.floor.runAxis;
  const blocked = perpAxis(free);
  const bay = nearestBay(input.project, here, PIPE_OD[input.drainSize] / 2);
  let blockedTarget = stack[blocked];
  let blockedOk = input.allowJoist || !bay || bay.axis !== blocked;
  if (!blockedOk && bay && bay.axis === blocked) {
    if (blockedTarget < bay.low - 0.05 || blockedTarget > bay.high + 0.05) {
      blockedTarget = clamp(stack[blocked], bay.low, bay.high);
      blockedOk = false;
    } else blockedOk = true;
  }
  if (blockedOk) {
    const nextFree = { ...last(drain) };
    nextFree[free] = stack[free];
    if (Math.abs(nextFree[free] - last(drain)[free]) > 0.4) pushSlope(drain, nextFree.x, nextFree.z, input.project.slopeInPerFt);
  }
  const nextBlocked = { ...last(drain) };
  nextBlocked[blocked] = blockedTarget;
  if (Math.abs(nextBlocked[blocked] - last(drain)[blocked]) > 0.4) pushSlope(drain, nextBlocked.x, nextBlocked.z, input.project.slopeInPerFt);
  if (!blockedOk) {
    problems.push(
      problem(
        input,
        `${input.name} can't reach the stack without a joist penetration. The drain stays in its bay. Allow joist penetrations for this fixture, or use an existing hole on the joist.`,
      ),
    );
    return;
  }
  const end = last(drain);
  if (Math.abs(end.x - stack.x) < 1.2 && Math.abs(end.z - stack.z) < 1.2) {
    if (Math.abs(end.y - stack.y) > 0.35) pushVert(drain, stack.y);
    drain[drain.length - 1] = v(stack.x, stack.y, stack.z);
  }
}

function runInBay(
  input: FixtureRouteInput,
  drain: Vec3[],
  bay: Bay | null,
  band: { low: number; high: number },
  wallZ: number,
  problems: PlannerProblem[],
): void {
  const here = last(drain);
  const stack = stackTarget(input);
  if (input.allowJoist || reachThroughHoles(input, drain, stack, problems)) {
    if (Math.abs(last(drain).x - stack.x) > 0.8 || Math.abs(last(drain).z - stack.z) > 0.8) {
      pushTurn(drain, stack.x, wallZ, input.project.slopeInPerFt, band);
      const end = last(drain);
      drain[drain.length - 1] = v(stack.x, Math.min(end.y, band.high), stack.z);
    }
    return;
  }
  const free = input.project.floor.runAxis;
  if (free === "z") {
    const z = bay && bay.axis === "z" ? clamp(wallZ, bay.low, bay.high) : wallZ;
    if (Math.abs(z - here.z) > 0.4) pushSlope(drain, here.x, z, input.project.slopeInPerFt);
  } else if (bay && bay.axis === "z") {
    const z = clamp(wallZ, bay.low, bay.high);
    if (Math.abs(z - here.z) > 0.4) pushSlope(drain, here.x, z, input.project.slopeInPerFt);
  }
  const atWall = last(drain);
  const sameBay = !bay || bay.axis !== "x" || (stack.x >= bay.low - 0.1 && stack.x <= bay.high + 0.1);
  if (sameBay && Math.abs(stack.x - atWall.x) > 0.5) {
    const x = bay && bay.axis === "x" ? clamp(stack.x, bay.low, bay.high) : stack.x;
    pushSlope(drain, x, atWall.z, input.project.slopeInPerFt);
  }
  if (Math.abs(last(drain).x - stack.x) > 1.5 || Math.abs(last(drain).z - stack.z) > 1.5) {
    if (!reachThroughHoles(input, drain, stack, problems)) {
      problems.push(
        problem(
          input,
          `${input.name} can't reach the stack without a joist penetration. The drain stays in its bay. Allow joist penetrations for this fixture, or use an existing hole on the joist.`,
        ),
      );
    }
  } else {
    const end = last(drain);
    const snapped = v(stack.x, end.y, stack.z);
    const blocked =
      !input.allowJoist &&
      crossesJoist(input.project, end, snapped, input.drainSize) &&
      !segmentUsesExistingHole(input.project, end, snapped, input.drainSize);
    if (blocked) {
      problems.push(
        problem(
          input,
          `${input.name} can't reach the stack without a joist penetration. The drain stays in its bay. Allow joist penetrations for this fixture, or use an existing hole on the joist.`,
        ),
      );
    } else {
      drain[drain.length - 1] = snapped;
    }
  }
}

function reachThroughHoles(input: FixtureRouteInput, drain: Vec3[], stack: Vec3, problems?: PlannerProblem[]): boolean {
  const here = last(drain);
  const centers = joistsOnSegment(input.project, here, v(stack.x, here.y, stack.z), input.drainSize);
  if (!centers.length) return false;
  const holes = [];
  for (const center of centers) {
    const hole = fittingHole(input.project, center, input.drainSize, here);
    if (!hole) {
      const small = undersizedHole(input.project, center, input.drainSize, here);
      if (small && problems) {
        const need = PIPE_OD[input.drainSize] + input.project.holeClearanceIn;
        problems.push(
          problem(
            input,
            `${input.name} would use an existing ${small.diameterIn.toFixed(2)}" hole. A ${input.drainSize}" pipe needs ${need.toFixed(2)}", so that hole is too small.`,
          ),
        );
      }
      return false;
    }
    holes.push(hole);
  }
  for (const hole of holes) push(drain, { ...hole.center });
  const y = last(drain).y;
  push(drain, v(stack.x, y, stack.z));
  return true;
}

function penetrationProblem(input: FixtureRouteInput, drain: Vec3[], vent: Vec3[]): PlannerProblem | null {
  if (input.allowJoist) return null;
  const runs = [
    { points: drain, size: input.drainSize, label: "drain" },
    { points: vent, size: input.ventSize, label: "vent" },
  ];
  for (const run of runs) {
    for (let i = 1; i < run.points.length; i++) {
      const a = run.points[i - 1];
      const b = run.points[i];
      if (!crossesJoist(input.project, a, b, run.size)) continue;
      if (segmentUsesExistingHole(input.project, a, b, run.size)) continue;
      return problem(
        input,
        `${input.name}: the ${run.label} passes through a joist. Joist penetrations are off for this fixture, so this run has to stay in its bay or use an existing hole.`,
      );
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
    return problem(input, `${input.name} can't reach the stack without a stud or plate penetration. Allow stud penetrations is off.`);
  }
  return null;
}

function underWallPoint(input: FixtureRouteInput, point: Vec3): boolean {
  const face = input.project.wall.faceIn;
  const thick = wallThickness(input.project.wall);
  return point.z >= face - 0.3 && point.z <= face + thick + 0.3;
}

function nextBayCenter(input: FixtureRouteInput, x: number, size: Nominal): number {
  const toward = Math.sign(stackTarget(input).x - x) || 1;
  const centers = studCenters(input.project.wall);
  const nextStud = centers.filter((center) => toward > 0 ? center > x + 0.8 : center < x - 0.8).sort((a, b) => toward * (a - b))[0];
  if (nextStud === undefined) return x + toward * 8;
  const radius = PIPE_OD[size] / 2;
  const past = nextStud + toward * (0.75 + radius + 1.5);
  const bay = bayAt(input.project, past, size);
  if (bay) return clamp(past, bay.low, bay.high);
  return past;
}

function bayAt(project: Project, x: number, size: Nominal): Bay | null {
  return nearestBay(project, v(x, 0, 0), PIPE_OD[size] / 2);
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

function dropPlan(input: FixtureRouteInput, bay: Bay | null, allowJoist: boolean): { x: number; z: number; bay: Bay | null } | null {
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

function reserveY(
  lanes: Lane[],
  preferred: number,
  radius: number,
  x0: number,
  x1: number,
  z: number,
  drain: boolean,
  floorY: number,
): number {
  const step = 6;
  const lowest = drain ? floorY : floorY;
  const start = Math.max(preferred, lowest);
  const order = [start];
  for (let i = 1; i <= 8; i++) order.push(start + i * step);
  if (drain) {
    for (let i = 1; i <= 4; i++) order.push(start - i * step);
  }
  for (const y of order) {
    if (y < lowest - 0.05 || y > 110) continue;
    const clash = lanes.some(
      (lane) => Math.abs(lane.z - z) < 2.2 && overlap(lane.x0, lane.x1, x0, x1) && Math.abs(lane.y - y) < lane.r + radius + 1.25,
    );
    if (!clash) {
      lanes.push({ y, r: radius, x0: Math.min(x0, x1), x1: Math.max(x0, x1), z });
      return y;
    }
  }
  lanes.push({ y: start, r: radius, x0: Math.min(x0, x1), x1: Math.max(x0, x1), z });
  return start;
}

function overlap(a0: number, a1: number, b0: number, b1: number): boolean {
  return Math.min(Math.max(a0, a1), Math.max(b0, b1)) - Math.max(Math.min(a0, a1), Math.min(b0, b1)) > 0.5;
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

function clamp(value: number, low: number, high: number): number {
  return Math.max(low, Math.min(high, value));
}

function problem(input: FixtureRouteInput, message: string): PlannerProblem {
  return { id: `${input.fixtureId}:${message.slice(0, 18)}`, severity: "fail", message, fixtureId: input.fixtureId, sectionId: "fixtures" };
}

/** Every segment shares a vertex with the fixture's drain or vent, and none doubles back. */
export function disconnectedSegments(drain: Vec3[], vent: Vec3[]): string[] {
  const issues: string[] = [];
  const segments: [Vec3, Vec3][] = [];
  const collect = (points: Vec3[], label: string) => {
    for (let i = 1; i < points.length; i++) {
      if (dist(points[i - 1], points[i]) <= 0.15) {
        issues.push(`${label} has a zero-length segment`);
        continue;
      }
      segments.push([points[i - 1], points[i]]);
    }
  };
  collect(drain, "drain");
  collect(vent, "vent");
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const [a, b] = segments[i];
      const [c, d] = segments[j];
      const same = dist(a, c) < 0.2 && dist(b, d) < 0.2;
      const back = dist(a, d) < 0.2 && dist(b, c) < 0.2;
      if (same || back) issues.push("duplicate segment");
    }
  }
  if (vent.length && drain.length) {
    const start = vent[0];
    if (!drain.some((point) => dist(point, start) < 0.6)) issues.push("vent does not start on the drain");
  }
  const nodes: Vec3[] = [];
  const idOf = (point: Vec3) => {
    const found = nodes.findIndex((node) => dist(node, point) < 0.35);
    if (found >= 0) return found;
    nodes.push(point);
    return nodes.length - 1;
  };
  const neighbors = new Map<number, number[]>();
  for (const [a, b] of segments) {
    const ia = idOf(a);
    const ib = idOf(b);
    neighbors.set(ia, [...(neighbors.get(ia) ?? []), ib]);
    neighbors.set(ib, [...(neighbors.get(ib) ?? []), ia]);
  }
  if (nodes.length) {
    const seen = new Set<number>();
    const stack = [0];
    while (stack.length) {
      const next = stack.pop()!;
      if (seen.has(next)) continue;
      seen.add(next);
      for (const neighbor of neighbors.get(next) ?? []) stack.push(neighbor);
    }
    if (seen.size !== nodes.length) issues.push("orphaned segment");
  }
  return issues;
}
