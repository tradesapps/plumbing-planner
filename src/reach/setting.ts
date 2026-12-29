import { driftExtremes } from "./trap-drift";
import { fixedBy, leg, RAD, wrap, type Target } from "./model";
import type { Session } from "./session";
import { residual } from "./aim";

type Box = { x: number; y: number; h: number; k: number; share: number };
type Miss = {
  trap?: number;
  roll: number;
  turn: number;
  distance: number;
  degrees: number;
};
export function setting(
  s: Session,
  t: Target,
  position = 1 / 16,
  direction = 1,
  first = 0.1,
  second = 0.1,
  budget = 512,
  trapError = 0,
) {
  if (
    ![position, direction, first, second, trapError].every(
      (n) => Number.isFinite(n) && n >= 0,
    ) ||
    Math.max(direction, first, second, trapError) > 180 ||
    !Number.isInteger(budget) ||
    budget < 0 ||
    budget > 8192
  )
    throw Error("Use nonnegative limits, angles up to 180° and 0–8192 checks.");
  if (
    !Number.isFinite(t.point.lengthSq()) ||
    !Number.isFinite(t.axis.lengthSq()) ||
    t.axis.length() < 1e-9
  )
    throw Error("Supply a finite point and nonzero axis.");
  const p = s.pose,
    a = p.angle * RAD,
    f = leg(p.angle),
    suffix = f + (p.tail ?? 0);
  const firstHeld = fixedBy(s.locks, "first"),
    secondHeld = fixedBy(s.locks, "last");
  if (trapError && p.trap === null)
    throw Error("Add a trap to check its heading.");
  if (fixedBy(s.locks, "trap")) trapError = 0;
  if (firstHeld) first = 0;
  if (secondHeld) second = 0;
  const u = Math.sin(2 * a),
    v = Math.sin(a);
  const R = (2 * f + p.gap) * v + suffix * u,
    S = suffix * v;
  const guard = 1e-11 * (1 + t.point.length() + suffix + p.gap + (p.lead ?? 0));
  const queue: Box[] = [{ x: 0, y: 0, h: first, k: second, share: 1 }];
  let tested = 0,
    deferred = 0,
    maxPoint = 0,
    maxChord = 0;
  const chord = 2 * Math.sin((direction * RAD) / 2);
  function check(x: number, y: number): Miss {
    const roll = x === 0 ? p.roll : wrap(p.roll + x),
      turn = y === 0 ? p.turn : wrap(p.turn + y);
    const { distance, degrees } = residual({ ...p, roll, turn }, t);
    return { roll, turn, distance, degrees };
  }
  const fail = (m: Miss) =>
    m.distance > position + guard || m.degrees > direction + 1e-9;
  const center = check(0, 0);
  let failure = fail(center) ? center : undefined;
  while (!failure && tested < budget && tested < queue.length) {
    const { x, y, h, k, share } = queue[tested++];
    let d = 0,
      c = 0;
    for (const [dx, dy] of [
      [0, 0],
      [-h, -k],
      [h, k],
      [-h, k],
      [h, -k],
    ]) {
      const nominal = check(x + dx, y + dy);
      // At fixed yaw the roll interpolation bound below is unchanged.
      // Bound every yaw by using the two actual yaw maxima at each
      // corner. Keep failures tied to a single real pose.
      const extrema = trapError
        ? driftExtremes(
            { ...p, roll: nominal.roll, turn: nominal.turn },
            t,
            trapError,
          )
        : undefined;
      for (const m of extrema ? [extrema.point, extrema.axis] : [nominal]) {
        if (fail(m)) {
          failure = m;
          break;
        }
        d = Math.max(d, m.distance);
        c = Math.max(c, 2 * Math.sin((m.degrees * RAD) / 2));
      }
      if (failure) break;
    }
    if (failure) break;
    // Each coordinate vector traces a circle in either variable. In radians
    // its second derivative has norm <= the respective radius. Interpolating
    // each variable linearly gives error <= radius * halfWidth² / 2.
    // The bilinear blend of the corners is convex, so add both errors to
    // the largest corner norms. This also covers extrema inside the box.
    const l = (h * RAD) ** 2 / 2,
      r = (k * RAD) ** 2 / 2;
    const dp = d + R * l + S * r + guard,
      dc = Math.min(2, c + u * l + v * r + 1e-11);
    if (dp <= position && dc <= chord) {
      maxPoint = Math.max(maxPoint, dp);
      maxChord = Math.max(maxChord, dc);
      continue;
    }
    if (Math.max(h, k) < 1e-8) {
      deferred += share;
      continue;
    }
    if (h >= k)
      for (const sign of [-1, 1])
        queue.push({ x: x + (sign * h) / 2, y, h: h / 2, k, share: share / 2 });
    else
      for (const sign of [-1, 1])
        queue.push({ x, y: y + (sign * k) / 2, h, k: k / 2, share: share / 2 });
  }
  const pending =
    deferred + queue.slice(tested).reduce((n, c) => n + c.share, 0);
  const status = failure ? "miss" : pending === 0 ? "covered" : "unresolved";
  return {
    status,
    first,
    second,
    firstHeld,
    secondHeld,
    position,
    direction,
    budget,
    tested,
    center,
    failure,
    unresolvedFraction: failure ? undefined : pending,
    upper:
      status === "covered"
        ? { distance: maxPoint, degrees: (2 * Math.asin(maxChord / 2)) / RAD }
        : undefined,
  };
}
