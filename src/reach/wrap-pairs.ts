import { residual } from "./aim";
import { type Target, wrap } from "./model";
import type { Session } from "./session";
import type { Elbow } from "./clocking";
import { wrapMark } from "./wrap-mark";

type Tick = { inches: number | null; angle: number };
export function ticks(
  s: Session,
  part: Elbow,
  circumference: number | undefined,
  division: number,
) {
  const r = wrapMark(s, part, circumference, division);
  const angle = part === "first" ? s.pose.roll : s.pose.turn;
  if (r.holder || !r.mark) {
    const held = { angle, inches: null };
    return {
      rows: [held],
      nearest: held,
      held: r.holder ?? "no lead",
      circumference: r.circumference,
    };
  }
  const sense = (s.pose.trap === null ? -1 : 1) * (part === "first" ? 1 : -1);
  const scale = r.circumference * division;
  // The first tick just beyond halfway can be the nearest to a half-turn.
  // Skip it if it coincides with a shorter tick in the opposite direction.
  const max = Math.ceil(scale / 2);
  const rows: Tick[] = [];
  const exact = Number.isInteger(scale);
  for (let k = -max; k <= max; k++) {
    if (exact && (2 * k > scale || 2 * k <= -scale)) continue;
    rows.push({ inches: k / division, angle: wrap((sense * k * 360) / scale) });
  }
  const wanted = Math.sign(r.clockwise) * r.mark.nearest;
  const nearest =
    rows.find((row) => row.inches === wanted) ??
    rows.find(
      (row) => Math.abs(wrap(row.angle - sense * r.mark!.rounded)) < 1e-9,
    )!;
  return { rows, nearest, held: null, circumference: r.circumference };
}

export function wrapPairs(
  s: Session,
  t: Target,
  lead?: number,
  connector?: number,
  division = 16,
  position = 1 / 16,
  direction = 1,
) {
  if (
    !Number.isFinite(position) ||
    position < 0 ||
    !Number.isFinite(direction) ||
    direction < 0 ||
    direction > 180
  )
    throw Error("Use nonnegative limits and at most 180°.");
  if (
    !Number.isFinite(t.point.lengthSq()) ||
    !Number.isFinite(t.axis.lengthSq()) ||
    t.axis.length() < 1e-9
  )
    throw Error("Check the outlet and direction.");
  const a = ticks(s, "first", lead, division),
    b = ticks(s, "last", connector, division);
  const tested = a.rows.length * b.rows.length;
  if (tested > 100000)
    throw Error("Over 100,000 tick pairs. Check wraps or try coarser marks.");
  function check(first: Tick, last: Tick) {
    const r = residual({ ...s.pose, roll: first.angle, turn: last.angle }, t);
    const fits = r.distance <= position + 1e-9 && r.degrees <= direction + 1e-8;
    return {
      ...r,
      first: first.inches,
      second: last.inches,
      fits,
      fraction: Math.max(
        position ? r.distance / position : 0,
        direction ? r.degrees / direction : 0,
      ),
    };
  }
  const nearest = check(a.nearest, b.nearest);
  const choices: (typeof nearest)[] = [];
  let count = 0;
  function compare(x: typeof nearest, y: typeof nearest) {
    return (
      x.fraction - y.fraction ||
      x.distance - y.distance ||
      x.degrees - y.degrees ||
      x.pose.roll - y.pose.roll ||
      x.pose.turn - y.pose.turn
    );
  }
  for (const first of a.rows)
    for (const last of b.rows) {
      const r = check(first, last);
      if (!r.fits) continue;
      count++;
      if (choices.length < 6 || compare(r, choices[5]) < 0) {
        choices.push(r);
        choices.sort(compare);
        if (choices.length > 6) choices.pop();
      }
    }
  const summary = ({ held, rows, circumference }: typeof a) => ({
    held,
    ticks: rows.length,
    circumference,
  });
  return {
    division,
    position,
    direction,
    first: summary(a),
    second: summary(b),
    tested,
    count,
    nearest,
    choices,
  };
}
