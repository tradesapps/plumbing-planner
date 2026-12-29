import { build, fixedBy, wrap } from "./model";
import type { Session } from "./session";
import { twoGeometry, type TwoRequest, type TwoGeometry } from "./two-cuts";
import {
  heldError,
  minimumProjection,
  twoError,
  validateErrors,
  type Errors,
} from "./two-error";
import { inset } from "./fall-range";
import { coneProjection } from "./outlet-cone";

export function twoGuardedMarks(
  s: Session,
  point: number[],
  r: TwoRequest,
  e: Errors,
) {
  validateErrors(e);
  if (fixedBy(s.locks, "pipe"))
    throw Error("Use two free cuts and a free last roll.");
  return search(s, point, r, e, false);
}
export function heldMarks(
  s: Session,
  point: number[],
  r: TwoRequest,
  e: Errors,
) {
  validateErrors(e);
  if (!fixedBy(s.locks, "pipe") || fixedBy(s.locks, "last"))
    throw Error("Use the held connector and a free last bend.");
  return search(s, point, r, e, true);
}
function search(
  s: Session,
  point: number[],
  r: TwoRequest,
  e: Errors,
  held: boolean,
) {
  const g = twoGeometry(s, point, r);
  const turns = inset(g.domain.turns, e.turn);
  const none = (failure: string) => ({ failure, turns, count: 0, best: null });
  if (g.failure) return none(g.failure);
  if (!turns.length) return none("roll error exceeds available turns");
  const a = Math.ceil((r.minConnector + e.connector - 1e-12) * 16),
    b = Math.floor((r.maxConnector - e.connector + 1e-12) * 16);
  const lo = Math.ceil((r.minCut + e.outlet - 1e-12) * 16),
    hi = Math.floor((r.maxCut - e.outlet + 1e-12) * 16);
  const link = build(s.pose).cut;
  if (
    held &&
    (link - e.connector < r.minConnector - 1e-12 ||
      link + e.connector > r.maxConnector + 1e-12)
  )
    return none("held connector uncertainty exceeds stock");
  if ((!held && a > b) || lo > hi)
    return none("no tape marks within saw limits");
  const { axis, turn } = guardedRoll(g, e, turns);
  const limit = (r.tolerance + 1e-9) ** 2;
  let bestD = 0,
    bestL = 0,
    least = Infinity,
    count = 0;
  for (let i = held ? 0 : a; i <= (held ? 0 : b); i++) {
    const D = (held ? link : i / 16) + 2 * g.f;
    const edge = (d: number) => {
      const q = g.q.clone().addScaledVector(g.v, -d);
      const z = q.dot(axis),
        perp = q.addScaledVector(axis, -z).lengthSq();
      // For this connector extreme, select the farther outlet end.
      return (L: number) => perp + (Math.abs(L - z) + e.outlet) ** 2;
    };
    const lower = edge(D - e.connector),
      upper = edge(D + e.connector);
    for (let j = lo; j <= hi; j++) {
      const L = j / 16 + g.f,
        worst = Math.max(lower(L), upper(L));
      if (worst <= limit) count++;
      if (worst < least) {
        least = worst;
        bestD = D;
        bestL = L;
      }
    }
  }
  const fit = g.fit(turn, bestD, bestL);
  const range = (held ? heldError : twoError)(s, point, r, fit.pose, e);
  if (range.covered !== count > 0)
    throw Error("Unable to replay the worst-case mark selection.");
  return {
    failure: count
      ? null
      : held
        ? "no outlet mark covers the error range"
        : "no tape pair covers the error range",
    turns,
    count,
    best: { fit, range },
  };
}

export function guardedRoll(
  g: TwoGeometry,
  e: Errors,
  turns: [number, number][],
) {
  const { s, point } = g;
  // On a circle the farthest angular separation from the peak is
  // min(180, distance(center,peak)+error). This is monotone in distance.
  // Both q·u and (q-Dv)·u peak at the same turn since v·u is constant.
  const { peak } = coneProjection(s, point);
  const turn = turns
    .flatMap(([l, h]) => (l <= peak && peak <= h ? [peak] : [l, h]))
    .sort((x, y) => Math.abs(wrap(x - peak)) - Math.abs(wrap(y - peak)))[0];
  const extreme = minimumProjection({ ...s.pose, turn }, g.q, e.turn);
  const axis = build({ ...s.pose, turn: extreme }).axis;
  return { axis, turn };
}
