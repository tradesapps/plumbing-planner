import { fallError } from "./fall-error";
import { outletWindows } from "./fall-band";
import { inset } from "./fall-range";
import { tryFallAim, type Limits } from "./fall-aim";
import { fixedBy } from "./model";
import type { Session } from "./session";
import type { Span } from "./segment";

// Each of the three outlet constraints cuts an arc out of the same
// circle. Unify touching pieces before insetting the physical arcs.
function union(xs: Span[]) {
  const spans: Span[] = [];
  for (const [a, b] of xs.sort(([a], [b]) => a - b)) {
    const prev = spans.at(-1);
    if (prev && a <= prev[1]) prev[1] = Math.max(prev[1], b);
    else spans.push([a, b]);
  }
  return spans;
}
export function fixedTurn(
  s: Session,
  minimum: number,
  limits: Limits,
  error: number,
) {
  if (!fixedBy(s.locks, "first") || fixedBy(s.locks, "last"))
    throw Error("Hold the first roll and leave the second free.");
  if (
    !limits ||
    !Number.isFinite(limits.position) ||
    limits.position < 0 ||
    !Number.isFinite(limits.direction) ||
    limits.direction < 0 ||
    limits.direction > 180
  )
    throw Error("Supply point and direction limits.");
  const connector = fallError(s, minimum, 0, error).connector;
  const nominal = connector.meets
    ? union(
        outletWindows(
          s,
          "turn",
          s.pose.roll,
          limits,
          -minimum / Math.hypot(12, minimum),
        ),
      )
    : [];
  const intervals = inset(nominal, error);
  const choices = intervals.map(([a, b]) => {
    const turn = (a + b) / 2;
    const result = check(s, minimum, limits, error, turn);
    return { turn, status: result.status };
  });
  return { roll: s.pose.roll, error, connector, nominal, intervals, choices };
}
function check(
  s: Session,
  minimum: number,
  limits: Limits,
  error: number,
  turn: number,
) {
  const fit = tryFallAim(s, minimum, limits, turn);
  const { connector, exit, end } = fallError(
    { ...s, pose: fit.pose },
    minimum,
    0,
    error,
    limits,
  );
  const status = connector.meets && exit.meets ? end!.status : "miss";
  return { ...fit, status };
}
export function tryFixedTurn(
  s: Session,
  minimum: number,
  limits: Limits,
  error: number,
  turn: number,
) {
  const r = fixedTurn(s, minimum, limits, error);
  if (
    !Number.isFinite(turn) ||
    !r.intervals.some(([lo, hi]) => lo <= turn && turn <= hi)
  )
    throw Error("Outside the second roll range for this error.");
  const fit = check(s, minimum, limits, error, turn);
  if (fit.status !== "covered")
    throw Error("The second roll could not be independently verified.");
  return fit;
}
