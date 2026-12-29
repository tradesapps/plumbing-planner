import { build, DEPTH, fixedBy } from "./model";
import { inset } from "./fall-range";
import type { Session } from "./session";
import { twoGeometry, type TwoRequest } from "./two-cuts";
import { heldError, validateErrors, type Errors } from "./two-error";
import { guardedRoll } from "./two-guarded-marks";

// Diagnostic only. The held connector, grade and axis constraints do not
// change. In particular, a missed radius never creates a placement command.
export function minimumMiss(
  s: Session,
  point: number[],
  r: TwoRequest,
  e: Errors,
) {
  validateErrors(e);
  if (
    !fixedBy(s.locks, "pipe") ||
    fixedBy(s.locks, "last") ||
    s.pose.tail === null
  )
    throw Error("Keep the connector with a loose elbow and outlet.");
  const g = twoGeometry(s, point, r);
  const blocked = (reason: string) => ({ reason, kept: null, best: null });
  if (g.failure) return blocked(g.failure);
  const turns = inset(g.domain.turns, e.turn, 1e-10);
  if (!turns.length) return blocked("roll error exceeds available turns");
  const m = build(s.pose),
    lo = r.minCut + e.outlet,
    hi = r.maxCut - e.outlet;
  if (
    m.cut - e.connector < r.minConnector - 1e-12 ||
    m.cut + e.connector > r.maxConnector + 1e-12
  )
    return blocked("connector uncertainty exceeds stock");
  if (lo > hi + 1e-12) return blocked("outlet uncertainty exceeds stock");
  // For a target q and tip Dv+Lu(t), v·u is constant and L>0. Thus
  // maximizing the minimum q·u(t) helps every saw corner simultaneously.
  const { axis, turn } = guardedRoll(g, e, turns);
  const corners = [-e.connector, e.connector].flatMap((dc) =>
    [-e.outlet, e.outlet].map((dl) => {
      // ||z - l u||² = l² - 2 (z·u) l + ||z||², where l is the cut.
      const z = g.q
        .clone()
        .addScaledVector(g.v, -m.cut - 2 * g.f - dc)
        .addScaledVector(axis, -g.f - dl);
      return { foot: z.dot(axis), q: z.lengthSq() };
    }),
  );
  const trial = [lo, hi];
  for (const [i, a] of corners.entries()) {
    trial.push(a.foot);
    for (const b of corners.slice(i + 1)) {
      if (a.foot !== b.foot) trial.push((a.q - b.q) / (2 * (a.foot - b.foot)));
    }
  }
  function check(cut: number) {
    const p = { ...s.pose, tail: cut - DEPTH, turn };
    const x = heldError(s, point, r, p, e);
    if (
      !x.position ||
      (x.direction && x.direction.margin < -1e-8) ||
      (x.fall && (!x.fall.connector.meets || !x.fall.exit.meets))
    )
      throw Error("Minimum miss failed replay.");
    return {
      cut,
      turn,
      radius: x.position.miss,
      shortfall: Math.max(0, x.position.miss - r.tolerance),
      worst: x.position,
    };
  }
  const current = m.tailCut!;
  const kept =
    current < lo - 1e-12 || current > hi + 1e-12 ? null : check(current);
  // The active quadratic has zero slope, changes at a crossing or
  // touches a stock boundary. Replay candidates directly to avoid
  // cancellation in squared distances very close to the requested end.
  const candidates = [
    ...new Set(trial.map((x) => Math.min(hi, Math.max(lo, x)))),
  ].map(check);
  if (kept) candidates.push(kept);
  const best = candidates.reduce((a, b) => (a.radius <= b.radius ? a : b));
  return { reason: null, kept, best };
}
