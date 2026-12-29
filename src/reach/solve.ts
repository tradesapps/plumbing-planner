import { Vector3 as V } from "three";
import {
  build,
  conflict,
  fixedBy,
  frame,
  leg,
  LINK,
  inletExposure,
  MAX_GAP,
  RAD,
  RISE,
  TRAP_FACE,
  wrap,
} from "./model";
import type { Locks, Pose, Target } from "./model";

export type Result =
  | {
      status: "fit";
      pose: Pose;
      error: number;
      degrees: number;
      complete: boolean;
    }
  | { status: "unresolved" | "budget_exhausted"; reason: string };
const degrees = (y: number, x: number) => wrap(Math.atan2(y, x) / RAD);
const fail = (reason: string): Result => ({ status: "unresolved", reason });
export function solve(
  p: Pose,
  locks: Locks,
  target: Target,
  limit = 2,
): Result {
  const { point, axis } = target;
  if (![...point, ...axis].every(Number.isFinite) || axis.length() < 1e-9)
    return fail("Enter a finite point and nonzero outlet direction.");
  const out = axis.clone().normalize();
  const endLeg = leg(p.angle) + (p.tail ?? 0);
  const a = p.angle * RAD,
    c = Math.cos(a),
    s = Math.sin(a),
    f = leg(p.angle);
  // Strip off the two outer face legs. What remains must be a single
  // segment along the intermediate axis, at bend angle from both ends.
  let yaws: (number | null)[] = [p.trap];
  if (p.trap !== null && !fixedBy(locks, "trap")) {
    // H = K*i + D*v, i horizontal, i.v = cos(a). Solve for D first,
    // then intersect the horizontal circle with H.i = K + D*cos(a).
    const H = point.clone().addScaledVector(out, -endLeg);
    H.z -= RISE;
    const K = TRAP_FACE + (p.lead ?? LINK) + f;
    const D = Math.sqrt(Math.max(0, H.lengthSq() - K * K * s * s)) - K * c;
    const bearing = degrees(H.y, H.x),
      radius = Math.hypot(H.x, H.y);
    if (radius < 1e-8)
      return fail("Target lacks the horizontal travel required by the trap.");
    const delta =
      Math.acos(Math.max(-1, Math.min(1, (K + D * c) / radius))) / RAD;
    yaws = [wrap(bearing + delta), wrap(bearing - delta)];
  }
  let best: Extract<Result, { status: "fit" }> | undefined;
  let reason =
    "No matching pose in this family. Check the outlet axis and locks.";
  for (const yaw of yaws) {
    if (limit-- <= 0)
      return best
        ? { ...best, complete: false }
        : { status: "budget_exhausted", reason: "Pose budget exhausted." };
    const { i, start, zero, side } = frame(yaw, p.lead);
    const ray = point
      .clone()
      .sub(start)
      .addScaledVector(i, -f)
      .addScaledVector(out, -endLeg);
    const gap = ray.length() - 2 * f;
    // Do not use the replay tolerance as an allowance for negative pipe.
    if (gap < -1e-9 || gap > MAX_GAP + 1e-9) {
      reason =
        gap < 0
          ? `Gap ${gap.toFixed(3)} in · short by ${(-gap).toFixed(3)} in.`
          : `Required gap ${gap.toFixed(3)} in exceeds the ${MAX_GAP} in range.`;
      continue;
    }
    const roll = fixedBy(locks, "first")
      ? p.roll
      : degrees(ray.dot(side), ray.dot(zero));
    const radial = zero
      .clone()
      .multiplyScalar(Math.cos(roll * RAD))
      .addScaledVector(side, Math.sin(roll * RAD));
    const normal = side
      .clone()
      .multiplyScalar(Math.cos(roll * RAD))
      .addScaledVector(zero, -Math.sin(roll * RAD));
    const turn = fixedBy(locks, "last")
      ? p.turn
      : degrees(out.dot(normal), s * out.dot(i) - c * out.dot(radial));
    const pose = {
      angle: p.angle,
      trap: yaw,
      lead: inletExposure(p),
      tail: p.tail,
      roll,
      turn,
      gap: fixedBy(locks, "pipe") ? p.gap : Math.max(0, Math.min(MAX_GAP, gap)),
    };
    if (conflict(p, pose, locks)) continue;
    const got = build(pose);
    const error = point.distanceTo(got.point),
      degreesOff = out.angleTo(got.axis) / RAD;
    if (error <= 0.01 && degreesOff <= 0.1 && (!best || error < best.error)) {
      best = {
        status: "fit",
        pose,
        error,
        degrees: degreesOff,
        complete: true,
      };
    } else if (!best) {
      const lock = fixedBy(locks, "trap");
      reason = `${lock ? "Fixed " + lock + " limits reach" : "Target outside this bend pair’s match tolerance"} · miss ${error.toFixed(3)} in / ${degreesOff.toFixed(2)}°.`;
    }
  }
  return best ?? fail(reason);
}
export const targetAt = (pose: Pose): Target => {
  const { point, axis } = build(pose);
  return { point, axis };
};
export const targetFrom = (xs: number[]): Target => ({
  point: new V(...xs.slice(0, 3)),
  axis: new V(...xs.slice(3, 6)),
});
