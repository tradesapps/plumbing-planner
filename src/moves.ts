import { analyze } from "./analyze";
import { PIPE_OD } from "./data/fittings";
import { classifySegment, crossesJoist, framingIssues } from "./envelope";
import { studCenters, wallThickness, wallTopIn } from "./framing";
import { angleDeg, dist, dot, len, lerp, norm, segmentProximity, sub, v } from "./geom";
import { furringExtra, planBumpOuts } from "./openings";
import { collectProblems } from "./problems";
import { dfuFor, UPC_703_2, UPC_TRAP_ARM } from "./rules";
import type { FixtureKind, FixtureSpec, Nominal, PlannerProblem, Project, RouteMove, RunSpec, Vec3 } from "./types";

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
const BUMP = 450;
const JOIST = 6;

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

function badSegments(points: Vec3[]): boolean {
  for (let i = 1; i < points.length; i++) {
    if (dist(points[i - 1], points[i]) < 0.2) continue;
    if (classifySegment(points[i - 1], points[i]) === "diagonal") return true;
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
      if (point.y > floor + 0.6 && (point.z < face + radius - 0.5 || point.z > face + thick - radius + 0.55)) return true;
    }
  }
  return false;
}

function joistBlocked(project: Project, run: RunSpec): boolean {
  if (run.service !== "drain" || run.id === "main-drain") return false;
  const fixtures = project.fixtures.filter((fixture) => fixture.drainRunId === run.id || fixture.ventRunId === run.id);
  const allowed = project.constraints?.allowJoistPenetrations === true && fixtures.every((fixture) => fixture.allowJoist !== false);
  if (allowed) return false;
  if (!fixtures.length && project.constraints?.allowJoistPenetrations) return false;
  for (let i = 1; i < run.points.length; i++) {
    if (crossesJoist(project, run.points[i - 1], run.points[i], run.size)) return true;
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
    if (run.points.length < 2) return true;
    if (badSegments(run.points) || (run.service === "drain" && climbs(run.points)) || ventMisplaced(project, run) || joistBlocked(project, run)) return true;
    const issues = framingIssues(project, run.points, run.size, anchorsFor(project, run), run.id === "main-drain");
    if (issues.some((issue) => issue.kind === "diagonal" || issue.kind === "outside")) return true;
  }
  return false;
}

function scoreProject(project: Project, extras: PlannerProblem[]): number {
  if (rejected(project)) return 1e12;
  project.bumpOuts = planBumpOuts(project);
  const analysis = analyze(project);
  const problems = collectProblems(project, analysis, extras);
  let cost = 0;
  for (const problem of problems) {
    if (problem.severity === "fail") cost += RED;
    else if (problem.severity === "deviation") cost += AMBER;
  }
  cost += (project.bumpOuts?.length ?? 0) * BUMP;
  cost += analysis.holes.filter((hole) => hole.memberKind === "joist").length * JOIST;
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

function layTo(project: Project, keptIn: Vec3[], target: Vec3, flow: Vec3, size: Nominal, slope: number): Vec3[] | null {
  const kept = keptIn.map((point) => ({ ...point }));
  if (kept.length < 2) return null;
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
    if (!gradeHead(body, slope) || badSegments(body) || sharpTurns(body) || climbs(body)) continue;
    const approach = sub(last(body), body[body.length - 2]);
    if (len(approach) < 0.3 || angleDeg(approach, flow) > 45.5 || dot(norm(approach), flow) <= 0) continue;
    if (framingIssues(project, body, size, [body[0]]).length) continue;
    return body;
  }
  return null;
}

function ventFor(project: Project, drain: RunSpec): RunSpec | undefined {
  return project.runs.find((run) => run.service === "vent" && run.id !== "air-stack" && run.points.length > 1 && gapTo(drain.points, run.points[0]) < 1.2);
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
    for (const fixture of project.fixtures) {
      if (!wcNeedsVent(project, fixture)) continue;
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
            out.push({
              project: next,
              extras: cleaned,
              why: `${who} already reaches the ${wc.size}" water-closet drain downstream of the closet bend at 45° or less, so that connection is the wet vent under UPC 908. The wet-vent barrel is ${nextPartner.size}", the minimum for ${carried} DFU.`,
            });
            continue;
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
        const bypass = roomBypass(project, other, vent);
        if (bypass) {
          const next = clone(project);
          next.runs.find((run) => run.id === other.id)!.points = bypass;
          out.push({
            project: next,
            extras,
            why: `${other.name} stays on the room side of the wall until it is clear of the ${vent.size}" riser, then enters on a 45°. The pipes cross with outside-diameter clearance instead of occupying the same stud.`,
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
      if (raised.points.some((point) => point.y + lift > ceiling)) continue;
      for (const point of raised.points) if (point.y > project.floor.topIn) point.y += lift;
      out.push({
        project: next,
        extras,
        why: `${vent.name} is raised ${lift.toFixed(2)}" so it crosses above ${other.name}. The outsides clear by the pipe diameters plus the layout gap.`,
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

export const MOVES: Move[] = [wetVent, crossOver, easeTurn, dryVentAbove];

/** Try every move, keep a variant only when it costs less, and stop when nothing improves. */
export function searchMoves(project: Project, extras: PlannerProblem[]): PlannerProblem[] {
  let best = clone(project);
  let bestExtras = extras.slice();
  let bestCost = scoreProject(best, bestExtras);
  const chosen: RouteMove[] = [];
  for (let round = 0; round < 8; round++) {
    let winner: MoveVariant | undefined;
    let winnerMove: Move | undefined;
    let winnerCost = bestCost;
    for (const move of MOVES) {
      let variants: MoveVariant[] = [];
      try {
        variants = move.variants(best, bestExtras);
      } catch {
        variants = [];
      }
      for (const variant of variants) {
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
  project.fixtures = best.fixtures;
  project.markers = best.markers;
  project.deviations = best.deviations;
  project.routeMoves = chosen;
  project.bumpOuts = planBumpOuts(project);
  return bestExtras;
}
