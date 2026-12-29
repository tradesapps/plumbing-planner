import { fallTurns, tryFall } from "./fall-turn";
import { fixedBy, RAD } from "./model";
import type { Session } from "./session";
import { firstAt } from "./pair-map";
import type { Span } from "./segment";

export function fallMap(s: Session, minimum = 0.25) {
  const accepted = fallTurns(s, minimum);
  const firstHeld = fixedBy(s.locks, "first");
  const angle = s.pose.angle * RAD;
  const slope = minimum / Math.hypot(12, minimum);
  let range: Span | null = null;
  // If both joints are free, only the connector limits the first roll.
  // For a vertical inlet the exit can point down at zero turn.
  // For the trap the connector descends at 0 <= pitch <= angle <= 45°.
  // Turning the exit steepest gives pitch + angle <= 90°, never flatter.
  if (firstHeld) {
    if (accepted.intervals.length) range = [s.pose.roll, s.pose.roll];
  } else if (s.pose.trap === null) {
    if (accepted.connectorOK) range = [-180, 180];
  } else {
    const reach = Math.sin(angle);
    if (slope <= reach + 1e-12) {
      const limit =
        slope >= reach - Number.EPSILON ? 0 : Math.acos(slope / reach) / RAD;
      range = limit === 0 ? [0, 0] : [-limit, limit];
    }
  }
  return { range, minimum, firstHeld, secondHeld: accepted.held };
}

export function fallRow(s: Session, minimum: number, roll: number) {
  const { range } = fallMap(s, minimum);
  const trial = firstAt(s, roll);
  if (!range || roll < range[0] || roll > range[1])
    throw Error("Choose a first roll in the available range.");
  const report = fallTurns(trial, minimum);
  if (!report.intervals.length)
    throw Error("No replayable second roll at this setting.");
  return report;
}

export function fallPair(
  s: Session,
  minimum: number,
  roll: number,
  turn: number,
) {
  fallRow(s, minimum, roll);
  return tryFall(firstAt(s, roll), minimum, turn);
}
