import { build, fixedBy, DEPTH } from "./model";
import type { Session } from "./session";
import { heldError, validateErrors, type Errors } from "./two-error";
import { guardedRoll } from "./two-guarded-marks";
import { twoGeometry, type TwoRequest } from "./two-cuts";
import { inset } from "./fall-range";
import { placeOutlet, type PlaceOutlet } from "./outlet-proposal";
import type { Span } from "./segment";

export function heldRegion(
  s: Session,
  point: number[],
  r: TwoRequest,
  e: Errors,
) {
  validateErrors(e);
  if (!fixedBy(s.locks, "pipe") || fixedBy(s.locks, "last"))
    throw Error("Use a held connector and a free last bend.");
  const g = twoGeometry(s, point, r);
  const none = (failure: string) => ({
    failure,
    span: null,
    choice: null,
    midpoint: null,
    witness: null,
    denominator: null,
  });
  if (g.failure) return none(g.failure);
  const turns = inset(g.domain.turns, e.turn, 1e-10);
  if (!turns.length) return none("roll error exceeds available turns");
  const { turn, axis } = guardedRoll(g, e, turns);
  const connector = build(s.pose).cut;
  if (
    connector - e.connector < r.minConnector - 1e-12 ||
    connector + e.connector > r.maxConnector + 1e-12
  )
    return none("connector uncertainty exceeds stock");
  let low = r.minCut,
    high = r.maxCut;
  // The same center maximizes the worst projection for every positive
  // outlet length. At its limiting turn, intersect line/ball intervals
  // from both possible connector extremes before shrinking for saw error.
  for (const dc of [-e.connector, e.connector]) {
    const q = g.q.clone().addScaledVector(g.v, -(connector + 2 * g.f + dc));
    const h = q.dot(axis),
      d = q.addScaledVector(axis, -h).length();
    if (d > r.tolerance + 1e-11)
      return none("outlet line misses the target allowance");
    const radius = Math.sqrt(
      Math.max(0, (r.tolerance - d) * (r.tolerance + d)),
    );
    low = Math.max(low, h - g.f - radius);
    high = Math.min(high, h - g.f + radius);
  }
  low += e.outlet;
  high -= e.outlet;
  if (low > high + 1e-12) return none("no common cut within limits");
  if (low > high) low = high = (low + high) / 2;
  const span: Span = [low, high],
    center = (low + high) / 2;
  function witness(cut: number) {
    const pose = { ...s.pose, turn, tail: cut - DEPTH };
    const range = heldError(s, point, r, pose, e);
    if (!range.covered) throw Error("Cut did not pass its full error check.");
    const cmd: PlaceOutlet = {
      type: "placeOutlet",
      point,
      turn,
      cut,
      minCut: r.minCut,
      maxCut: r.maxCut,
      tolerance: r.tolerance,
      axis: r.axis,
      degrees: r.degrees,
      minimumFall: r.minimumFall,
      held: {
        connector,
        minConnector: r.minConnector,
        maxConnector: r.maxConnector,
        errors: e,
      },
    };
    placeOutlet(s, cmd);
    return { cut, pose, range, cmd };
  }

  for (const denominator of [16, 32, 64, 128]) {
    const tick = Math.round(center * denominator) / denominator;
    if (tick >= low - 1e-12 && tick <= high + 1e-12)
      return {
        failure: null,
        span,
        denominator,
        choice: tick,
        midpoint: center,
        witness,
      };
  }
  return {
    failure: null,
    span,
    denominator: null,
    choice: center,
    midpoint: center,
    witness,
  };
}
export function heldCuts(...args: Parameters<typeof heldRegion>) {
  const { witness, choice, midpoint, ...result } = heldRegion(...args);
  if (!witness) return { ...result, choice: null, midpoint: null };
  return { ...result, choice: witness(choice!), midpoint: witness(midpoint!) };
}
