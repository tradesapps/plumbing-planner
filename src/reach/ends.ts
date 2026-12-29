import { fixedBy, leg, MAX_GAP, RAD, type Pose, type Target } from "./model";
import { option, slide, type Option } from "./compare";
import type { Session } from "./session";

// For parallel axes the translation is free. Otherwise v, the middle
// direction, lies on both bend cones. With i down and u the outlet,
// v = k(i+u) ± q*n where n is normal to their plane and v.i = v.u = cos(a).
// A positive middle length picks the sign from the target's normal component.
export function fitEnds(
  s: Session,
  target: Target,
  angle: Pose["angle"],
  station?: number,
): Option {
  const reject = (reason: string) => ({ angle, reason });
  const { point: p, axis } = target;
  if (![...p, ...axis].every(Number.isFinite) || axis.length() < 1e-9)
    return reject("Supply a point and a nonzero direction.");
  if (s.pose.trap !== null)
    return reject("Two free cuts require removing the trap.");
  const u = axis.clone().normalize(),
    sin = Math.hypot(u.x, u.y),
    cos = -u.z;
  if (cos > 0 && sin <= 1e-10) return slide(s, target, angle, station);
  if (fixedBy(s.locks, "first") && s.pose.angle !== angle)
    return reject("The first elbow is fixed.");
  if (cos < Math.cos(2 * angle * RAD) - 1e-12)
    return reject("End directions exceed the " + 2 * angle + "° bend limit.");
  if (sin < 1e-7) return reject("Nearly parallel axes · placement unresolved.");
  const c = Math.cos(angle * RAD),
    k = c / (1 + cos),
    q2 = 1 - 2 * c * k;
  if (q2 <= 1e-12)
    return reject("At the bend limit · coplanar range unresolved.");
  const transverse = (p.x * u.y - p.y * u.x) / sin;
  const distance = Math.abs(transverse) / Math.sqrt(q2);
  const f = leg(angle),
    gap = distance - 2 * f,
    eps = 1e-8;
  if (gap < -eps || gap > MAX_GAP + eps)
    return reject(
      "Required connector gap " + gap.toFixed(3) + " in outside 0–12 in.",
    );
  // P = (lead + F + kD)i + (tail + F + kD)u ± qD n.
  const axialOut = (p.x * u.x + p.y * u.y) / (sin * sin);
  const tail = axialOut - f - k * distance;
  let lead = -p.z - axialOut * cos - f - k * distance;
  if (Math.min(lead, tail) < 0.25 - eps || Math.max(lead, tail) > 36 + eps)
    return reject(
      "Outer exposures " +
        lead.toFixed(3) +
        " / " +
        tail.toFixed(3) +
        " in outside ¼–36 in.",
    );
  if (fixedBy(s.locks, "lead")) {
    const fixed = s.pose.lead;
    if (fixed === null || Math.abs(fixed - lead) > eps)
      return reject("The inlet station is fixed.");
    lead = fixed;
  }
  if (
    station !== undefined &&
    (!Number.isFinite(station) || Math.abs(station - lead) > eps)
  )
    return reject("This roll sets the inlet at " + lead.toFixed(4) + " in.");
  // Keep any pinned values bit-for-bit and verify all six end coordinates
  // with the same forward construction as the direct and sliding tools.
  lead = Math.max(0.25, Math.min(36, lead));
  return option({ ...s, pose: { ...s.pose, lead } }, target, angle);
}
