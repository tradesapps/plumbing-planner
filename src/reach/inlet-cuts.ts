import { dimensions, envelope, chooseEnvelope } from "./envelope";
import {
  DEPTH,
  fixedBy,
  leg,
  LINK,
  TRAP_FACE,
  RISE,
  RAD,
  type Part,
} from "./model";
import { apply, type Session } from "./session";

const sockets = 2 * DEPTH,
  eps = 1e-9;
export function withInlet(s: Session, cut: number) {
  if (s.pose.trap === null) throw Error("Use a rigid trap.");
  if (!Number.isFinite(cut) || cut <= sockets || cut > sockets + 36)
    throw Error("Inlet cut must exceed 1.5 inches and be at most 37.5.");
  if (cut === (s.pose.lead ?? LINK) + sockets) return s;
  return apply(s, { type: "place", change: { lead: cut - sockets } });
}
export function inletCuts(s: Session, point: number[]) {
  const now = envelope(s, point),
    p = s.pose;
  const { low, high, square } = dimensions(p);
  const base = TRAP_FACE + leg(p.angle);
  const [x, y, z] = point,
    r = Math.hypot(x, y),
    h = z - RISE;
  const currentCut = (p.lead ?? LINK) + sockets,
    marks: number[] = [];
  const report = { currentCut, currentPaths: now.options.length, point, marks };
  const empty = (status = "empty") => ({
    ...report,
    status,
    interval: null,
    openLow: false,
  });
  const paths = (cut: number) =>
    envelope(withInlet(s, cut), point).options.length;
  if (fixedBy(s.locks, "lead")) {
    if (!now.options.length) return empty("held");
    if (Number.isInteger(currentCut * 16)) marks.push(currentCut);
    return {
      ...report,
      status: "found",
      openLow: false,
      interval: [currentCut, currentCut],
    };
  }
  if (square - h * h < -eps) return empty();
  // For either axial bound x, K² + 2Kx + B² is increasing in K.
  // Intersect both resulting limits with |K-r| <= sqrt(B²-h²).
  const q = Math.sqrt(Math.max(0, square - h * h));
  const root = (a: number) =>
    Math.sqrt(Math.max(0, r * r + h * h - square + a * a)) - a;
  let lo = Math.max(base, root(high), r - q),
    hi = Math.min(base + 36, root(low), r + q);
  if (hi <= base || lo > hi + eps) return empty();
  if (fixedBy(s.locks, "trap")) {
    const t = p.trap! * RAD,
      along = x * Math.cos(t) + y * Math.sin(t),
      side = y * Math.cos(t) - x * Math.sin(t);
    const v = square - h * h - side * side;
    if (v < -eps) return empty("held");
    // The projection from the first center is positive, so only the
    // smaller root can be used.
    const k = along - Math.sqrt(Math.max(0, v));
    if (k <= base || k < lo - eps || k > hi + eps) return empty("held");
    lo = hi = Math.min(base + 36, k);
  }
  const openLow = lo === base;
  const min = Math.min(lo - base, 36) + sockets,
    max = Math.max(min, hi - base + sockets);
  if (!paths(openLow ? (min + max) / 2 : min) || !paths(max))
    return empty("unresolved");
  for (
    let n = Math.max(25, Math.ceil((min - eps) * 16));
    n <= Math.floor((max + eps) * 16);
    n++
  ) {
    if (paths(n / 16)) marks.push(n / 16);
  }
  return { ...report, status: "found", interval: [min, max], openLow };
}

export function useInletCut(
  s: Session,
  point: number[],
  cut: number,
  rank: number,
  pin?: Part,
) {
  return chooseEnvelope(withInlet(s, cut), point, rank, pin);
}
