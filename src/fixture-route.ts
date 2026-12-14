import { designGrade } from "./dwv/slope";
import { crossesJoist, joistClearBand } from "./envelope";
import { activeRuns } from "./route";
import { catalogHubOutsideDiameter, catalogTrap, hubOutsideDiameter, PIPE_OD } from "./data/fittings";
import { appendClosetStack } from "./wc-stack";
import { joistCenters, joistDepth, joistThickness, perpAxis, studCenters, wallCenterPerp, wallThickness, wallTopIn } from "./framing";
import { angleDeg, dist, dot, len, norm, segmentProximity, sub, v } from "./geom";
import {
  cavityCenterZ,
  defaultOutlet,
  fittingHole,
  joistsOnSegment,
  minHoleCenterY,
  segmentUsesExistingHole,
  undersizedHole,
} from "./openings";
import type { DrainOutlet, FixtureKind, Nominal, PlannerProblem, Project, TrapMargin, Vec3 } from "./types";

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
  /** "auto", "none", or another fixture id. Omitted means auto. */
  shareWith?: string;
  /** Inches the fixture may slide along the wall. 0 keeps the marked center. */
  flexIn?: number;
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
  pushSlope(drain, xBay, wallZ, designGrade(input.project));
  push(drain, v(xBay, weir, wallZ));
  const next = nextBayCenter(input, xBay, input.drainSize);
  appendTrap(input, drain, v(next, weir, wallZ), problems);
  const armFrom = { ...last(drain) };
  pushSlope(drain, next, wallZ, designGrade(input.project));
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
  pushSlope(drain, input.at.x, wallZ, designGrade(input.project));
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
  const drop = locateDrop(input, bay);
  if (drop?.note) problems.push(problem(input, drop.note));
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
  const wallZ = cavityCenterZ(input.project, input.ventSize);
  if (input.kind === "bathtub" || input.kind === "shower") return routeTub(input, drop, band, wallZ, problems);
  const drain: Vec3[] = [v(drop.x, 0, drop.z)];
  const armFrom = { ...drain[0] };
  if (input.kind === "water-closet" && input.project.catalogFittings === true) {
    appendClosetStack(drain, stackTarget(input), input.project.material);
  } else {
    pushVert(drain, band.high);
  }
  if (input.kind !== "water-closet") {
    if (band.high - 2 < band.low - 0.05) {
      problems.push(problem(input, `${input.name}: the P-trap doesn't fit in the joist depth.`));
    } else {
      appendTrap(input, drain, stackTarget(input), problems);
    }
  }
  runInBay(input, drain, drop.bay, band, wallZ, problems);
  let ventTie = { ...last(drain) };
  let vent: Vec3[] = [];
  if (input.kind === "water-closet" && input.project.routeOptions?.wcVent === "dry") {
    vent = buildClosetDryVent(input, drain, wallZ, problems);
    ventTie = vent[0] ?? ventTie;
  } else if (underWallPoint(input, ventTie)) {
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
  const ceiling = wallTopIn(input.project) - 6;
  const asked = governingVentY(input, tie.x, air.x);
  const lane = Math.min(reserveY(input.lanes, Math.max(asked, tie.y), radius, tie.x, air.x, z, false, rim), Math.max(ceiling, asked));
  if (lane > tie.y + 0.25) pushVert(vent, lane);
  else if (tie.y + 0.2 < rim) {
    problems.push(problem(input, `${input.name} has no legal vent. A dry vent has to rise 6" above the flood rim before it can turn.`));
    return [];
  }
  if (!inside(air.z) && Math.abs(air.z - z) > 0.35) {
    connectVentToStack(input, vent, problems);
  } else {
    if (Math.abs(air.x - last(vent).x) > 0.35) pushLevel(vent, air.x, z);
    if (Math.abs(air.z - z) > 0.35 && inside(air.z)) pushLevel(vent, air.x, air.z);
  }
  return vent;
}

/** Land the dry vent on the existing stack. The last leg may leave the cavity to reach a stack that sits on the wall line. */
function connectVentToStack(input: FixtureRouteInput, vent: Vec3[], problems: PlannerProblem[]): void {
  const air = input.project.runs.find((run) => run.id === "air-stack");
  if (!air || air.points.length < 2 || vent.length < 1) return;
  const here = last(vent);
  const start = air.points[0];
  const end = air.points[air.points.length - 1];
  const vertical = Math.abs(start.x - end.x) < 0.4 && Math.abs(start.z - end.z) < 0.4;
  if (vertical) {
    const low = Math.min(start.y, end.y);
    const high = Math.max(start.y, end.y);
    let y = here.y;
    if (y > high + 0.2) {
      y = high;
      problems.push(
        problem(
          input,
          `${input.name}: the existing stack ends at ${high.toFixed(1)}" and the vent ties there. That is below 6" over the flood rim.`,
        ),
      );
    } else if (y < low) {
      y = low;
    }
    const taken = PIPE_OD[air.size] / 2 + PIPE_OD[input.ventSize] / 2 + input.project.pipeClearanceIn + 0.1;
    for (const run of input.project.runs) {
      if (run.service !== "vent" || run.id === "air-stack") continue;
      for (const point of run.points) {
        if (Math.hypot(point.x - start.x, point.z - start.z) > 6) continue;
        if (Math.abs(point.y - y) < taken) y = Math.max(y, point.y + taken);
      }
    }
    if (y > high) y = Math.min(here.y, high);
    if (Math.abs(y - last(vent).y) > 0.3 && y > last(vent).y + 0.05) pushVert(vent, y);
    const at = v(start.x, y, start.z);
    const from = last(vent);
    const clear = PIPE_OD[air.size] / 2 + PIPE_OD[input.ventSize] / 2 + input.project.pipeClearanceIn;
    const dir = Math.sign(at.x - from.x) || 1;
    const holdX = at.x - dir * Math.max(clear, Math.abs(at.z - from.z));
    if ((holdX - from.x) * dir > 0.4) pushLevel(vent, holdX, from.z);
    const approach = last(vent);
    if (dist(approach, at) > 0.35) vent.push({ ...at });
    return;
  }
  let best = start;
  let bestGap = Infinity;
  for (let i = 1; i < air.points.length; i++) {
    const prox = segmentProximity(air.points[i - 1], air.points[i], here, here);
    if (prox.gap < bestGap) {
      bestGap = prox.gap;
      best = prox.pointA;
    }
  }
  if (best.y + 0.4 < here.y) {
    problems.push(
      problem(
        input,
        `${input.name}: the existing stack is below the vent, so the tie stays at the legal height over the stack.`,
      ),
    );
  }
  if (Math.abs(best.x - last(vent).x) > 0.35) pushLevel(vent, best.x, last(vent).z);
  if (Math.abs(best.z - last(vent).z) > 0.35) pushLevel(vent, best.x, best.z);
  if (best.y > last(vent).y + 0.4) pushVert(vent, best.y);
}

function onExistingStack(project: Project, point: Vec3): boolean {
  const air = project.runs.find((run) => run.id === "air-stack");
  if (!air) return false;
  for (let i = 1; i < air.points.length; i++) {
    const prox = segmentProximity(air.points[i - 1], air.points[i], point, point);
    if (prox.gap <= PIPE_OD[air.size] / 2 + 0.75) return true;
  }
  return false;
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
    const rise = Math.abs(b.y - a.y);
    const steep = rise > 0.4 && rise + 0.15 >= Math.hypot(b.x - a.x, b.z - a.z);
    const low = Math.min(a.y, b.y);
    const midY = (a.y + b.y) / 2;
    const joistTop = input.project.floor.topIn;
    const joistBottom = joistTop - joistDepth(input.project.floor);
    if (!vertical && !steep && low < rim - 0.15) {
      if (midY < joistTop - 0.2 && midY > joistBottom) {
        return problem(
          input,
          `${input.name}: the dry vent is flat in the joists, ${(rim - low).toFixed(1)}" below 6" over the flood rim. It has to stay at 45° or steeper until it reaches the wall.`,
        );
      }
      return problem(input, `${input.name}: the dry vent turns horizontal ${ (rim - low).toFixed(1) }" below 6" over the flood rim. Below that height the vent has to rise in the wall.`);
    }
    for (const point of [a, b]) {
      if (onExistingStack(input.project, point)) continue;
      if (point.y > floor + 0.6 && (point.z < face + radius - 0.3 || point.z > face + thick - radius + 0.3)) {
        return problem(input, `${input.name}: the vent leaves the stud cavity above the floor. Vent pipe stays in the wall.`);
      }
    }
    if (!vertical && !steep && midY < joistTop - 0.2 && midY > joistBottom) {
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
  const slope = designGrade(input.project);
  if (Math.abs(dz) >= 0.35 && runX > Math.abs(dz) + 1.2) {
    const dir = Math.sign(stack.x - last(drain).x) || 1;
    pushSlope(drain, stack.x - dir * Math.abs(dz), wallZ, slope);
    pushSlope(drain, stack.x, stack.z, slope);
  } else {
    pushSlope(drain, stack.x, Math.abs(dz) < 0.35 ? stack.z : wallZ, slope);
  }
  finishDownstream(input, drain, []);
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
  if (reachThroughHoles(input, drain, stack, problems)) {
    finishDownstream(input, drain, problems);
    return;
  }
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
    if (Math.abs(nextFree[free] - last(drain)[free]) > 0.4) pushSlope(drain, nextFree.x, nextFree.z, designGrade(input.project));
  }
  const nextBlocked = { ...last(drain) };
  nextBlocked[blocked] = blockedTarget;
  if (Math.abs(nextBlocked[blocked] - last(drain)[blocked]) > 0.4) pushSlope(drain, nextBlocked.x, nextBlocked.z, designGrade(input.project));
  if (!blockedOk) {
    problems.push(
      problem(
        input,
        `${input.name} can't reach the stack without a joist penetration. The drain stays in its bay. Allow joist penetrations for this fixture, or use an existing hole on the joist.`,
      ),
    );
    return;
  }
  finishDownstream(input, drain, problems);
}

function runInBay(
  input: FixtureRouteInput,
  drain: Vec3[],
  bay: Bay | null,
  _band: { low: number; high: number },
  wallZ: number,
  problems: PlannerProblem[],
): void {
  const here = last(drain);
  const stack = stackTarget(input);
  if (input.allowJoist || reachThroughHoles(input, drain, stack, problems)) {
    finishDownstream(input, drain, problems);
    return;
  }
  const free = input.project.floor.runAxis;
  if (!input.allowJoist && bay && bay.axis === "x" && free === "z" && stack.x >= bay.low - 0.1 && stack.x <= bay.high + 0.1 && Math.abs(stack.x - here.x) < 1.2) {
    if (Math.abs(stack.z - here.z) > 0.4) pushSlope(drain, here.x, stack.z, designGrade(input.project));
    const end = last(drain);
    drain[drain.length - 1] = v(stack.x, end.y, stack.z);
    finishDownstream(input, drain, problems);
    return;
  }
  if (free === "z") {
    const z = bay && bay.axis === "z" ? clamp(wallZ, bay.low, bay.high) : wallZ;
    if (Math.abs(z - here.z) > 0.4) pushSlope(drain, here.x, z, designGrade(input.project));
  } else if (bay && bay.axis === "z") {
    const z = clamp(wallZ, bay.low, bay.high);
    if (Math.abs(z - here.z) > 0.4) pushSlope(drain, here.x, z, designGrade(input.project));
  }
  const atWall = last(drain);
  const sameBay = !bay || bay.axis !== "x" || (stack.x >= bay.low - 0.1 && stack.x <= bay.high + 0.1);
  if (sameBay && Math.abs(stack.x - atWall.x) > 0.5) {
    const x = bay && bay.axis === "x" ? clamp(stack.x, bay.low, bay.high) : stack.x;
    pushSlope(drain, x, atWall.z, designGrade(input.project));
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
      finishDownstream(input, drain, problems);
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

/** Wall outlets within this distance share one drain riser and one vent riser. */
export const SHARE_REACH_IN = 48;

export interface SharedArm {
  fixtureId: string;
  drain: Vec3[];
  vent: Vec3[];
  ventTie: Vec3;
  armFrom: Vec3;
  omitTrap: boolean;
  guide?: { label: string; points: Vec3[] };
  washerBox?: { label: string; min: Vec3; max: Vec3 };
  cleanoutAt?: Vec3;
  problems: PlannerProblem[];
}

export interface SharedDesign {
  id: string;
  stack: Vec3[];
  stackSize: Nominal;
  vent: Vec3[];
  plateVent: Vec3[];
  ventSize: Nominal;
  cleanout: Vec3[];
  arms: SharedArm[];
  problems: PlannerProblem[];
}

export function sharedGroups(inputs: FixtureRouteInput[]): FixtureRouteInput[][] {
  if (inputs.some((input) => input.project.routeOptions?.shareDrains === false)) return [];
  const wall = inputs.filter((item) => item.outlet === "wall" && item.shareWith !== "none");
  const parent = new Map<string, string>();
  const find = (id: string): string => {
    const next = parent.get(id) ?? id;
    if (next === id) return id;
    const root = find(next);
    parent.set(id, root);
    return root;
  };
  const unite = (a: string, b: string) => {
    const left = find(a);
    const right = find(b);
    if (left !== right) parent.set(left, right);
  };
  for (const item of wall) parent.set(item.fixtureId, item.fixtureId);
  for (const item of wall) {
    if (item.shareWith && item.shareWith !== "auto" && wall.some((other) => other.fixtureId === item.shareWith)) {
      unite(item.fixtureId, item.shareWith);
    }
  }
  const autos = wall.filter((item) => !item.shareWith || item.shareWith === "auto").sort((a, b) => a.at.x - b.at.x);
  for (let i = 1; i < autos.length; i++) {
    if (Math.abs(autos[i].at.x - autos[i - 1].at.x) <= SHARE_REACH_IN) unite(autos[i - 1].fixtureId, autos[i].fixtureId);
  }
  const groups = new Map<string, FixtureRouteInput[]>();
  for (const item of wall) {
    const key = find(item.fixtureId);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  return [...groups.values()].filter((group) => group.length >= 2);
}

export function designSharedGroup(members: FixtureRouteInput[]): SharedDesign {
  const sorted = [...members].sort((a, b) => a.at.x - b.at.x);
  const project = sorted[0].project;
  const stackSize = sorted.reduce<Nominal>((size, item) => (item.drainSize > size ? item.drainSize : size), sorted[0].drainSize);
  const ventSize = sorted.reduce<Nominal>((size, item) => (item.ventSize > size ? item.ventSize : size), sorted[0].ventSize);
  const ids = sorted.map((item) => item.fixtureId).join("-");
  const problems: PlannerProblem[] = [];
  const wallZ = cavityCenterZ(project, stackSize);
  const face = project.wall.faceIn + wallThickness(project.wall);
  const radius = PIPE_OD[stackSize] / 2;
  const mid = (sorted[0].at.x + sorted[sorted.length - 1].at.x) / 2;
  const bay = studBayAt(project, mid, radius);
  const drainX = bay ? clamp(mid, bay.low, bay.high) : mid;
  let ventX = drainX + 4.5;
  if (bay && ventX > bay.high) ventX = drainX - 4.5;
  if (bay) ventX = clamp(ventX, bay.low, bay.high);
  if (Math.abs(ventX - drainX) < 3) {
    const dir = Math.sign(sorted[sorted.length - 1].at.x - drainX) || 1;
    const next = studBayAt(project, drainX + dir * project.wall.spacingIn, radius);
    if (next) ventX = clamp((next.low + next.high) / 2, next.low, next.high);
  }
  const arms: SharedArm[] = sorted.map((member) => armToRiser(member, drainX, wallZ, face, problems));
  // Slide the vent off the arms. A slide that crosses a joist is only taken when the
  // drain is not allowed to bore and the main's bay can take the drop, so the run
  // can be lifted above the plate instead of cutting across the floor.
  const clearVent = ventClearOfArms(project, ventX, drainX, wallZ, radius, arms);
  if (clearVent !== ventX && !joistBetween(project, ventX, clearVent)) ventX = clearVent;
  const tees = arms.map((arm) => last(arm.drain)).sort((a, b) => b.y - a.y);
  const stack: Vec3[] = [{ ...tees[0] }];
  for (const tee of tees.slice(1)) pushVert(stack, tee.y);
  const band = joistClearBand(project, stackSize);
  const pipeRadius = PIPE_OD[stackSize] / 2;
  const roughTie = onMain(sorted[0], v(drainX, 0, wallZ));
  const planGuess = Math.abs(roughTie.x - ventX) + Math.abs(roughTie.z - wallZ);
  const graded = roughTie.y + (planGuess / 12) * designGrade(project) + 0.5;
  const highest = project.floor.topIn - pipeRadius - 0.1;
  const under = Math.max(band ? band.low + 0.3 : graded, Math.min(highest, graded));
  pushVert(stack, under);
  push(stack, v(ventX, under, wallZ));
  const carrier: FixtureRouteInput = {
    ...sorted[0],
    name: sorted.map((item) => item.name).join(" and "),
    drainSize: stackSize,
    ventSize,
    allowJoist: sorted.some((item) => item.allowJoist),
    floodRimIn: Math.max(...sorted.map((item) => item.floodRimIn)),
  };
  finishDownstream(carrier, stack, problems);
  const vent = buildVent(carrier, tees[0], wallZ, problems);
  const ceilingY = vent.length ? last(vent).y : wallTopIn(project) - 6;
  const plateVent: Vec3[] = [v(ventX, under, wallZ)];
  pushVert(plateVent, ceilingY);
  if (!pointOnPolyline(vent, last(plateVent))) pushLevel(plateVent, tees[0].x, wallZ);
  const washer = arms.find((arm) => sorted.find((item) => item.fixtureId === arm.fixtureId)?.kind === "clothes-washer") ?? arms[0];
  const cleanout = cleanoutRun(project, washer, face);
  for (const item of problems) {
    if (!arms[0].problems.some((have) => have.message === item.message)) arms[0].problems.push(item);
  }
  return { id: `riser-${ids}`, stack: clean(stack), stackSize, vent: clean(vent), plateVent: clean(plateVent), ventSize, cleanout, arms, problems };
}

/** A riser at this x would pass through a wall arm. True when the arm's in-wall run covers x. */
function armCoversX(arm: SharedArm, x: number, wallZ: number): boolean {
  for (let i = 1; i < arm.drain.length; i++) {
    const a = arm.drain[i - 1];
    const b = arm.drain[i];
    if (Math.abs(a.z - wallZ) > 1.4 && Math.abs(b.z - wallZ) > 1.4) continue;
    const lo = Math.min(a.x, b.x);
    const hi = Math.max(a.x, b.x);
    if (x > lo + 0.8 && x < hi - 0.8 && Math.abs(b.y - a.y) < 8) return true;
  }
  return false;
}

/** True when a horizontal run from one x to the other would cut a joist. */
function joistBetween(project: Project, fromX: number, toX: number): boolean {
  const y = project.floor.topIn - 2;
  const z = project.wall.faceIn + 1.75;
  return crossesJoist(project, v(fromX, y, z), v(toX, y, z), 2);
}

/** Slide the plate-vent riser into a stud bay the fixture arms do not cross. */
function ventClearOfArms(project: Project, ventX: number, drainX: number, wallZ: number, radius: number, arms: SharedArm[]): number {
  const blocked = (x: number) => arms.some((arm) => armCoversX(arm, x, wallZ));
  if (!blocked(ventX)) return ventX;
  const spacing = project.wall.spacingIn;
  for (const dir of [1, -1]) {
    for (let step = 1; step <= 4; step++) {
      const bay = studBayAt(project, drainX + dir * spacing * step, radius);
      if (!bay) continue;
      const candidate = clamp((bay.low + bay.high) / 2, bay.low, bay.high);
      if (Math.abs(candidate - drainX) < 3) continue;
      if (!blocked(candidate)) return candidate;
    }
  }
  return ventX;
}

function armToRiser(member: FixtureRouteInput, drainX: number, wallZ: number, face: number, problems: PlannerProblem[]): SharedArm {
  const local: PlannerProblem[] = [];
  if (member.kind === "clothes-washer") {
    const radius = PIPE_OD[member.drainSize] / 2;
    const bay = studBayAt(member.project, member.at.x, radius);
    const xBay = bay ? clamp(member.at.x, bay.low, bay.high) : member.at.x;
    const outletY = 42;
    const weir = Math.max(6, Math.min(18, minHoleCenterY(member.project, member.drainSize) + 1.25));
    const stand = outletY - weir;
    if (stand < 18 || stand > 42) {
      local.push(problem(member, `${member.name}: the standpipe is ${stand.toFixed(0)}" above the trap. The UPC band is 18" to 42".`));
    }
    const drain: Vec3[] = [];
    push(drain, v(xBay, outletY, face));
    pushSlope(drain, xBay, wallZ, designGrade(member.project));
    pushVert(drain, weir);
    appendTrap(member, drain, v(drainX, weir, wallZ), local);
    const armFrom = { ...last(drain) };
    pushSlope(drain, drainX, wallZ, designGrade(member.project));
    const end = last(drain);
    drain[drain.length - 1] = v(drainX, end.y, wallZ);
    const washerBox = { label: "Washer box", min: v(xBay - 4.5, 39.5, face - 0.4), max: v(xBay + 4.5, 48, face + 0.35) };
    problems.push(...local);
    return { fixtureId: member.fixtureId, drain: clean(drain), vent: [], ventTie: last(drain), armFrom, omitTrap: false, washerBox, problems: local };
  }
  const stubY = Math.max(19, minHoleCenterY(member.project, member.drainSize));
  const roomZ = face + 1.25;
  const x = entryClearOfStud(member, drainX, wallZ);
  const drain: Vec3[] = [];
  push(drain, v(x, stubY, roomZ));
  const armFrom = { ...drain[0] };
  const wood = member.project.wall.faceIn + wallThickness(member.project.wall);
  const dir = Math.sign(drainX - x) || -1;
  const leg = Math.abs(wood - wallZ);
  if (roomZ > wood + 0.2) pushSlope(drain, x, wood, designGrade(member.project));
  pushSlope(drain, x + dir * leg, wallZ, designGrade(member.project));
  pushSlope(drain, drainX, wallZ, designGrade(member.project));
  const end = last(drain);
  drain[drain.length - 1] = v(drainX, end.y, wallZ);
  const guide = {
    label: "under sink (later)",
    points: [v(x, stubY, face + 1.25), v(x, stubY, face + 4.2), v(x, stubY - 2.6, face + 4.2), v(x + 2.8, stubY - 2.6, face + 4.2), v(x + 2.8, stubY, face + 4.2)],
  };
  return { fixtureId: member.fixtureId, drain: clean(drain), vent: [], ventTie: last(drain), armFrom, omitTrap: true, guide, problems: local };
}

function cleanoutRun(_project: Project, arm: SharedArm, _face: number): Vec3[] {
  if (arm.drain.length < 2) return [];
  const end = last(arm.drain);
  const prev = arm.drain[arm.drain.length - 2];
  const span = dist(prev, end);
  if (span < 3.2) return [];
  const back = Math.min(3.2, span * 0.45);
  const t = (span - back) / span;
  const at = v(prev.x + (end.x - prev.x) * t, prev.y + (end.y - prev.y) * t, prev.z + (end.z - prev.z) * t);
  arm.drain.splice(arm.drain.length - 1, 0, at);
  arm.cleanoutAt = at;
  return [];
}

/**
 * Pick an entry x within the fixture's flexibility so a 45 into the cavity
 * misses the stud the marked center sits on. The centerline stays outside the stud.
 */
function entryClearOfStud(member: FixtureRouteInput, drainX: number, wallZ: number): number {
  const nominal = member.at.x;
  const flex = Math.max(0, member.flexIn ?? 0);
  const wood = member.project.wall.faceIn + wallThickness(member.project.wall);
  const dir = Math.sign(drainX - nominal) || -1;
  const leg = Math.abs(wood - wallZ);
  const centers = studCenters(member.project.wall);
  const half = 0.75;
  const misses = (x: number) => centers.every((center) => Math.abs(x - center) >= half + 0.25);
  let chosen = nominal;
  if (flex > 0.15) {
    let found = false;
    for (let step = 0; step <= flex + 0.01 && !found; step += 0.1) {
      for (const sign of [1, -1]) {
        const x = nominal + sign * step;
        if (Math.abs(x - nominal) > flex + 0.02) continue;
        if (misses(x) && misses(x + dir * leg)) {
          chosen = x;
          found = true;
          break;
        }
      }
    }
  }
  const shift = chosen - nominal;
  if (Math.abs(shift) > 0.15) {
    const shifts = member.project.routeChoices?.shifts ?? [];
    if (!shifts.some((item) => item.name === member.name)) {
      member.project.routeChoices = {
        ...member.project.routeChoices,
        shifts: [...shifts, { name: member.name, inches: shift, flexIn: flex }],
      };
    }
  }
  return chosen;
}

function studBayAt(project: Project, x: number, radius: number): { low: number; high: number } | null {
  const centers = studCenters(project.wall);
  const half = 0.75;
  let best: { low: number; high: number } | null = null;
  let shift = Infinity;
  for (let i = 0; i < centers.length - 1; i++) {
    const low = centers[i] + half + radius;
    const high = centers[i + 1] - half - radius;
    if (high <= low + 0.3) continue;
    const delta = x < low ? low - x : x > high ? x - high : 0;
    if (delta < shift) {
      shift = delta;
      best = { low, high };
    }
  }
  return best;
}

function pointOnPolyline(points: Vec3[], point: Vec3): boolean {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const ab = dist(a, b);
    if (ab < 0.2) continue;
    const t = ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y) + (point.z - a.z) * (b.z - a.z)) / (ab * ab);
    if (t < -0.05 || t > 1.05) continue;
    const proj = v(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
    if (dist(proj, point) < 0.9) return true;
  }
  return false;
}

function locateDrop(input: FixtureRouteInput, bay: Bay | null): { x: number; z: number; bay: Bay | null; note?: string } | null {
  if (defaultOutlet(input.kind) === "wall" && input.outlet === "floor") {
    const radius = PIPE_OD[input.drainSize] / 2;
    const face = input.project.wall.faceIn + wallThickness(input.project.wall);
    const edge = input.project.constraints?.floorOutletEdgeIn ?? 2;
    let z = face + edge + radius;
    let x = input.at.x;
    let note: string | undefined;
    const holeBay = nearestBay(input.project, v(x, 0, z), radius);
    if (holeBay && !inBay(holeBay, v(x, 0, z))) {
      const before = holeBay.axis === "x" ? x : z;
      if (holeBay.axis === "x") x = clamp(x, holeBay.low, holeBay.high);
      else z = Math.abs(holeBay.low - z) <= Math.abs(holeBay.high - z) ? holeBay.low : holeBay.high;
      const after = holeBay.axis === "x" ? x : z;
      const shift = Math.abs(after - before);
      if (shift > 0.2) {
        note = `${input.name} floor outlet shifted ${shift.toFixed(1)}" ${holeBay.axis === "x" ? "along the wall" : "off the wall"} to miss a joist.`;
      }
    }
    if (z < face + 0.2) z = face + edge + radius;
    return { x, z, bay: holeBay, note };
  }
  const drop = dropPlan(input, bay, input.allowJoist);
  return drop ? { ...drop } : null;
}

function appendTrap(input: FixtureRouteInput, points: Vec3[], toward: Vec3, problems: PlannerProblem[]): void {
  const inlet = last(points);
  const spread = input.drainSize >= 2 ? 4.75 : input.drainSize >= 1.5 ? 3 + 55 / 64 : 3.25;
  const seal = 2;
  const dx = toward.x - inlet.x;
  const dz = toward.z - inlet.z;
  const useX = Math.abs(dx) >= Math.abs(dz);
  const sign = (useX ? Math.sign(dx) : Math.sign(dz)) || 1;
  let span = spread;
  if (inlet.y > 1 && useX) {
    const bay = studBayAt(input.project, inlet.x, PIPE_OD[input.drainSize] / 2);
    if (bay) {
      const room = sign > 0 ? bay.high - inlet.x : inlet.x - bay.low;
      if (room < span - 0.15) {
        if (room >= 2.5) span = room;
        else {
          problems.push(
            problem(
              input,
              `${input.name}: the P-trap doesn't fit in this stud bay facing the connection. It needs ${spread.toFixed(1)}" and this bay has ${Math.max(0, room).toFixed(1)}".`,
            ),
          );
        }
      }
    }
  }
  const band = joistClearBand(input.project, input.drainSize);
  const bottom = inlet.y - seal;
  if (inlet.y < 1 && band && bottom < band.low - 0.05) {
    problems.push(problem(input, `${input.name}: the P-trap doesn't fit in the joist depth.`));
  }
  const floor = inlet.y < 1 && band ? Math.max(bottom, band.low) : bottom;
  pushVert(points, floor);
  if (useX) pushSlope(points, inlet.x + sign * span, inlet.z, designGrade(input.project));
  else pushSlope(points, inlet.x, inlet.z + sign * span, designGrade(input.project));
  pushVert(points, inlet.y);
}

function entryOk(from: Vec3, to: Vec3, flow: Vec3): boolean {
  const direction = sub(to, from);
  if (len(direction) < 0.2) return false;
  return angleDeg(direction, flow) <= 45.01 && dot(norm(direction), flow) > 0;
}

function finishDownstream(input: FixtureRouteInput, drain: Vec3[], problems: PlannerProblem[]): void {
  if (drain.length < 2) return;
  const raw = sub(input.mainEnd, input.mainStart);
  if (len(raw) < 0.2) return;
  const flow = norm(raw);
  const slope = designGrade(input.project);
  const vertical = Math.abs(flow.y) >= Math.hypot(flow.x, flow.z);
  if (vertical) {
    const stackX = input.mainStart.x;
    const stackZ = input.mainStart.z;
    const here = last(drain);
    let x = stackX;
    let z = stackZ;
    if (!input.allowJoist && planWouldCross(input, here, stackX, here.z)) {
      x = here.x;
      if (Math.abs(stackX - here.x) > 2) {
        const message = `${input.name} can't reach the stack without a joist penetration. The drain stays in its bay. Allow joist penetrations for this fixture, or use an existing hole on the joist.`;
        if (!problems.some((item) => item.message === message)) problems.push(problem(input, message));
      }
    }
    if (!input.allowJoist && planWouldCross(input, v(x, here.y, here.z), x, stackZ)) z = here.z;
    if (Math.abs(x - here.x) > 0.4 || Math.abs(z - here.z) > 0.4) pushPlan45(drain, x, z, slope);
    const at = last(drain);
    push(drain, v(at.x, Math.min(at.y - 4, input.mainStart.y), at.z));
    return;
  }
  let tie = onMain(input, last(drain));
  const along = dot(sub(tie, input.mainStart), flow);
  if (along < 3) {
    let spread = 0;
    for (const char of input.fixtureId) spread += char.charCodeAt(0);
    const extra = 8 + (spread % 4) * 8;
    const span = Math.max(len(raw), 1);
    const t = Math.min(0.8, extra / span);
    tie = v(
      input.mainStart.x + (input.mainEnd.x - input.mainStart.x) * t,
      input.mainStart.y + (input.mainEnd.y - input.mainStart.y) * t,
      input.mainStart.z + (input.mainEnd.z - input.mainStart.z) * t,
    );
  }
  if (drain.length > 2 && dist(last(drain), tie) < 2.5) {
    if (entryOk(drain[drain.length - 2], last(drain), flow)) {
      drain[drain.length - 1] = v(tie.x, tie.y, tie.z);
      return;
    }
    drain.pop();
  }
  const back = 6;
  const pre = v(tie.x - flow.x * back, tie.y - flow.y * back, tie.z - flow.z * back);
  if (!input.allowJoist && planWouldCross(input, last(drain), pre.x, pre.z)) {
    const here = last(drain);
    if (Math.hypot(tie.x - here.x, tie.z - here.z) > 2) {
      const message = `${input.name} can't reach the stack without a joist penetration. The drain stays in its bay. Allow joist penetrations for this fixture, or use an existing hole on the joist.`;
      if (!problems.some((item) => item.message === message)) problems.push(problem(input, message));
    }
    return;
  }
  pushPlan45(drain, pre.x, pre.z, slope);
  const remain = Math.max(Math.hypot(tie.x - last(drain).x, tie.z - last(drain).z), 0.2);
  const yAt = tie.y + (remain / 12) * slope;
  if (last(drain).y > yAt + 0.45) pushVert(drain, yAt);
  const gradedEnd = last(drain).y - (remain / 12) * slope;
  const endY = Math.abs(gradedEnd - tie.y) < 0.08 ? tie.y : gradedEnd < tie.y ? gradedEnd : tie.y;
  push(drain, v(tie.x, endY, tie.z));
}

function planWouldCross(input: FixtureRouteInput, from: Vec3, x: number, z: number): boolean {
  const mid = v(x, from.y, from.z);
  const end = v(x, from.y, z);
  const hit = (a: Vec3, b: Vec3) =>
    Math.hypot(b.x - a.x, b.z - a.z) > 0.12 &&
    crossesJoist(input.project, a, b, input.drainSize) &&
    !segmentUsesExistingHole(input.project, a, b, input.drainSize);
  return hit(from, mid) || hit(mid, end);
}

function pushPlan45(points: Vec3[], x: number, z: number, slope: number): void {
  const here = last(points);
  const dx = x - here.x;
  const dz = z - here.z;
  const adx = Math.abs(dx);
  const adz = Math.abs(dz);
  if (adx < 0.35 && adz < 0.35) return;
  if (adx > 0.4 && adz > 0.4) {
    const leg = Math.min(adx, adz);
    pushSlope(points, here.x + Math.sign(dx) * leg, here.z + Math.sign(dz) * leg, slope);
    pushSlope(points, x, z, slope);
    return;
  }
  pushSlope(points, x, z, slope);
}

/** Every segment shares a vertex with the fixture's drain or vent, and none doubles back. */
export function disconnectedSegments(drain: Vec3[], vent: Vec3[], ...more: Vec3[][]): string[] {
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
  more.forEach((points, index) => collect(points, `run-${index}`));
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
    const hosts = [drain, ...more];
    if (!hosts.some((points) => points.some((point) => dist(point, start) < 0.8))) issues.push("vent does not start on the drain");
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

const TRAP_SEAL_IN = 2;

/** Lowest legal height for a dry vent to turn: 6" above the governing flood rim, or the ceiling when asked. */
function governingVentY(input: FixtureRouteInput, riseX: number, airX: number): number {
  const ceiling = wallTopIn(input.project) - 6;
  if (input.project.routeOptions?.ventRise === "ceiling") return ceiling;
  let rim = input.floodRimIn;
  const lo = Math.min(riseX, airX) - 2;
  const hi = Math.max(riseX, airX) + 2;
  for (const fixture of input.project.fixtures) {
    const origin = input.project.runs.find((run) => run.id === fixture.drainRunId)?.points[0];
    const x = origin?.x ?? fixture.ventTie.x;
    if ((x >= lo && x <= hi) || fixture.ventRunId) rim = Math.max(rim, fixture.floodRimIn);
  }
  return Math.min(ceiling, Math.max(rim + 6, input.floodRimIn + 6));
}

interface TrapSeat {
  minArm: number;
  mid: number;
  bottom: number;
  hubR: number;
  clearance: number;
  /** Centerline of the U below the outlet arm. */
  seal: number;
  /** Inlet centerline above the outlet arm. Zero on the generic trap. */
  inletAbove: number;
  /** Plan distance from the inlet centerline to the outlet hub face. */
  spread: number;
}

/** The arm can sit at mid-depth only while the trap's outside stays above the joist bottom. */
function trapSeat(input: FixtureRouteInput): TrapSeat {
  const top = input.project.floor.topIn;
  const bottom = top - joistDepth(input.project.floor);
  const clearance = input.project.constraints?.trapBottomClearanceIn ?? 0;
  const mid = (top + bottom) / 2;
  const catalog =
    input.project.catalogFittings === true && (input.kind === "bathtub" || input.kind === "shower")
      ? catalogTrap(input.drainSize, input.project.material)
      : null;
  const hubOd = catalog ? catalogHubOutsideDiameter(input.drainSize, input.project.material) : null;
  if (catalog && hubOd) {
    const hubR = hubOd / 2;
    // C is the outlet centerline to the outside bottom, so the centerline sits one hub radius above that.
    return {
      minArm: bottom + clearance + catalog.outletToBottom,
      mid,
      bottom,
      hubR,
      clearance,
      seal: catalog.outletToBottom - hubR,
      inletAbove: catalog.inletToBottom - catalog.outletToBottom,
      spread: catalog.inletToOutletFace,
    };
  }
  const hubR = hubOutsideDiameter(input.drainSize) / 2;
  return {
    minArm: bottom + clearance + hubR + TRAP_SEAL_IN,
    mid,
    bottom,
    hubR,
    clearance,
    seal: TRAP_SEAL_IN,
    inletAbove: 0,
    spread: 3,
  };
}

function routeTub(
  input: FixtureRouteInput,
  drop: { x: number; z: number },
  _band: { low: number; high: number },
  wallZ: number,
  problems: PlannerProblem[],
): FixtureRoute {
  const seat = trapSeat(input);
  const from = v(drop.x, 0, drop.z);
  const target = tubTarget(input, from);
  const join = input.project.routeOptions?.tubJoin ?? "auto";
  if (join === "own-bay" || join === "upstream" || join === "other-side") {
    const plan = layJoinedTub(from, target, join, wallZ);
    input.project.routeChoices = { ...input.project.routeChoices, tubHeadingDeg: plan.heading, tubHeading: plan.label };
    const built = elevateTub(input, drop, plan, seat);
    noteTrapAim(input, plan.heading, plan.label, built.drain, built.armFrom);
    let vent: Vec3[] = [];
    let ventTie = v(from.x, built.armFrom.y, wallZ);
    if (plan.vent) {
      const onWall = built.drain.find((point) => Math.abs(point.z - wallZ) < 1.2) ?? built.armFrom;
      ventTie = { ...onWall };
      vent = buildVent(input, ventTie, wallZ, problems);
    } else {
      const takeoff = armTakeoff(input, built.drain, built.armFrom);
      vent = buildBayVent(input, built.drain, takeoff, wallZ, problems);
      ventTie = vent[0] ?? takeoff;
    }
    return finish(input, built.drain, vent, ventTie, built.armFrom, problems, false);
  }
  let best: { plan: TubPlan; score: number } | null = null;
  for (const heading of tubHeadings(input, from, target)) {
    const plan = layTubPlan(from, heading.deg, heading.label, target, wallZ);
    const score = scoreTub(input, plan, seat, target);
    if (!best || score < best.score) best = { plan, score };
  }
  const chosen = best?.plan ?? layTubPlan(from, 270, "toward the wall", target, wallZ);
  input.project.routeChoices = { ...input.project.routeChoices, tubHeadingDeg: chosen.heading, tubHeading: chosen.label };
  const crosses = planCrosses(input, chosen.plan);
  let plan = chosen;
  if (!input.allowJoist && crosses) {
    const local = layTubPlan(from, 270, "toward the wall", v(drop.x, 0, wallZ), wallZ);
    plan = planCrosses(input, local.plan)
      ? { ...local, plan: [v(from.x, 0, from.z)], length: 0, vent: Math.abs(from.z - wallZ) < 1.2 }
      : local;
  }
  if (!input.allowJoist && crosses) {
    const centers = joistCenters(input.project.floor);
    const names = joistsOnSegment(input.project, from, v(target.x, 0, target.z), input.drainSize)
      .map((center) => {
        const index = centers.findIndex((item) => Math.abs(item - center) < 0.2);
        return index >= 0 ? `joist ${index + 1}` : "a joist";
      })
      .join(" and ");
    problems.push(
      problem(
        input,
        `${input.name} cannot reach the main without crossing ${names || "a joist"}. The trap stays in its bay.`,
      ),
    );
  }
  const built = elevateTub(input, drop, plan, seat);
  noteTrapAim(input, plan.heading, plan.label, built.drain, built.armFrom);
  const tie = plan.plan.find((point) => Math.abs(point.z - wallZ) < 1.2) ?? built.armFrom;
  const ventTie = v(tie.x, tie.y || built.armFrom.y, wallZ);
  const onDrain = built.drain.reduce<{ point: Vec3; gap: number } | null>((bestTie, point) => {
    const gap = Math.hypot(point.x - ventTie.x, point.z - ventTie.z);
    return !bestTie || gap < bestTie.gap ? { point, gap } : bestTie;
  }, null);
  if (onDrain) {
    ventTie.y = onDrain.point.y;
    ventTie.x = onDrain.point.x;
  }
  let vent: Vec3[] = [];
  if (Math.abs(ventTie.z - wallZ) < 1.2 || underWallPoint(input, ventTie)) {
    vent = buildVent(input, ventTie, wallZ, problems);
  } else {
    problems.push(problem(input, `${input.name} has no legal vent. The dry vent has to rise in the stud cavity.`));
  }
  return finish(input, built.drain, vent, ventTie, built.armFrom, problems, false);
}

interface TubPlan {
  plan: Vec3[];
  heading: number;
  label: string;
  vent: boolean;
  turn: number;
  length: number;
}

function tubHeadings(input: FixtureRouteInput, from: Vec3, target: Vec3): { deg: number; label: string }[] {
  const forced = input.project.routeOptions?.tubHeading;
  const mainDeg = (Math.atan2(target.z - from.z, target.x - from.x) * 180) / Math.PI;
  const wall = { deg: 270, label: "toward the wall" };
  const main = { deg: normDeg(mainDeg), label: "toward the main" };
  const along = { deg: target.x < from.x ? 180 : 0, label: "along the wall" };
  if (forced === "wall") return [wall];
  if (forced === "main") return [main];
  if (forced === "away") return [{ deg: 90, label: "off the wall" }];
  if (typeof forced === "number") return [{ deg: normDeg(forced), label: headingName(forced) }];
  return [wall, main, along, { deg: 225, label: "toward the main and the wall" }];
}

function layTubPlan(from: Vec3, headingDeg: number, label: string, target: Vec3, wallZ: number): TubPlan {
  const points: Vec3[] = [v(from.x, 0, from.z)];
  const heading = Math.round(normDeg(headingDeg) / 45) * 45;
  const go = (x: number, z: number) => {
    const here = points[points.length - 1];
    const dx = x - here.x;
    const dz = z - here.z;
    const ax = Math.abs(dx);
    const az = Math.abs(dz);
    const nz = Math.max(wallZ, z);
    if (ax < 0.4 && az < 0.4) return;
    if (ax < 0.4 || az < 0.4 || Math.abs(ax - az) < 0.5) {
      points.push(v(x, 0, nz));
      return;
    }
    const leg = Math.min(ax, az);
    const mid = v(here.x + Math.sign(dx) * leg, 0, Math.max(wallZ, here.z + Math.sign(dz) * leg));
    points.push(mid);
    if (Math.hypot(x - mid.x, nz - mid.z) > 0.4) points.push(v(x, 0, nz));
  };
  if (Math.sin((heading * Math.PI) / 180) < -0.2 && from.z > wallZ + 0.8) {
    const rad = (heading * Math.PI) / 180;
    const leg = Math.min(Math.abs((wallZ - from.z) / Math.sin(rad)), 80);
    go(from.x + Math.cos(rad) * leg, wallZ);
    go(target.x, wallZ);
    go(target.x, target.z);
  } else {
    go(target.x, target.z);
  }
  let length = 0;
  let turn = 0;
  for (let i = 1; i < points.length; i++) {
    length += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
    if (i < points.length - 1) {
      const incoming = { x: points[i].x - points[i - 1].x, y: 0, z: points[i].z - points[i - 1].z };
      const outgoing = { x: points[i + 1].x - points[i].x, y: 0, z: points[i + 1].z - points[i].z };
      if (len(incoming) > 0.3 && len(outgoing) > 0.3) turn = Math.max(turn, angleDeg(incoming, outgoing));
    }
  }
  return { plan: points, heading, label, vent: points.some((point) => Math.abs(point.z - wallZ) < 1.2), turn, length };
}

function elevateTub(
  input: FixtureRouteInput,
  drop: { x: number; z: number },
  plan: TubPlan,
  seat: TrapSeat,
): { drain: Vec3[]; armFrom: Vec3 } {
  const slope = designGrade(input.project);
  const join = mainYAt(input, plan.plan[plan.plan.length - 1]);
  let armY = Math.max(seat.minArm, join + (plan.length / 12) * slope);
  if (armY < seat.mid) armY = seat.mid;
  const drain: Vec3[] = [v(drop.x, 0, drop.z)];
  // Down the inlet, across the bottom of the U, then straight up to the outlet.
  // The rise is vertical. A diagonal back up reads as a drain that climbs.
  // A vertex inside the subfloor thickness would count as a second floor hole.
  const inletY = armY + seat.inletAbove;
  if (inletY < input.project.floor.topIn - 0.05) pushVert(drain, inletY);
  pushVert(drain, armY - seat.seal);
  const next = plan.plan[1] ?? plan.plan[0];
  const dx = next.x - drop.x;
  const dz = next.z - drop.z;
  const span = Math.hypot(dx, dz);
  const place = (distance: number, y: number) => {
    const point = v(drop.x, y, drop.z);
    if (span > 0.5) {
      point.x += (dx / span) * distance;
      point.z += (dz / span) * distance;
    } else {
      point[input.project.floor.runAxis] += distance;
    }
    return point;
  };
  push(drain, place(seat.spread, armY - seat.seal));
  push(drain, place(seat.spread, armY));
  const armFrom = { ...last(drain) };
  let cursor = { x: armFrom.x, z: armFrom.z };
  let walked = 0;
  for (const point of plan.plan.slice(1)) {
    const step = Math.hypot(point.x - cursor.x, point.z - cursor.z);
    if (step < 0.4) continue;
    walked += step;
    push(drain, v(point.x, armY - (walked / 12) * slope, point.z));
    cursor = { x: point.x, z: point.z };
  }
  const end = last(drain);
  const land = mainYAt(input, end);
  if (end.y > land + 0.2 && Math.hypot(end.x - input.mainStart.x, end.z - input.mainStart.z) < Math.hypot(input.mainEnd.x - input.mainStart.x, input.mainEnd.z - input.mainStart.z)) {
    pushVert(drain, land);
  }
  return { drain, armFrom };
}

function scoreTub(input: FixtureRouteInput, plan: TubPlan, seat: TrapSeat, target: Vec3): number {
  const join = mainYAt(input, plan.plan[plan.plan.length - 1]);
  let armY = Math.max(seat.minArm, join + (plan.length / 12) * designGrade(input.project));
  if (armY < seat.mid) armY = seat.mid;
  const end = plan.plan[plan.plan.length - 1];
  let score = Math.abs(armY - seat.mid) * 40 + plan.length * 0.04;
  if (Math.hypot(end.x - target.x, end.z - target.z) > 2) score += 500;
  if (!plan.vent) score += 350;
  if (plan.turn > 112) score += 800;
  if (!input.allowJoist && planCrosses(input, plan.plan)) score += 1000;
  const next = plan.plan[1];
  if (next) score += aimBetween(plan.heading, fromToDeg(plan.plan[0], next)) * 0.35;
  return score;
}

function fromToDeg(from: Vec3, to: Vec3): number {
  return (Math.atan2(to.z - from.z, to.x - from.x) * 180) / Math.PI;
}

function aimBetween(a: number, b: number): number {
  return Math.abs((((a - b) % 360) + 540) % 360 - 180);
}

function noteTrapAim(input: FixtureRouteInput, heading: number, label: string, drain: Vec3[], armFrom: Vec3): void {
  let armDeg = heading;
  const start = drain.findIndex((point) => dist(point, armFrom) < 0.6);
  if (start >= 0) {
    for (let i = start + 1; i < drain.length; i++) {
      if (Math.hypot(drain[i].x - drain[i - 1].x, drain[i].z - drain[i - 1].z) > 4) {
        armDeg = fromToDeg(drain[i - 1], drain[i]);
        break;
      }
    }
  }
  input.project.routeChoices = { ...input.project.routeChoices, trapAim: describeAim(heading, label, armDeg) };
}

function describeAim(heading: number, label: string, armDeg: number): string {
  const delta = aimBetween(heading, armDeg);
  const arm = Math.round(armDeg);
  if (delta < 1) return `Trap outlet ${Math.round(heading)}° (${label}), the same direction as the drain run.`;
  return `Trap outlet ${Math.round(heading)}° (${label}); the drain leaves at ${arm}°. ${Math.round(delta)}° between them.`;
}

/** Axis-only tub plan for a join that is not the router's own heading search. */
function layJoinedTub(from: Vec3, target: Vec3, mode: "own-bay" | "upstream" | "other-side", wallZ: number): TubPlan {
  const points: Vec3[] = [v(from.x, 0, from.z)];
  const push = (x: number, z: number) => {
    const here = points[points.length - 1];
    if (Math.hypot(x - here.x, z - here.z) < 0.4) return;
    points.push(v(x, 0, z));
  };
  if (mode === "upstream") {
    push(from.x, wallZ);
    push(target.x, wallZ);
    push(target.x, target.z);
  } else {
    push(from.x, target.z);
    push(target.x, target.z);
  }
  const label = mode === "own-bay" ? "in its own bay" : mode === "upstream" ? "upstream of the closet" : "from downstream of the closet";
  let length = 0;
  for (let i = 1; i < points.length; i++) length += Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z);
  return { plan: points, heading: mode === "upstream" ? 270 : 90, label, vent: points.some((point) => Math.abs(point.z - wallZ) < 1.2), turn: 90, length };
}

/** 45° off the closet bend, through the bay, then up the nearest wall cavity. */
function buildClosetDryVent(input: FixtureRouteInput, drain: Vec3[], wallZ: number, problems: PlannerProblem[]): Vec3[] {
  return buildBayVent(input, drain, closetBend(drain), wallZ, problems);
}

/** Rise at 45° toward the wall while the center stays in the joist bay, then in the cavity. A flat run in the joists is not drawn. */
function buildBayVent(input: FixtureRouteInput, _drain: Vec3[], from: Vec3, wallZ: number, problems: PlannerProblem[]): Vec3[] {
  const risen = riseInBay(input.project, from, wallZ, input.ventSize, input.name, _drain);
  if (risen.note) problems.push(problem(input, risen.note));
  const vent = risen.points;
  const end = last(vent);
  if (vent.length < 2 || Math.abs(end.z - wallZ) > 1.2) return vent;
  const up = buildVent(input, end, wallZ, problems);
  for (const point of up.slice(1)) vent.push(point);
  return vent;
}

/** Take the dry vent off the trap arm, downstream of the U, so its hub is not inside the trap. */
function armTakeoff(input: FixtureRouteInput, drain: Vec3[], armFrom: Vec3): Vec3 {
  const start = drain.findIndex((point) => dist(point, armFrom) < 0.45);
  const from = start >= 0 ? start : 0;
  const belly = drain.reduce((low, point) => (point.y < low.y ? point : low), drain[0]);
  const trapHub =
    input.project.catalogFittings === true && (input.kind === "bathtub" || input.kind === "shower")
      ? catalogHubOutsideDiameter(input.drainSize, input.project.material)
      : null;
  const need = (trapHub ?? hubOutsideDiameter(input.drainSize)) / 2 + PIPE_OD[input.ventSize] / 2 + input.project.pipeClearanceIn + 0.1;
  for (let i = from; i < drain.length; i++) {
    const point = drain[i];
    if (point.y > input.project.floor.topIn - 0.3) continue;
    if (Math.hypot(point.x - belly.x, point.y - belly.y, point.z - belly.z) >= need) return { ...point };
  }
  return { ...armFrom };
}

function closetBend(drain: Vec3[]): Vec3 {
  let bottom = drain[Math.min(1, drain.length - 1)] ?? drain[0];
  for (let i = 1; i < drain.length; i++) {
    const vertical = Math.abs(drain[i].x - drain[i - 1].x) < 0.4 && Math.abs(drain[i].z - drain[i - 1].z) < 0.4;
    if (!vertical) break;
    if (drain[i].y < bottom.y) bottom = drain[i];
  }
  return { ...bottom };
}

/**
 * 45° toward the wall, stopping at the underside of the subfloor.
 * The note is the geometry that keeps the 45 from arriving in the cavity.
 */
function riseInBay(
  project: Project,
  from: Vec3,
  wallZ: number,
  size: Nominal,
  name: string,
  host: Vec3[] = [],
): { points: Vec3[]; note: string | null } {
  const dir = Math.sign(wallZ - from.z) || -1;
  const run = Math.abs(wallZ - from.z);
  const radius = PIPE_OD[size] / 2;
  const ceiling = project.floor.topIn - radius - 0.15;
  const room = Math.max(0, ceiling - from.y);
  const reach = Math.min(run, room);
  const points: Vec3[] = [{ ...from }];
  if (reach > 0.35) {
    const angled = v(from.x, from.y + reach, from.z + dir * reach);
    const ridesHost = host.some((_point, index) => {
      if (index === 0) return false;
      return segmentProximity(host[index - 1], host[index], angled, angled).gap < radius + 0.25;
    });
    // A 45 that stays inside the drain is not a takeoff. Rise straight up in the bay instead.
    points.push(ridesHost ? v(from.x, from.y + reach, from.z) : angled);
  }
  const end = points[points.length - 1];
  if (points.length >= 2 && Math.abs(end.z - wallZ) <= 1.2) return { points, note: null };
  const short = Math.max(0, run - reach);
  const depth = project.floor.topIn - from.y;
  const bay = joistDepth(project.floor);
  const note =
    `${name}: the takeoff is ${depth.toFixed(1)}" below the underside of the subfloor and ${run.toFixed(1)}" from the wall cavity. ` +
    `The finished subfloor is ${project.subfloorIn.toFixed(2)}" and that underside is the joist top, so the extra layer is above the bay, not inside it. ` +
    `The joist bay is ${bay.toFixed(2)}" deep, and a ${size}" vent has ${room.toFixed(1)}" of rise before the pipe meets that underside. ` +
    `A 45° climb covers ${reach.toFixed(1)}" and stops ${short.toFixed(1)}" short of the wall. ` +
    `A steeper rise meets the floor sooner, and the vent is not laid flat in the joists.`;
  return { points, note };
}

function tubTarget(input: FixtureRouteInput, from: Vec3): Vec3 {
  const mode = input.project.routeOptions?.tubJoin ?? "auto";
  const a = input.mainStart;
  const b = input.mainEnd;
  const on = (z: number): Vec3 => {
    const span = b.z - a.z;
    const t = Math.abs(span) < 0.2 ? 0 : Math.max(0, Math.min(1, (z - a.z) / span));
    return v(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
  };
  if (mode === "upstream") return { ...a };
  if (mode === "own-bay") return on(Math.max(from.z, a.z));
  if (mode === "other-side") {
    const closet = input.project.fixtures.find((fixture) => fixture.kind === "water-closet");
    const past = (closet?.ventTie.z ?? from.z) + 28;
    return on(Math.max(past, a.z + 18));
  }
  const flow = v(b.x - a.x, 0, b.z - a.z);
  let best = b;
  let bestLen = Infinity;
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const point = v(a.x + (b.x - a.x) * t, 0, a.z + (b.z - a.z) * t);
    const dir = v(point.x - from.x, 0, point.z - from.z);
    if (len(dir) < 1 || len(flow) < 0.2) continue;
    if (angleDeg(dir, flow) <= 46 && dot(norm(dir), norm(flow)) > 0 && len(dir) < bestLen) {
      best = v(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
      bestLen = len(dir);
    }
  }
  return best;
}

function mainYAt(input: FixtureRouteInput, point: Vec3): number {
  const a = input.mainStart;
  const b = input.mainEnd;
  const abx = b.x - a.x;
  const abz = b.z - a.z;
  const horiz = abx * abx + abz * abz;
  const t = horiz < 1e-6 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * abx + (point.z - a.z) * abz) / horiz));
  return a.y + (b.y - a.y) * t;
}

function planCrosses(input: FixtureRouteInput, points: Vec3[]): boolean {
  for (let i = 1; i < points.length; i++) {
    if (Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z) < 0.3) continue;
    const a = v(points[i - 1].x, -4, points[i - 1].z);
    const b = v(points[i].x, -4, points[i].z);
    if (crossesJoist(input.project, a, b, input.drainSize)) return true;
  }
  return false;
}

function normDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function headingName(deg: number): string {
  const names: [number, string][] = [
    [0, "along the wall, +X"],
    [90, "off the wall"],
    [180, "along the wall, -X"],
    [225, "toward the main and the wall"],
    [270, "toward the wall"],
  ];
  let best = names[0];
  let gap = 999;
  const wrapped = normDeg(deg);
  for (const item of names) {
    const delta = Math.abs(normDeg(wrapped - item[0] + 180) - 180);
    if (delta < gap) {
      gap = delta;
      best = item;
    }
  }
  return `${best[1]} (${Math.round(wrapped)}°)`;
}

function wallPoint(project: Project, points: Vec3[], belowFloor: boolean): Vec3 | undefined {
  const face = project.wall.faceIn;
  const thick = wallThickness(project.wall);
  const inWall = (point: Vec3) => point.z >= face - 0.5 && point.z <= face + thick + 0.8;
  return points.find((point) => inWall(point) && (belowFloor ? point.y < project.floor.topIn + 1 : true));
}

/** Lav on the tub's wet vent, or the tub tied into the one wall stack. Runs before the search so the wet-vent move sees the new ends. */
export function applyTopology(project: Project): void {
  const group = project.routeOptions?.group ?? "auto";
  if (group === "bath") attachLavToTub(project);
  if (group === "one-stack") attachTubToStack(project);
  creditWetVent(project);
  ensureClosetVent(project);
}

/** A topology that left the closet without a vent gets a wet tie when one is actually there, otherwise the 45° dry vent. */
function ensureClosetVent(project: Project): void {
  if (!project.routeOptions) return;
  const wc = project.fixtures.find((fixture) => fixture.kind === "water-closet");
  if (!wc || wc.ventRunId) return;
  if (project.routeOptions.wcVent !== "dry" && creditNearbyVent(project, wc)) return;
  const drain = project.runs.find((run) => run.id === wc.drainRunId);
  if (!drain || drain.points.length < 2) return;
  const bend = closetBend(drain.points);
  const wallZ = cavityCenterZ(project, 2);
  const risen = riseInBay(project, bend, wallZ, 2, wc.name);
  const fail = (message: string) => {
    project.deviations = [
      ...(project.deviations ?? []),
      { id: `${wc.id}:dry-vent`, severity: "fail" as const, fixtureId: wc.id, sectionId: "fixtures" as const, message },
    ];
  };
  if (risen.points.length < 2) {
    fail(risen.note ?? `${wc.name} has no legal vent. The dry vent cannot reach the wall at 45°.`);
    return;
  }
  let points = risen.points.map((point) => ({ ...point }));
  if (!risen.note) {
    const topY = Math.max(wc.floodRimIn + 6, points[points.length - 1].y);
    const top = v(points[points.length - 1].x, topY, points[points.length - 1].z);
    if (top.y > points[points.length - 1].y + 0.3) points.push(top);
    const air = project.runs.find((run) => run.id === "air-stack")?.points[0];
    if (air && Math.abs(air.x - points[points.length - 1].x) > 0.4) points.push(v(air.x, points[points.length - 1].y, points[points.length - 1].z));
  }
  const id = `${wc.id}-vent`;
  project.runs.push({
    id,
    name: `${wc.name} vent`,
    service: "vent",
    size: 2,
    points,
    search: {
      mode: "vent-to-stack",
      from: { ...points[0] },
      joinY: points[0].y,
      floodRimIn: wc.floodRimIn,
      target: { ...points[points.length - 1] },
      locked: true,
    },
  });
  wc.ventRunId = id;
  wc.ventTie = { ...points[0] };
  if (risen.note) fail(risen.note);
}

/** Another fixture's drain actually meets the closet drain inside the trap-arm limit, so that fixture's vent is the closet's vent. */
function creditNearbyVent(project: Project, wc: { id: string; drainRunId: string; ventRunId?: string; ventTie: Vec3 }): boolean {
  const wcRun = project.runs.find((run) => run.id === wc.drainRunId);
  if (!wcRun) return false;
  let best: { ventRunId: string; point: Vec3; gap: number } | undefined;
  for (const other of project.fixtures) {
    if (other.id === wc.id || !other.ventRunId) continue;
    const drain = project.runs.find((run) => run.id === other.drainRunId);
    if (!drain) continue;
    for (const point of wcRun.points) {
      for (const at of drain.points) {
        const gap = dist(point, at);
        if (gap < 0.45 && (!best || gap < best.gap)) best = { ventRunId: other.ventRunId, point, gap };
      }
    }
  }
  if (!best) return false;
  let walked = 0;
  let length = 0;
  let left = Infinity;
  for (let i = 0; i < wcRun.points.length; i++) {
    const gap = dist(wcRun.points[i], best.point);
    if (gap < left) {
      left = gap;
      length = walked;
    }
    if (i + 1 < wcRun.points.length) walked += dist(wcRun.points[i], wcRun.points[i + 1]);
  }
  if (length > 72.5) return false;
  wc.ventRunId = best.ventRunId;
  wc.ventTie = { ...best.point };
  return true;
}

/** The tub already ties into the closet drain, so that tie is the wet vent. Don't leave the closet marked unvented. */
function creditWetVent(project: Project): void {
  const join = project.routeOptions?.tubJoin;
  if (join !== "own-bay" && join !== "upstream" && join !== "other-side") return;
  if (project.routeOptions?.wcVent === "dry") return;
  const wc = project.fixtures.find((fixture) => fixture.kind === "water-closet");
  const tub = project.fixtures.find((fixture) => fixture.kind === "bathtub" || fixture.kind === "shower");
  const wcRun = project.runs.find((run) => run.id === wc?.drainRunId);
  const tubRun = project.runs.find((run) => run.id === tub?.drainRunId);
  if (!wc || !tub || !wcRun || !tubRun || !tub.ventRunId) return;
  let best: { point: Vec3; gap: number } | undefined;
  for (const point of wcRun.points) {
    for (const other of tubRun.points) {
      const gap = Math.hypot(point.x - other.x, point.y - other.y, point.z - other.z);
      if (gap < 2.5 && (!best || gap < best.gap)) best = { point, gap };
    }
  }
  if (!best) return;
  wc.ventRunId = tub.ventRunId;
  wc.ventTie = { ...best.point };
}

function attachLavToTub(project: Project): void {
  const lav = project.fixtures.find((fixture) => fixture.kind === "lavatory");
  const tub = project.fixtures.find((fixture) => fixture.kind === "bathtub" || fixture.kind === "shower");
  const lavRun = project.runs.find((run) => run.id === lav?.drainRunId);
  const tubRun = project.runs.find((run) => run.id === tub?.drainRunId);
  if (!lav || !tub || !lavRun || !tubRun) return;
  const tubPoint = wallPoint(project, tubRun.points, true) ?? wallPoint(project, tubRun.points, false);
  if (!tubPoint) return;
  const arm = lavRun.points.filter((point) => point.y > project.floor.topIn);
  const kept = arm.length >= 2 ? [...arm] : lavRun.points.slice(0, Math.min(2, lavRun.points.length));
  const here = kept[kept.length - 1];
  if (!here) return;
  if (Math.abs(here.x - tubPoint.x) > 0.8 || Math.abs(here.z - tubPoint.z) > 0.8) {
    const fall = (Math.hypot(tubPoint.x - here.x, tubPoint.z - here.z) / 12) * designGrade(project);
    kept.push(v(tubPoint.x, here.y - fall, tubPoint.z));
  }
  kept.push({ ...tubPoint });
  lavRun.points = kept;
  if (tub.ventRunId) {
    project.runs = project.runs.filter((run) => run.id !== lav.ventRunId);
    lav.ventRunId = tub.ventRunId;
    lav.ventTie = { ...tubPoint };
  }
}

function attachTubToStack(project: Project): void {
  const tub = project.fixtures.find((fixture) => fixture.kind === "bathtub" || fixture.kind === "shower");
  const stack = project.runs.find((run) => run.name === "Shared drain");
  const tubRun = project.runs.find((run) => run.id === tub?.drainRunId);
  if (!tub || !stack || !tubRun) return;
  const stackPoint = wallPoint(project, stack.points, true);
  if (!stackPoint) return;
  const idx = tubRun.points.findIndex((point) => point.z <= stackPoint.z + 1.2 && point.y < project.floor.topIn + 8);
  const cut = idx >= 0 ? idx : Math.min(4, tubRun.points.length - 1);
  const kept = tubRun.points.slice(0, cut + 1);
  const here = kept[kept.length - 1];
  if (Math.abs(here.x - stackPoint.x) > 0.8) {
    const fall = (Math.abs(stackPoint.x - here.x) / 12) * designGrade(project);
    kept.push(v(stackPoint.x, here.y - fall, here.z));
  }
  kept.push({ ...stackPoint });
  tubRun.points = kept;
}

/**
 * Cleanouts follow the drainage pipe, not a fixed riser.
 * A horizontal drain gets one at its upstream end once the run is long enough to need it,
 * and another where the direction changes add up to more than 135°.
 * A further one would fall every 100 feet; these rooms are shorter than that.
 * The plug stays on the pipe when it can be reached. A riser up to the access height is added
 * only when the plug would sit below the floor, or the run's choice asks for one.
 */
export function refreshCleanout(project: Project): void {
  const access = project.constraints?.cleanoutAccessIn ?? 36;
  const asked = project.routeOptions?.cleanout ?? "auto";
  project.runs = project.runs.filter((run) => !run.id.includes("cleanout"));
  const reasons: { runId: string; why: string; riser: boolean }[] = [];
  let anyRiser = false;
  const hosts = project.runs.filter((run) => run.service === "drain" && run.id !== "main-drain");
  for (const run of hosts) {
    if (run.existing && run.cleanout !== "user") continue;
    const mode = run.cleanout ?? "auto";
    if (mode === "none") {
      run.cleanoutAt = undefined;
      continue;
    }
    const spots = mode === "user" ? userCleanouts(run) : codeCleanouts(run);
    if (mode !== "user") run.cleanoutAt = [];
    const face = project.wall.faceIn;
    const thick = wallThickness(project.wall);
    const inWall = (at: Vec3) => at.z >= face - 0.4 && at.z <= face + thick + 0.8;
    for (const spot of spots) {
      const buried = spot.at.y < project.floor.topIn + 1;
      const outOfReach = spot.at.y < access - 12;
      const reachable = inWall(spot.at);
      const rise = asked === "stub" ? false : reachable && (buried || ((asked === "riser" || mode === "user") && outOfReach));
      if (!rise && buried && !reachable) spot.why += " The plug stays on the pipe. It is under the floor and not in the wall, so it is not brought up through the room.";
      reasons.push({ runId: run.id, why: spot.why, riser: rise });
      if (!rise) {
        run.cleanoutAt = [...(run.cleanoutAt ?? []), { ...spot.at }];
        continue;
      }
      const top = v(spot.at.x, Math.max(access, spot.at.y), spot.at.z);
      run.cleanoutAt = [...(run.cleanoutAt ?? []), { ...top }];
      anyRiser = true;
      project.runs.push({
        id: `cleanout-${run.id}-${reasons.length}`,
        name: "Cleanout",
        service: "drain",
        size: run.size,
        points: [{ ...spot.at }, top],
        omitTrap: true,
        note: spot.why,
        search: { mode: "drain-to-stack", from: { ...spot.at }, joinY: spot.at.y, target: { ...top }, locked: true },
      });
    }
  }
  if (!reasons.length) {
    for (const run of activeRuns(project)) {
      for (const fitting of run.fittings) {
        if (fitting.kind !== "cleanout" || !fitting.note) continue;
        reasons.push({ runId: run.spec.id, why: fitting.note, riser: false });
      }
    }
  }
  project.routeChoices = { ...project.routeChoices, cleanout: anyRiser ? "riser" : "stub", cleanouts: reasons };
}

function userCleanouts(run: { name: string; cleanoutAt?: Vec3[] }): { at: Vec3; why: string }[] {
  return (run.cleanoutAt ?? []).map((at) => ({ at: { ...at }, why: `Placed on ${run.name} where you asked.` }));
}

function codeCleanouts(run: { id: string; name: string; points: Vec3[]; armFrom?: Vec3; omitTrap?: boolean }): { at: Vec3; why: string }[] {
  const origin = run.points[0];
  const horiz: { a: Vec3; len: number; dir: number }[] = [];
  for (let i = 1; i < run.points.length; i++) {
    const a = run.points[i - 1];
    const b = run.points[i];
    const plan = Math.hypot(b.x - a.x, b.z - a.z);
    const rise = Math.abs(b.y - a.y);
    if (plan < 1 || rise > plan) continue;
    if (origin && Math.hypot(a.x - origin.x, a.z - origin.z) < 8 && run.armFrom && a.y < run.armFrom.y - 0.2) continue;
    horiz.push({ a, len: plan, dir: Math.atan2(b.z - a.z, b.x - a.x) });
  }
  if (!horiz.length) return [];
  const spots: { at: Vec3; why: string }[] = [];
  const total = horiz.reduce((sum, leg) => sum + leg.len, 0);
  const trapServes = Boolean(run.armFrom) && run.omitTrap !== true;
  if (total >= 60 && !trapServes && run.omitTrap !== true) {
    spots.push({
      at: { ...horiz[0].a },
      why: `Upstream end of ${run.name}. A horizontal drain 5 feet or longer gets a cleanout at its upper end.`,
    });
  }
  let turned = 0;
  let since = 0;
  for (let i = 1; i < horiz.length; i++) {
    let delta = Math.abs(((horiz[i].dir - horiz[i - 1].dir) * 180) / Math.PI);
    if (delta > 180) delta = 360 - delta;
    turned += delta;
    since += horiz[i].len;
    if (turned > 135) {
      spots.push({
        at: { ...horiz[i].a },
        why: `Direction changes on ${run.name} add up to ${turned.toFixed(0)}°, past 135°.`,
      });
      turned = 0;
      since = 0;
    } else if (since >= 1200) {
      spots.push({ at: { ...horiz[i].a }, why: `Another 100 feet of ${run.name} with no cleanout between.` });
      since = 0;
    }
  }
  return spots;
}

/** Trap-bottom clearance for every below-floor trap, plus the nearest joist-bore edge on that arm. */
export function measureTrapMargins(project: Project): TrapMargin[] {
  const top = project.floor.topIn;
  const bottom = top - joistDepth(project.floor);
  const clearance = project.constraints?.trapBottomClearanceIn ?? 0;
  const limit = bottom + clearance;
  const mid = (top + bottom) / 2;
  const margins: TrapMargin[] = [];
  for (const fixture of project.fixtures) {
    if (fixture.kind === "water-closet") continue;
    const run = project.runs.find((item) => item.id === fixture.drainRunId);
    if (!run || run.omitTrap || run.points.length < 3) continue;
    const catalog =
      project.catalogFittings === true && (fixture.kind === "bathtub" || fixture.kind === "shower")
        ? catalogTrap(run.size, project.material)
        : null;
    const origin = run.points[0];
    const head = catalog
      ? run.points.filter((point) => Math.hypot(point.x - origin.x, point.z - origin.z) <= catalog.inletToOutletFace + 0.75)
      : run.points.slice(0, 8);
    const minY = (head.length ? head : run.points.slice(0, 8)).reduce((low, point) => Math.min(low, point.y), Infinity);
    if (minY >= top - 0.2) continue;
    const hubOd = catalog ? catalogHubOutsideDiameter(run.size, project.material) : null;
    const hubR = (hubOd ?? hubOutsideDiameter(run.size)) / 2;
    const margin = minY - hubR - limit;
    const bore = nearestBore(project, run.points, run.size, top, bottom, mid);
    margins.push({
      runId: run.id,
      name: fixture.name,
      bottomMarginIn: margin,
      boreEdgeIn: bore?.edge,
      boreSide: bore?.side,
      boreOffsetIn: bore?.offset,
      limitIn: clearance,
      status: margin < -0.05 ? "fail" : "pass",
    });
  }
  return margins;
}

function nearestBore(
  project: Project,
  points: Vec3[],
  size: Nominal,
  top: number,
  bottom: number,
  mid: number,
): { edge: number; side: "top" | "bottom"; offset: number } | undefined {
  const radius = (PIPE_OD[size] + project.holeClearanceIn) / 2;
  const axis = perpAxis(project.floor.runAxis);
  const half = joistThickness(project.floor) / 2;
  let best: { edge: number; side: "top" | "bottom"; offset: number } | undefined;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (Math.abs(b[axis] - a[axis]) < 0.2) continue;
    for (const center of joistCenters(project.floor)) {
      const lo = Math.min(a[axis], b[axis]);
      const hi = Math.max(a[axis], b[axis]);
      if (hi < center - half || lo > center + half) continue;
      const span = b[axis] - a[axis];
      const t = Math.abs(span) < 1e-6 ? 0 : (center - a[axis]) / span;
      if (t < -0.05 || t > 1.05) continue;
      const y = a.y + (b.y - a.y) * Math.max(0, Math.min(1, t));
      const edgeTop = top - (y + radius);
      const edgeBottom = y - radius - bottom;
      const edge = Math.min(edgeTop, edgeBottom);
      const side = edgeTop <= edgeBottom ? "top" : "bottom";
      if (!best || edge < best.edge) best = { edge, side, offset: y - mid };
    }
  }
  return best;
}
