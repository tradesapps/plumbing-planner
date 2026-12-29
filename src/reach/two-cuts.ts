import { Vector3 } from "three";
import { build, DEPTH, leg, fixedBy, MAX_GAP, RAD, conflict } from "./model";
import {
  axisError,
  coneDomain,
  coneProjection,
  nearestOutlet,
} from "./outlet-cone";
import type { ConeQuery } from "./cone-window";
import type { Session } from "./session";

export type TwoRequest = ConeQuery & {
  minConnector: number;
  maxConnector: number;
};
export const clamp = (x: number, a: number, b: number) =>
  Math.max(a, Math.min(b, x));
function geometry(s: Session, point: number[], r: TwoRequest) {
  const domain = coneDomain(s, r);
  const { minConnector: lo, maxConnector: hi } = r;
  if (
    !Number.isFinite(lo) ||
    !Number.isFinite(hi) ||
    lo < 2 * DEPTH ||
    lo > hi ||
    hi > MAX_GAP + 2 * DEPTH
  )
    throw Error("Use connector cuts from 1.5″ to 13.5″.");
  if (!Number.isFinite(r.tolerance) || r.tolerance < 0)
    throw Error("Supply a nonnegative position allowance.");
  coneProjection(s, point);
  const p = s.pose,
    m = build(p),
    pinned = !!fixedBy(s.locks, "pipe");
  const q = new Vector3(...point).sub(m.first),
    v = m.v;
  const f = leg(p.angle) - DEPTH,
    c = Math.cos(p.angle * RAD),
    sn = Math.sin(p.angle * RAD),
    x = q.dot(v);
  // D and L are distances from one bend center to the next, then to the cut end.
  const A = 2 * f + (pinned ? m.cut : lo),
    B = 2 * f + (pinned ? m.cut : hi);
  const U = f + domain.minCut,
    V = f + domain.maxCut;
  const failure =
    pinned && (m.cut < lo || m.cut > hi)
      ? "held connector outside stock"
      : domain.failure;
  function withGap(D: number): Session {
    if (pinned) return s;
    return {
      ...s,
      pose: { ...p, gap: clamp(D - 2 * f - 2 * DEPTH, 0, MAX_GAP) },
    };
  }
  function fit(turn: number, D: number, L: number) {
    const pose = {
      ...withGap(D).pose,
      turn,
      tail: domain.fixedCut
        ? p.tail!
        : clamp(L - f - DEPTH, Number.EPSILON, 36),
    };
    if (conflict(p, pose, s.locks))
      throw Error("Placement would change a held part.");
    const actual = build(pose);
    const delta = actual.point.clone().sub(new Vector3(...point)),
      axis = actual.axis.toArray();
    const degrees = axisError(axis, r);
    if (
      (degrees !== null && degrees > r.degrees! + 1e-8) ||
      !domain.turns.some(([a, b]) => turn >= a - 1e-9 && turn <= b + 1e-9) ||
      actual.cut < lo - 1e-9 ||
      actual.cut > hi + 1e-9 ||
      actual.tailCut! < r.minCut - 1e-9 ||
      actual.tailCut! > r.maxCut + 1e-9
    )
      throw Error("Failed replay of two-cut constraints.");
    return {
      pose,
      connector: actual.cut,
      outlet: actual.tailCut!,
      point: actual.point.toArray(),
      axis,
      delta: delta.toArray(),
      degrees,
      miss: delta.length(),
      inside: delta.length() <= r.tolerance + 1e-9,
    };
  }
  return {
    s,
    point,
    r,
    q,
    v,
    x,
    f,
    c,
    sn,
    A,
    B,
    U,
    V,
    withGap,
    fit,
    failure,
    domain,
  };
}
export type TwoGeometry = ReturnType<typeof geometry>;
export const twoGeometry = geometry;
export function nearestAt(
  g: TwoGeometry,
  turn: number,
  A = g.A,
  B = g.B,
  U = g.U,
  V = g.V,
) {
  const { q, c, x, s, fit } = g;
  const u = build({ ...s.pose, turn }).axis;
  const y = q.dot(u);
  const l = (y - c * x) / (1 - c * c);
  const d = x - c * l;
  // A positive-definite quadratic in D,L. Interior or one edge projection.
  const options = [
    ...[A, B].map((t) => fit(turn, t, clamp(y - c * t, U, V))),
    ...[U, V].map((t) => fit(turn, clamp(x - c * t, A, B), t)),
  ];
  if (l >= U && l <= V && d >= A && d <= B) options.push(fit(turn, d, l));
  return options.sort((a, b) => a.miss - b.miss)[0];
}
export function nearestTwo(s: Session, point: number[], r: TwoRequest) {
  const g = geometry(s, point, r);
  if (g.failure)
    return {
      failure: g.failure,
      fit: null,
      keepConnector: null,
      keepOutlet: null,
    };
  // u(turn)·v = c for every turn. Subtracting Dv from q shifts the
  // projection by the constant Dc, so all positive lengths share a best turn.
  const turn = nearestOutlet(s, point, r).fit!.pose.turn;
  const m = build(s.pose),
    D = m.cut + 2 * g.f,
    L = m.tailCut! + g.f;
  return {
    failure: null,
    fit: nearestAt(g, turn),
    keepConnector: D >= g.A && D <= g.B ? nearestAt(g, turn, D, D) : null,
    keepOutlet:
      L >= g.U && L <= g.V ? nearestAt(g, turn, g.A, g.B, L, L) : null,
  };
}
