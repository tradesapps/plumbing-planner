import { combinedWindow } from "./combined-window";
import { connectorTurn } from "./connector-turn";
import { cutWindow } from "./cut-window";
import { connectorError } from "./connector-error";
import { firstAt } from "./pair-map";
import { intersect } from "./fall-band";
import { DEPTH, fixedBy, leg, RAD, wrap } from "./model";
import type { LabRequest } from "./lab-connector";
import type { Session } from "./session";
import type { Span } from "./segment";

type Cell = {
  arc: Span;
  possible: Span | null;
  commonError: number;
  extra: number;
  cuts: (Span | null)[];
};
function outerRequest(r: LabRequest, length: number, angle: number, h: number) {
  // If h exceeds the second roll error, the closest actual turn to
  // the midpoint can be up to h-error away. The outlet moves around
  // the connector axis on a circle of radius L sin(a).
  const extra = Math.max(0, h - r.error);
  const move = 2 * length * Math.sin(angle * RAD) * Math.sin((extra * RAD) / 2);
  return {
    extra,
    request: {
      ...r,
      error: Math.max(0, r.error - h - 1e-8),
      minimum: Math.max(0, r.minimum - 1e-8),
      limits: {
        position: r.limits.position + move + 1e-8,
        direction: Math.min(180, r.limits.direction + extra + 1e-7),
      },
    },
  };
}
export function commonPair(
  s: Session,
  r: LabRequest,
  roll: number,
  budget = 48,
  resolution = 1e-5,
) {
  if (
    !Number.isInteger(budget) ||
    budget < 0 ||
    budget > 256 ||
    !Number.isFinite(resolution) ||
    resolution < 1e-7 ||
    resolution > 360
  )
    throw Error("Use 0–256 cells and a resolution of 0.0000001° to 360°.");
  if (fixedBy(s.locks, "pipe"))
    throw Error("Leave the connector and second elbow free.");
  const first = fixedBy(s.locks, "first") ? 0 : (r.firstError ?? 0);
  if (
    ![first, r.error, r.minimum, r.limits?.position, r.limits?.direction].every(
      (x) => Number.isFinite(x) && x >= 0,
    ) ||
    Math.max(first, r.error, r.limits.direction) > 180
  )
    throw Error("Check both roll errors, fall and outlet limits.");
  const length = leg(s.pose.angle) + (s.pose.tail ?? 0);
  const { request } = outerRequest(r, length, s.pose.angle, 0);
  const trials = [
    ...new Set([
      roll,
      ...(first ? [wrap(roll - first), wrap(roll + first)] : []),
    ]),
  ].map((x) => firstAt(s, x));
  const slices = trials.map((trial) => {
    const result = connectorTurn(trial, request);
    return {
      roll: trial.pose.roll,
      ideal: result.idealCut,
      intervals: result.intervals,
    };
  });
  const possible = slices.reduce<Span[]>(
    (xs, x) => intersect(xs, x.intervals),
    [[-180, 180]],
  );
  function bound(arc: Span): Cell {
    const [a, b] = arc,
      m = (a + b) / 2;
    const { request: relaxed, extra } = outerRequest(
      r,
      length,
      s.pose.angle,
      (b - a) / 2,
    );
    const stock: Span = [2 * DEPTH + r.saw, r.maxCut - r.saw];
    const cuts = trials.map((trial) => {
      const { interval, reason } = cutWindow(trial, relaxed, m);
      // With no common actual turn, failure at the midpoint alone
      // cannot eliminate a whole interval for lack of exit grade.
      return extra > 0 && reason === "grade" ? stock : interval;
    });
    let shared: Span | null = [...stock];
    for (const x of cuts) {
      if (!x) {
        shared = null;
        break;
      }
      shared[0] = Math.max(shared[0], x[0]);
      shared[1] = Math.min(shared[1], x[1]);
      if (shared[0] > shared[1]) {
        shared = null;
        break;
      }
    }
    return { arc, possible: shared, commonError: relaxed.error, extra, cuts };
  }
  const excluded: Cell[] = [],
    unresolved: Span[] = [],
    queue: Span[] = [...possible];
  let tested = 0,
    checks = 0;
  function witness(turn: number) {
    const window = combinedWindow(s, r, roll, turn, 4);
    checks += window.tested;
    // Try a nearby tape mark separately. A necessary length range
    // alone is never grounds for returning a mark.
    const candidates: number[] = [];
    if (window.possible) {
      const [a, b] = window.possible,
        tick = Math.round((a + b) * 8) / 16;
      if (tick >= a && tick <= b) candidates.push(tick);
    }
    if (window.checked) {
      const [a, b] = window.checked;
      candidates.push((a + b) / 2, a);
    }
    for (const cut of new Set(candidates)) {
      checks++;
      const proof = connectorError(
        s,
        { ...s.pose, roll, turn, gap: cut - 2 * DEPTH },
        "new",
        r,
      );
      if (proof.status === "covered")
        return { mode: "new" as const, roll, turn, cut, checks: proof.checks };
    }
  }
  let best: ReturnType<typeof witness>;
  while (queue.length && tested < budget) {
    const arc = queue.shift()!,
      [a, b] = arc,
      m = (a + b) / 2;
    tested++;
    const cell = bound(arc);
    if (!cell.possible) {
      excluded.push(cell);
      continue;
    }
    best = witness(m);
    if (best) {
      unresolved.push(arc);
      break;
    }
    if (b - a <= resolution) unresolved.push(arc);
    else queue.push([a, m], [m, b]);
  }
  const pending = [...unresolved, ...queue].sort(([a], [b]) => a - b);
  const status = best
    ? "found"
    : !pending.length
      ? "excluded"
      : queue.length
        ? "budget_exhausted"
        : "unresolved";
  return {
    roll,
    first,
    second: r.error,
    maxCut: r.maxCut,
    saw: r.saw,
    slices,
    possible,
    budget,
    resolution,
    tested,
    checks,
    excluded,
    pending,
    status,
    best,
  };
}
