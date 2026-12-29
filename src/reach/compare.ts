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
  const { i, start } = frame(p.trap);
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
    margin: Math.min(fit.pose.gap, tail, p.trap === null ? Infinity : 1),
    error: fit.error,
    degrees: fit.degrees,
  };
}
export const compare = (session: Session, target: Target) =>
  ([45, 22.5] as const).map((a) => option(session, target, a));
