import { Vector3 } from "three";
import { circleWindow, residual } from "./aim";
import { build, RAD } from "./model";
import { fallMap } from "./fall-map";
import { fallTurns } from "./fall-turn";
import { recall, type Session } from "./session";
import type { Span } from "./segment";
import type { Limits } from "./fall-aim";

export function intersect(x: Span[], y: Span[]): Span[] {
  const out: Span[] = [];
  for (const [a, b] of x)
    for (const [c, d] of y) {
      const lo = Math.max(a, c),
        hi = Math.min(b, d);
      if (lo <= hi) out.push([lo, hi]);
      else if (lo - hi <= 1e-10) {
        const v = Math.min(lo, b);
        out.push([v, v]);
      }
    }
  return out;
}

// A circle can terminate exactly on the wrap. Keep both dial readings.
export function seam(spans: Span[]): Span[] {
  const left = spans.some(([a]) => a === -180),
    right = spans.some(([, b]) => b === 180);
  if (left && !right) return [...spans, [180, 180]];
  if (right && !left) return [[-180, -180], ...spans];
  return spans;
}

// The end, axis and vertical component share the same angular parameter.
// For unit u, |u - down|² = 2 + 2u.z.
export function outletWindows(
  s: Session,
  joint: "roll" | "turn",
  fixed: number,
  limits: Limits,
  maxZ: number,
) {
  const target = recall(s);
  const at = (v: number) =>
    build({
      ...s.pose,
      ...(joint === "roll"
        ? { roll: v, turn: fixed }
        : { turn: v, roll: fixed }),
    });
  const point = circleWindow((x) => at(x).point, target.point, limits.position);
  const axis = circleWindow(
    (x) => at(x).axis,
    target.axis,
    2 * Math.sin((limits.direction * RAD) / 2),
  );
  const exit = circleWindow(
    (x) => at(x).axis,
    new Vector3(0, 0, -1),
    Math.sqrt(2 + 2 * maxZ),
  );
  return intersect(
    intersect(seam(point?.spans ?? []), seam(axis?.spans ?? [])),
    seam(exit?.spans ?? []),
  );
}

export function fallBand(
  s: Session,
  minimum: number,
  limits: Limits,
  turn: number,
) {
  if (!Number.isFinite(turn) || Math.abs(turn) > 180)
    throw Error("Use a second roll from −180° to 180°.");
  if (
    !Number.isFinite(limits.position) ||
    limits.position < 0 ||
    !Number.isFinite(limits.direction) ||
    limits.direction < 0 ||
    limits.direction > 180
  )
    throw Error("Enter valid end limits.");
  const { range, firstHeld, secondHeld } = fallMap(s, minimum);
  if (secondHeld && turn !== s.pose.turn)
    throw Error("The second elbow is held.");
  const target = recall(s);
  let intervals: Span[] = [];
  if (range && firstHeld) {
    const pose = { ...s.pose, turn };
    const miss = residual(pose, target);
    if (
      fallTurns({ ...s, pose }, minimum).exitOK &&
      miss.distance <= limits.position + 1e-9 &&
      miss.degrees <= limits.direction + 1e-8
    )
      intervals = [range];
  } else if (range) {
    intervals = intersect(
      [range],
      outletWindows(
        s,
        "roll",
        turn,
        limits,
        -minimum / Math.hypot(12, minimum),
      ),
    );
  }
  return {
    turn,
    minimum,
    ...limits,
    firstHeld,
    secondHeld,
    intervals,
    totalDegrees: intervals.reduce((n, [a, b]) => n + b - a, 0),
  };
}
