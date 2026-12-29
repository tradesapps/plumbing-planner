import { circleWindow } from "./aim";
import { build, leg, RAD } from "./model";
import { recall, type Session } from "./session";
import { fallMap } from "./fall-map";
import { fallAim, tryFallAim, type Limits } from "./fall-aim";
import { firstAt } from "./pair-map";
import type { Span } from "./segment";

// q = endpoint − L × exit direction. If a trial meets both bounds,
// its second intersection must be inside this ball around q. A point
// inside it still needs both exit checks and both grade checks.
export function centerWindow(s: Session, minimum: number, limits: Limits) {
  const { position, direction } = limits;
  if (
    !Number.isFinite(position) ||
    position < 0 ||
    !Number.isFinite(direction) ||
    direction < 0 ||
    direction > 180
  )
    throw Error("Use nonnegative limits and at most 180°.");
  const { range } = fallMap(s, minimum);
  const target = recall(s);
  const length = leg(s.pose.angle) + (s.pose.tail ?? 0);
  const q = target.point.clone().addScaledVector(target.axis, -length);
  const radius = position + 2 * length * Math.sin((direction * RAD) / 2);
  // Pad past the forward replay guards (1e-9 in and 1e-8 degrees).
  const padding = 1e-8 + length * RAD * 1e-7;
  const circle = circleWindow(
    (roll) => build({ ...s.pose, roll }).last,
    q,
    radius + padding,
  );
  const spans: Span[] = [];
  if (range && circle)
    for (const [a, b] of circle.spans) {
      const lo = Math.max(a, range[0]),
        hi = Math.min(b, range[1]);
      if (lo <= hi) spans.push([lo, hi]);
    }
  return {
    center: q.toArray(),
    length,
    radius,
    padding,
    spans,
    phase: circle?.phase,
  };
}

export function recoverCenter(s: Session, minimum: number, limits: Limits) {
  const bound = centerWindow(s, minimum, limits);
  const probes = new Set<number>();
  let best: ReturnType<typeof tryFallAim> | undefined;
  for (const [a, b] of bound.spans) {
    for (const roll of [bound.phase!, (a + b) / 2, s.pose.roll, a, b])
      if (roll >= a && roll <= b) probes.add(roll);
  }
  for (const roll of probes) {
    const trial = firstAt(s, roll);
    const row = fallAim(trial, minimum, limits);
    for (const [a, b] of row.intervals) {
      const fit = tryFallAim(trial, minimum, limits, (a + b) / 2);
      if (
        !best ||
        fit.distance < best.distance ||
        (fit.distance === best.distance && fit.degrees < best.degrees)
      )
        best = fit;
    }
  }
  return { ...bound, probes: [...probes], best };
}
