import { Vector3 } from "three";
import { dimensions, envelope, chooseEnvelope } from "./envelope";
import { build, DEPTH, fixedBy, leg, MAX_GAP, RISE, type Part } from "./model";
import { apply, type Session } from "./session";

type Interval = [number, number];
const eps = 1e-9;
const insertions = 2 * DEPTH;

function bounds(s: Session, point: number[]): Interval | null {
  const p = s.pose,
    { K, c, L, s: sn } = dimensions(p),
    f = leg(p.angle);
  const radius = Math.hypot(point[0], point[1]),
    dz = point[2] - RISE;
  // x = (r²+h²-K²-B²)/(2K). Require Dc+Lcos(2a) <= x <= Dc+L
  // and K+x <= r. All three lhs quadratics increase for D>0.
  // A negative radicand gives no positive root, so a lower bound is
  // vacuous in that case and an upper bound excludes the whole domain.
  const norm2 = radius ** 2 + dz ** 2;
  const root = (linear: number, constant: number) =>
    Math.sqrt(Math.max(0, linear ** 2 - constant)) - linear;
  const bend = (offset: number) =>
    root((K + L) * c, K * K + L * L + 2 * K * offset - norm2);
  const extent = (d2: number) => root(L * c, L * L - d2);
  const low = Math.max(2 * f, bend(L), extent((radius - K) ** 2 + dz ** 2));
  const high = Math.min(2 * f + MAX_GAP, bend(L * (c * c - sn * sn)));
  if (low > high + eps) return null;
  const clamp = (D: number) =>
    Math.min(MAX_GAP, Math.max(0, D - 2 * f)) + insertions;
  if (fixedBy(s.locks, "trap")) {
    const single = extent(
      build(p).first.distanceToSquared(new Vector3(...point)),
    );
    if (single < low - eps || single > high + eps) return null;
    const cut =
      Math.abs(single - (p.gap + 2 * f)) <= eps
        ? p.gap + insertions
        : clamp(single);
    if (fixedBy(s.locks, "pipe") && cut !== p.gap + insertions) return null;
    return [cut, cut];
  }
  return [clamp(low), clamp(Math.max(low, high))];
}

function withCut(s: Session, cut: number) {
  if (!Number.isFinite(cut) || cut < insertions || cut > insertions + MAX_GAP)
    throw Error("Choose a connector cut between 1.5 and 13.5 inches.");
  if (cut === s.pose.gap + insertions) return s;
  return apply(s, { type: "place", change: { gap: cut - insertions } });
}

export function outletCuts(s: Session, point: number[]) {
  const current = envelope(s, point);
  const interval = bounds(s, point),
    marks: number[] = [];
  const held = fixedBy(s.locks, "trap") ?? null;
  const report = {
    point,
    held,
    currentCut: s.pose.gap + insertions,
    currentPaths: current.options.length,
    marks,
  };
  if (!interval) return { ...report, status: "empty", interval: null };
  const paths = (cut: number) =>
    envelope(withCut(s, cut), point).options.length;
  const [lo, hi] = interval;
  if (!paths(lo) || !paths(hi)) {
    return {
      ...report,
      status: fixedBy(s.locks, "first") ? "held" : "unresolved",
      interval: null,
    };
  }
  if (!fixedBy(s.locks, "pipe") || Number.isInteger(lo * 16)) {
    for (
      let tick = Math.ceil((lo - eps) * 16);
      tick <= Math.floor((hi + eps) * 16);
      tick++
    ) {
      if (paths(tick / 16)) marks.push(tick / 16);
    }
  }
  return { ...report, status: "found", interval };
}
export function checkOutletCut(s: Session, point: number[], cut: number) {
  const trial = withCut(s, cut);
  return envelope(trial, point);
}
export function useOutletCut(
  s: Session,
  point: number[],
  cut: number,
  rank: number,
  pin?: Part,
) {
  return chooseEnvelope(withCut(s, cut), point, rank, pin);
}
