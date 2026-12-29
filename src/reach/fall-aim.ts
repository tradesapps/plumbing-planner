import { fallTurns, tryFall } from "./fall-turn";
import { pairAt } from "./pair-map";
import { residual } from "./aim";
import { recall, type Session } from "./session";
import type { Span } from "./segment";

export type Limits = { position: number; direction: number };
export function fallAim(s: Session, minimum: number, limits: Limits) {
  const { position, direction } = limits;
  const target = recall(s);
  const report = fallTurns(s, minimum);
  const match = pairAt(s, target, s.pose.roll, position, direction);
  const held = residual(s.pose, target);
  const geometry: Span[] = report.held
    ? held.distance <= position + 1e-9 && held.degrees <= direction + 1e-8
      ? [[s.pose.turn, s.pose.turn]]
      : []
    : match.choices.map((c) => c.span);
  const intervals: Span[] = [];
  for (const [a, b] of geometry)
    for (const [c, d] of report.intervals) {
      const lo = Math.max(a, c),
        hi = Math.min(b, d);
      if (lo <= hi + 1e-10) intervals.push([lo, Math.max(lo, hi)]);
    }
  const reason = intervals.length
    ? ""
    : !geometry.length
      ? "No verified turn reaches the remembered end with this first roll."
      : "End reachable, but no matching turn passes the fall limit.";
  return {
    ...report,
    geometry,
    intervals,
    reason,
    totalDegrees: intervals.reduce((n, [a, b]) => n + b - a, 0),
  };
}

export function tryFallAim(
  s: Session,
  minimum: number,
  limits: Limits,
  turn: number,
) {
  const r = tryFall(s, minimum, turn);
  const miss = residual(r.pose, recall(s));
  if (
    !fallAim(s, minimum, limits).intervals.some(
      ([a, b]) => turn >= a - 1e-10 && turn <= b + 1e-10,
    ) ||
    miss.distance > limits.position + 1e-9 ||
    miss.degrees > limits.direction + 1e-8
  )
    throw Error("Turn outside the remembered end limits.");
  return { ...r, distance: miss.distance, degrees: miss.degrees };
}
