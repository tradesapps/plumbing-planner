import { analyze } from "./analyze";
import { PIPE_OD, hubOutsideDiameter, sizeRow } from "./data/fittings";
import { classifySegment, crossesJoist, framingIssues } from "./envelope";
import { joistCenters, joistDepth, joistThickness, perpAxis, studCenters, wallThickness, wallTopIn } from "./framing";
import { angleDeg, dist, dot, len, lerp, norm, polylineLength, segmentProximity, sub, v } from "./geom";
import { cavityCenterZ, furringExtra, minHoleCenterY, planBumpOuts, segmentUsesExistingHole, steerOntoExistingHoles } from "./openings";
import { activeObstacles, liftOverObstacles, obstaclePassages, barrelRadius } from "./obstacles";
import { collectProblems } from "./problems";
import { dfuFor, UPC_703_2, UPC_TRAP_ARM } from "./rules";
import { openVentEnds, ventEndpointKind } from "./vent-ends";
import type { FixtureKind, FixtureSpec, Nominal, PlannerProblem, Project, RouteMove, RunSpec, Vec3 } from "./types";
import { subfloorTopIn } from "./units";

/**
 * A move is one thing a plumber tries. Add a new one by pushing it onto MOVES.
 * Each move returns variants of the whole project. The search scores them and
 * keeps a variant only when it costs less. Nothing here is tied to one job.
 */
interface MoveVariant {
  project: Project;
  extras: PlannerProblem[];
  why: string;
}

interface Move {
  id: string;
  label: string;
  variants: (project: Project, extras: PlannerProblem[]) => MoveVariant[];
}

const RED = 1000;
const AMBER = 18;
/** A new stud bore on a vent. More than a vertical rise, less than a red. */
const STUD_BORE = 20;
const BUMP = 450;
const JOIST = 24;
/** On top of the red a clash already costs. A pass-through has to lose to a clear route. */
const CLASH = 4000;
/** Above a nail-plated stud bore (one amber) and below a wall fur-out. */
const REFRAME = 72;

function clone<T>(value: T): T {
  return structuredClone(value);
}

function last<T>(items: T[]): T {
  return items[items.length - 1];
}

function planLen(a: Vec3, b: Vec3): number {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

function pathLen(points: Vec3[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += planLen(points[i - 1], points[i]);
  return total;
}

function horizontal(a: Vec3, b: Vec3): boolean {
  return planLen(a, b) > Math.abs(b.y - a.y) + 0.2 && planLen(a, b) > 0.4;
}

function vertical(a: Vec3, b: Vec3): boolean {
  return Math.abs(b.x - a.x) < 0.45 && Math.abs(b.z - a.z) < 0.45 && Math.abs(b.y - a.y) > 0.4;
}

interface Plan {
  x: number;
  z: number;
}

function planUnit(direction: Vec3): Plan | null {
  const span = Math.hypot(direction.x, direction.z);
  if (span < 0.2) return null;
  return { x: direction.x / span, z: direction.z / span };
}

function signedDeg(from: Plan, to: Plan): number {
  return (Math.atan2(from.x * to.z - from.z * to.x, from.x * to.x + from.z * to.z) * 180) / Math.PI;
}

function rotate(heading: Plan, deg: number): Plan {
  const rad = (deg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { x: heading.x * c - heading.z * s, z: heading.x * s + heading.z * c };
}

function append45(points: Vec3[], x: number, z: number): void {
  const at = last(points);
  const dx = x - at.x;
  const dz = z - at.z;
  const ax = Math.abs(dx);
  const az = Math.abs(dz);
  if (ax < 0.35 && az < 0.35) return;
  if (ax < 0.35 || az < 0.35 || Math.abs(ax - az) < 0.45) {
    points.push(v(x, at.y, z));
    return;
  }
  const leg = Math.min(ax, az);
  const sx = Math.sign(dx) || 1;
  const sz = Math.sign(dz) || 1;
  points.push(v(at.x + sx * leg, at.y, at.z + sz * leg));
  if (Math.hypot(x - last(points).x, z - last(points).z) > 0.45) points.push(v(x, at.y, z));
}

function sharpTurns(points: Vec3[]): boolean {
  for (let i = 1; i < points.length - 1; i++) {
    const incoming = sub(points[i], points[i - 1]);
    const outgoing = sub(points[i + 1], points[i]);
    if (len(incoming) < 0.3 || len(outgoing) < 0.3) continue;
    if (!horizontal(points[i - 1], points[i]) || !horizontal(points[i], points[i + 1])) continue;
    if (angleDeg(incoming, outgoing) >= 67) return true;
  }
  return false;
}

/** A long-sweep is a real 90. Wider than that is still not a fitting we can place. */
function wideHorizontalTurn(points: Vec3[]): boolean {
  for (let i = 1; i < points.length - 1; i++) {
    const incoming = sub(points[i], points[i - 1]);
    const outgoing = sub(points[i + 1], points[i]);
    if (len(incoming) < 0.3 || len(outgoing) < 0.3) continue;
    if (!horizontal(points[i - 1], points[i]) || !horizontal(points[i], points[i + 1])) continue;
    if (angleDeg(incoming, outgoing) > 112) return true;
  }
  return false;
}

function badSegments(points: Vec3[], project?: Project): boolean {
  for (let i = 1; i < points.length; i++) {
    if (dist(points[i - 1], points[i]) < 0.2) continue;
    if (classifySegment(points[i - 1], points[i]) !== "diagonal") continue;
    const tie =
      project !== undefined &&
      dist(points[i - 1], points[i]) <= 8 &&
      (onStack(project, points[i]) || onStack(project, points[i - 1]));
    if (!tie) return true;
  }
  return false;
}

/** A vent may leave the drain on a 45° or steeper rise. A flatter offset below the flood rim may not. */
function steepRise(a: Vec3, b: Vec3): boolean {
  const rise = Math.abs(b.y - a.y);
  return rise > 0.4 && rise + 0.15 >= planLen(a, b);
}

function climbs(points: Vec3[]): boolean {
  for (let i = 1; i < points.length; i++) {
    if (planLen(points[i - 1], points[i]) > 1 && points[i].y > points[i - 1].y + 0.25) return true;
  }
  return false;
}

function onStack(project: Project, point: Vec3): boolean {
  const air = project.runs.find((run) => run.id === "air-stack");
  if (!air) return false;
  const limit = PIPE_OD[air.size] / 2 + 0.75;
  for (let i = 1; i < air.points.length; i++) {
    const prox = segmentProximity(air.points[i - 1], air.points[i], point, point);
    if (prox.gap <= limit) return true;
  }
  return false;
}

function ventMisplaced(project: Project, run: RunSpec): boolean {
  if (run.service !== "vent" || run.id === "air-stack") return false;
  const face = project.wall.faceIn;
  const thick = wallThickness(project.wall);
  const floor = project.floor.topIn;
  const radius = PIPE_OD[run.size] / 2;
  const rims = project.fixtures.filter((fixture) => fixture.ventRunId === run.id).map((fixture) => fixture.floodRimIn);
  const rim = (rims.length ? Math.max(...rims) : (run.search?.floodRimIn ?? 0)) + 6;
  for (let i = 1; i < run.points.length; i++) {
    const a = run.points[i - 1];
    const b = run.points[i];
    const upright = vertical(a, b) || steepRise(a, b);
    if (!upright && Math.min(a.y, b.y) < rim - 0.15 && Math.min(a.y, b.y) > floor - 0.2) return true;
    const midY = (a.y + b.y) / 2;
    if (!upright && midY < floor - 0.2 && midY > floor - 12) return true;
    for (const point of [a, b]) {
      if (onStack(project, point)) continue;
      if (point.y > floor + 0.6 && (point.z < face + radius - 0.5 || point.z > face + thick - radius + 0.55)) return true;
    }
  }
  return false;
}

function joistCrossingForbidden(project: Project, run: RunSpec): boolean {
  if (run.service !== "drain" || run.id === "main-drain") return false;
  const fixtures = project.fixtures.filter((fixture) => fixture.drainRunId === run.id || fixture.ventRunId === run.id);
  const allowed = project.constraints?.allowJoistPenetrations === true && fixtures.every((fixture) => fixture.allowJoist !== false);
  if (allowed) return false;
  if (!fixtures.length && project.constraints?.allowJoistPenetrations) return false;
  return true;
}

function joistBlocked(project: Project, run: RunSpec): boolean {
  if (run.existing) return false;
  if (!joistCrossingForbidden(project, run)) return false;
  for (let i = 1; i < run.points.length; i++) {
    const a = run.points[i - 1];
    const b = run.points[i];
    if (crossesJoist(project, a, b, run.size) && !segmentUsesExistingHole(project, a, b, run.size)) return true;
  }
  return false;
}

/** Hard rules. A variant that breaks one is thrown out, not priced. */
function anchorsFor(project: Project, run: RunSpec): Vec3[] {
  const anchors: Vec3[] = [];
  for (const fixture of project.fixtures) {
    if (fixture.drainRunId === run.id && run.points[0]) anchors.push(run.points[0]);
    if (fixture.ventRunId === run.id) anchors.push(fixture.ventTie);
  }
  return anchors;
}

function rejected(project: Project): boolean {
  for (const run of project.runs) {
    if (run.existing) continue;
    if (run.points.length < 2) return true;
    const cleanout = run.id.includes("cleanout");
    if (badSegments(run.points, project) || (run.service === "drain" && !cleanout && climbs(run.points)) || ventMisplaced(project, run)) return true;
    const issues = framingIssues(project, run.points, run.size, anchorsFor(project, run), run.id === "main-drain");
    if (issues.some((issue) => issue.kind === "diagonal" || issue.kind === "outside")) return true;
  }
  return false;
}

export function pinExisting(project: Project): void {
  project.fixedRuns = project.runs
    .filter((run) => run.existing && run.id !== "main-drain" && run.id !== "air-stack")
    .map((run) => ({
      id: run.id,
      name: run.name,
      service: run.service,
      size: run.size,
      points: run.points.map((point) => ({ ...point })),
    }));
}

export function holdFixed(project: Project): void {
  for (const item of project.fixedRuns ?? []) {
    const points = item.points.map((point) => ({ ...point }));
    const run = project.runs.find((candidate) => candidate.id === item.id);
    if (!run) {
      project.runs.push({
        id: item.id,
        name: item.name,
        service: item.service,
        size: item.size,
        points,
        existing: true,
        search: {
          mode: item.service === "vent" ? "vent-to-stack" : "drain-to-stack",
          from: points[0],
          joinY: points[points.length - 1]?.y ?? 0,
          target: points[points.length - 1] ?? points[0],
          locked: true,
        },
      });
      continue;
    }
    run.points = points;
    run.existing = true;
    if (run.search) run.search.locked = true;
  }
}

export function scoreProject(project: Project, extras: PlannerProblem[]): number {
  holdFixed(project);
  if (rejected(project)) return 1e12;
  project.bumpOuts = planBumpOuts(project);
  const analysis = analyze(project);
  const problems = collectProblems(project, analysis, extras);
  let cost = 0;
  for (const problem of problems) {
    if (problem.severity === "fail") cost += RED;
    else if (problem.severity === "deviation") cost += AMBER;
  }
  cost += analysis.crossings.filter((crossing) => crossing.status === "fail").length * CLASH;
  cost += (project.bumpOuts?.length ?? 0) * BUMP;
  cost += (project.reframes?.length ?? 0) * REFRAME;
  let blocked = 0;
  let stranded = 0;
  for (const run of project.runs) {
    if (joistBlocked(project, run)) blocked += 1;
    if (run.service !== "drain" || run.id === "main-drain" || run.id.includes("cleanout")) continue;
    if (joistCrossingForbidden(project, run) && !reachesDrain(project, run)) stranded += 1;
  }
  cost += blocked * RED;
  cost += stranded * RED;
  const joistHoles = analysis.holes.filter((hole) => hole.memberKind === "joist");
  const reused = joistHoles.filter((hole) => hole.notes.some((note) => note.startsWith("Existing"))).length;
  cost += (joistHoles.length - reused) * JOIST;
  cost -= reused * 80;
  const ventStuds = analysis.holes.filter(
    (hole) => hole.memberKind === "stud" && hole.service === "vent" && !hole.notes.some((note) => note.startsWith("Existing")),
  );
  cost += ventStuds.length * STUD_BORE;
  let ventHorizontal = 0;
  for (const run of project.runs) {
    if (run.service !== "vent" || run.id === "air-stack") continue;
    for (let i = 1; i < run.points.length; i++) {
      const plan = planLen(run.points[i - 1], run.points[i]);
      const rise = Math.abs(run.points[i].y - run.points[i - 1].y);
      if (plan > rise + 0.2 && plan > 1 && Math.min(run.points[i - 1].y, run.points[i].y) > project.floor.topIn) ventHorizontal += plan;
    }
  }
  cost += ventHorizontal * 0.2;
  let length = 0;
  for (const run of project.runs) length += pathLen(run.points);
  cost += length * 0.01;
  cost += analysis.built.reduce((sum, run) => sum + run.fittings.length, 0) * 2;
  return cost;
}

function along(points: Vec3[], target: Vec3): number {
  let best = 0;
  let walked = 0;
  let gap = Infinity;
  for (let i = 1; i < points.length; i++) {
    const step = dist(points[i - 1], points[i]);
    const prox = segmentProximity(points[i - 1], points[i], target, target);
    if (prox.gap < gap) {
      gap = prox.gap;
      const done = dist(points[i - 1], prox.pointA);
      best = walked + Math.min(step, done);
    }
    walked += step;
  }
  return best;
}

function developed(run: RunSpec, tie: Vec3): number {
  const full = along(run.points, tie);
  const from = run.armFrom ? along(run.points, run.armFrom) : 0;
  return Math.max(0, full - from);
}

function gapTo(points: Vec3[], point: Vec3): number {
  let best = Infinity;
  for (let i = 1; i < points.length; i++) best = Math.min(best, segmentProximity(points[i - 1], points[i], point, point).gap);
  return best;
}

function flowAt(points: Vec3[], at: Vec3): Vec3 {
  let best = sub(last(points), points[0]);
  let gap = Infinity;
  for (let i = 1; i < points.length; i++) {
    const prox = segmentProximity(points[i - 1], points[i], at, at);
    if (prox.gap < gap) {
      gap = prox.gap;
      best = sub(points[i], points[i - 1]);
    }
  }
  return norm(best);
}

function bendIndex(points: Vec3[]): number {
  for (let i = 1; i < points.length; i++) {
    if (horizontal(points[i - 1], points[i])) return i - 1;
  }
  return Math.max(0, points.length - 2);
}

function insertAt(points: Vec3[], from: number, distance: number): { points: Vec3[]; at: number } | null {
  let left = distance;
  const next = points.slice();
  for (let i = from + 1; i < next.length; i++) {
    const step = dist(next[i - 1], next[i]);
    if (step < 0.2) continue;
    if (left <= step) {
      const point = lerp(next[i - 1], next[i], left / step);
      if (dist(point, next[i - 1]) > 0.4 && dist(point, next[i]) > 0.4) next.splice(i, 0, point);
      const at = next.findIndex((item) => dist(item, point) < 0.2);
      return { points: next, at: at < 0 ? i : at };
    }
    left -= step;
  }
  return null;
}

function loadsOn(project: Project, drainId: string): FixtureSpec[] {
  const ids = new Set<string>([drainId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const run of project.runs) {
      if (run.service !== "drain" || ids.has(run.id) || run.points.length < 2) continue;
      const end = last(run.points);
      for (const id of ids) {
        const host = project.runs.find((item) => item.id === id);
        if (host && gapTo(host.points, end) < 1.5) {
          ids.add(run.id);
          grew = true;
          break;
        }
      }
    }
  }
  return project.fixtures.filter((fixture) => ids.has(fixture.drainRunId));
}

function wetSize(dfu: number): Nominal {
  return dfu > 4 ? 3 : 2;
}

function minVent(drain: Nominal, dfu: number): Nominal {
  const half = Math.max(1.25, drain / 2);
  const sizes: Nominal[] = [1.25, 1.5, 2, 3, 4];
  for (const size of sizes) {
    if (size + 1e-6 >= half && dfu <= UPC_703_2.ventDfu[size]) return size;
  }
  return 4;
}

function gradeHead(points: Vec3[], slope: number): boolean {
  if (points.length < 3) return !climbs(points);
  const head = points.slice(0, -1);
  const length = pathLen(head);
  if (length < 0.5) return !climbs(points);
  const targetY = last(head).y;
  const natural = head[0].y - (length / 12) * slope;
  const use = natural > targetY + 0.15 ? (head[0].y - targetY) / (length / 12) : slope;
  if (use + 0.01 < slope) return false;
  if (use > 3) return false;
  for (let i = 1; i < head.length - 1; i++) {
    const plan = planLen(head[i - 1], head[i]);
    head[i].y = head[i - 1].y - (plan / 12) * use;
  }
  const before = head[head.length - 2];
  const end = last(head);
  if (before && before.y + 0.2 < end.y && planLen(before, end) > 1) return false;
  for (let i = 0; i < head.length; i++) points[i] = head[i];
  return !climbs(points);
}

/**
 * Replace one horizontal turn with stock 45° bends that finish on the original downstream line.
 * The start backs up the incoming pipe far enough that the swing stays on that line.
 */
function easedCorner(prev: Vec3, corner: Vec3, target: Vec3): Vec3[][] {
  const incoming = planUnit(sub(corner, prev));
  const outgoing = planUnit(sub(target, corner));
  if (!incoming || !outgoing) return [];
  const signed = signedDeg(sub(corner, prev), sub(target, corner));
  const n = Math.ceil(Math.abs(signed) / 45);
  const stepDeg = signed / n;
  if (Math.abs(Math.abs(stepDeg) - 45) > 2 && Math.abs(Math.abs(stepDeg) - 90) > 2) return [];
  const step = (stepDeg * Math.PI) / 180;
  const out: Vec3[][] = [];
  for (const leg of [3, 4, 5, 6, 8]) {
    let heading = Math.atan2(incoming.z, incoming.x);
    let dx = 0;
    let dz = 0;
    const moves: { x: number; z: number }[] = [];
    for (let i = 0; i < n; i++) {
      heading += step;
      const sx = leg * Math.cos(heading);
      const sz = leg * Math.sin(heading);
      dx += sx;
      dz += sz;
      moves.push({ x: sx, z: sz });
    }
    const det = incoming.x * outgoing.z - outgoing.x * incoming.z;
    if (Math.abs(det) < 1e-4) continue;
    const back = (dx * outgoing.z - outgoing.x * dz) / det;
    const travel = (incoming.x * dz - dx * incoming.z) / det;
    const room = dist(prev, corner);
    if (back < 0.8 || back > room - 0.8 || travel < 0.8) continue;
    const start = v(
      corner.x - incoming.x * back,
      prev.y + ((room - back) / room) * (corner.y - prev.y),
      corner.z - incoming.z * back,
    );
    const points = [start];
    let x = start.x;
    let z = start.z;
    for (const move of moves) {
      x += move.x;
      z += move.z;
      points.push(v(x, start.y, z));
    }
    if (dist(last(points), target) > 0.4) points.push({ ...target });
    let walked = 0;
    const lengths = points.slice(1).map((point, index) => {
      const plan = Math.hypot(point.x - points[index].x, point.z - points[index].z);
      walked += plan;
      return plan;
    });
    if (walked > 0.1) {
      let covered = 0;
      for (let i = 1; i < points.length - 1; i++) {
        covered += lengths[i - 1];
        points[i].y = start.y + ((target.y - start.y) * covered) / walked;
      }
    }
    out.push(points);
  }
  return out;
}

function swingOptions(prev: Vec3, corner: Vec3, target: Vec3, flow: Vec3): Vec3[][] {
  const incoming = planUnit(sub(corner, prev));
  const aim = planUnit(sub(target, corner));
  if (!incoming || !aim) return [];
  const turn = signedDeg(incoming, aim);
  if (Math.abs(turn) < 50) return [];
  const steps = Math.max(1, Math.ceil(Math.abs(turn) / 45));
  const step = turn / steps;
  const span = dist(prev, corner);
  const options: Vec3[][] = [];
  for (const leg of [4, 5, 6, 8]) {
    for (const back of [0, 3, 5, 7, 10, 14]) {
      if (back > span - 1) continue;
      const start = v(corner.x - incoming.x * back, corner.y, corner.z - incoming.z * back);
      const points = [start];
      let heading = { ...incoming };
      for (let k = 0; k < steps; k++) {
        heading = rotate(heading, step);
        const at = last(points);
        points.push(v(at.x + heading.x * leg, start.y, at.z + heading.z * leg));
      }
      const pre = v(target.x - flow.x * 6, start.y, target.z - flow.z * 6);
      append45(points, pre.x, pre.z);
      if (dist(last(points), target) > 0.45) points.push({ ...target });
      else {
        last(points).x = target.x;
        last(points).y = target.y;
        last(points).z = target.z;
      }
      options.push(points);
    }
  }
  return options;
}

let layBlock = "";

function layTo(project: Project, keptIn: Vec3[], target: Vec3, flow: Vec3, size: Nominal, slope: number): Vec3[] | null {
  const kept = keptIn.map((point) => ({ ...point }));
  if (kept.length < 2) {
    layBlock = "the branch has no approach into that point";
    return null;
  }
  const corner = last(kept);
  const prev = kept[kept.length - 2];
  const incoming = planUnit(sub(corner, prev));
  const toward = planUnit(sub(target, corner));
  const reversal = !incoming || !toward ? false : dot(v(incoming.x, 0, incoming.z), v(toward.x, 0, toward.z)) < 0.15 && angleDeg(sub(corner, prev), sub(target, corner)) > 67;
  const swings = reversal ? swingOptions(prev, corner, target, flow) : [];
  const bodies = reversal ? swings.map((tail) => [...kept.slice(0, -1), ...tail]) : [kept.slice()];
  if (!reversal) {
    const only = bodies[0];
    const pre = v(target.x - flow.x * 6, corner.y, target.z - flow.z * 6);
    append45(only, pre.x, pre.z);
    if (dist(last(only), target) > 0.4) only.push(v(target.x, corner.y, target.z));
  }
  let reason = "no approach kept the slope, stayed in the framing, and entered downstream at 45° or less";
  for (const body of bodies) {
    const end = last(body);
    end.x = target.x;
    end.z = target.z;
    end.y = target.y;
    const pre = body[body.length - 2];
    if (pre) {
      const back = v(target.x - flow.x * 6, target.y - flow.y * 6, target.z - flow.z * 6);
      if (dist(pre, back) > 0.8 && dist(back, target) > 2) {
        pre.x = back.x;
        pre.y = back.y;
        pre.z = back.z;
      }
    }
    if (!gradeHead(body, slope)) {
      reason = "the run would be flatter than the minimum slope";
      continue;
    }
    if (badSegments(body)) {
      reason = "a segment would not be a straight run or a 45";
      continue;
    }
    if (sharpTurns(body)) {
      reason = "a turn would be sharper than a 90";
      continue;
    }
    if (climbs(body)) {
      reason = "the drain would climb";
      continue;
    }
    const approach = sub(last(body), body[body.length - 2]);
    if (len(approach) < 0.3 || angleDeg(approach, flow) > 45.5 || dot(norm(approach), flow) <= 0) {
      reason = "the entry would be steeper than 45° to the drain flow, or would meet it backwards";
      continue;
    }
    const issues = framingIssues(project, body, size, [body[0]]);
    if (issues.length) {
      reason = issues[0].message;
      continue;
    }
    layBlock = "";
    return body;
  }
  layBlock = reason;
  return null;
}

function ventFor(project: Project, drain: RunSpec): RunSpec | undefined {
  const touching = project.runs.find((run) => run.service === "vent" && run.id !== "air-stack" && run.points.length > 1 && gapTo(drain.points, run.points[0]) < 1.2);
  if (touching || !drain.existing) return touching;
  // A frozen drain keeps the vent it was planned with. The dry vent can sit on the wall while the drain
  // runs out through the joists, so the geometric touch no longer holds, but the branch is still that vent's.
  const named = project.fixtures.find((item) => item.drainRunId === drain.id)?.ventRunId;
  return named ? project.runs.find((run) => run.id === named && run.service === "vent" && run.points.length > 1) : undefined;
}

function retieVent(vent: RunSpec, from: Vec3, to: Vec3): void {
  for (const point of vent.points) {
    if (Math.hypot(point.x - from.x, point.z - from.z) < 0.8) {
      point.x = to.x;
      point.z = to.z;
      if (Math.abs(point.y - from.y) < 1.2) point.y = to.y;
    }
  }
}

const OUTSIDE_GROUP = new Set<FixtureKind>(["clothes-washer", "kitchen-sink"]);

function closestOn(points: Vec3[], point: Vec3): Vec3 {
  let best = points[0];
  let gap = Infinity;
  for (let i = 1; i < points.length; i++) {
    const prox = segmentProximity(points[i - 1], points[i], point, point);
    if (prox.gap < gap) {
      gap = prox.gap;
      best = prox.pointA;
    }
  }
  return { ...best };
}

function insertTie(run: RunSpec, tie: Vec3): Vec3 {
  let bestI = 1;
  let gap = Infinity;
  let at = tie;
  for (let i = 1; i < run.points.length; i++) {
    const prox = segmentProximity(run.points[i - 1], run.points[i], tie, tie);
    if (prox.gap < gap) {
      gap = prox.gap;
      bestI = i;
      at = prox.pointA;
    }
  }
  if (dist(at, run.points[bestI - 1]) > 0.4 && dist(at, run.points[bestI]) > 0.4) run.points.splice(bestI, 0, { ...at });
  return { ...at };
}

/** A branch that already reaches the water-closet drain downstream, at 45° or less to the flow. */
function existingEntry(wc: RunSpec, partner: RunSpec): { endIndex: number; tie: Vec3 } | null {
  const bend = bendIndex(wc.points);
  const minAlong = along(wc.points, wc.points[bend]) + 6;
  let best: { endIndex: number; tie: Vec3; gap: number } | null = null;
  for (let i = 2; i < partner.points.length; i++) {
    const end = partner.points[i];
    const gap = gapTo(wc.points, end);
    if (gap > 2) continue;
    const flow = flowAt(wc.points, end);
    const approach = sub(end, partner.points[i - 1]);
    if (len(approach) < 0.3) continue;
    if (angleDeg(approach, flow) > 45.5 || dot(norm(approach), flow) <= 0) continue;
    const travelled = along(wc.points, end);
    if (travelled < minAlong || travelled > UPC_TRAP_ARM.waterClosetMaxIn) continue;
    if (!best || gap < best.gap) best = { endIndex: i, tie: closestOn(wc.points, end), gap };
  }
  return best ? { endIndex: best.endIndex, tie: best.tie } : null;
}

function wcNeedsVent(project: Project, fixture: FixtureSpec): boolean {
  if (fixture.kind !== "water-closet") return false;
  const drain = project.runs.find((run) => run.id === fixture.drainRunId);
  if (!drain) return false;
  if (!fixture.ventRunId) return true;
  return developed(drain, fixture.ventTie) > UPC_TRAP_ARM.waterClosetMaxIn + 0.5;
}

function partnerKeep(project: Project, drain: RunSpec): number {
  const floor = project.floor.topIn;
  let keep = 1;
  for (let i = 1; i < drain.points.length; i++) {
    if (drain.points[i].y < floor - 0.2 && drain.points[i - 1].y >= floor - 0.2) {
      keep = i;
      break;
    }
    keep = i;
  }
  const vent = ventFor(project, drain);
  if (vent) {
    let best = 0;
    let gap = Infinity;
    drain.points.forEach((point, index) => {
      const here = dist(point, vent.points[0]);
      if (here < gap) {
        gap = here;
        best = index;
      }
    });
    if (gap < 1.2) keep = Math.max(keep, best);
  }
  return Math.min(keep, drain.points.length - 1);
}

const wetVent: Move = {
  id: "wet-vent",
  label: "Wet vent, UPC 908",
  variants(project, extras) {
    const out: MoveVariant[] = [];
    const tubJoin = project.routeOptions?.tubJoin;
    if (tubJoin === "upstream" || tubJoin === "own-bay" || tubJoin === "other-side") return out;
    for (const fixture of project.fixtures) {
      if (!wcNeedsVent(project, fixture)) continue;
      if (project.routeOptions?.wcVent === "dry") continue;
      const wc = project.runs.find((run) => run.id === fixture.drainRunId);
      if (!wc || wc.points.length < 3) continue;
      const bend = bendIndex(wc.points);
      for (const distance of [8, 12, 18, 24, 36]) {
        const placed = insertAt(wc.points, bend, distance);
        if (!placed) continue;
        const wye = placed.points[placed.at];
        if (along(placed.points, wye) > UPC_TRAP_ARM.waterClosetMaxIn) continue;
        const flow = flowAt(placed.points, wye);
        for (const partner of project.runs) {
          if (partner.service !== "drain" || partner.id === wc.id || partner.id === "main-drain") continue;
          const vent = ventFor(project, partner);
          if (!vent) continue;
          const joined = existingEntry(wc, partner);
          if (joined) {
            const next = clone(project);
            const nextWc = next.runs.find((run) => run.id === wc.id)!;
            const nextPartner = next.runs.find((run) => run.id === partner.id)!;
            nextPartner.points = nextPartner.points.slice(0, joined.endIndex + 1);
            const tie = insertTie(nextWc, joined.tie);
            if (reachesDrain(project, partner) && !reachesDrain(next, nextPartner) && !reachesDrain(next, nextWc)) continue;
            seatPassingVents(next);
            const wcFixture = next.fixtures.find((item) => item.id === fixture.id);
            if (wcFixture) {
              wcFixture.ventRunId = vent.id;
              wcFixture.ventTie = tie;
            }
            const group = loadsOn(next, partner.id);
            const carried = group.reduce((sum, item) => sum + dfuFor(item.kind, item.occupancy).dfu, 0);
            const needed = wetSize(carried);
            if (nextPartner.size < needed) nextPartner.size = needed;
            const outside = group.filter((item) => OUTSIDE_GROUP.has(item.kind));
            next.deviations = [...(next.deviations ?? [])];
            if (outside.length) {
              next.deviations.push({
                id: `deviation:908.2.5:${partner.id}`,
                severity: "deviation",
                fixtureId: outside[0].id,
                sectionId: "fixtures",
                message: `${outside.map((item) => item.name).join(" and ")} discharges on this wet vent. UPC 908.2.5 allows only bathroom-group fixtures on that horizontal branch. This is a field deviation, and the water closet still has a vent.`,
              });
            }
            next.markers = (next.markers ?? []).filter((marker) => marker.fixtureId !== fixture.id);
            const cleaned = extras.filter((problem) => !(problem.fixtureId === fixture.id && /no legal vent/i.test(problem.message)));
            const who = group.map((item) => item.name).join(", ") || partner.name;
            const near = nearFlangeSentence(project, next, wc, partner, fixture, vent);
            out.push({
              project: next,
              extras: cleaned,
              why: `${who} already reaches the ${wc.size}" water-closet drain downstream of the closet bend at 45° or less, so that connection is the wet vent under UPC 908. The wet-vent barrel is ${nextPartner.size}", the minimum for ${carried} DFU. ${near}`,
            });
          }
          const keep = partnerKeep(project, partner);
          const kept = partner.points.slice(0, keep + 1);
          const sized = wetSize(loadsOn(project, partner.id).reduce((sum, item) => sum + dfuFor(item.kind, item.occupancy).dfu, 0));
          const next = clone(project);
          const nextWc = next.runs.find((run) => run.id === wc.id)!;
          const nextPartner = next.runs.find((run) => run.id === partner.id)!;
          const dropped = insertAt(nextWc.points, bendIndex(nextWc.points), distance);
          if (!dropped) continue;
          nextWc.points = dropped.points;
          const target = { ...nextWc.points[dropped.at] };
          let route = layTo(next, kept, target, flow, Math.max(partner.size, sized) as Nominal, project.slopeInPerFt);
          if (!route) {
            const short = pathLen(kept) / 12 * project.slopeInPerFt;
            const lower = Math.max(0, last(kept).y - short - target.y);
            if (lower > 0.2 && lower < 1.3) {
              for (let i = dropped.at; i < nextWc.points.length; i++) nextWc.points[i].y -= lower;
              const main = next.runs.find((run) => run.id === "main-drain");
              const end = last(nextWc.points);
              if (!main || gapTo(main.points, end) > 1.45) continue;
              target.y -= lower;
              route = layTo(next, kept, target, flowAt(nextWc.points, target), Math.max(partner.size, sized) as Nominal, project.slopeInPerFt);
            }
          }
          if (!route) continue;
          const oldTie = vent.points[0];
          nextPartner.points = route;
          nextPartner.size = Math.max(partner.size, sized) as Nominal;
          const tie = route.find((point) => Math.abs(point.z - project.wall.faceIn) < wallThickness(project.wall) + 0.4 && point.y < project.floor.topIn) ?? last(kept);
          const nextVent = next.runs.find((run) => run.id === vent.id);
          if (nextVent) retieVent(nextVent, oldTie, tie);
          const wcFixture = next.fixtures.find((item) => item.id === fixture.id);
          if (wcFixture) {
            wcFixture.ventRunId = vent.id;
            wcFixture.ventTie = { ...target };
          }
          const partnerFixture = next.fixtures.find((item) => item.drainRunId === partner.id);
          if (partnerFixture) partnerFixture.ventTie = { ...tie };
          const group = loadsOn(next, partner.id);
          const outside = group.filter((item) => OUTSIDE_GROUP.has(item.kind));
          next.deviations = next.deviations ?? [];
          if (outside.length) {
            next.deviations.push({
              id: `deviation:908.2.5:${partner.id}`,
              severity: "deviation",
              fixtureId: outside[0].id,
              sectionId: "fixtures",
              message: `${outside.map((item) => item.name).join(" and ")} discharges on this wet vent. UPC 908.2.5 allows only bathroom-group fixtures on that horizontal branch. This is a field deviation, and the water closet still has a vent.`,
            });
          }
          const arm = partnerFixture ? developed(nextPartner, partnerFixture.ventTie) : 0;
          const cap = UPC_TRAP_ARM.maxIn[nextPartner.size];
          if (partnerFixture && partnerFixture.kind !== "water-closet" && arm > cap + 0.5) continue;
          if (reachesDrain(project, partner) && !reachesDrain(next, nextPartner) && !reachesDrain(next, nextWc)) continue;
          seatPassingVents(next);
          next.markers = (next.markers ?? []).filter((marker) => marker.fixtureId !== fixture.id);
          const cleaned = extras.filter((problem) => !(problem.fixtureId === fixture.id && /no legal vent/i.test(problem.message)));
          const who = group.map((item) => item.name).join(", ") || partner.name;
          out.push({
            project: next,
            extras: cleaned,
            why: `${who} joins the ${wc.size}" water-closet drain just downstream of the closet bend, so the closet is wet vented under UPC 908. The branch enters with the flow.`,
          });
        }
      }
    }
    return out;
  },
};

function clearsAt(project: Project, run: RunSpec, x: number, z: number): boolean {
  const radius = PIPE_OD[run.size] / 2;
  const low = Math.min(...run.points.map((point) => point.y));
  const high = Math.max(...run.points.map((point) => point.y));
  const foot = v(x, low, z);
  const head = v(x, high, z);
  for (const other of project.runs) {
    if (other.id === run.id) continue;
    const otherR = PIPE_OD[other.size] / 2;
    for (let i = 1; i < other.points.length; i++) {
      const a = other.points[i - 1];
      const b = other.points[i];
      if (Math.max(a.y, b.y) < low - 1 || Math.min(a.y, b.y) > high + 1) continue;
      if (segmentProximity(a, b, foot, foot).gap < otherR + 0.8) continue;
      if (segmentProximity(a, b, head, head).gap < otherR + 0.8) continue;
      const prox = segmentProximity(a, b, v(x, (Math.max(low, Math.min(a.y, b.y)) + Math.min(high, Math.max(a.y, b.y))) / 2, z), v(x, (a.y + b.y) / 2, z));
      if (prox.gap < radius + otherR + 0.05 && !vertical(a, b)) return false;
    }
  }
  return true;
}

function shiftVertical(project: Project, run: RunSpec): { x: number } | null {
  const z = run.points[0].z;
  const radius = PIPE_OD[run.size] / 2;
  const studs = studCenters(project.wall);
  const current = run.points[0].x;
  let best: number | null = null;
  let bestDist = Infinity;
  for (let x = project.wall.startIn + 4; x < project.wall.startIn + project.wall.lengthIn - 4; x += 2) {
    if (studs.some((stud) => Math.abs(x - stud) < 0.75 + radius + 0.2)) continue;
    if (!clearsAt(project, run, x, z)) continue;
    const delta = Math.abs(x - current);
    if (delta < 1.5 || delta >= bestDist) continue;
    bestDist = delta;
    best = x;
  }
  return best === null ? null : { x: best };
}

/** Keep a trap arm on the room side of the wall until it is clear of a riser, then enter on a 45. */
function roomBypass(project: Project, drain: RunSpec, riser: RunSpec): Vec3[] | null {
  const face = project.wall.faceIn + wallThickness(project.wall);
  const outside = drain.points.findIndex((point) => point.y > project.floor.topIn && point.z > face + 0.2);
  if (outside < 0) return null;
  const aboveFloor = drain.points.every((point) => point.y > project.floor.topIn - 1);
  const destIndex = aboveFloor
    ? drain.points.length - 1
    : drain.points.findIndex((point, index) => index > outside && point.z <= face);
  if (destIndex <= outside) return null;
  const start = drain.points[outside];
  const dest = drain.points[destIndex];
  const rise = Math.abs(start.z - dest.z);
  const dir = Math.sign(dest.x - start.x) || Math.sign(riser.points[0].x - start.x) || -1;
  const entryX = dest.x - dir * rise;
  if (Math.abs(entryX - start.x) < 0.8) return null;
  const span = Math.abs(entryX - start.x);
  const mid = v(entryX, start.y - (span / Math.max(span + rise, 0.1)) * (start.y - dest.y), start.z);
  const points = drain.points.slice(0, outside + 1).map((point) => ({ ...point }));
  if (dist(last(points), mid) > 0.45) points.push(mid);
  points.push({ ...dest });
  for (const point of drain.points.slice(destIndex + 1)) points.push({ ...point });
  if (sharpTurns(points) || badSegments(points) || climbs(points)) return null;
  const finished = project.wall.faceIn + wallThickness(project.wall);
  const counter = 36;
  for (const point of points) {
    if (point.z > finished + 21) return null;
    if (point.z > finished + 0.2 && point.y > counter) return null;
  }
  const need = PIPE_OD[drain.size] / 2 + PIPE_OD[riser.size] / 2 + 0.05;
  for (let i = 1; i < points.length; i++) {
    const prox = segmentProximity(points[i - 1], points[i], riser.points[0], last(riser.points));
    if (prox.gap < need) return null;
  }
  if (framingIssues(project, points, drain.size, [points[0]]).length) return null;
  return points;
}

const crossOver: Move = {
  id: "cross-over",
  label: "Cross at a different elevation",
  variants(project, extras) {
    const analysis = analyze(project);
    const hits = analysis.crossings.filter((crossing) => crossing.status === "fail");
    const out: MoveVariant[] = [];
    for (const hit of hits) {
      const a = project.runs.find((run) => run.id === hit.aRunId);
      const b = project.runs.find((run) => run.id === hit.bRunId);
      if (!a || !b) continue;
      const vent = a.service === "vent" ? a : b.service === "vent" ? b : hit.upperRunId === a.id ? a : b;
      const other = vent.id === a.id ? b : a;
      const ventVertical = vent.points.every((point, index) => index === 0 || vertical(vent.points[index - 1], point) || dist(vent.points[index - 1], point) < 0.3);
      if (ventVertical && other.service === "drain") {
        const cavity = separateInCavity(project, other, vent);
        if (cavity) {
          out.push({
            project: cavity.project,
            extras,
            why: cavity.why,
          });
        }
        const bypass = roomBypass(project, other, vent);
        if (bypass) {
          const next = clone(project);
          next.runs.find((run) => run.id === other.id)!.points = bypass;
          const thick = wallThickness(project.wall);
          const drainR = PIPE_OD[other.size] / 2;
          const ventR = PIPE_OD[vent.size] / 2;
          const gap = thick - drainR - ventR;
          next.deviations = [
            ...(next.deviations ?? []),
            {
              id: `deviation:cabinet:${other.id}`,
              severity: "deviation",
              sectionId: "layout",
              message: `${other.name} detours into the room to clear the ${vent.size}" riser. The ${thick}" stud depth leaves ${gap.toFixed(1)}" between centers, and the outsides need ${(drainR + ventR + project.pipeClearanceIn).toFixed(1)}" to clear. The detour stays within 21" of the finished wall and below the counter.`,
            },
          ];
          out.push({
            project: next,
            extras,
            why: `${other.name} takes a cabinet detour, below the counter and within 21" of the finished wall, because both outside diameters do not fit in the stud depth. This is not an in-cavity crossing.`,
          });
        }
        const spot = shiftVertical(project, vent);
        if (!spot) continue;
        const next = clone(project);
        const moved = next.runs.find((run) => run.id === vent.id)!;
        const from = { ...moved.points[0] };
        for (const point of moved.points) point.x = spot.x;
        for (const run of next.runs) {
          if (run.id === moved.id || run.service !== "drain") continue;
          const index = run.points.findIndex((point) => dist(point, from) < 1);
          if (index < 0) continue;
          const travel = Math.abs(spot.x - run.points[index].x);
          run.points[index].x = spot.x;
          run.points[index].y -= (travel / 12) * project.slopeInPerFt;
          const after = run.points[index + 1];
          if (after && index + 1 < run.points.length) {
            const bridge = [run.points[index]];
            append45(bridge, after.x, after.z);
            const middle = bridge.slice(1, -1);
            if (middle.length) run.points.splice(index + 1, 0, ...middle);
          }
        }
        const top = last(moved.points);
        const host = next.runs.find((run) => run.id !== moved.id && run.service === "vent" && gapTo(run.points, top) < 1.5);
        if (!host) {
          const stack = next.runs.find((run) => run.id === "air-stack");
          if (stack && top.y > project.floor.topIn + 48) moved.points.push(v(stack.points[0].x, top.y, top.z));
        }
        out.push({
          project: next,
          extras,
          why: `The ${vent.size}" vent riser moves to a free stud bay at x ${spot.x.toFixed(0)}" so it clears ${other.name} by the outside diameters. The takeoff stays on the drain.`,
        });
        continue;
      }
      const ra = PIPE_OD[vent.size] / 2;
      const rb = PIPE_OD[other.size] / 2;
      const lift = ra + rb + project.pipeClearanceIn - hit.surfaceClearanceIn;
      if (lift < 0.05 || lift > 24) continue;
      const next = clone(project);
      const raised = next.runs.find((run) => run.id === vent.id)!;
      const ceiling = wallTopIn(project) - 1;
      const anchors = next.runs.filter((run) => run.id !== raised.id).flatMap((run) => run.points);
      const held = (point: Vec3) => anchors.some((other) => dist(other, point) < 1);
      if (raised.points.some((point) => !held(point) && point.y > project.floor.topIn && point.y + lift > ceiling)) continue;
      for (const point of raised.points) {
        if (held(point)) continue;
        if (point.y > project.floor.topIn) point.y += lift;
      }
      out.push({
        project: next,
        extras,
        why: `${vent.name} is raised ${Math.round(lift)}" so it crosses above ${other.name}. Both pipes stay inside the stud depth, and the outsides clear by the pipe diameters plus the layout gap.`,
      });
    }
    return out;
  },
};

/** Turn through the stud cavity on 45° bends and come back out on the downstream line. */
function wallSwing(project: Project, prev: Vec3, corner: Vec3, target: Vec3): Vec3[][] {
  const face = project.wall.faceIn;
  const thick = wallThickness(project.wall);
  const cavityZ = face + thick / 2;
  if (Math.abs(corner.z - cavityZ) > thick / 2 + 0.4) return [];
  if (target.z < corner.z + 4) return [];
  const incoming = planUnit(sub(corner, prev));
  if (!incoming || Math.abs(incoming.z) < 0.8) return [];
  const side = Math.sign(target.x - corner.x);
  if (!side) return [];
  const room = dist(prev, corner);
  const out: Vec3[][] = [];
  for (const leg of [4, 5, 6, 8]) {
    const drop = leg * Math.SQRT1_2;
    const back = drop;
    if (back < 1 || back > room - 1) continue;
    const start = v(corner.x, prev.y + ((room - back) / room) * (corner.y - prev.y), corner.z - incoming.z * back);
    const land = v(corner.x + side * drop, start.y, cavityZ);
    const along = v(land.x + side * leg, start.y, cavityZ);
    if (Math.sign(target.x - along.x) !== side) continue;
    const end = v(target.x, target.y, along.z + Math.abs(target.x - along.x));
    const points = [start, land, along, end];
    let walked = 0;
    const lengths = points.slice(1).map((point, index) => {
      const plan = Math.hypot(point.x - points[index].x, point.z - points[index].z);
      walked += plan;
      return plan;
    });
    if (walked > 0.1) {
      let covered = 0;
      for (let i = 1; i < points.length - 1; i++) {
        covered += lengths[i - 1];
        points[i].y = start.y + ((end.y - start.y) * covered) / walked;
      }
    }
    out.push(points);
  }
  return out;
}

function runSlope(points: Vec3[]): { plan: number; drop: number } {
  let plan = 0;
  let high = -Infinity;
  let low = Infinity;
  for (let i = 1; i < points.length; i++) {
    if (!horizontal(points[i - 1], points[i])) continue;
    plan += planLen(points[i - 1], points[i]);
    high = Math.max(high, points[i - 1].y, points[i].y);
    low = Math.min(low, points[i - 1].y, points[i].y);
  }
  return { plan, drop: high - low };
}

/** Keep a vent that used to rise at a corner: slide it, or take it off the new drain at 45° into the wall. */
function raiseVent(project: Project, vent: RunSpec, from: Vec3, onto: Vec3): boolean {
  const cavity = project.wall.faceIn + wallThickness(project.wall) / 2;
  const half = wallThickness(project.wall) / 2;
  if (Math.abs(onto.z - cavity) <= half) {
    retieVent(vent, from, onto);
    return !ventMisplaced(project, vent) && !badSegments(vent.points);
  }
  const toward = Math.abs(onto.z - cavity);
  if (toward < 0.8) return false;
  const head = v(onto.x, onto.y + toward, cavity);
  const kept = vent.points.filter((point) => point.y > head.y + 1).map((point) => ({ ...point }));
  if (!kept.length) return false;
  if (Math.hypot(kept[0].x - from.x, kept[0].z - from.z) < 1.5) kept[0] = { ...kept[0], x: head.x, z: head.z };
  vent.points = [{ ...onto }, head, ...kept];
  return !ventMisplaced(project, vent) && !badSegments(vent.points);
}

const easeTurn: Move = {
  id: "ease-turn",
  label: "Two or more 45° bends",
  variants(project, extras) {
    const out: MoveVariant[] = [];
    for (const run of project.runs) {
      if (run.service !== "drain" || run.id === "main-drain") continue;
      for (let i = 1; i < run.points.length - 1; i++) {
        const incoming = sub(run.points[i], run.points[i - 1]);
        const outgoing = sub(run.points[i + 1], run.points[i]);
        if (!horizontal(run.points[i - 1], run.points[i]) || !horizontal(run.points[i], run.points[i + 1])) continue;
        if (angleDeg(incoming, outgoing) < 67) continue;
        const tails = [...easedCorner(run.points[i - 1], run.points[i], run.points[i + 1]), ...wallSwing(project, run.points[i - 1], run.points[i], run.points[i + 1])];
        for (const tail of tails) {
          const next = clone(project);
          const edited = next.runs.find((item) => item.id === run.id)!;
          const merged = [...edited.points.slice(0, i), ...tail.map((point) => ({ ...point })), ...edited.points.slice(i + 2)];
          const cleaned: Vec3[] = [];
          for (const point of merged) {
            if (!cleaned.length || dist(last(cleaned), point) > 0.35) cleaned.push(point);
          }
          const oldEnd = run.points[i + 1];
          let host: RunSpec | undefined;
          let hostGap = 2;
          for (const item of next.runs) {
            if (item.service !== "drain" || item.id === run.id) continue;
            const gap = gapTo(item.points, oldEnd);
            if (gap < hostGap) {
              hostGap = gap;
              host = item;
            }
          }
          if (host && dist(last(cleaned), oldEnd) > 1) {
            const seat = closestOn(host.points, last(cleaned));
            if (dist(seat, last(cleaned)) > 3) continue;
            last(cleaned).x = seat.x;
            last(cleaned).z = seat.z;
            last(cleaned).y = seat.y;
            const graded = runSlope(cleaned);
            const need = (graded.plan / 12) * project.slopeInPerFt;
            if (graded.drop + 0.05 < need) last(cleaned).y -= need - graded.drop;
            if (Math.abs(last(cleaned).y - seat.y) > 1.35) continue;
            let best = -1;
            let gap = Infinity;
            for (let k = 1; k < host.points.length - 1; k++) {
              const here = dist(host.points[k], oldEnd);
              if (here < gap) {
                gap = here;
                best = k;
              }
            }
            if (best > 0 && gap < 2) host.points[best] = { ...seat };
          }
          if (sharpTurns(cleaned) || badSegments(cleaned) || climbs(cleaned)) continue;
          edited.points = cleaned;
          if (framingIssues(project, cleaned, run.size, anchorsFor(project, run)).length) continue;
          const oldCorner = run.points[i];
          const vent = next.runs.find((item) => item.service === "vent" && item.points.length > 1 && dist(item.points[0], oldCorner) < 1.2);
          let onto = cleaned[0];
          let ontoGap = Infinity;
          for (const point of cleaned) {
            const here = dist(point, oldCorner);
            if (here < ontoGap) {
              ontoGap = here;
              onto = point;
            }
          }
          if (vent && !raiseVent(next, vent, oldCorner, onto)) continue;
          for (const fixture of next.fixtures) {
            if (vent && dist(fixture.ventTie, oldCorner) < 1.2) fixture.ventTie = { ...onto };
            if (host && dist(fixture.ventTie, oldEnd) < 1.2) fixture.ventTie = { ...last(cleaned) };
          }
          out.push({
            project: next,
            extras,
            why: `A ${angleDeg(incoming, outgoing).toFixed(0)}° horizontal turn on ${run.name} is replaced with 45° bends. A single 90° is not the horizontal-to-horizontal pattern in UPC 706.`,
          });
          break;
        }
      }
    }
    return out;
  },
};

function ventLoad(project: Project, run: RunSpec): { drain: Nominal; dfu: number } {
  const fixtures = project.fixtures.filter((fixture) => fixture.ventRunId === run.id);
  let drain: Nominal = 1.25;
  let dfu = 0;
  for (const fixture of fixtures) {
    const entry = dfuFor(fixture.kind, fixture.occupancy);
    dfu += entry.dfu;
    const host = project.runs.find((item) => item.id === fixture.drainRunId);
    if (host && host.size > drain) drain = host.size;
  }
  if (!fixtures.length) {
    drain = 2;
    dfu = 1;
  }
  return { drain, dfu };
}

const dryVentAbove: Move = {
  id: "dry-vent-above",
  label: "Separate dry vent",
  variants(project, extras) {
    const out: MoveVariant[] = [];
    for (const run of project.runs) {
      if (run.service !== "vent" || run.id === "air-stack" || run.size < 2) continue;
      let horizontalAt = -1;
      for (let i = 1; i < run.points.length; i++) {
        if (!vertical(run.points[i - 1], run.points[i]) && run.points[i].y > project.floor.topIn + 6 && planLen(run.points[i - 1], run.points[i]) > 10) {
          horizontalAt = i;
          break;
        }
      }
      if (horizontalAt < 0) continue;
      const load = ventLoad(project, run);
      const smaller = minVent(load.drain, load.dfu);
      if (smaller >= run.size) continue;
      if (furringExtra(project, run.size) <= 0) continue;
      if (furringExtra(project, smaller) > 0) continue;
      const next = clone(project);
      const vent = next.runs.find((item) => item.id === run.id)!;
      const split = vent.points[horizontalAt - 1];
      const added: RunSpec = {
        id: `dry-vent-${run.id}`,
        name: "Dry vent",
        service: "vent",
        size: smaller,
        points: vent.points.slice(horizontalAt - 1).map((point) => ({ ...point })),
        search: { mode: "vent-to-stack", from: { ...split }, joinY: last(vent.points).y, floodRimIn: run.search?.floodRimIn, target: { ...last(vent.points) }, locked: true },
      };
      const below = next.runs.find((item) => item.service === "drain" && gapTo(added.points, item.points[0]) < 8);
      if (below) {
        const lift = PIPE_OD[smaller] / 2 + PIPE_OD[below.size] / 2 + project.pipeClearanceIn;
        for (let i = 1; i < added.points.length; i++) {
          if (!vertical(added.points[i - 1], added.points[i])) added.points[i].y = Math.max(added.points[i].y, below.points[0].y + lift);
        }
      }
      vent.points = vent.points.slice(0, horizontalAt);
      next.runs.push(added);
      for (const fixture of next.fixtures) if (fixture.ventRunId === run.id) fixture.ventRunId = added.id;
      out.push({
        project: next,
        extras,
        why: `A ${smaller}" dry vent takes the horizontal run. A ${run.size}" pipe through the studs is past the 60% bore, and the smaller vent still meets the table. It stays above the wet pipe, so the wall does not need a bump-out.`,
      });
    }
    return out;
  },
};

function nearFlangeSentence(
  project: Project,
  keptProject: Project,
  wc: RunSpec,
  partner: RunSpec,
  fixture: FixtureSpec,
  vent: RunSpec,
): string {
  const distance = 8;
  const keptCost = Math.round(scoreProject(clone(keptProject), []));
  const placed = insertAt(wc.points, bendIndex(wc.points), distance);
  if (!placed) {
    return `A connection ${distance}" past the closet bend was not built: the water-closet drain does not reach that far. The kept connection scores ${keptCost}.`;
  }
  const wye = { ...placed.points[placed.at] };
  if (along(placed.points, wye) > UPC_TRAP_ARM.waterClosetMaxIn) {
    return `A connection ${distance}" past the closet bend would pass the water-closet trap-arm limit. The kept connection scores ${keptCost}.`;
  }
  const flow = flowAt(placed.points, wye);
  const keep = partnerKeep(project, partner);
  const keptPts = partner.points.slice(0, keep + 1);
  const carried = loadsOn(project, partner.id).reduce((sum, item) => sum + dfuFor(item.kind, item.occupancy).dfu, 0);
  const sized = wetSize(carried);
  layBlock = "";
  const route = layTo(project, keptPts, wye, flow, Math.max(partner.size, sized) as Nominal, project.slopeInPerFt);
  if (!route) {
    return `A connection ${distance}" past the closet bend was not used: ${layBlock}. The kept connection scores ${keptCost}.`;
  }
  const trial = clone(project);
  const trialWc = trial.runs.find((run) => run.id === wc.id)!;
  const trialPartner = trial.runs.find((run) => run.id === partner.id)!;
  const dropped = insertAt(trialWc.points, bendIndex(trialWc.points), distance);
  if (!dropped) {
    return `A connection ${distance}" past the closet bend could not be marked on the water-closet drain. The kept connection scores ${keptCost}.`;
  }
  trialWc.points = dropped.points;
  trialPartner.points = route;
  trialPartner.size = Math.max(partner.size, sized) as Nominal;
  const wcFixture = trial.fixtures.find((item) => item.id === fixture.id);
  if (wcFixture) {
    wcFixture.ventRunId = vent.id;
    wcFixture.ventTie = { ...dropped.points[dropped.at] };
  }
  const trialCost = Math.round(scoreProject(trial, []));
  const verdict = trialCost > keptCost ? "so the farther connection was kept" : "so that nearer connection is the one the search can keep";
  return `A connection ${distance}" past the closet bend scores ${trialCost}; the kept connection scores ${keptCost}, ${verdict}.`;
}

/** Slide one pipe to each face of the stud cavity. Returns nothing when the outside diameters do not fit. */
function separateInCavity(project: Project, drain: RunSpec, riser: RunSpec): { project: Project; why: string } | null {
  const face = project.wall.faceIn;
  const thick = wallThickness(project.wall);
  const drainR = PIPE_OD[drain.size] / 2;
  const ventR = PIPE_OD[riser.size] / 2;
  const need = drainR + ventR + project.pipeClearanceIn;
  const drainZ = face + thick - drainR;
  const ventZ = face + ventR;
  if (drainZ - ventZ + 0.05 < need) return null;
  const next = clone(project);
  const moved = next.runs.find((run) => run.id === drain.id)!;
  const upright = next.runs.find((run) => run.id === riser.id)!;
  const riserX = upright.points[0].x;
  let shifted = false;
  for (const point of moved.points) {
    if (point.y <= project.floor.topIn) continue;
    if (point.z < face - 0.2 || point.z > face + thick + 0.4) continue;
    if (Math.abs(point.x - riserX) > drainR + ventR + 4) continue;
    point.z = drainZ;
    shifted = true;
  }
  if (!shifted) return null;
  for (const point of upright.points) point.z = ventZ;
  return {
    project: next,
    why: `${drain.name} and the ${riser.size}" riser sit on opposite faces of the stud cavity, one above the other in the wall depth. Both outside diameters stay inside the ${thick}" stud.`,
  };
}

function rotate45(heading: { x: number; z: number }, toward: { x: number; z: number }): { x: number; z: number } {
  const s = Math.SQRT1_2;
  const left = { x: heading.x * s - heading.z * s, z: heading.x * s + heading.z * s };
  const right = { x: heading.x * s + heading.z * s, z: -heading.x * s + heading.z * s };
  const leftDot = left.x * toward.x + left.z * toward.z;
  const rightDot = right.x * toward.x + right.z * toward.z;
  return leftDot >= rightDot ? left : right;
}

/** Replace a horizontal turn wider than a 90 with a long-sweep along the wall and an eighth bend toward the target. */
function reshapeLongSweep(project: Project, run: RunSpec, index: number): { points: Vec3[] } | { block: string } | null {
  const prev = run.points[index - 1];
  const corner = run.points[index];
  const next = run.points[index + 1];
  if (!next || !horizontal(prev, corner) || !horizontal(corner, next)) return null;
  const turn = angleDeg(sub(corner, prev), sub(next, corner));
  if (turn < 112 || turn > 170) return null;
  const sweep = sizeRow("long-sweep", String(run.size), project.material)?.centerToEnd;
  const eighth = sizeRow("eighth-bend", String(run.size), project.material)?.centerToEnd;
  if (!sweep || !eighth) return { block: `The catalog has no center-to-end for a ${run.size}" long-sweep or eighth bend.` };
  const incoming = sub(corner, prev);
  const inPlan = Math.hypot(incoming.x, incoming.z);
  if (inPlan + 0.05 < sweep) {
    return { block: `The incoming leg is ${inPlan.toFixed(1)}" and the ${run.size}" long-sweep center-to-end is ${sweep}".` };
  }
  const inc = { x: incoming.x / inPlan, z: incoming.z / inPlan };
  const toward = { x: next.x - corner.x, z: next.z - corner.z };
  const left = { x: -inc.z, z: inc.x };
  const right = { x: inc.z, z: -inc.x };
  const side = left.x * toward.x + left.z * toward.z >= right.x * toward.x + right.z * toward.z ? left : right;
  const face = project.wall.faceIn;
  const thick = wallThickness(project.wall);
  const inCavity = corner.z >= face - 0.3 && corner.z <= face + thick + 0.3;
  const bendZ = corner.z + side.z * (sweep + eighth);
  if (inCavity && (bendZ < face - 0.05 || bendZ > face + thick + 0.05)) {
    return { block: `The long-sweep leg would leave the ${thick}" stud cavity, so the vent could not stay in the wall.` };
  }
  const dir = rotate45(side, toward);
  if (Math.abs(dir.x) < 0.15 && Math.abs(dir.z) < 0.15) return null;
  const slope = project.slopeInPerFt;
  const bend = v(corner.x + side.x * (sweep + eighth), corner.y, corner.z + side.z * (sweep + eighth));
  bend.y = corner.y - (planLen(corner, bend) / 12) * slope;
  const exit = v(bend.x + dir.x * eighth, bend.y, bend.z + dir.z * eighth);
  exit.y = bend.y - (eighth / 12) * slope;
  const axis: "x" | "z" = Math.abs(dir.x) >= Math.abs(dir.z) ? "x" : "z";
  const remain = (next[axis] - exit[axis]) / (dir[axis] || 1e-6);
  if (remain < 0.4) {
    return { block: `After the ${eighth}" eighth bend, ${Math.abs(remain).toFixed(1)}" is left before the downstream pipe.` };
  }
  const land = v(exit.x + dir.x * remain, exit.y, exit.z + dir.z * remain);
  land[axis] = next[axis];
  land.y = exit.y - (planLen(exit, land) / 12) * slope;
  const host = project.runs.find((item) => item.service === "drain" && item.id !== run.id && gapTo(item.points, next) < 2.2);
  if (host) {
    const snapped = closestOn(host.points, land);
    const plan = Math.hypot(snapped.x - land.x, snapped.z - land.z);
    if (plan < 3 && snapped.y <= land.y + 0.15) {
      land.x = snapped.x;
      land.z = snapped.z;
      land.y = snapped.y;
    }
  }
  if (land.y > exit.y + 0.05) return { block: "Matching the downstream drain would make this branch climb." };
  const points = run.points.slice(0, index + 1).map((point) => ({ ...point }));
  points.push(bend, exit, land);
  if (badSegments(points) || climbs(points) || wideHorizontalTurn(points)) {
    return { block: "The long-sweep plus eighth bend does not land on a straight or a 45 without a climb." };
  }
  const issues = framingIssues(project, points, run.size, [points[0]]);
  if (issues.length) return { block: issues[0].message };
  return { points };
}

const useLongSweep: Move = {
  id: "use-long-sweep",
  label: "Long-sweep quarter bend",
  variants(project, extras) {
    const out: MoveVariant[] = [];
    for (const run of project.runs) {
      if (run.service !== "drain" || run.id === "main-drain" || run.points.length < 3) continue;
      for (let i = 1; i < run.points.length - 1; i++) {
        const reshaped = reshapeLongSweep(project, run, i);
        if (!reshaped || !("points" in reshaped)) continue;
        const next = clone(project);
        const drain = next.runs.find((item) => item.id === run.id)!;
        const oldEnd = last(run.points);
        drain.points = reshaped.points;
        const landing = last(drain.points);
        const host = next.runs.find((item) => item.service === "drain" && item.id !== drain.id && gapTo(item.points, oldEnd) < 2.2);
        if (host) insertTie(host, landing);
        const sweep = sizeRow("long-sweep", String(run.size), project.material)?.centerToEnd;
        const eighth = sizeRow("eighth-bend", String(run.size), project.material)?.centerToEnd;
        out.push({
          project: next,
          extras,
          why: `${run.name} turns with a long-sweep quarter bend along the wall, then an eighth bend toward the downstream drain. UPC 706.4 allows that sweep. The catalog center-to-end is ${sweep}" for the long-sweep and ${eighth}" for the eighth bend, and the vent stays in the stud cavity.`,
        });
        break;
      }
    }
    return out;
  },
};

function plateTop(project: Project): number {
  return project.floor.topIn + project.subfloorIn + 1.5;
}

function joistLabel(project: Project, index: number): string {
  return `${project.floor.joistKind} joist ${index + 1}`;
}

function joistsCrossed(project: Project, run: RunSpec): string[] {
  const names: string[] = [];
  const centers = joistCenters(project.floor);
  const half = joistThickness(project.floor) / 2;
  const radius = PIPE_OD[run.size] / 2;
  const axis = perpAxis(project.floor.runAxis);
  for (let i = 1; i < run.points.length; i++) {
    const a = run.points[i - 1];
    const b = run.points[i];
    if (!crossesJoist(project, a, b, run.size)) continue;
    centers.forEach((center, index) => {
      const lo = Math.min(a[axis], b[axis]) - radius;
      const hi = Math.max(a[axis], b[axis]) + radius;
      if (hi > center - half && lo < center + half) {
        const label = joistLabel(project, index);
        if (!names.includes(label)) names.push(label);
      }
    });
  }
  return names;
}

function clearOfJoists(project: Project, at: number, size: Nominal): boolean {
  const radius = PIPE_OD[size] / 2;
  const half = joistThickness(project.floor) / 2;
  return joistCenters(project.floor).every((center) => Math.abs(at - center) >= half + radius - 0.05);
}

/** Drop a short level stub the router left when it stopped at a joist. */
function trimFlatStub(project: Project, run: RunSpec): Vec3[] | null {
  if (!joistCrossingForbidden(project, run) || run.points.length < 3) return null;
  const end = last(run.points);
  if (end.y > project.floor.topIn) return null;
  const prev = run.points[run.points.length - 2];
  const plan = planLen(prev, end);
  if (plan < 1 || plan > 8) return null;
  const drop = prev.y - end.y;
  if (drop >= (plan / 12) * project.slopeInPerFt - 0.02) return null;
  return run.points.slice(0, -1).map((point) => ({ ...point }));
}

function reachesDrain(project: Project, run: RunSpec): boolean {
  const end = last(run.points);
  return project.runs.some((other) => other.service === "drain" && other.id !== run.id && gapTo(other.points, end) < 2.2);
}

function mainStation(main: RunSpec, at: number, axis: "x" | "z"): Vec3 {
  const span = main.points[1][axis] - main.points[0][axis];
  const t = Math.abs(span) < 1e-6 ? 0 : (at - main.points[0][axis]) / span;
  return {
    x: main.points[0].x + (main.points[1].x - main.points[0].x) * t,
    y: main.points[0].y + (main.points[1].y - main.points[0].y) * t,
    z: main.points[0].z + (main.points[1].z - main.points[0].z) * t,
  };
}

/** From a point already in the main's bay, drop if needed and run only along the joists. */
function runToMain(project: Project, points: Vec3[], size: Nominal): Vec3[] | null {
  const main = project.runs.find((item) => item.id === "main-drain");
  if (!main || main.points.length < 2) return null;
  const spacing = perpAxis(project.floor.runAxis);
  const free = project.floor.runAxis;
  const here = last(points);
  if (!clearOfJoists(project, here[spacing], size)) return null;
  const flow = flowAt(main.points, main.points[0]);
  const dir = Math.sign(flow[free] || 1) || 1;
  const meetAt = dir > 0 ? Math.max(here[free] + 8, main.points[0][free] + 6) : Math.min(here[free] - 8, main.points[0][free] - 6);
  const meet = mainStation(main, meetAt, free);
  meet[spacing] = main.points[0][spacing];
  const plan = Math.abs(meet[free] - here[free]);
  if (plan < 4) return null;
  const need = (plan / 12) * project.slopeInPerFt;
  const startY = meet.y + need;
  if (startY > here.y + 0.05) return null;
  const next = points.map((point) => ({ ...point }));
  if (here.y - startY > 0.45) next.push({ ...here, y: startY });
  next.push({ ...meet });
  if (climbs(next) || badSegments(next) || wideHorizontalTurn(next)) return null;
  for (let i = 1; i < next.length; i++) {
    if (crossesJoist(project, next[i - 1], next[i], size)) return null;
  }
  const issues = framingIssues(project, next, size, [next[0]]);
  if (issues.some((issue) => issue.kind === "diagonal" || issue.kind === "outside")) return null;
  return next;
}

/**
 * Stay on the joist run axis when the branch is already in the main's bay.
 * The end may sit against a joist. Step into the open part of the bay, then
 * across to the main's line, before running with the joists.
 */
function extendAlongJoists(project: Project, run: RunSpec): Vec3[] | null {
  if (!joistCrossingForbidden(project, run) || reachesDrain(project, run)) return null;
  const main = project.runs.find((item) => item.id === "main-drain");
  if (!main || main.points.length < 2) return null;
  const spacing = perpAxis(project.floor.runAxis);
  const here = last(run.points);
  const mainAt = main.points[0][spacing];
  if (joistsBetween(project, here[spacing], mainAt).length) return null;
  const points = run.points.map((point) => ({ ...point }));
  const clearAt = clearStation(project, here[spacing], mainAt, run.size);
  if (clearAt === null) return null;
  if (Math.abs(clearAt - here[spacing]) > 0.3) {
    for (const point of points) {
      if (Math.abs(point[spacing] - here[spacing]) < 0.4) point[spacing] = clearAt;
    }
  }
  const free = project.floor.runAxis;
  const at = last(points);
  const meetFree = main.points[0][free];
  const along = Math.abs(meetFree - at[free]);
  if (along > 0.45) {
    const stepped = { ...at, y: at.y - (along / 12) * project.slopeInPerFt };
    stepped[free] = meetFree;
    points.push(stepped);
  }
  const across = last(points);
  if (Math.abs(mainAt - across[spacing]) > 0.45) {
    if (joistsBetween(project, across[spacing], mainAt).length) return null;
    const over = { ...across };
    over[spacing] = mainAt;
    points.push(over);
  }
  const landed = mainStation(main, last(points)[free], free);
  landed[spacing] = mainAt;
  const tail = last(points);
  if (tail.y > landed.y + 0.35) points.push({ ...tail, y: landed.y });
  if (dist(last(points), landed) > 0.45) points.push(landed);
  if (climbs(points) || badSegments(points) || wideHorizontalTurn(points)) return null;
  for (let i = 1; i < points.length; i++) {
    if (crossesJoist(project, points[i - 1], points[i], run.size)) return null;
  }
  const issues = framingIssues(project, points, run.size, [points[0]]);
  if (issues.some((issue) => issue.kind === "diagonal" || issue.kind === "outside")) return null;
  return points;
}

/** A station in this bay the pipe can occupy, stepping toward `toward` when `at` is inside a joist. */
function clearStation(project: Project, at: number, toward: number, size: Nominal): number | null {
  if (clearOfJoists(project, at, size)) return at;
  const dir = Math.sign(toward - at) || 1;
  const need = joistThickness(project.floor) / 2 + PIPE_OD[size] / 2 + 0.08;
  let best: number | null = null;
  for (const center of joistCenters(project.floor)) {
    for (const side of [center - need, center + need]) {
      if ((side - at) * dir < 0.3) continue;
      if ((toward - side) * dir < -0.3) continue;
      if (!clearOfJoists(project, side, size)) continue;
      if (joistsBetween(project, at, side).length) continue;
      if (best === null || Math.abs(side - at) < Math.abs(best - at)) best = side;
    }
  }
  return best;
}

function inStudWall(project: Project, point: Vec3): boolean {
  const face = project.wall.faceIn;
  return point.z >= face - 0.2 && point.z <= face + wallThickness(project.wall) + 0.3;
}

/** X stations of vertical pipes the horizontal wall run has to tee into instead of overlapping. */
function riserStations(project: Project, runId: string, from: number, to: number, y0: number, y1: number, hold: number, spacing: "x" | "z"): number[] {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const holdAxis = perpAxis(spacing);
  const stations: number[] = [];
  for (const other of project.runs) {
    if (other.id === runId) continue;
    for (let i = 1; i < other.points.length; i++) {
      const a = other.points[i - 1];
      const b = other.points[i];
      if (!vertical(a, b)) continue;
      const at = a[spacing];
      if (at <= lo + 0.45 || at >= hi - 0.45) continue;
      if (Math.abs(a[holdAxis] - hold) > 1.6) continue;
      const yHere = y0 + ((at - from) / (to - from || 1)) * (y1 - y0);
      const low = Math.min(a.y, b.y) - 0.3;
      const high = Math.max(a.y, b.y) + 0.3;
      if (yHere < low || yHere > high) continue;
      if (!stations.some((station) => Math.abs(station - at) < 0.4)) stations.push(at);
    }
  }
  stations.sort((a, b) => Math.abs(a - from) - Math.abs(b - from));
  return stations;
}

/** A vertex that lands on another pipe is a tee, so the other run has to carry that point. */
function pinJoints(project: Project, run: RunSpec): void {
  for (const point of run.points) {
    for (const other of project.runs) {
      if (other.id === run.id) continue;
      for (let i = 1; i < other.points.length; i++) {
        const gap = segmentProximity(other.points[i - 1], other.points[i], point, point).gap;
        if (gap > 0.35) continue;
        if (dist(point, other.points[i - 1]) <= 0.45 || dist(point, other.points[i]) <= 0.45) break;
        other.points.splice(i, 0, { ...point });
        break;
      }
    }
  }
}

function feeds(project: Project, run: RunSpec): { names: string[]; ids: Set<string> } {
  const runIds = new Set<string>([run.id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const other of project.runs) {
      if (other.service !== "drain" || runIds.has(other.id) || other.points.length < 2) continue;
      const end = last(other.points);
      for (const id of runIds) {
        const host = project.runs.find((item) => item.id === id);
        if (host && gapTo(host.points, end) < 2.2) {
          runIds.add(other.id);
          grew = true;
          break;
        }
      }
    }
  }
  const fixtures = project.fixtures.filter((fixture) => runIds.has(fixture.drainRunId));
  return { names: fixtures.map((fixture) => fixture.name), ids: new Set(fixtures.map((fixture) => fixture.id)) };
}

function clearReached(extras: PlannerProblem[], project: Project, run: RunSpec): PlannerProblem[] {
  const fed = feeds(project, run);
  return extras.filter((problem) => {
    const named = fed.names.some((name) => name.length > 2 && problem.message.includes(name));
    const owned = problem.fixtureId !== undefined && fed.ids.has(problem.fixtureId);
    if (!named && !owned) return true;
    return !/joist penetration|cannot reach the main|can't reach the stack|stays in its bay/i.test(problem.message);
  });
}

/**
 * Gather sideways travel in the studs, low, a few inches above the plate,
 * then drop once into the bay the main already occupies.
 * A vertical pipe in that span is a tee: the run shares its center instead of overlapping it.
 */
function gatherInBay(project: Project, run: RunSpec): Vec3[] | null {
  const crosses = joistsCrossed(project, run).length > 0;
  if (!joistCrossingForbidden(project, run) && !crosses) return null;
  if (reachesDrain(project, run) && !crosses) return null;
  const main = project.runs.find((item) => item.id === "main-drain");
  if (!main || main.points.length < 2) return null;
  const spacing = perpAxis(project.floor.runAxis);
  const top = plateTop(project);
  let split = -1;
  for (let i = 0; i < run.points.length; i++) {
    const point = run.points[i];
    if (inStudWall(project, point) && point.y >= top) split = i;
    else if (split >= 0 && point.y < project.floor.topIn) break;
  }
  if (split < 0) return null;
  const mainAt = main.points[0][spacing];
  if (!clearOfJoists(project, mainAt, run.size)) return null;
  const start = run.points[split];
  const span = Math.abs(mainAt - start[spacing]);
  if (span < 1) return extendAlongJoists(project, run);
  const lane = minHoleCenterY(project, run.size);
  const fall = (span / 12) * project.slopeInPerFt;
  const startY = lane + fall;
  if (start.y + 0.05 < startY) return null;
  const points = run.points.slice(0, split + 1).map((point) => ({ ...point }));
  const begin = { ...start, y: startY };
  if (dist(last(points), begin) > 0.35) points.push(begin);
  const hold = start[perpAxis(spacing)];
  const stations = riserStations(project, run.id, start[spacing], mainAt, startY, lane, hold, spacing);
  let cursor = last(points)[spacing];
  let cursorY = last(points).y;
  for (const at of stations) {
    const step = Math.abs(at - cursor);
    const y = cursorY - (step / 12) * project.slopeInPerFt;
    const tee = { ...start };
    tee[spacing] = at;
    tee.y = y;
    if (dist(last(points), tee) > 0.35) points.push(tee);
    cursor = at;
    cursorY = y;
  }
  const wallEnd = { ...start };
  wallEnd[spacing] = mainAt;
  wallEnd.y = lane;
  if (dist(last(points), wallEnd) > 0.35) points.push(wallEnd);
  if (wallEnd.y < lane - 0.05 || wallEnd.y < top - 0.05) return null;
  if (climbs(points) || badSegments(points) || wideHorizontalTurn(points)) return null;
  return runToMain(project, points, run.size);
}

function openBay(project: Project, x: number, size: Nominal): boolean {
  const radius = PIPE_OD[size] / 2;
  const centers = studCenters(project.wall);
  for (let i = 0; i < centers.length - 1; i++) {
    const low = centers[i] + 0.75 + radius;
    const high = centers[i + 1] - 0.75 - radius;
    if (high <= low) continue;
    if (x >= low - 0.05 && x <= high + 0.05) return true;
  }
  return false;
}

function dedupePoints(points: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (const point of points) {
    if (!out.length || dist(last(out), point) > 0.3) out.push({ ...point });
  }
  return out;
}

/**
 * A vent that rises off its own drain, then stands inside the next segment of that drain.
 * Slide the rise, and the point it leaves from, away from that segment until the outsides clear.
 */
function spreadStackedTakeoff(project: Project): void {
  const before = analyze(project).crossings.filter((crossing) => crossing.status === "fail").length;
  if (!before) return;
  for (const vent of project.runs) {
    if (vent.service !== "vent" || vent.id === "air-stack" || vent.points.length < 2) continue;
    const base = vent.points[0];
    const up = vent.points[1];
    if (Math.hypot(up.x - base.x, up.z - base.z) > 0.4 || up.y < base.y + 1) continue;
    const drain = project.runs.find((run) => run.service === "drain" && run.points.some((point) => dist(point, base) < 0.4));
    if (!drain) continue;
    // The takeoff is a fitting, so the check uses the hub, not the barrel.
    const need = hubOutsideDiameter(vent.size) / 2 + hubOutsideDiameter(drain.size) / 2 + project.pipeClearanceIn + 0.08;
    let crowded: { gap: number; at: Vec3 } | null = null;
    for (let j = 1; j < drain.points.length; j++) {
      const a = drain.points[j - 1];
      const b = drain.points[j];
      if (dist(a, base) < 0.4 || dist(b, base) < 0.4) continue;
      const prox = segmentProximity(base, up, a, b);
      if (prox.gap >= need - 0.02) continue;
      if (!crowded || prox.gap < crowded.gap) crowded = { gap: prox.gap, at: prox.pointB };
    }
    if (!crowded) continue;
    const awayX = base.x - crowded.at.x;
    const awayZ = base.z - crowded.at.z;
    const awayLen = Math.hypot(awayX, awayZ);
    if (awayLen < 0.2) continue;
    const shift = need - crowded.gap + 0.05;
    if (shift < 0.05 || shift > 2.5) continue;
    const dx = (awayX / awayLen) * shift;
    const dz = (awayZ / awayLen) * shift;
    const plateX = base.x + dx;
    if (!openBay(project, plateX, vent.size) || !clearOfJoists(project, plateX, vent.size)) continue;
    const trial = clone(project);
    const trialVent = trial.runs.find((run) => run.id === vent.id);
    const trialDrain = trial.runs.find((run) => run.id === drain.id);
    if (!trialVent || !trialDrain) continue;
    const old = { ...base };
    for (const point of trialVent.points) {
      if (Math.hypot(point.x - old.x, point.z - old.z) <= 1.4) {
        point.x += dx;
        point.z += dz;
      }
    }
    for (const point of trialDrain.points) {
      if (dist(point, old) < 0.4) {
        point.x += dx;
        point.z += dz;
      }
    }
    trialVent.points = dedupePoints(trialVent.points);
    for (const fixture of trial.fixtures) {
      if (dist(fixture.ventTie, old) < 0.4) fixture.ventTie = { ...fixture.ventTie, x: fixture.ventTie.x + dx, z: fixture.ventTie.z + dz };
    }
    if (trialVent.points.length < 2 || badSegments(trialVent.points) || badSegments(trialDrain.points) || ventMisplaced(trial, trialVent)) continue;
    const after = analyze(trial).crossings.filter((crossing) => crossing.status === "fail").length;
    if (after >= before || rejected(trial)) continue;
    vent.points = trialVent.points.map((point) => ({ ...point }));
    drain.points = trialDrain.points.map((point) => ({ ...point }));
    for (const fixture of project.fixtures) {
      const moved = trial.fixtures.find((item) => item.id === fixture.id);
      if (moved) fixture.ventTie = { ...moved.ventTie };
    }
    return;
  }
}

/**
 * A vent that runs through a drain is a pass-through, not a takeoff.
 * Keep the rise on the drain and swing the below-plate leg into the next clear inches of bay
 * so the plate hole stays, and the two centerlines meet only at the takeoff.
 */
function seatPassingVents(project: Project): void {
  spreadStackedTakeoff(project);
  const before = analyze(project).crossings.filter((crossing) => crossing.status === "fail").length;
  if (!before) return;
  for (const vent of project.runs) {
    if (vent.service !== "vent" || vent.id === "air-stack" || vent.points.length < 2) continue;
    let host: RunSpec | undefined;
    let at: Vec3 | undefined;
    for (const drain of project.runs) {
      if (drain.service !== "drain" || drain.points.length < 2) continue;
      for (let i = 1; i < vent.points.length && !host; i++) {
        for (let j = 1; j < drain.points.length; j++) {
          const prox = segmentProximity(vent.points[i - 1], vent.points[i], drain.points[j - 1], drain.points[j]);
          const need = PIPE_OD[vent.size] / 2 + PIPE_OD[drain.size] / 2 + project.pipeClearanceIn;
          if (prox.gap > need) continue;
          const ventPos = along(vent.points, prox.pointA);
          const drainPos = along(drain.points, prox.pointB);
          if (ventPos < 1 || polylineLength(vent.points) - ventPos < 1) continue;
          if (drainPos < 1 || polylineLength(drain.points) - drainPos < 1) continue;
          host = drain;
          at = prox.pointB;
          break;
        }
      }
    }
    if (!host || !at) continue;
    const takeoff = closestOn(host.points, at);
    const riseX = vent.points.find((point) => point.y > takeoff.y + 0.4)?.x ?? vent.points[0].x;
    const startY = Math.min(...vent.points.map((point) => point.y));
    const upper = vent.points.filter((point) => point.y > takeoff.y + 0.4).map((point) => ({ ...point }));
    const plateTopY = project.floor.topIn + project.subfloorIn + 1.5;
    // Stay above the plate, and keep the vertical's top a full hub-plus-clearance under the drain.
    const kneeY = plateTopY + 0.2;
    const dxMag = takeoff.y - kneeY;
    if (dxMag < 2 || kneeY <= startY + 0.5) continue;
    for (const dx of [dxMag, -dxMag]) {
      const plateX = riseX + dx;
      if (!openBay(project, plateX, vent.size) || !clearOfJoists(project, plateX, vent.size)) continue;
      const points = dedupePoints([
        v(plateX, startY, takeoff.z),
        v(plateX, kneeY, takeoff.z),
        { ...takeoff },
        ...upper,
      ]);
      if (points.length < 3 || badSegments(points)) continue;
      const trialVent = { ...vent, points };
      if (ventMisplaced(project, trialVent)) continue;
      const trial = clone(project);
      const moved = trial.runs.find((run) => run.id === vent.id);
      const trialHost = trial.runs.find((run) => run.id === host!.id);
      if (!moved || !trialHost) continue;
      moved.points = points.map((point) => ({ ...point }));
      insertTie(trialHost, { ...takeoff });
      const after = analyze(trial).crossings.filter((crossing) => crossing.status === "fail").length;
      if (after >= before || rejected(trial)) continue;
      vent.points = moved.points;
      insertTie(host, { ...takeoff });
      break;
    }
  }
}

const gatherAbovePlate: Move = {
  id: "gather-above-plate",
  label: "Gather above the plate",
  variants(project, extras) {
    const out: MoveVariant[] = [];
    for (const run of project.runs) {
      if (run.service !== "drain" || run.id === "main-drain") continue;
      const gathered = gatherInBay(project, run);
      const extended = extendAlongJoists(project, run);
      const trimmed = trimFlatStub(project, run);
      const names = project.fixtures.filter((fixture) => fixture.drainRunId === run.id).map((fixture) => fixture.name);
      const who = names.join(" and ") || run.name;
      const candidates: { points: Vec3[]; why: string }[] = [];
      if (gathered) {
        candidates.push({
          points: gathered,
          why: `${who} runs low in the wall, a few inches above the plate, tees the risers it meets, drops in the main's joist bay, and reaches the main without boring a joist.`,
        });
      }
      if (extended) {
        candidates.push({
          points: extended,
          why: `${who} stays in the main's joist bay and runs with the joists to the drain. It does not cross a joist.`,
        });
      }
      if (trimmed) {
        candidates.push({
          points: trimmed,
          why: `${who} drops the level stub at the end of the stack. That piece had no fall, and the branch still cannot cross a joist to the main.`,
        });
      }
      for (const candidate of candidates) {
        const next = clone(project);
        const drain = next.runs.find((item) => item.id === run.id)!;
        const vent = ventFor(project, drain);
        const old = vent ? { ...vent.points[0] } : null;
        drain.points = candidate.points;
        if (vent && old) {
          const still = drain.points.some((point) => dist(point, old) < 1.2);
          if (!still) retieVent(vent, old, last(drain.points));
        }
        const main = next.runs.find((item) => item.id === "main-drain");
        if (main && (gathered || extended)) insertTie(main, last(candidate.points));
        if (gathered || extended) pinJoints(next, drain);
        if (gathered || extended) seatPassingVents(next);
        const fixed = Boolean(gathered || extended) && reachesDrain(next, drain) && joistsCrossed(next, drain).length === 0;
        const cleaned = fixed ? clearReached(extras, project, run) : extras;
        out.push({ project: next, extras: cleaned, why: candidate.why });
      }
    }
    return out;
  },
};

function joistsBetween(project: Project, from: number, to: number): string[] {
  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const names: string[] = [];
  joistCenters(project.floor).forEach((center, index) => {
    if (center > lo + 0.8 && center < hi - 0.8) names.push(joistLabel(project, index));
  });
  return names;
}

function bayBlockNotes(project: Project): PlannerProblem[] {
  const notes: PlannerProblem[] = [];
  const main = project.runs.find((run) => run.id === "main-drain");
  if (!main) return notes;
  const spacing = perpAxis(project.floor.runAxis);
  for (const run of project.runs) {
    if (run.id.includes("cleanout")) continue;
    if (!joistCrossingForbidden(project, run) || reachesDrain(project, run)) continue;
    const fixtures = project.fixtures.filter((fixture) => fixture.drainRunId === run.id);
    const who = fixtures.map((fixture) => fixture.name).join(" and ") || run.name;
    const from = last(run.points)[spacing];
    const between = joistsBetween(project, from, main.points[0][spacing]);
    const crossed = joistsCrossed(project, run);
    const which = (between.length ? between : crossed).join(" and ");
    const above = run.points.some(
      (point) =>
        point.y >= plateTop(project) &&
        point.z >= project.wall.faceIn - 0.2 &&
        point.z <= project.wall.faceIn + wallThickness(project.wall) + 0.3,
    );
    const sub = subfloorTopIn(project);
    const lane = minHoleCenterY(project, run.size);
    const low = Math.min(...run.points.map((point) => point.y));
    const because = which
      ? above
        ? `The branch is already in the wall above the plate. A low run through the studs, a few inches above the plate, was the way into the main's bay without a joist bore, and that run was not kept.`
        : `The trap sits ${(sub - low).toFixed(1)}" below the subfloor, in the joist bay. The lowest horizontal hole in the studs is ${(lane - sub).toFixed(1)}" above the subfloor, so gathering in the wall would rise ${(lane - low).toFixed(1)}". A drain cannot climb, and a sideways run in this bay bores those joists.`
      : "The pipe is already in the main's bay, but it does not have the fall to meet the drain at 1/4 in/ft.";
    notes.push({
      id: `bay:${run.id}`,
      severity: "fail",
      fixtureId: fixtures[0]?.id,
      sectionId: "floor",
      message: which ? `${who} cannot reach the main without crossing ${which}. ${because}` : `${who} cannot reach the main. ${because}`,
    });
  }
  return notes;
}

function baySpan(project: Project, at: number, size: Nominal): { low: number; high: number } | null {
  const centers = [...joistCenters(project.floor)].sort((a, b) => a - b);
  const half = joistThickness(project.floor) / 2;
  const radius = PIPE_OD[size] / 2;
  for (let i = 0; i < centers.length - 1; i++) {
    const low = centers[i] + half + radius;
    const high = centers[i + 1] - half - radius;
    if (high <= low + 0.4) continue;
    if (at >= low - 0.25 && at <= high + 0.25) return { low, high };
  }
  return null;
}

/**
 * Turn a straight sideways jog that stays inside one joist bay into a pair of 45s.
 * The pipe travels with the joists while it shifts, which is how a drain moves across a bay without a 90.
 */
function reshapeBayJog(project: Project, points: Vec3[], size: Nominal): Vec3[] | null {
  const spacing = perpAxis(project.floor.runAxis);
  const free = project.floor.runAxis;
  const next = points.map((point) => ({ ...point }));
  let changed = false;
  for (let i = 0; i < next.length - 1; i++) {
    const a = next[i];
    const b = next[i + 1];
    if (a.y > project.floor.topIn + 0.2 || b.y > project.floor.topIn + 0.2) continue;
    const shift = b[spacing] - a[spacing];
    const along = b[free] - a[free];
    if (Math.abs(shift) < 0.8 || Math.abs(along) > Math.abs(shift) * 0.35) continue;
    const bay = baySpan(project, a[spacing], size);
    if (!bay || b[spacing] < bay.low - 0.05 || b[spacing] > bay.high + 0.05) continue;
    let sign = 0;
    for (let k = i + 2; k < next.length; k++) {
      const travel = next[k][free] - b[free];
      if (Math.abs(travel) > 0.8) {
        sign = Math.sign(travel);
        break;
      }
    }
    if (!sign) continue;
    const oldFree = b[free];
    const landed = a[free] + sign * Math.abs(shift);
    b[free] = landed;
    b.y = a.y - ((Math.abs(shift) * Math.SQRT2) / 12) * project.slopeInPerFt;
    for (let k = i + 2; k < next.length; k++) {
      if (Math.abs(next[k][free] - oldFree) < 0.8 && Math.abs(next[k][spacing] - b[spacing]) < 0.8) next[k][free] = landed;
      else break;
    }
    if (crossesJoist(project, a, b, size)) return null;
    changed = true;
  }
  if (!changed || climbs(next) || badSegments(next) || wideHorizontalTurn(next)) return null;
  return next;
}

/**
 * A pair of 45s shifts a pipe sideways inside one joist bay while it travels with the joists.
 * The photos show the 3" doing this instead of boring a joist.
 */
function rollInBay(project: Project, run: RunSpec): { points: Vec3[]; rolled: boolean } | null {
  if (run.service !== "drain" || run.id === "main-drain" || last(run.points).y > project.floor.topIn + 0.2) return null;
  const main = project.runs.find((item) => item.id === "main-drain");
  if (!main) return null;
  const spacing = perpAxis(project.floor.runAxis);
  const free = project.floor.runAxis;
  const reshaped = reshapeBayJog(project, run.points, run.size);
  let points = reshaped ?? run.points.map((point) => ({ ...point }));
  let rolled = Boolean(reshaped);
  const reached = (path: Vec3[]) => project.runs.some((other) => other.service === "drain" && other.id !== run.id && gapTo(other.points, last(path)) < 2.2);
  if (reached(points)) return rolled ? { points, rolled } : null;
  const here = last(points);
  const target = main.points[0][spacing];
  const bay = baySpan(project, here[spacing], run.size);
  if (!bay || target < bay.low - 0.05 || target > bay.high + 0.05) return null;
  const shift = target - here[spacing];
  if (Math.abs(shift) >= 0.8) {
    const flow = flowAt(main.points, main.points[0]);
    const dir = Math.sign(flow[free] || 1) || 1;
    const leg = Math.abs(shift);
    const mid = { ...here };
    mid[spacing] = target;
    mid[free] = here[free] + dir * leg;
    mid.y = here.y - ((leg * Math.SQRT2) / 12) * project.slopeInPerFt;
    points = [...points, mid];
    if (climbs(points) || badSegments(points) || wideHorizontalTurn(points) || crossesJoist(project, here, mid, run.size)) return null;
    rolled = true;
  }
  const extended = runToMain(project, points, run.size);
  if (!extended) return null;
  return { points: extended, rolled };
}

const rollWithinBay: Move = {
  id: "roll-in-bay",
  label: "Roll within the bay",
  variants(project, extras) {
    const out: MoveVariant[] = [];
    for (const run of project.runs) {
      const rolled = rollInBay(project, run);
      if (!rolled) continue;
      const next = clone(project);
      const drain = next.runs.find((item) => item.id === run.id)!;
      drain.points = rolled.points;
      const main = next.runs.find((item) => item.id === "main-drain");
      if (main) insertTie(main, last(rolled.points));
      pinJoints(next, drain);
      const names = feeds(project, run).names;
      const who = names.join(" and ") || run.name;
      const cleaned = reachesDrain(next, drain) ? clearReached(extras, project, run) : extras;
      const why = rolled.rolled
        ? `${who} shifts sideways with two 45s inside one joist bay, then runs with the joists to the main. The offset does not enter the joist.`
        : `${who} stays in the main's joist bay and runs with the joists to the main.`;
      out.push({
        project: next,
        extras: cleaned,
        why,
      });
    }
    return out;
  },
};

/** Rebuild an arm so it runs in the studs and tees into each riser it meets, instead of detouring into the room. */
function joinInWall(project: Project, run: RunSpec): Vec3[] | null {
  if (run.service !== "drain" || run.id === "main-drain" || run.points.length < 2) return null;
  const target = last(run.points);
  if (!inStudWall(project, target) || target.y < plateTop(project)) return null;
  const start = run.points[0];
  const spacing: "x" | "z" = "x";
  if (Math.abs(target.x - start.x) < 1) return null;
  const slope = project.slopeInPerFt;
  const points: Vec3[] = [{ ...start }];
  if (Math.abs(start.z - target.z) > 0.45) {
    const leg = Math.abs(start.z - target.z);
    const dir = Math.sign(target.x - start.x) || 1;
    const knee = v(start.x + dir * leg, start.y - ((leg * Math.SQRT2) / 12) * slope, target.z);
    if (Math.abs(knee.x - target.x) > 0.4) points.push(knee);
  }
  let cursor = last(points);
  const stations = riserStations(project, run.id, cursor.x, target.x, cursor.y, target.y, target.z, spacing);
  for (const at of stations) {
    const step = Math.abs(at - cursor.x);
    const tee = v(at, cursor.y - (step / 12) * slope, target.z);
    if (dist(cursor, tee) > 0.35) points.push(tee);
    cursor = last(points);
  }
  if (dist(cursor, target) > 0.35) points.push({ ...target });
  if (points.length < 3) return null;
  if (climbs(points) || badSegments(points) || wideHorizontalTurn(points)) return null;
  const issues = framingIssues(project, points, run.size, [points[0]]);
  if (issues.some((issue) => issue.kind === "diagonal" || issue.kind === "outside")) return null;
  const proud = run.points.some((point, index) => index > 0 && index < run.points.length - 1 && point.y > project.floor.topIn && point.z > project.wall.faceIn + wallThickness(project.wall) + 0.5);
  const analysis = analyze(project);
  const crossing = analysis.crossings.some((hit) => hit.status === "fail" && (hit.aRunId === run.id || hit.bRunId === run.id));
  if (!proud && !crossing) return null;
  return points;
}

const joinRiser: Move = {
  id: "join-riser",
  label: "Join the riser",
  variants(project, extras) {
    const out: MoveVariant[] = [];
    for (const run of project.runs) {
      const joined = joinInWall(project, run);
      if (!joined) continue;
      const next = clone(project);
      const drain = next.runs.find((item) => item.id === run.id)!;
      drain.points = joined;
      pinJoints(next, drain);
      next.deviations = (next.deviations ?? []).filter((problem) => problem.id !== `deviation:cabinet:${run.id}`);
      const cleaned = extras.filter((problem) => problem.id !== `deviation:cabinet:${run.id}`);
      const who = feeds(project, run).names.join(" and ") || run.name;
      out.push({
        project: next,
        extras: cleaned,
        why: `${who} runs in the studs and tees into the riser it meets. The arm does not cross that riser and does not detour into the room.`,
      });
    }
    return out;
  },
};

/**
 * Cut one stud where a horizontal pipe's bore is over the limit. A flat header
 * and two cripples replace that segment so the pipe crosses the line in the opening.
 * Dearer than a nail-plated bore, cheaper than furring the wall.
 */
const reframeStud: Move = {
  id: "reframe-stud",
  label: "Reframe a stud",
  variants(project, extras) {
    const out: MoveVariant[] = [];
    let holes: { memberKind: string; status: string; notes: string[]; memberLabel: string; runId: string; center: Vec3; diameterIn: number }[] = [];
    try {
      holes = analyze(project).holes;
    } catch {
      return out;
    }
    const groups = new Map<number, { at: number; y0: number; y1: number }>();
    for (const hole of holes) {
      if (hole.memberKind !== "stud" || (hole.status !== "fail" && hole.status !== "deviation")) continue;
      const over = hole.status === "fail" || hole.notes.some((note) => /60%|does not fit|5\/8|inside the/i.test(note));
      if (!over) continue;
      const run = project.runs.find((item) => item.id === hole.runId);
      if (!run) continue;
      const crosses = run.points.some((point, index) => {
        if (index === 0) return false;
        const prev = run.points[index - 1];
        const flat = Math.abs(point.y - prev.y) < 2 && Math.abs(point.x - prev.x) > 1;
        const atHole = Math.min(prev.y, point.y) - 1 <= hole.center.y && hole.center.y <= Math.max(prev.y, point.y) + 1;
        return flat && atHole && Math.min(prev.x, point.x) - 1 <= hole.center.x && hole.center.x <= Math.max(prev.x, point.x) + 1;
      });
      if (!crosses) continue;
      const marked = /@\s*(-?\d+(?:\.\d+)?)/.exec(hole.memberLabel);
      const studAt = marked ? Number(marked[1]) : hole.center.x;
      const key = Math.round(studAt);
      if ((project.reframes ?? []).some((item) => Math.abs(item.at - studAt) < 0.8)) continue;
      const radius = hole.diameterIn / 2;
      const y0 = hole.center.y - radius - 0.35;
      const y1 = hole.center.y + radius + 0.35;
      const have = groups.get(key);
      if (!have) groups.set(key, { at: studAt, y0, y1 });
      else {
        have.y0 = Math.min(have.y0, y0);
        have.y1 = Math.max(have.y1, y1);
      }
    }
    for (const [key, opening] of groups) {
      const next = clone(project);
      next.reframes = [...(next.reframes ?? []), { id: `reframe-${key}`, at: opening.at, y0: opening.y0, y1: opening.y1 }];
      const message = `Reframe stud at x=${key}: header plus 2 cripples.`;
      const deviation: PlannerProblem = { id: `reframe:${key}`, severity: "deviation", message, sectionId: "wall" };
      out.push({
        project: next,
        extras: [...extras.filter((problem) => problem.id !== deviation.id), deviation],
        why: `${message} The pipe crosses that stud line through the opening instead of a bore past the limit.`,
      });
    }
    return out;
  },
};

function clashCount(project: Project): number {
  return analyze(project).crossings.filter((crossing) => crossing.status === "fail").length;
}

function runIsVertical(run: RunSpec): boolean {
  return run.points.every((point, index) => index === 0 || planLen(run.points[index - 1], point) < 0.45);
}

/** A 45° jog, then the rest on one axis. A square corner is wider than the fittings allow. */
function bridgeAxis(from: Vec3, to: Vec3, slope: number): Vec3 | null {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const step = Math.min(Math.abs(dx), Math.abs(dz));
  if (step < 0.8) return null;
  const mid = v(from.x + Math.sign(dx) * step, from.y, from.z + Math.sign(dz) * step);
  mid.y = from.y - (Math.hypot(step, step) / 12) * slope;
  if (classifySegment(from, mid) === "diagonal" || classifySegment(mid, to) === "diagonal") return null;
  return mid;
}

/**
 * Slide the below-floor run off a parallel pipe, staying in the same joist bay.
 * Entry and exit use an axis jog so the new line does not land on the pipe it is leaving.
 */
function offsetAside(project: Project, points: Vec3[], at: Vec3, dx: number): Vec3[] | null {
  const floor = project.floor.topIn;
  const centers = joistCenters(project.floor);
  const half = joistThickness(project.floor) / 2 + 0.35;
  const x1 = at.x + dx;
  let inBay = false;
  for (let i = 0; i < centers.length - 1; i++) {
    const low = centers[i] + half;
    const high = centers[i + 1] - half;
    if (at.x >= low - 0.2 && at.x <= high + 0.2 && x1 >= low && x1 <= high) inBay = true;
  }
  if (!inBay) return null;
  const onLine = points.map(
    (point, index) =>
      index > 0 && index < points.length - 1 && point.y < floor + 0.3 && Math.abs(point.x - at.x) < 1.6,
  );
  if (!onLine.some(Boolean)) return null;
  const out: Vec3[] = [];
  const slope = project.slopeInPerFt;
  for (let i = 0; i < points.length; i++) {
    const target = onLine[i] ? v(points[i].x + dx, points[i].y, points[i].z) : { ...points[i] };
    const prev = out[out.length - 1];
    if (prev && classifySegment(prev, target) === "diagonal") {
      const mid = bridgeAxis(prev, target, slope);
      if (!mid || dist(prev, mid) < 0.4) return null;
      out.push(mid);
      if (classifySegment(mid, target) === "diagonal") return null;
    }
    if (!out.length || dist(last(out), target) > 0.3) out.push(target);
  }
  if (badSegments(out) || climbs(out) || sharpTurns(out)) return null;
  return dedupePoints(out);
}

/** Drop a below-floor run at the crossing. A vertical pop into a stack is not a climb. */
function lowerNear(project: Project, runId: string, at: Vec3, drop: number): boolean {
  const run = project.runs.find((item) => item.id === runId);
  if (!run || drop < 0.05) return false;
  const limit = project.floor.topIn - joistDepth(project.floor) + hubOutsideDiameter(run.size) / 2 + 0.2;
  const chosen: number[] = [];
  for (let i = 1; i < run.points.length; i++) {
    const point = run.points[i];
    if (point.y >= project.floor.topIn) continue;
    if (Math.hypot(point.x - at.x, point.z - at.z) > 42) continue;
    if (point.y - drop < limit) return false;
    const next = run.points[i + 1];
    if (next && Math.hypot(next.x - at.x, next.z - at.z) > 42 && planLen(point, next) > 1 && next.y + 0.25 > point.y - drop) continue;
    chosen.push(i);
  }
  if (!chosen.length) return false;
  for (const index of chosen) run.points[index].y -= drop;
  return !badSegments(run.points) && !climbs(run.points);
}

/** Pull failing pipes apart. A branch that merely ends on its host is left alone. */
/** A repair may not give a joist-forbidden run a bore it did not already have. */
function addedJoistBore(before: Project, after: Project): boolean {
  return after.runs.some((run) => {
    if (!joistBlocked(after, run)) return false;
    const prior = before.runs.find((item) => item.id === run.id);
    return !prior || !joistBlocked(before, prior);
  });
}

export function clearPipeClashes(project: Project): void {
  for (let pass = 0; pass < 8; pass++) {
    const hits = analyze(project).crossings.filter((crossing) => crossing.status === "fail");
    if (!hits.length) return;
    const hit = hits.reduce((best, item) => (item.surfaceClearanceIn < best.surfaceClearanceIn ? item : best));
    const runA = project.runs.find((run) => run.id === hit.aRunId);
    const runB = project.runs.find((run) => run.id === hit.bRunId);
    if (!runA || !runB) return;
    const need = project.pipeClearanceIn - hit.surfaceClearanceIn + 0.1;
    if (need <= 0.05) return;
    const before = hits.length;
    const keep = (next: Project) => {
      if (rejected(next) || clashCount(next) >= before || addedJoistBore(project, next)) return false;
      project.runs = next.runs;
      project.fixtures = next.fixtures;
      project.deviations = next.deviations;
      return true;
    };
    const vertical = [runA, runB].find((run) => runIsVertical(run));
    const horizontal = vertical ? (vertical.id === runA.id ? runB : runA) : undefined;
    if (vertical && horizontal) {
      const spot = shiftVertical(project, vertical);
      if (spot) {
        const next = clone(project);
        const moved = next.runs.find((run) => run.id === vertical.id);
        if (moved) {
          const from = { ...moved.points[0] };
          for (const point of moved.points) point.x = spot.x;
          for (const run of next.runs) {
            if (run.id === moved.id) continue;
            for (const point of run.points) {
              if (dist(point, from) < 0.8) point.x = spot.x;
            }
          }
          if (keep(next)) continue;
        }
      }
      const dropped = clone(project);
      if (lowerNear(dropped, horizontal.id, hit.point, need) && keep(dropped)) continue;
    }
    const drains = [runA, runB].filter((run) => run.service === "drain" && run.id !== "main-drain" && !runIsVertical(run));
    if (drains.length) {
      const floor = project.floor.topIn;
      const onClash = (run: RunSpec) =>
        run.points.some((point, index) => index > 0 && point.y < floor + 0.3 && Math.abs(point.x - hit.point.x) < 1.6);
      const smaller = drains.reduce((a, b) => (a.size <= b.size ? a : b));
      const lined = drains.filter(onClash);
      const toShift = lined.includes(smaller) ? smaller : lined[0];
      let shifted = false;
      if (toShift) {
        for (const dx of [need + 0.6, -(need + 0.6), need + 1.4, -(need + 1.4)]) {
          const next = clone(project);
          const run = next.runs.find((item) => item.id === toShift.id);
          if (!run) continue;
          const points = offsetAside(project, run.points, hit.point, dx);
          if (!points) continue;
          run.points = points;
          if (keep(next)) {
            shifted = true;
            break;
          }
        }
      }
      if (shifted) continue;
      const dropped = clone(project);
      if (lowerNear(dropped, smaller.id, hit.point, need) && keep(dropped)) continue;
    }
    return;
  }
}

const raiseOverBlocking: Move = {
  id: "raise-over-blocking",
  label: "Raise the run over blocking",
  variants(project, extras) {
    if (!activeObstacles(project).length) return [];
    let built: ReturnType<typeof analyze>["built"] = [];
    try {
      built = analyze(project).built;
    } catch {
      return [];
    }
    const clashes = obstaclePassages(project, built, (run) => barrelRadius(run.spec.size)).filter(
      (passage) => passage.marginIn < -0.05 && passage.runId !== "main-drain",
    );
    if (!clashes.length) return [];
    const next = clone(project);
    if (!liftOverObstacles(next) || rejected(next)) return [];
    const after = analyze(next);
    const left = obstaclePassages(next, after.built, (run) => barrelRadius(run.spec.size)).filter(
      (passage) => passage.marginIn < -0.05 && passage.runId !== "main-drain",
    );
    if (left.length) return [];
    return [
      {
        project: next,
        extras,
        why: "The drain stays above the blocking, and the run downstream of it is lifted with that crossing so it does not fall back through the piece.",
      },
    ];
  },
};

const removeBlocking: Move = {
  id: "remove-blocking",
  label: "Remove blocking",
  variants(project, extras) {
    const removable = activeObstacles(project).filter((item) => item.removable);
    if (!removable.length) return [];
    let built: ReturnType<typeof analyze>["built"] = [];
    try {
      built = analyze(project).built;
    } catch {
      return [];
    }
    const clashes = obstaclePassages(project, built, (run) => barrelRadius(run.spec.size)).filter(
      (passage) => passage.marginIn < -0.05 && removable.some((item) => item.sourceId === passage.sourceId),
    );
    if (!clashes.length) return [];
    const next = clone(project);
    const ids = new Set(removable.map((item) => item.sourceId));
    next.obstacles = (next.obstacles ?? []).map((item) => (ids.has(item.sourceId) ? { ...item, removed: true } : item));
    const note: PlannerProblem = {
      id: "deviation:obstacle:removed",
      severity: "deviation",
      message: "Structural change: blocking removed or relocated.",
      sectionId: "joists",
    };
    next.deviations = [...(next.deviations ?? []).filter((problem) => problem.id !== note.id), note];
    if (rejected(next)) return [];
    return [
      {
        project: next,
        extras,
        why: "Structural change: blocking removed or relocated. The pipe may sit lower, and the downstream run still has to hold its slope to the main.",
      },
    ];
  },
};

const clearClash: Move = {
  id: "clear-clash",
  label: "Separate crossing pipes",
  variants(project, extras) {
    const before = analyze(project).crossings.filter((crossing) => crossing.status === "fail").length;
    if (!before) return [];
    const next = clone(project);
    seatPassingVents(next);
    clearPipeClashes(next);
    const after = analyze(next).crossings.filter((crossing) => crossing.status === "fail").length;
    if (after >= before || rejected(next) || addedJoistBore(project, next)) return [];
    return [
      {
        project: next,
        extras,
        why: "A pipe that ran through another pipe is taken off it instead. The outsides meet only at the fitting, with the pipe diameters and the layout gap between them everywhere else.",
      },
    ];
  },
};

const useExistingHoles: Move = {
  id: "use-existing-holes",
  label: "Use an existing hole",
  variants: (project, extras) => {
    const next = clone(project);
    if (!steerOntoExistingHoles(next)) return [];
    return [
      {
        project: next,
        extras,
        why: "The drain crosses the joists through holes that are already drilled. Those bores cost nothing, and a new hole is not cut where an old one fits.",
      },
    ];
  },
};

/**
 * A rise station in the stack's stud bay.
 * It sits off the stack centerline far enough that the two pipes clear, and 1" off each stud face.
 */
function stackBayRiseX(project: Project, size: Nominal): number | null {
  const air = project.runs.find((run) => run.id === "air-stack");
  if (!air?.points.length) return null;
  const stackX = air.points[0].x;
  const centers = studCenters(project.wall).slice().sort((a, b) => a - b);
  let left = centers[0] ?? stackX - 8;
  let right = centers[centers.length - 1] ?? stackX + 8;
  for (let i = 0; i < centers.length - 1; i++) {
    if (stackX >= centers[i] - 0.01 && stackX <= centers[i + 1] + 0.01) {
      left = centers[i];
      right = centers[i + 1];
      break;
    }
  }
  const radius = PIPE_OD[size] / 2;
  const clear = project.constraints?.minPipeToStudClearanceIn ?? 1;
  const low = left + 0.75 + radius + clear;
  const high = right - 0.75 - radius - clear;
  if (!(high > low)) return null;
  const wallZ = cavityCenterZ(project, size);
  const need = PIPE_OD[air.size] / 2 + radius + (project.pipeClearanceIn ?? 0.25) + 0.2;
  const dz = Math.abs(wallZ - air.points[0].z);
  const dx = dz >= need ? 0 : Math.sqrt(Math.max(0, need * need - dz * dz));
  const choices = [stackX + dx, stackX - dx, stackX].filter((x) => x >= low - 1e-6 && x <= high + 1e-6);
  if (!choices.length) return Math.min(high, Math.max(low, stackX));
  choices.sort((a, b) => Math.abs(a - stackX) - Math.abs(b - stackX));
  return choices[0];
}

function bayName(project: Project, x: number): string {
  const centers = studCenters(project.wall).slice().sort((a, b) => a - b);
  for (let i = 0; i < centers.length - 1; i++) {
    if (x >= centers[i] - 0.2 && x <= centers[i + 1] + 0.2) {
      return `the bay between stud ${i + 1} @ ${centers[i]}" and stud ${i + 2} @ ${centers[i + 1]}"`;
    }
  }
  return `x ${x.toFixed(1)}"`;
}

function ventCrossesStud(project: Project, run: RunSpec): boolean {
  for (let i = 1; i < run.points.length; i++) {
    const a = run.points[i - 1];
    const b = run.points[i];
    if (Math.abs(b.y - a.y) > planLen(a, b)) continue;
    const lo = Math.min(a.x, b.x);
    const hi = Math.max(a.x, b.x);
    if (studCenters(project.wall).some((center) => center > lo + 0.5 && center < hi - 0.5)) return true;
  }
  return false;
}

function walked(points: Vec3[], target: Vec3): number {
  let best = Infinity;
  let at = 0;
  let along = 0;
  for (let i = 1; i < points.length; i++) {
    const step = dist(points[i - 1], points[i]);
    const prox = segmentProximity(points[i - 1], points[i], target, target);
    if (prox.gap < best) {
      best = prox.gap;
      at = along + Math.min(step, dist(points[i - 1], prox.pointA));
    }
    along += step;
  }
  return best > 1.5 ? along : at;
}

/** A point on the drain, past the trap minimum and inside the maximum, as close to the wall as the arm allows. */
function takeoffOn(drain: RunSpec, fixture: FixtureSpec | undefined): Vec3 | null {
  if (drain.points.length < 2) return null;
  const size = drain.size;
  const min = fixture && fixture.kind !== "water-closet" ? UPC_TRAP_ARM.minIn[size] : 0;
  const max = fixture ? (fixture.kind === "water-closet" ? UPC_TRAP_ARM.waterClosetMaxIn : UPC_TRAP_ARM.maxIn[size]) : 120;
  const origin = drain.armFrom ?? drain.points[0];
  const start = walked(drain.points, origin);
  let best: Vec3 | null = null;
  let bestZ = Infinity;
  let along = 0;
  const consider = (point: Vec3, at: number) => {
    const developed = at - start;
    if (developed < min - 0.05 || developed > max + 0.2) return;
    const z = point.z;
    if (z < bestZ - 0.3) {
      bestZ = z;
      best = point;
    }
  };
  consider(drain.points[0], 0);
  for (let i = 1; i < drain.points.length; i++) {
    const step = dist(drain.points[i - 1], drain.points[i]);
    const need = start + min + 0.6;
    if (along < need && along + step >= need) {
      const t = (need - along) / Math.max(step, 1e-6);
      consider(lerp(drain.points[i - 1], drain.points[i], Math.min(1, Math.max(0, t))), need);
    }
    along += step;
    consider(drain.points[i], along);
  }
  return best;
}

function chainServesDrain(project: Project, run: RunSpec): boolean {
  const seen = new Set<string>();
  const queue: RunSpec[] = [run];
  while (queue.length) {
    const current = queue.shift();
    if (!current || seen.has(current.id)) continue;
    seen.add(current.id);
    if (ventEndpointKind(project, current, current.points[0]) === "drain") return true;
    if (ventEndpointKind(project, current, current.points[current.points.length - 1]) === "drain") return true;
    for (const other of project.runs) {
      if (other.service !== "vent" || other.id === "air-stack" || seen.has(other.id)) continue;
      const touch =
        gapTo(other.points, current.points[0]) <= 1.5 || gapTo(other.points, current.points[current.points.length - 1]) <= 1.5;
      if (touch) queue.push(other);
    }
  }
  return false;
}

/** This branch never starts on a drain, but a vent it touches does. It is a spare. */
function redundantSpur(project: Project, run: RunSpec): boolean {
  if (run.points.length < 2) return false;
  if (ventEndpointKind(project, run, run.points[0]) === "drain") return false;
  return chainServesDrain(project, run);
}

function riseOffDrain(project: Project, vent: RunSpec, drain: RunSpec, fixture: FixtureSpec | undefined): Vec3[] | null {
  const takeoff = takeoffOn(drain, fixture);
  if (!takeoff) return null;
  const air = project.runs.find((run) => run.id === "air-stack");
  if (!air?.points.length) return null;
  const wallZ = cavityCenterZ(project, vent.size);
  const points: Vec3[] = [{ ...takeoff }];
  let here = { ...takeoff };
  if (here.y < -1.5) {
    here = v(here.x, 0, here.z);
    points.push({ ...here });
  }
  const plan = Math.abs(wallZ - here.z);
  if (plan > 0.8) {
    const dir = Math.sign(wallZ - here.z) || -1;
    here = v(here.x, here.y + plan, here.z + dir * plan);
    points.push({ ...here });
  }
  const rim = (fixture?.floodRimIn ?? vent.search?.floodRimIn ?? 0) + 6;
  if (here.y < rim - 0.1) {
    here = v(here.x, rim, here.z);
    points.push({ ...here });
  }
  const clearX = stackBayRiseX(project, vent.size);
  const bayX = clearX == null ? here.x : nearestClearX(project, here.x, vent.size);
  if (Math.abs(bayX - here.x) > 0.4) {
    here = v(bayX, here.y, here.z);
    points.push({ ...here });
  }
  const stackX = air.points[0].x;
  const stackZ = air.points[0].z;
  const finishX = clearX ?? stackX;
  if (Math.abs(finishX - here.x) > 0.4) {
    here = v(finishX, here.y, here.z);
    points.push({ ...here });
  }
  if (Math.abs(stackX - here.x) > 0.3) {
    here = v(stackX, here.y, here.z);
    points.push({ ...here });
  }
  if (Math.abs(stackZ - here.z) > 0.3) points.push(v(here.x, here.y, stackZ));
  if (badSegments(points, project)) return null;
  return points;
}

function nearestClearX(project: Project, x: number, size: Nominal): number {
  const centers = studCenters(project.wall).slice().sort((a, b) => a - b);
  const radius = PIPE_OD[size] / 2;
  const clear = project.constraints?.minPipeToStudClearanceIn ?? 1;
  let left = x - 8;
  let right = x + 8;
  for (let i = 0; i < centers.length - 1; i++) {
    if (x >= centers[i] - 0.01 && x <= centers[i + 1] + 0.01) {
      left = centers[i];
      right = centers[i + 1];
      break;
    }
  }
  const low = left + 0.75 + radius + clear;
  const high = right - 0.75 - radius - clear;
  if (!(high > low)) return x;
  return Math.min(high, Math.max(low, x));
}

function drainTouched(project: Project, vent: RunSpec): RunSpec | undefined {
  return project.runs.find(
    (run) => run.service === "drain" && run.points.length >= 2 && gapTo(run.points, vent.points[0]) <= 1.5,
  );
}

/**
 * Drop a vent that ends in the air when the chain it joins already starts on a drain.
 * Otherwise pick the open vent up at the trap and carry it to the stack.
 */
const seatVents: Move = {
  id: "seat-vents",
  label: "Seat a vent on its trap and the stack",
  variants(project, extras) {
    if (!openVentEnds(project).length) return [];
    const next = clone(project);
    const notes: string[] = [];
    for (const item of openVentEnds(next)) {
      const run = next.runs.find((candidate) => candidate.id === item.id);
      if (!run || !redundantSpur(next, run)) continue;
      next.runs = next.runs.filter((candidate) => candidate.id !== run.id);
      notes.push(`Dropped ${run.name}. It does not start on a drain, and the vent it joins already does.`);
    }
    const pending = openVentEnds(next).slice().sort((a, b) => {
      const gap = (id: string) => {
        const run = next.runs.find((candidate) => candidate.id === id);
        if (!run) return Infinity;
        let best = Infinity;
        for (const fixture of next.fixtures) {
          const drain = next.runs.find((candidate) => candidate.id === fixture.drainRunId);
          if (drain) best = Math.min(best, gapTo(drain.points, run.points[0]));
        }
        return best;
      };
      return gap(a.id) - gap(b.id);
    });
    for (const item of pending) {
      const run = next.runs.find((candidate) => candidate.id === item.id);
      if (!run || item.start === "drain") continue;
      const fixture = next.fixtures.find((candidate) => candidate.ventRunId === run.id);
      const drain = fixture
        ? next.runs.find((candidate) => candidate.id === fixture.drainRunId)
        : next.runs.find((candidate) => candidate.service === "drain" && candidate.id !== "main-drain" && gapTo(candidate.points, run.points[0]) < 48);
      if (!drain) continue;
      const points = riseOffDrain(next, run, drain, fixture);
      if (!points) continue;
      const trial = clone(next);
      const target = trial.runs.find((candidate) => candidate.id === run.id);
      if (!target) continue;
      target.points = points;
      const owned = fixture ? trial.fixtures.find((candidate) => candidate.id === fixture.id) : undefined;
      if (owned && owned.drainRunId === drain.id) {
        owned.ventRunId = run.id;
        owned.ventTie = { ...points[0] };
      }
      for (const extra of openVentEnds(trial)) {
        if (extra.id === run.id || extra.start === "drain") continue;
        for (const candidate of trial.fixtures) {
          if (candidate.ventRunId === extra.id) candidate.ventRunId = run.id;
        }
        trial.runs = trial.runs.filter((candidate) => candidate.id !== extra.id);
      }
      if (rejected(trial) || openVentEnds(trial).some((end) => end.id === run.id)) continue;
      next.runs = trial.runs;
      next.fixtures = trial.fixtures;
      const end = points[points.length - 1];
      notes.push(`${run.name} now starts on ${drain.name} and ties at ${end.y.toFixed(1)}" above the floor in ${bayName(next, end.x)}.`);
    }
    if (!notes.length || rejected(next)) return [];
    return [{ project: next, extras, why: notes.join(" ") }];
  },
};

/** The drain this vent starts on, or the next drain downstream, when that one runs below the plate. */
function hostBelowPlate(project: Project, vent: RunSpec): RunSpec | undefined {
  const touched = drainTouched(project, vent);
  const floor = project.floor.topIn;
  const below = (run: RunSpec | undefined) => Boolean(run?.points.some((point) => point.y < floor - 0.2));
  if (below(touched)) return touched;
  if (!touched) return undefined;
  const end = touched.points[touched.points.length - 1];
  return project.runs.find((run) => run.service === "drain" && run.id !== touched.id && below(run) && gapTo(run.points, end) <= 1.5);
}

/** Move a vent's rise into the stack's stud bay and tie with a short offset, when that beats a stud-bored horizontal. */
const riseInStackBay: Move = {
  id: "rise-in-stack-bay",
  label: "Rise in the stack bay",
  variants(project, extras) {
    const air = project.runs.find((run) => run.id === "air-stack");
    if (!air?.points.length) return [];
    const variants: MoveVariant[] = [];
    for (const vent of project.runs) {
      if (vent.service !== "vent" || vent.id === "air-stack" || vent.points.length < 2) continue;
      if (ventEndpointKind(project, vent, vent.points[vent.points.length - 1]) !== "stack") continue;
      if (!ventCrossesStud(project, vent)) continue;
      const hostId = hostBelowPlate(project, vent)?.id;
      if (!hostId) {
        console.log("no host", vent.name);
        continue;
      }
      const riseX = stackBayRiseX(project, vent.size);
      if (riseX == null) continue;
      const next = clone(project);
      const moved = next.runs.find((run) => run.id === vent.id);
      const host = next.runs.find((run) => run.id === hostId);
      if (!moved || !host) continue;
      const parked = jogDrainToBay(project, host, riseX);
      if (!parked) {
        console.log("no jog", vent.name, "host", host.name, "riseX", riseX);
        continue;
      }
      const sharing = next.fixtures.filter((fixture) => fixture.ventRunId === vent.id);
      const rim = sharing.length ? Math.max(...sharing.map((fixture) => fixture.floodRimIn)) + 6 : (moved.search?.floodRimIn ?? 0) + 6;
      const tieY = Math.max(rim, ...moved.points.map((point) => point.y));
      const points: Vec3[] = [v(parked.x, parked.y, parked.z)];
      let here = points[0];
      if (tieY > here.y + 0.3) {
        here = v(riseX, tieY, parked.z);
        points.push({ ...here });
      }
      if (Math.abs(air.points[0].x - here.x) > 0.3) {
        here = v(air.points[0].x, here.y, here.z);
        points.push({ ...here });
      }
      if (Math.abs(air.points[0].z - here.z) > 0.3) points.push(v(air.points[0].x, here.y, air.points[0].z));
      if (badSegments(points, project) || ventMisplaced(next, { ...moved, points })) {
        console.log("bad vent", vent.name, badSegments(points, project), ventMisplaced(next, { ...moved, points }));
        continue;
      }
      moved.points = points;
      for (const fixture of sharing) {
        const drain = next.runs.find((run) => run.id === fixture.drainRunId);
        if (!drain) continue;
        fixture.ventTie = gapTo(drain.points, parked) <= 1.5 ? { ...parked } : { ...drain.points[drain.points.length - 1] };
      }
      if (rejected(next)) {
        console.log("rejected", vent.name);
        continue;
      }
      console.log("offered", vent.name, "riseX", riseX);
      const end = points[points.length - 1];
      variants.push({
        project: next,
        extras,
        why: `${vent.name} rises in ${bayName(project, riseX)} and ties at ${end.y.toFixed(1)}" above the floor, instead of a horizontal vent through the studs.`,
      });
    }
    return variants;
  },
};

/**
 * Slide a below-plate drain leg sideways into the stack bay when no joist is in the way.
 * A new joist crossing is left for the score to reject. Returns the vent takeoff.
 */
function jogDrainToBay(project: Project, drain: RunSpec, riseX: number): Vec3 | null {
  const floor = project.floor.topIn;
  let index = -1;
  for (let i = 0; i < drain.points.length; i++) {
    if (drain.points[i].y < floor - 0.2) {
      index = i;
      break;
    }
  }
  if (index < 0) return null;
  const at = drain.points[index];
  if (Math.abs(at.x - riseX) <= 0.4) return { ...at };
  const joist = crossesJoist(project, at, v(riseX, at.y, at.z), drain.size);
  const fixture = project.fixtures.find((item) => item.drainRunId === drain.id);
  const allowed = project.constraints?.allowJoistPenetrations === true && fixture?.allowJoist !== false;
  if (joist && !allowed && !segmentUsesExistingHole(project, at, v(riseX, at.y, at.z), drain.size)) return null;
  const oldX = at.x;
  const jog = v(riseX, at.y, at.z);
  const points = drain.points.slice(0, index + 1);
  points.push(jog);
  for (const later of drain.points.slice(index + 1)) {
    points.push(Math.abs(later.x - oldX) < 0.4 ? v(riseX, later.y, later.z) : { ...later });
  }
  if (badSegments(points, project) || climbs(points)) return null;
  drain.points = points;
  return jog;
}

/** Last pass: a vent that still ends in the air is removed, and the fixture is left with an explicit miss. */
function dropOpenVents(project: Project): void {
  let open = openVentEnds(project);
  let guard = 0;
  while (open.length && guard < 8) {
    guard += 1;
    const ids = new Set(open.map((item) => item.id));
    project.runs = project.runs.filter((run) => !ids.has(run.id));
    for (const fixture of project.fixtures) {
      if (fixture.ventRunId && ids.has(fixture.ventRunId)) fixture.ventRunId = undefined;
    }
    open = openVentEnds(project);
  }
}

export const MOVES: Move[] = [
  wetVent,
  joinRiser,
  rollWithinBay,
  crossOver,
  useLongSweep,
  gatherAbovePlate,
  easeTurn,
  dryVentAbove,
  reframeStud,
  raiseOverBlocking,
  removeBlocking,
  clearClash,
  useExistingHoles,
  seatVents,
  riseInStackBay,
];

/** Try every move, keep a variant only when it costs less, and stop when nothing improves. */
export function searchMoves(
  project: Project,
  extras: PlannerProblem[],
  lockTopology = false,
  keep?: (project: Project) => boolean,
): PlannerProblem[] {
  // A topology generator already chose the pipes. Without a keep() check, searching would trade that idea for any cheaper plan.
  if (lockTopology && !keep) {
    project.routeMoves = [];
    project.bumpOuts = planBumpOuts(project);
    const kept = extras.filter((problem) => !/can't reach the stack without a joist penetration/i.test(problem.message));
    return [...kept, ...bayBlockNotes(project)];
  }
  const moves = lockTopology ? MOVES.filter((move) => move.id !== "wet-vent" && move.id !== "join-riser") : MOVES;
  let best = clone(project);
  let bestExtras = extras.slice();
  let bestCost = scoreProject(best, bestExtras);
  const chosen: RouteMove[] = [];
  for (let round = 0; round < 8; round++) {
    let winner: MoveVariant | undefined;
    let winnerMove: Move | undefined;
    let winnerCost = bestCost;
    for (const move of moves) {
      let variants: MoveVariant[] = [];
      try {
        variants = move.variants(best, bestExtras);
      } catch {
        variants = [];
      }
      for (const variant of variants) {
        if (keep && !keep(variant.project)) continue;
        const cost = scoreProject(variant.project, variant.extras);
        if (cost + 0.5 < winnerCost) {
          winner = variant;
          winnerMove = move;
          winnerCost = cost;
        }
      }
    }
    if (!winner || !winnerMove) break;
    best = winner.project;
    bestExtras = winner.extras;
    bestCost = winnerCost;
    chosen.push({ id: winnerMove.id, label: winnerMove.label, why: winner.why });
  }
  project.runs = best.runs;
  project.fixedRuns = best.fixedRuns;
  holdFixed(project);
  project.fixtures = best.fixtures;
  project.markers = best.markers;
  project.deviations = (best.deviations ?? []).filter((problem) => cabinetNoteStillApplies(best, problem));
  project.reframes = best.reframes;
  project.obstacles = best.obstacles;
  project.routeMoves = chosen;
  project.bumpOuts = planBumpOuts(project);
  refitReframes(project);
  dropOpenVents(project);
  const open = new Set((project.reframes ?? []).map((item) => `reframe:${Math.round(item.at)}`));
  const kept = bestExtras.filter(
    (problem) => !/can't reach the stack without a joist penetration/i.test(problem.message) && (!problem.id.startsWith("reframe:") || open.has(problem.id)),
  );
  return [...kept, ...bayBlockNotes(project)];
}

/** A cabinet note belongs to the room detour. A later move can straighten that arm and leave the note behind. */
function cabinetNoteStillApplies(project: Project, problem: PlannerProblem): boolean {
  if (!problem.id.startsWith("deviation:cabinet:")) return true;
  const run = project.runs.find((item) => item.id === problem.id.slice("deviation:cabinet:".length));
  if (!run || run.points.length < 2) return false;
  const startZ = run.points[0].z;
  return run.points.some((point, index) => index > 0 && point.z > startZ + 0.6);
}

/** Drop a reframe the later moves made unnecessary, and size the rest to the holes that remain. */
function refitReframes(project: Project): void {
  const saved = project.reframes ?? [];
  if (!saved.length) return;
  project.reframes = [];
  let holes: { memberKind: string; status: string; notes: string[]; memberLabel: string; center: Vec3; diameterIn: number }[] = [];
  try {
    holes = analyze(project).holes;
  } catch {
    project.reframes = saved;
    return;
  }
  const next = [];
  for (const reframe of saved) {
    let y0 = Infinity;
    let y1 = -Infinity;
    for (const hole of holes) {
      if (hole.memberKind !== "stud") continue;
      const marked = /@\s*(-?\d+(?:\.\d+)?)/.exec(hole.memberLabel);
      const studAt = marked ? Number(marked[1]) : hole.center.x;
      if (Math.abs(studAt - reframe.at) > 0.8) continue;
      const over = hole.status === "fail" || hole.notes.some((note) => /60%|does not fit|5\/8|inside the/i.test(note));
      if (!over) continue;
      const radius = hole.diameterIn / 2;
      y0 = Math.min(y0, hole.center.y - radius - 0.35);
      y1 = Math.max(y1, hole.center.y + radius + 0.35);
    }
    if (y1 > y0) next.push({ ...reframe, y0, y1 });
  }
  project.reframes = next;
}
