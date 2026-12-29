import {
  build,
  frame,
  inletCut,
  fixedBy,
  leg,
  MAX_GAP,
  RAD,
  type Pose,
  type Target,
} from "./model";
import { option, slide, rangedOption, type Option } from "./compare";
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
  if (s.pose.trap !== null) {
    // Express the target in the roll basis at the trap outlet face.
    // The origin excludes the link. A unit along local -Z follows the trap.
    const { i, start, side, zero } = frame(s.pose.trap, 0);
    const local = (v: Target["axis"]) =>
      v.clone().set(v.dot(zero), v.dot(side), -v.dot(i));
    const goal = { point: local(p.clone().sub(start)), axis: local(axis) };
    const fit = fitEnds(
      { ...s, pose: { ...s.pose, trap: null } },
      goal,
      angle,
      station,
    );
    if ("reason" in fit) return fit;
    const pose = { ...fit.pose, trap: s.pose.trap };
    const world = build(pose);
    const error = world.point.distanceTo(p),
      degrees = world.axis.angleTo(axis) / RAD;
    if (!(error <= 0.01 && degrees <= 0.1))
      return reject("Trap outlet replay outside tolerance.");
    return { ...fit, pose, error, degrees, leadCut: inletCut(pose) };
  }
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

  const transverse = (p.x * u.y - p.y * u.x) / sin;
  const axialOut = (p.x * u.x + p.y * u.y) / (sin * sin);
  const axialIn = -p.z - axialOut * cos;
  if (Math.abs(cos - Math.cos(2 * angle * RAD)) <= 1e-14) {
    if (Math.abs(transverse) > 1e-8)
      return reject(
        "At full turn the end lies " +
          Math.abs(transverse).toPrecision(3) +
          " in outside the bend plane.",
      );
    return fullTurn(s, target, angle, axialIn, axialOut, station);
  }
  if (q2 <= 1e-12) return reject("Near the bend limit · placement unresolved.");
  const distance = Math.abs(transverse) / Math.sqrt(q2);
  const f = leg(angle),
    gap = distance - 2 * f,
    eps = 1e-8;
  if (gap < -eps || gap > MAX_GAP + eps)
    return reject(
      "Required connector gap " + gap.toFixed(3) + " in outside 0–12 in.",
    );
  // P = (lead + F + kD)i + (tail + F + kD)u ± qD n.
  const tail = axialOut - f - k * distance;
  let lead = axialIn - f - k * distance;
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

// At twice the bend angle the bisector v = k(i+u) is unique, but
// the connector length is free. The outer cuts grow together.
function fullTurn(
  s: Session,
  t: Target,
  angle: Pose["angle"],
  axialIn: number,
  axialOut: number,
  station?: number,
) {
  const f = leg(angle),
    k = 1 / (2 * Math.cos(angle * RAD));
  const delta = axialOut - axialIn;
  // inlet = x, outlet = x + delta, connector = (atTouch - x)/k.
  const atTouch = axialIn - f - 2 * f * k;
  const lo = Math.max(0.25, 0.25 - delta, atTouch - k * MAX_GAP);
  const hi = Math.min(36, 36 - delta, atTouch);
  // At this crossing the shorter outer exposure equals the connector.
  // Clamping to the feasible interval maximizes the shortest exposure.
  const best = (atTouch - k * Math.min(0, delta)) / (1 + k);
  return rangedOption(s, t, angle, lo, hi, best, station);
}
