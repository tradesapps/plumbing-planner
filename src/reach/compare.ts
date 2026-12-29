import {
  build,
  DEPTH,
  fixedBy,
  frame,
  leg,
  MAX_GAP,
  RAD,
  type Target,
  type Pose,
} from "./model";
import type { Session } from "./session";
import { solve } from "./solve";

export type Choice = {
  angle: Pose["angle"];
  pose: Pose;
  connectorCut: number;
  tailCut: number;
  leadCut?: number;
  interval?: [number, number];
  margin: number;
  error: number;
  degrees: number;
};
export type Option = Choice | { angle: Pose["angle"]; reason: string };

// Keep the inlet frame (including any trap) fixed. H = D*v + (f+t)*u,
// where u is the specified outlet direction and v.u = cos(angle).
// Projecting H perpendicular to u leaves D*sin(angle) even when the
// inlet and outlet are parallel. Recover the free cut, then replay the pose.
export function option(
  session: Session,
  target: Target,
  angle: Pose["angle"],
): Option {
  const { pose: p, locks } = session;
  const reject = (reason: string) => ({ angle, reason });
  if (fixedBy(locks, "first") && p.angle !== angle)
    return reject("The first elbow is fixed.");
  const { i, start } = frame(p.trap, p.lead);
  const u = target.axis.clone().normalize();
  if (![...u, ...target.point].every(Number.isFinite) || u.lengthSq() < 0.99)
    return reject("Check the target point and axis.");
  const f = leg(angle),
    a = angle * RAD;
  const h = target.point.clone().sub(start).addScaledVector(i, -f);
  const distance = h.clone().cross(u).length() / Math.sin(a);
  const gap = distance - 2 * f;
  const exposed = h.dot(u) - distance * Math.cos(a) - f;
  if (gap < -1e-9) return reject(`Connector short by ${(-gap).toFixed(3)} in.`);
  if (gap > MAX_GAP + 1e-9)
    return reject("Connector exceeds the 12 in gap range.");
  if (exposed <= 1e-9)
    return reject(`No exposed outlet pipe (${exposed.toFixed(3)} in).`);
  if (exposed > 36 + 1e-9) return reject("Outlet exceeds the 36 in range.");
  if (
    locks.tail !== "free" &&
    (p.tail === null || Math.abs(p.tail - exposed) > 1e-6)
  )
    return reject("The outlet pipe length is fixed.");
  const tail = locks.tail === "free" ? Math.min(36, exposed) : p.tail!;
  const fit = solve({ ...p, angle, tail }, { ...locks, trap: "pin" }, target);
  if (fit.status !== "fit")
    return reject(
      fit.reason.replace(
        "Fixed trap limits reach",
        "Fixed inlet or upstream lock limits reach",
      ),
    );
  const m = build(fit.pose);
  return {
    angle,
    pose: fit.pose,
    connectorCut: m.cut,
    tailCut: tail + DEPTH,
    leadCut: p.lead == null ? undefined : p.lead + DEPTH,
    margin: Math.min(
      fit.pose.gap,
      tail,
      p.lead ?? Infinity,
      p.trap === null ? Infinity : 1,
    ),
    error: fit.error,
    degrees: fit.degrees,
  };
}
export const compare = (session: Session, target: Target) =>
  ([45, 22.5] as const).map((a) => option(session, target, a));

// A translation along parallel end axes takes exactly the same length from
// one outer cut as it adds to the other. Intersect the two length constraints.
export function slide(
  s: Session,
  target: Target,
  angle: Pose["angle"],
  station?: number,
): Option {
  const reject = (reason: string) => ({ angle, reason });
  const { point, axis } = target;
  const dir = axis.clone().normalize();
  if (s.pose.trap !== null || Math.hypot(dir.x, dir.y, dir.z + 1) > 1e-10)
    return reject("Sliding needs parallel downward ends without a trap.");
  const f = leg(angle);
  const total =
    -point.z - 2 * f - Math.hypot(point.x, point.y) / Math.tan(angle * RAD);
  const min = 0.25,
    max = 36,
    eps = 1e-9;
  const lo = Math.max(min, total - max),
    hi = Math.min(max, total - min);
  if (lo > hi + eps)
    return reject(
      total < 2 * min
        ? "Too little room for two ¼ in ends."
        : "Outer pipes exceed the 36 in limits.",
    );
  return rangedOption(s, target, angle, lo, hi, (lo + hi) / 2, station);
}

export function rangedOption(
  s: Session,
  target: Target,
  angle: Pose["angle"],
  lo: number,
  hi: number,
  preferred: number,
  station?: number,
): Option {
  const eps = 1e-9;
  const reject = (reason: string) => ({ angle, reason });
  if (lo > hi + eps) return reject("No common range for the three cuts.");
  if (hi < lo) hi = lo;
  if (fixedBy(s.locks, "lead")) {
    const fixed = s.pose.lead;
    if (fixed === null) return reject("The pinned elbow has no inlet pipe.");
    if (fixed < lo - eps || fixed > hi + eps)
      return reject("Fixed inlet outside this range.");
    lo = hi = fixed;
  }
  if (
    station !== undefined &&
    (!Number.isFinite(station) || station < lo - eps || station > hi + eps)
  )
    return reject("Inlet outside the available range.");
  const lead = Math.max(lo, Math.min(hi, station ?? preferred));
  const fit = option({ ...s, pose: { ...s.pose, lead } }, target, angle);
  if ("reason" in fit) return fit;
  return { ...fit, interval: [lo, hi] };
}
