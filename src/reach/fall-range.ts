import { fallTurns, tryFall } from "./fall-turn";
import { fallAim, tryFallAim, type Limits } from "./fall-aim";
import { intersect } from "./fall-band";
import { fallError } from "./fall-error";
import type { Session } from "./session";
import type { Span } from "./segment";

// Shrink the physical arc before cutting it at the dial seam. A complete
// circle has no boundary, even with ±180° setting error.
export function inset(
  spans: Span[],
  error: number,
  angularEpsilon = 0,
): Span[] {
  if (!spans.length || !error) return spans;
  const [a, b] = spans[0],
    [c, d] = spans.at(-1)!;
  if (spans.length === 1 && a === -180 && b === 180) return spans;
  const arcs: Span[] =
    spans.length > 1 && a === -180 && d === 180
      ? [[c, b + 360], ...spans.slice(1, -1)]
      : spans;
  const result: Span[] = [];
  for (const [lo, hi] of arcs) {
    if (hi - lo < 2 * error - angularEpsilon) continue;
    // At tangency a reconstructed arc may be a few ulps too narrow.
    // Collapse that uncertainty to the center. Callers opt in and replay.
    const radius = Math.max(0, (hi - lo) / 2 - error);
    const lower = radius > 0 ? lo + error : (lo + hi) / 2;
    const upper = radius > 0 ? hi - error : (lo + hi) / 2;
    for (const shift of [-360, 0, 360]) {
      const l = Math.max(-180, lower + shift),
        r = Math.min(180, upper + shift);
      if (l <= r) result.push([l, r]);
    }
  }
  return result.sort(([x], [y]) => x - y);
}

export function fallRange(
  s: Session,
  minimum: number,
  first: number,
  second: number,
  limits?: Limits,
) {
  const checked = fallError(s, minimum, first, second);
  const nominal = limits ? fallAim(s, minimum, limits) : fallTurns(s, minimum);
  let intervals = nominal.intervals;
  if (!checked.connector.meets) intervals = [];
  else if (!checked.secondHeld) {
    // With the connector descending, cos(first)>=0 for a trap.
    // Exit z = A cos(first) + B sin(first) with A<=0, so an interior
    // stationary value there can only be a minimum (or constant).
    // For a vertical start both grades are independent of first.
    for (const delta of new Set([-checked.first, checked.first])) {
      const pose = { ...s.pose, roll: s.pose.roll + delta };
      const allowed = fallTurns({ ...s, pose }, minimum).intervals;
      intervals = intersect(intervals, inset(allowed, checked.second));
    }
  }
  const choices = intervals.map(([a, b]) => {
    const turn = (a + b) / 2;
    const { pose } = limits
      ? tryFallAim(s, minimum, limits, turn)
      : tryFall(s, minimum, turn);
    const check = fallError(
      { ...s, pose },
      minimum,
      checked.first,
      checked.second,
      limits,
    );
    if (!check.connector.meets || !check.exit.meets)
      throw Error("Could not verify a turn inside the computed range.");
    return {
      turn,
      connector: check.connector,
      exit: check.exit,
      end: check.end?.status,
    };
  });
  return {
    minimum,
    roll: s.pose.roll,
    first: checked.first,
    second: checked.second,
    secondHeld: checked.secondHeld,
    limits,
    intervals,
    choices,
    reason: !checked.connector.meets
      ? "Connector can miss. A second turn cannot restore its fall."
      : !intervals.length
        ? "No second setting meets the fall and nominal limits."
        : "",
  };
}
