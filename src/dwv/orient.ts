import { sizeRow } from "../data/fittings";
import { len, mul, norm, segmentProximity } from "../geom";
import type { BranchRoll, Material, Vec3 } from "../types";

/** A drain branch into a horizontal host has to clear this, or the route is refused. */
export const MIN_DRAIN_ROLL = 22.5;
/** The roll the router builds first. */
export const PREFERRED_DRAIN_ROLL = 45;

/** Roll of a branch about the host, measured as how far the branch rises above horizontal. */
export const ROLL_STEPS = [0, 22.5, 45, 90] as const;

/** Nearest roll step. A fraction of a degree of drain slope stays at 0, not 22.5. */
export function snapRoll(riseDeg: number): number {
  const sign = riseDeg < -0.01 ? -1 : 1;
  const mag = Math.abs(riseDeg);
  let best: number = ROLL_STEPS[0];
  let gap = Infinity;
  for (const step of ROLL_STEPS) {
    const delta = Math.abs(mag - step);
    if (delta < gap) {
      gap = delta;
      best = step;
    }
  }
  return best === 0 ? 0 : sign * best;
}

export function orientBranch(
  hostAxis: Vec3,
  branchOut: Vec3,
  catalog: { branchDeg: number; branchIn: number; runUpIn: number; runDownIn: number },
  takeoff: BranchRoll["takeoff"],
): BranchRoll | undefined {
  if (len(hostAxis) < 0.2 || len(branchOut) < 0.2) return undefined;
  const host = norm(hostAxis);
  const branch = norm(branchOut);
  const riseDeg = (Math.asin(Math.max(-1, Math.min(1, branch.y))) * 180) / Math.PI;
  return {
    hostAxis: host,
    branchDir: branch,
    rollDeg: snapRoll(riseDeg),
    riseDeg,
    branchDeg: catalog.branchDeg,
    branchIn: catalog.branchIn,
    runUpIn: catalog.runUpIn,
    runDownIn: catalog.runDownIn,
    takeoff,
  };
}

/** Charlotte 600/601 (wye), 501 (combo), or 400/401 (sanitary tee) legs for this size label. */
export function catalogLegs(catalogId: string, sizeLabel: string, material: Material): {
  branchDeg: number;
  branchIn: number;
  runUpIn: number;
  runDownIn: number;
} {
  const branchDeg = catalogId.includes("wye") ? 45 : 90;
  const row = sizeRow(catalogId, sizeLabel, material);
  const branchIn = row?.branch ?? row?.centerToEnd ?? (branchDeg === 45 ? 4.625 : 3.5);
  const runUpIn = row?.runUp ?? row?.run ?? row?.centerToEnd ?? 4;
  const runDownIn = row?.runDown ?? row?.run ?? row?.centerToEnd ?? 1.5;
  return { branchDeg, branchIn, runUpIn, runDownIn };
}

/** Sentence for a fitting note and the on-screen callout. */
export function rollPhrase(roll: BranchRoll): string {
  const way = roll.rollDeg < 0 ? "down " : "";
  return `Rolled ${way}${Math.abs(roll.rollDeg)}° about the run. Charlotte branch ${roll.branchIn.toFixed(2)}", run ${roll.runUpIn.toFixed(2)}" / ${roll.runDownIn.toFixed(2)}".`;
}

/** Flow into the fitting along the branch, turned around so it points out along the branch. */
export function branchOutOf(approach: Vec3): Vec3 {
  return mul(norm(approach), -1);
}

const MIN_LEG_IN = 1.15;
const SLOPE_FLOOR = 0.24;

export interface Pitch {
  rollDeg: number;
  /** Set when 45° did not fit and the branch is rolled 22.5°. */
  why?: string;
}

/**
 * Point the last leg into the host at 45° when the fall is there, and at 22.5° when it is not.
 * A counted run (12" or longer) keeps at least 0.24 in/ft. A hole on the leg stays put.
 * Returns undefined when even 22.5° would climb, miss the host, or flatten that run.
 */
/**
 * Try 45°, then 22.5°. Restores the polyline when neither roll fits.
 * `accept` rejects a roll that would drill a member off square. The bend has to sit in the bay.
 */
export function commitEntryRoll(points: Vec3[], ceilingY: number, holes: Vec3[] = [], accept?: (points: Vec3[]) => boolean): Pitch | undefined {
  if (points.length < 2) return undefined;
  const held = points.map((point) => ({ ...point }));
  const restore = () => {
    points.length = 0;
    points.push(...held.map((point) => ({ ...point })));
  };
  const legal = (pitched: Pitch | undefined) => Boolean(pitched) && pitched!.rollDeg >= MIN_DRAIN_ROLL;
  const snapshot = () => points.map((point) => ({ ...point }));
  const apply = (saved: Vec3[]) => {
    points.length = 0;
    points.push(...saved.map((point) => ({ ...point })));
  };
  let pitched = pitchEntry(points, ceilingY, holes, 45);
  const steepPoints = snapshot();
  const steepOk = legal(pitched);
  const steepSquare = steepOk && (!accept || accept(points));
  if (steepSquare && pitched) return pitched;
  restore();
  const shallow = pitchEntry(points, ceilingY, holes, 22.5);
  const shallowPoints = snapshot();
  const shallowOk = legal(shallow);
  const shallowSquare = shallowOk && (!accept || accept(points));
  if (shallowSquare && shallow) {
    if (steepOk && !steepSquare) {
      return { ...shallow, why: shallow.why ?? "A 45° roll would cross framing off square, so the branch is rolled 22.5° in the bay." };
    }
    return shallow;
  }
  if (steepOk && pitched) {
    apply(steepPoints);
    return pitched;
  }
  if (shallowOk && shallow) {
    apply(shallowPoints);
    return shallow;
  }
  restore();
  return undefined;
}

export function pitchEntry(points: Vec3[], ceilingY: number, holes: Vec3[] = [], prefer: 45 | 22.5 = 45): Pitch | undefined {
  if (points.length < 2) return undefined;
  const end = points[points.length - 1];
  const prev = points[points.length - 2];
  const plan = Math.hypot(end.x - prev.x, end.z - prev.z);
  const rise = plan < 0.2 ? (prev.y > end.y + 0.4 ? 90 : 0) : (Math.atan2(prev.y - end.y, plan) * 180) / Math.PI;
  if (rise >= PREFERRED_DRAIN_ROLL - 1) return { rollDeg: snapRoll(rise) };
  if (plan < 0.2) return rise >= MIN_DRAIN_ROLL ? { rollDeg: snapRoll(rise) } : undefined;

  const room = legRoom(points, end, prev, plan, ceilingY, holes);
  if (prefer === 45) {
    const built = buildLeg(points, end, prev, plan, room, PREFERRED_DRAIN_ROLL);
    if (built) return { rollDeg: PREFERRED_DRAIN_ROLL };
  }
  if (rise >= MIN_DRAIN_ROLL - 1 && prefer === 45) return { rollDeg: snapRoll(rise), why: room.why };
  const shallow = buildLeg(points, end, prev, plan, room, MIN_DRAIN_ROLL);
  if (!shallow) return rise >= MIN_DRAIN_ROLL ? { rollDeg: snapRoll(rise), why: room.why } : undefined;
  return {
    rollDeg: MIN_DRAIN_ROLL,
    why: room.why || `The fall above the host is ${room.fall.toFixed(2)}", short of the ${MIN_LEG_IN.toFixed(2)}" a 45° leg needs, so the branch is rolled 22.5°.`,
  };
}

function legRoom(points: Vec3[], end: Vec3, prev: Vec3, plan: number, ceilingY: number, holes: Vec3[]): { fall: number; along: number; raise: number; why: string } {
  let raise = 0;
  if (points.length >= 3) {
    const prior = points[points.length - 3];
    const priorPlan = Math.hypot(prev.x - prior.x, prev.z - prior.z);
    const cap = Math.min(prior.y, ceilingY);
    if (priorPlan < 0.4) raise = Math.max(0, cap - prev.y);
    else if (priorPlan >= 12) {
      const maxPrev = prior.y - (SLOPE_FLOOR * priorPlan) / 12;
      raise = Math.max(0, Math.min(cap, maxPrev) - prev.y);
    } else raise = Math.max(0, cap - prev.y);
  }
  const holeCap = holeAlong(prev, end, holes);
  const along = Math.min(plan * 0.92, holeCap);
  const fall = Math.max(0, prev.y + raise - end.y);
  const why =
    holeCap < plan * 0.92
      ? `An existing hole leaves ${holeCap.toFixed(1)}" before the host, short of a 45° leg, so the branch is rolled 22.5°.`
      : fall < MIN_LEG_IN
        ? `The host is ${fall.toFixed(2)}" below this pipe. A 45° leg needs ${MIN_LEG_IN.toFixed(2)}" of fall, so the branch is rolled 22.5°.`
        : `A 45° roll needs more plan length than this bay has, so the branch is rolled 22.5°.`;
  return { fall, along, raise, why };
}

function holeAlong(prev: Vec3, end: Vec3, holes: Vec3[]): number {
  const plan = Math.hypot(end.x - prev.x, end.z - prev.z);
  let limit = plan;
  for (const hole of holes) {
    const prox = segmentProximity(prev, end, hole, hole);
    if (prox.gap > 1.25) continue;
    const fromEnd = Math.hypot(end.x - prox.point.x, end.z - prox.point.z);
    limit = Math.min(limit, Math.max(0, fromEnd - 1.25));
  }
  return limit;
}

function buildLeg(points: Vec3[], end: Vec3, prev: Vec3, plan: number, room: { fall: number; along: number; raise: number }, roll: number): boolean {
  const tan = Math.tan((roll * Math.PI) / 180);
  // The shortest leg that reads as this roll. A longer one spends fall the approach still needs.
  const along = MIN_LEG_IN;
  if (Math.min(room.along, room.fall / tan) + 1e-3 < along) return false;
  const sy = end.y + along * tan;
  const remain = plan - along;
  const need = remain >= 12 ? (SLOPE_FLOOR * remain) / 12 : 0;
  const minPrev = sy + need;
  if (minPrev > prev.y + room.raise + 0.02) return false;
  const ux = (end.x - prev.x) / plan;
  const uz = (end.z - prev.z) / plan;
  const start = { x: end.x - ux * along, y: sy, z: end.z - uz * along };
  if (along > plan - 0.45) {
    if (start.y > prev.y + room.raise + 0.02) return false;
    prev.x = start.x;
    prev.y = Math.max(prev.y, start.y);
    prev.z = start.z;
    return true;
  }
  if (prev.y < minPrev) prev.y = minPrev;
  points.splice(points.length - 1, 0, start);
  return true;
}

/** True when the host barrel under this point runs sideways. A stack tee is not a rolled wye. */
export function hostIsHorizontal(host: Vec3[], at: Vec3): boolean {
  if (host.length < 2) return false;
  let best = { y: 1, gap: Infinity, starts: false, dirY: 1 };
  for (let i = 1; i < host.length; i++) {
    const prox = segmentProximity(host[i - 1], host[i], at, at);
    const span = Math.hypot(host[i].x - host[i - 1].x, host[i].y - host[i - 1].y, host[i].z - host[i - 1].z) || 1;
    const dirY = (host[i].y - host[i - 1].y) / span;
    const starts = Math.hypot(host[i - 1].x - at.x, host[i - 1].y - at.y, host[i - 1].z - at.z) < 0.6;
    if (prox.gap < best.gap - 0.05) best = { y: Math.abs(dirY), gap: prox.gap, starts, dirY: Math.abs(dirY) };
    else if (prox.gap <= best.gap + 0.05 && starts) best = { y: Math.abs(dirY), gap: prox.gap, starts, dirY: Math.abs(dirY) };
  }
  return best.y < 0.45;
}
