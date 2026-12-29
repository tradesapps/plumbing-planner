import { Vector3 } from "three";
import {
  build,
  frame,
  leg,
  RAD,
  wrap,
  TRAP_FACE,
  RISE,
  MAX_GAP,
  fixedBy,
  conflict,
  inletCut,
  type Target,
  type Pose,
  type Part,
} from "./model";
import { adopt, type Session } from "./session";

export type Placement = {
  pose: Pose;
  leadCut: number;
  connectorCut: number;
  tailCut: number;
  error: number;
  degrees: number;
};
type Status =
  | "held"
  | "parallel"
  | "tangent"
  | "outside angle"
  | "length limits"
  | "unverified";
export type Probe = { heading: number } & (
  { status: "found"; choice: Placement } | { status: Status }
);

function verify(
  s: Session,
  t: Target,
  heading: number,
  v: Vector3,
  lead: number,
  gap: number,
  tail: number,
): Probe {
  const { pose: p, locks } = s,
    { i, zero, side } = frame(heading),
    u = t.axis.clone().normalize();
  const a = p.angle * RAD,
    c = Math.cos(a),
    radial = v.clone().addScaledVector(i, -c).normalize();
  const normal = i.clone().cross(radial),
    reverse = i.clone().multiplyScalar(Math.sin(a)).addScaledVector(radial, -c);
  const pose: Pose = {
    ...p,
    trap: heading,
    roll: fixedBy(locks, "first")
      ? p.roll
      : wrap(Math.atan2(v.dot(side), v.dot(zero)) / RAD),
    turn: fixedBy(locks, "last")
      ? p.turn
      : wrap(Math.atan2(u.dot(normal), u.dot(reverse)) / RAD),
    lead: fixedBy(locks, "lead") ? p.lead : Math.min(36, lead),
    tail: fixedBy(locks, "tail") ? p.tail : Math.min(36, tail),
    gap: fixedBy(locks, "pipe") ? p.gap : Math.min(MAX_GAP, Math.max(0, gap)),
  };
  if (conflict(p, pose, locks)) return { heading, status: "held" };
  const m = build(pose),
    error = m.point.distanceTo(t.point),
    degrees = Math.atan2(m.axis.clone().cross(u).length(), m.axis.dot(u)) / RAD;
  if (!(error <= 1e-7 && degrees <= 1e-6))
    return { heading, status: fixedBy(locks, "lead") ? "held" : "unverified" };
  return {
    heading,
    status: "found",
    choice: {
      pose,
      leadCut: inletCut(pose)!,
      connectorCut: m.cut,
      tailCut: m.tailCut!,
      error,
      degrees,
    },
  };
}

export function threeCutsAt(s: Session, t: Target, heading: number): Probe {
  const p = s.pose;
  if (p.trap === null || p.tail === null)
    throw Error("Use a rigid trap and an outlet pipe.");
  if (!Number.isFinite(heading) || Math.abs(heading) > 180)
    throw Error("Use a heading from −180 to 180 degrees.");
  const u = t.axis.clone().normalize(),
    q = t.point.clone();
  q.z -= RISE;
  if (!Number.isFinite(q.lengthSq()) || !(u.lengthSq() > 0.99))
    throw Error("Use a finite XYZ and a nonzero direction.");
  if (fixedBy(s.locks, "trap")) {
    if (Math.abs(wrap(p.trap - heading)) > 1e-10)
      return { heading, status: "held" };
    heading = p.trap;
  }
  const h = frame(heading).i,
    d = h.dot(u),
    c = Math.cos(p.angle * RAD),
    f = leg(p.angle);
  const n = h.clone().cross(u),
    sn = n.length(),
    boundary = Math.cos(2 * p.angle * RAD);
  if (d < boundary - 1e-13) return { heading, status: "outside angle" };
  if (sn < 1e-10) return { heading, status: "parallel" };
  if (d <= boundary + 1e-13) return { heading, status: "tangent" };
  n.normalize();
  // v lies on both direction cones. The sign of q normal to (h,u)
  // picks one of the two intersections because D must be positive.
  const height = Math.sqrt((d - boundary) / (1 + d)),
    z = q.dot(n);
  const v = h
    .clone()
    .add(u)
    .multiplyScalar(c / (1 + d))
    .addScaledVector(n, z < 0 ? -height : height);
  const D = Math.abs(z) / height,
    gap = D - 2 * f;
  const r = q.addScaledVector(v, -D),
    w = n.cross(h);
  const L = r.dot(w) / sn,
    K = r.dot(h) - d * L;
  const lead = K - TRAP_FACE - f,
    tail = L - f;
  if (!(
    gap >= -1e-8 &&
    gap <= MAX_GAP + 1e-8 &&
    lead > 0 &&
    lead <= 36 + 1e-8 &&
    tail > 0 &&
    tail <= 36 + 1e-8
  ))
    return { heading, status: "length limits" };
  return verify(s, t, heading, v, lead, gap, tail);
}

export function threeCuts(
  s: Session,
  t: Target,
  step = 1,
  probes: number[] = [],
) {
  if (
    !Number.isFinite(step) ||
    step < 0.1 ||
    step > 180 ||
    !Array.isArray(probes) ||
    probes.length > 3600
  )
    throw Error("Use a 0.1–180° step and up to 3600 probes.");
  const held = fixedBy(s.locks, "trap");
  const grid = held
    ? [s.pose.trap!]
    : Array.from({ length: Math.ceil(360 / step) }, (_, i) => -180 + i * step);
  const checks = grid.map((h) => threeCutsAt(s, t, h));
  const counts: Record<string, number> = {};
  for (const r of checks) counts[r.status] = (counts[r.status] ?? 0) + 1;
  return {
    coverage: held ? "held heading" : "sampled headings only",
    step: held ? null : step,
    counts,
    choices: checks.flatMap((r) => (r.status === "found" ? [r.choice] : [])),
    probes: probes.map((h) => threeCutsAt(s, t, h)),
  };
}
export function useThreeCuts(
  s: Session,
  t: Target,
  heading: number,
  pin?: Part,
) {
  const r = threeCutsAt(s, t, heading);
  if (r.status !== "found")
    throw Error("No verified placement at this heading (" + r.status + ").");
  return adopt(s, r.choice.pose, pin);
}
