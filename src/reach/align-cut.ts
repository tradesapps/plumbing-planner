import {
  build,
  conflict,
  DEPTH,
  fixedBy,
  inletCut,
  leg,
  LINK,
  MAX_GAP,
  RAD,
  RISE,
  TRAP_FACE,
  wrap,
  type Target,
} from "./model";
import { solve } from "./solve";
import type { Choice } from "./compare";
import type { Session } from "./session";

// Lock the two cut lengths, not the placement of their free joints.
// If h is the horizontal trap direction and v the connector direction,
// the second center relative to the rise datum is C = K h + D v.
// h·v = cos(a) fixes |C|. The outlet pipe extends from C along u.
export function alignCut(s: Session, target: Target, cut: number) {
  const { pose: p, locks } = s;
  if (p.trap === null) throw Error("Add a trap first.");
  if (!Number.isFinite(cut) || cut < 2 * DEPTH || cut > 2 * DEPTH + MAX_GAP)
    throw Error("Enter a connector cut from 1.5 to 13.5 in.");
  const u = target.axis.clone().normalize();
  const q = target.point.clone();
  q.z -= RISE;
  if (
    !Number.isFinite(q.lengthSq()) ||
    !Number.isFinite(u.lengthSq()) ||
    u.lengthSq() < 0.99
  )
    throw Error("Enter XYZ and a nonzero outlet direction.");
  const choices: Choice[] = [];
  const miss = (reason: string) => ({ choices, reason });
  const gap = fixedBy(locks, "pipe") ? p.gap : cut - 2 * DEPTH;
  if (Math.abs(gap + 2 * DEPTH - cut) > 1e-9)
    return miss("The connector length is held.");
  const f = leg(p.angle),
    c = Math.cos(p.angle * RAD);
  const K = TRAP_FACE + (p.lead ?? LINK) + f,
    D = 2 * f + gap;
  const radius2 = K * K + D * D + 2 * K * D * c;
  const discriminant = radius2 - q.clone().cross(u).lengthSq();
  // The far intersection would have C·u <= 0. Both supported pairs
  // turn at most 90°, so C·u = K h·u + D cos(a) is strictly positive.
  if (discriminant < 0)
    return miss(
      "The outlet line misses the second-center sphere for this cut.",
    );
  const length = q.dot(u) - Math.sqrt(discriminant);
  if (length - f < 0.25 - 1e-9 || length - f > 36 + 1e-9)
    return miss("No matching outlet exposure in the ¼–36″ range.");
  const tail =
    locks.tail === "free" ? Math.min(36, Math.max(0.25, length - f)) : p.tail;
  if (tail === null) return miss("Outlet length is held.");
  const center = q.addScaledVector(u, -length);
  const r = Math.hypot(center.x, center.y),
    travel = K + D * c;
  if (r < travel - 1e-9)
    return miss(
      "The center requires more vertical travel than this pair allows.",
    );
  // h·C = K + D cos(a). Intersect this plane with the horizontal unit circle.
  const bearing = Math.atan2(center.y, center.x) / RAD;
  const delta = r - travel <= 1e-13 ? 0 : Math.acos(travel / r) / RAD;
  const headings = fixedBy(locks, "trap")
    ? [p.trap]
    : [wrap(bearing - delta), wrap(bearing + delta)];
  for (const trap of new Set(headings)) {
    const fit = replayAt(s, target, trap, gap, tail);
    if (fit) choices.push(fit);
  }
  return {
    choices,
    reason: choices.length
      ? ""
      : fixedBy(locks, "trap")
        ? "No verified alignment with the held parts."
        : "No verified alignment for this direction and cut.",
  };
}

// A candidate is useful only if the requested cut, original locks and
// unrounded target all survive reconstruction from the two bend rolls.
export function replayAt(
  s: Session,
  target: Target,
  trap: number,
  gap: number,
  tail: number,
  lead = s.pose.lead,
): Choice | undefined {
  const { pose: p, locks } = s;
  const u = target.axis.clone().normalize();
  const result = solve(
    { ...p, trap, tail, lead },
    { ...locks, trap: "pin" },
    target,
  );
  if (result.status !== "fit") return;
  const pose = { ...result.pose, gap };
  if (conflict(p, pose, locks)) return;
  const m = build(pose);
  const error = m.point.distanceTo(target.point);
  const degrees =
    Math.atan2(m.axis.clone().cross(u).length(), m.axis.dot(u)) / RAD;
  if (error > 1e-7 || degrees > 1e-6) return;
  return {
    pose,
    angle: p.angle,
    leadCut: inletCut(pose),
    connectorCut: m.cut,
    tailCut: m.tailCut!,
    error,
    degrees,
    margin: Math.min(tail, gap, pose.lead ?? LINK),
  };
}
