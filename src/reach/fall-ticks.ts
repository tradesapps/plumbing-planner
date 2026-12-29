import { ticks } from "./wrap-pairs";
import { wrapMark } from "./wrap-mark";
import { fallError } from "./fall-error";
import { fallRange } from "./fall-range";
import { tryFallAim, type Limits } from "./fall-aim";
import type { Session } from "./session";

export function fallTicks(
  s: Session,
  minimum: number,
  first: number,
  second: number,
  limits: Limits,
  circumference?: number,
  division = 16,
) {
  const sheet = wrapMark(s, "last", circumference, division);
  const { rows, held } = ticks(s, "last", circumference, division);
  const { intervals, reason } = fallRange(s, minimum, first, second, limits);
  const checked = rows.flatMap(({ inches, angle }) => {
    if (!intervals.some(([a, b]) => a - 1e-10 <= angle && angle <= b + 1e-10))
      return [];
    const match = tryFallAim(s, minimum, limits, angle);
    const r = fallError(
      { ...s, pose: match.pose },
      minimum,
      first,
      second,
      limits,
    );
    if (!r.exit.meets || !r.connector.meets || r.end!.status === "miss")
      return [];
    return [
      {
        inches,
        turn: angle,
        exit: r.exit.rate,
        distance: match.distance,
        degrees: match.degrees,
        status: r.end!.status,
      },
    ];
  });
  const choices = checked.filter((c) => c.status === "covered");
  const unresolved = checked.filter((c) => c.status === "unresolved");
  return {
    held,
    minimum,
    limits,
    roll: s.pose.roll,
    reference: sheet.reference,
    note: sheet.note,
    division,
    circumference: sheet.circumference,
    tested: rows.length,
    rejected: rows.length - checked.length,
    reason,
    choices,
    unresolved,
  };
}
