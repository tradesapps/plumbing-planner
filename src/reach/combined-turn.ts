import { build, DEPTH, fixedBy, wrap } from "./model";
import { firstAt } from "./pair-map";
import { connectorTurn } from "./connector-turn";
import { fixedTurn } from "./fixed-turn";
import { connectorError } from "./connector-error";
import { intersect } from "./fall-band";
import type { Session } from "./session";
import type { Span } from "./segment";
import type { LabRequest } from "./lab-connector";

function closest([a, b]: Span, turn: number) {
  if (a <= turn && turn <= b) return turn;
  return Math.abs(wrap(turn - a)) <= Math.abs(wrap(turn - b)) ? a : b;
}
function merge(spans: Span[]) {
  const out: Span[] = [];
  for (const [a, b] of spans.sort(([a], [b]) => a - b)) {
    const prev = out.at(-1);
    if (prev && prev[1] >= a) prev[1] = Math.max(prev[1], b);
    else out.push([a, b]);
  }
  return out;
}

// Choose the second roll at a known measured length (cut omitted) or
// one specified new cut. Preserve the caller's locks for joint replay.
export function combinedTurn(
  s: Session,
  r: LabRequest,
  roll: number,
  turn: number,
  cut?: number,
  budget = 48,
) {
  if (!Number.isInteger(budget) || budget < 0 || budget > 256)
    throw Error("Use 0–256 angular checks.");
  if (!Number.isFinite(turn) || Math.abs(turn) > 180)
    throw Error("Use a preferred turn within ±180°.");
  if (fixedBy(s.locks, "last")) throw Error("The second elbow is held.");
  const nominal = firstAt(s, roll);
  const first = fixedBy(s.locks, "first") ? 0 : (r.firstError ?? 0);
  if (!Number.isFinite(first) || first < 0 || first > 180)
    throw Error("Check the first roll allowance.");
  const mode = cut === undefined ? "existing" : "new";
  const gap = cut === undefined ? s.pose.gap : cut - 2 * DEPTH;
  const length = cut ?? build(s.pose).cut;
  function slice(x: number): Span[] {
    const trial = x === roll ? nominal : firstAt(s, x);
    return cut === undefined
      ? fixedTurn(trial, r.minimum, r.limits, r.error).intervals
      : connectorTurn(trial, { ...r, cut }).intervals;
  }
  const slices = [
    ...new Set([
      roll,
      ...(first ? [wrap(roll - first), wrap(roll + first)] : []),
    ]),
  ].map((x) => ({ roll: x, intervals: slice(x) }));
  const possible = slices.reduce<Span[]>(
    (xs, row) => intersect(xs, row.intervals),
    [[-180, 180]],
  );
  const at = (y: number, half = 0) =>
    connectorError(s, { ...s.pose, roll, turn: y, gap }, mode, {
      ...r,
      error: Math.min(180, r.error + half),
    });
  const queue: Span[] = [...possible],
    checked: Span[] = [],
    unresolved: Span[] = [];
  let tested = 0;
  // A midpoint can pass even where its interval fails. Try a preferred
  // witness first so a low budget can still return a useful setting.
  const byDistance = (a: Span, b: Span) =>
    Math.abs(wrap(closest(a, turn) - turn)) -
    Math.abs(wrap(closest(b, turn) - turn));
  queue.sort(byDistance);
  if (queue.length && budget) {
    const [a, b] = queue[0];
    const y = turn >= a && turn <= b ? turn : (a + b) / 2;
    tested++;
    if (at(y).status === "covered") checked.push([y, y]);
  }
  while (queue.length && tested < budget) {
    const [lo, hi] = queue.shift()!;
    const m = (lo + hi) / 2;
    // The union of all second-roll error arcs over this interval is
    // exactly the expanded arc. Angular coverage saturates at a full turn.
    const result = at(m, (hi - lo) / 2);
    tested++;
    if (result.status === "covered") {
      checked.push([lo, hi]);
      continue;
    }
    if (hi - lo <= 1e-6) {
      unresolved.push([lo, hi]);
      continue;
    }
    if (result.failure) {
      // A failed rectangle supplies a specific first setting. Any
      // surviving second turn must also work at that setting.
      const x = result.failure.failure.roll;
      if (first && Math.abs(wrap(x - roll)) <= first + 1e-10) {
        const parts = intersect([[lo, hi]], slice(x));
        const width = parts.reduce((n, [a, b]) => n + b - a, 0);
        if (width < hi - lo - 1e-9) {
          queue.push(...parts);
          continue;
        }
      }
    }
    queue.push([lo, m], [m, hi]);
  }
  const intervals = merge(checked);
  const pending = merge([...unresolved, ...queue]);
  const candidates = intervals
    .flatMap((arc) => [closest(arc, turn), (arc[0] + arc[1]) / 2])
    .sort((a, b) => Math.abs(wrap(a - turn)) - Math.abs(wrap(b - turn)));
  let best;
  for (const y of new Set(candidates)) {
    const proof = at(y);
    if (proof.status === "covered") {
      best = {
        mode,
        cut: length,
        roll,
        turn: y,
        delta: wrap(y - turn),
        checks: proof.checks,
      };
      break;
    }
  }
  return {
    mode,
    cut: length,
    roll,
    preferred: turn,
    first,
    second: r.error,
    saw: mode === "new" ? r.saw : 0,
    slices,
    possible,
    intervals,
    pending,
    tested,
    budget,
    best,
    status: best ? "found" : pending.length ? "budget_exhausted" : "unresolved",
  };
}
