import { Vector3 } from "three";
import {
  leg,
  MAX_GAP,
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
function boundaries(s: Session, target: Target, center: number) {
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
  for (const D of [2 * f, 2 * f + MAX_GAP])
    system.push(sub(sq(Z), scale(mul(oneMinus, delta), D * D)));
  const right = scale(mul(mul(sq(Z), oneMinus), sq(M)), c * c);
  const K = mul(sub(H, scale(d, U)), M),
    L = sub(scale(sq(M), U), mul(d, H));
  for (const x of [0, 36]) {
    for (const p of [
      sub(K, scale(den, TRAP_FACE + f + x)),
      sub(L, scale(den, f + x)),
    ])
      system.push(sub(mul(sq(p), delta), right));
  }
  return system.flatMap((p) =>
    roots(p, -1, 1).map((x) => center + (2 * Math.atan(x)) / RAD),
  );
}

export function threeRanges(s: Session, t: Target) {
  const held = fixedBy(s.locks, "trap"),
    special = threeCuts(s, t, 180).trades;
  const points = held
    ? [s.pose.trap!]
    : [
        -180,
        -90,
        0,
        90,
        180,
        ...boundaries(s, t, -90),
        ...boundaries(s, t, 90),
        ...special.map((x) => x.heading),
      ];
  const cuts = [...new Set(points)].sort((a, b) => a - b);
  const probe = (a: number) => {
    const r = threeCutsAt(s, t, a);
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
    coverage: held
      ? "held heading"
      : "numerical boundary partition, not an infeasibility proof",
    intervals,
    trades: special,
  };
}
