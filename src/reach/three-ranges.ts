import { fallThreshold, fallReport } from "./three-grade";
import { type CutLimits } from "./cut-limits";
import { Vector3 } from "three";
import {
  leg,
  MAX_GAP,
  DEPTH,
  RISE,
  TRAP_FACE,
  RAD,
  fixedBy,
  type Target,
} from "./model";
import { type Session } from "./session";
import { threeCutsAt, threeCuts, type Placement } from "./three-cuts";
import { roots, product as mul, sum } from "./polynomial";

type Interval = {
  from: number;
  to: number;
  includeFrom: boolean;
  includeTo: boolean;
  witness: Placement;
};
const sq = (p: number[]) => mul(p, p);
const scale = (p: number[], k: number) => p.map((x) => x * k);
const sub = (p: number[], q: number[]) => sum(p, q, -1);

// h is horizontal. With t=tan((heading-center)/2), every h component
// has denominator M. Two semicircles keep |t| <= 1.
function boundaries(
  s: Session,
  target: Target,
  center: number,
  limits?: CutLimits,
  minimum?: number,
) {
  const u = target.axis.clone().normalize(),
    q = target.point.clone();
  q.z -= RISE;
  const f = leg(s.pose.angle),
    c = Math.cos(s.pose.angle * RAD),
    b = Math.cos(2 * s.pose.angle * RAD);
  const i = new Vector3(Math.cos(center * RAD), Math.sin(center * RAD), 0),
    j = new Vector3(-i.y, i.x, 0);
  const dot = (p: Vector3) => [i.dot(p), 2 * j.dot(p), -i.dot(p)];
  const M = [1, 0, 1],
    d = dot(u),
    H = dot(q),
    U = q.dot(u),
    Z = dot(u.clone().cross(q));
  const oneMinus = sub(M, d),
    delta = sub(d, scale(M, b)),
    den = mul(oneMinus, sum(M, d));
  // D² = (q·(h×u))² / ((1-h·u)(h·u-b)). For K and L,
  // multiply by 1-(h·u)², isolate D c (1-h·u), then square.
  const system = [oneMinus, delta, Z];
  if (minimum !== undefined) {
    // The z component of v is c u.z/(1+d) plus or minus
    // sqrt((d-b)/(1+d)) times (h×u).z / sqrt(1-d²).
    const w = dot(new Vector3(u.y, -u.x, 0));
    const z = sub(scale(sum(M, d), fallThreshold(minimum)), scale(M, c * u.z));
    system.push(sub(mul(sq(z), oneMinus), mul(sq(w), delta)));
  }
  function ends(name: keyof CutLimits, depth: number, max: number) {
    const band = limits?.[name];
    return [
      ...new Set([
        0,
        max,
        ...[band?.min, band?.max].flatMap((v) =>
          v !== undefined && v >= depth && v <= depth + max ? [v - depth] : [],
        ),
      ]),
    ];
  }
  for (const x of ends("connector", 2 * DEPTH, MAX_GAP)) {
    const D = 2 * f + x;
    system.push(sub(sq(Z), scale(mul(oneMinus, delta), D * D)));
  }
  const right = scale(mul(mul(sq(Z), oneMinus), sq(M)), c * c);
  const K = mul(sub(H, scale(d, U)), M),
    L = sub(scale(sq(M), U), mul(d, H));
  for (const [name, coord, offset, depth] of [
    ["inlet", K, TRAP_FACE + f, 2 * DEPTH],
    ["outlet", L, f, DEPTH],
  ] as const) {
    for (const x of ends(name, depth, 36)) {
      const p = sub(coord, scale(den, offset + x));
      system.push(sub(mul(sq(p), delta), right));
    }
  }
  return system.flatMap((p) =>
    roots(p, -1, 1).map((x) => center + (2 * Math.atan(x)) / RAD),
  );
}

export function threeRanges(
  s: Session,
  t: Target,
  limits?: CutLimits,
  minimum?: number,
) {
  const held = fixedBy(s.locks, "trap"),
    special = threeCuts(s, t, 180, [], limits, minimum).trades;
  const points = held
    ? [s.pose.trap!]
    : [
        -180,
        -90,
        0,
        90,
        180,
        ...boundaries(s, t, -90, limits, minimum),
        ...boundaries(s, t, 90, limits, minimum),
        ...special.map((x) => x.heading),
      ];
  const cuts = [...new Set(points)].sort((a, b) => a - b);
  const probe = (a: number) => {
    const r = threeCutsAt(s, t, a, undefined, limits, minimum);
    return r.status === "found" ? r.choice : undefined;
  };
  const intervals: Interval[] = [];
  function add(r: Interval) {
    const prev = intervals.at(-1);
    if (prev && prev.to === r.from && prev.includeTo && r.includeFrom) {
      const witness = probe((prev.from + r.to) / 2);
      if (witness) {
        prev.to = r.to;
        prev.includeTo = r.includeTo;
        prev.witness = witness;
        return;
      }
    }
    intervals.push(r);
  }
  const hits = cuts.map(probe);
  for (const [index, from] of cuts.entries()) {
    const at = hits[index];
    if (at)
      add({ from, to: from, includeFrom: true, includeTo: true, witness: at });
    if (index + 1 === cuts.length) break;
    const to = cuts[index + 1],
      mid = (from + to) / 2;
    if (!(mid > from && mid < to)) continue;
    const witness = probe(mid);
    if (witness)
      add({
        from,
        to,
        includeFrom: !!at,
        includeTo: !!hits[index + 1],
        witness,
      });
  }
  return {
    fall: fallReport(t.axis, minimum),
    coverage: held
      ? "held heading"
      : "numerical boundary partition, not an infeasibility proof",
    intervals,
    trades: special,
  };
}
