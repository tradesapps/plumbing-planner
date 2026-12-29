import { Vector3 } from "three";
import {
  build,
  frame,
  conflict,
  leg,
  MAX_GAP,
  TRAP_FACE,
  RISE,
  RAD,
  wrap,
  inletCut,
  fixedBy,
  type Target,
  type Pose,
  type Part,
} from "./model";
import { product as mul, sum, roots } from "./polynomial";
import { adopt, type Session } from "./session";

// The second center C is known. In a frame aligned with its horizontal
// bearing, the trap heading is h=(cos b,sin b,0). Project C onto h,
// then the connector's transverse component lies along C-(C·h)h.
// Require v·u=cos(a) and clear denominators with t=tan(b/2).
function headings(C: Vector3, u: Vector3, p: Pose) {
  const r = Math.hypot(C.x, C.y),
    z = C.z,
    bearing = Math.atan2(C.y, C.x);
  if (r === 0) return [];
  if (Math.hypot(u.x, u.y) < 1e-12) return [wrap(bearing / RAD)];
  const c = Math.cos(p.angle * RAD),
    s = Math.sin(p.angle * RAD);
  // With a horizontal connector its bearing is determined directly.
  // This avoids extracting repeated roots for level or tangent exits.
  if (Math.abs(z) < 1e-11) {
    const rho = Math.hypot(u.x, u.y);
    if (rho < c - 1e-12) return [];
    const delta = rho <= c + 1e-14 ? 0 : Math.acos(c / rho) / RAD;
    const yaw = Math.atan2(u.y, u.x) / RAD;
    return [yaw + delta, yaw - delta].flatMap((v) => [
      wrap(v + p.angle),
      wrap(v - p.angle),
    ]);
  }
  const x = (u.x * C.x + u.y * C.y) / r,
    y = (u.y * C.x - u.x * C.y) / r;
  const n = [1, 0, 1],
    n2 = mul(n, n);
  const dot = [x, 2 * y, -x],
    side = [y, -2 * x, -y];
  const A = sum(dot, n, -1);
  const B = sum(mul([z * u.z], n2), mul([0, -2 * r], side));
  const trans = sum(mul([z * z], n2), [0, 0, 4 * r * r]);
  const poly = sum(mul(mul(A, A), trans), mul(B, B), -(s * s) / (c * c));
  const candidates = roots(poly, -1, 1).map((t) =>
    wrap((bearing + 2 * Math.atan(t)) / RAD),
  );
  // A horizontal exit may line up with the heading itself (double root).
  if (Math.abs(u.z) < 1e-10)
    candidates.unshift(wrap(Math.atan2(u.y, u.x) / RAD));
  return candidates;
}

type Match = {
  pose: Pose;
  leadCut: number;
  connectorCut: number;
  tailCut: number | null;
  error: number;
  degrees: number;
  margin: number;
};
export function fixedExit(s: Session, target: Target) {
  const p = s.pose,
    locks = s.locks;
  if (p.trap === null) throw Error("Use a rigid trap.");
  const u = target.axis.clone().normalize(),
    f = leg(p.angle);
  if (
    !Number.isFinite(target.point.lengthSq()) ||
    !Number.isFinite(u.lengthSq()) ||
    u.lengthSq() < 0.99
  )
    throw Error("Use a finite XYZ and a nonzero direction.");
  const c = Math.cos(p.angle * RAD),
    sn = Math.sin(p.angle * RAD);
  const C = target.point.clone().addScaledVector(u, -(f + (p.tail ?? 0)));
  C.z -= RISE;
  const choices: Match[] = [];
  const held = fixedBy(locks, "trap");
  const list = held ? [p.trap] : headings(C, u, p);
  for (const trap of list) {
    const { i, side, zero } = frame(trap);
    const P = C.dot(i),
      transverse = C.clone().addScaledVector(i, -P);
    const D = transverse.length() / sn;
    const gap = D - 2 * f,
      lead = P - D * c - TRAP_FACE - f;
    if (gap < -1e-8 || gap > MAX_GAP + 1e-8 || lead <= 0 || lead > 36 + 1e-8)
      continue;
    const radial = transverse.normalize();
    const roll = wrap(Math.atan2(radial.dot(side), radial.dot(zero)) / RAD);
    const reverse = i.clone().multiplyScalar(sn).addScaledVector(radial, -c);
    const normal = i.clone().cross(radial);
    const turn = wrap(Math.atan2(u.dot(normal), u.dot(reverse)) / RAD);
    const pose: Pose = {
      ...p,
      trap,
      roll: fixedBy(locks, "first") ? p.roll : roll,
      turn: fixedBy(locks, "last") ? p.turn : turn,
      gap: fixedBy(locks, "pipe") ? p.gap : Math.min(MAX_GAP, Math.max(0, gap)),
      lead: fixedBy(locks, "lead") ? p.lead : Math.min(36, lead),
    };
    if (conflict(p, pose, locks)) continue;
    const m = build(pose),
      error = m.point.distanceTo(target.point);
    const degrees =
      Math.atan2(m.axis.clone().cross(u).length(), m.axis.dot(u)) / RAD;
    if (!(error <= 1e-7 && degrees <= 1e-6)) continue;
    // A double root may appear on both sides of a stationary point.
    // Merge only if both the heading and both cuts coincide numerically.
    const near = choices.findIndex(
      (q) =>
        Math.abs(wrap(q.pose.trap! - trap)) < 5e-6 &&
        Math.abs(q.pose.gap - pose.gap) < 5e-6 &&
        Math.abs(q.pose.lead! - pose.lead!) < 5e-6,
    );
    if (near >= 0) {
      if (choices[near].degrees + choices[near].error <= degrees + error)
        continue;
      choices.splice(near, 1);
    }
    choices.push({
      pose,
      leadCut: inletCut(pose)!,
      connectorCut: m.cut,
      tailCut: m.tailCut,
      error,
      degrees,
      margin: Math.min(pose.lead!, pose.gap),
    });
  }
  choices.sort((a, b) => b.margin - a.margin || a.pose.trap! - b.pose.trap!);
  return {
    held: held ?? null,
    choices,
    status: choices.length ? "found" : held ? "held" : "no verified fit",
  };
}
export function useFixedExit(
  s: Session,
  target: Target,
  rank: number,
  pin?: Part,
) {
  const choice = fixedExit(s, target).choices[rank - 1];
  if (!Number.isInteger(rank) || !choice)
    throw Error("Select a verified fixed-exit fit.");
  return adopt(s, choice.pose, pin);
}
