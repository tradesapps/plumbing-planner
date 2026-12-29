import { Vector3 } from "three";
import { build, leg, RAD, MAX_GAP } from "./model";
import { option } from "./compare";
import type { Session } from "./session";

// The first bend fixes the connector ray v. From its bend center, the
// point's transverse component comes solely from the final leg and tail.
// The direction is an output here. No stored end direction is assumed.
export function land(s: Session, xyz: number[]) {
  if (!Array.isArray(xyz) || xyz.length !== 3 || !xyz.every(Number.isFinite))
    return { reason: "Enter three finite coordinates." } as const;
  const point = new Vector3(...xyz);
  const { first, v } = build(s.pose);
  const a = s.pose.angle * RAD,
    f = leg(s.pose.angle);
  const h = point.clone().sub(first),
    along = h.dot(v);
  const transverse = h.addScaledVector(v, -along);
  const length = transverse.length() / Math.sin(a);
  const tail = length - f;
  if (!(tail >= 0.25 - 1e-9 && tail <= 36 + 1e-9))
    return {
      reason:
        "Required outlet exposure " + tail.toFixed(4) + " in outside ¼–36 in.",
    } as const;
  const distance = along - length * Math.cos(a),
    gap = distance - 2 * f;
  if (!(gap >= -1e-9 && gap <= MAX_GAP + 1e-9))
    return {
      reason:
        "Required connector exposure " +
        gap.toFixed(4) +
        " in outside 0–12 in.",
    } as const;
  const axis = transverse
    .multiplyScalar(1 / length)
    .addScaledVector(v, Math.cos(a));
  const fit = option(
    {
      ...s,
      locks: {
        ...s.locks,
        first: s.locks.first === "free" ? "pin" : s.locks.first,
      },
    },
    { point, axis },
    s.pose.angle,
  );
  if ("reason" in fit) return { reason: fit.reason } as const;
  if (fit.error > 1e-7 || fit.degrees > 1e-5)
    return { reason: "A locked piece prevents this exact landing." } as const;
  return { fit, axis: build(fit.pose).axis.toArray(), point: xyz } as const;
}
