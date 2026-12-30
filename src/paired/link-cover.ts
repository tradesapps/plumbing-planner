import { Interval as I } from "./interval";
import { directReach } from "./spacing";
import type { PairSite } from "./search";
import type { Pin } from "./assembly";

const f = I.fraction;
const range = (i: I) => ({ lo: i.lowerMicros, hi: i.upperMicros });
type Range = ReturnType<typeof range>;
const outside = (target: Range, reach: Range | null) =>
  !reach || target.hi < reach.lo || target.lo > reach.hi;
export function linkCover(site: PairSite, pins: Pin[]) {
  const p = pins.find((p) => p.id === "bridge");
  if (!p || p.size !== 3 || !(0 <= p.a.x && p.a.x < p.z.x && p.z.x <= 52))
    return null;
  // Enclose each observed endpoint to a millionth on both sides, also
  // covering numerical replay tolerance. All further rounding is outward.
  const x = (v: number) => f(Math.round(v * 1e6), 1e6).extend(1000000n);
  const u = f(48).div(f(2305).sqrt());
  const upstream = range(x(p.a.x).sub(u.mul(f(7, 8))));
  const downstream = range(x(p.z.x).add(u.mul(f(33, 8))));
  const reach = (w: PairSite["A"]) => {
    const r = directReach(w);
    return r ? range(r) : null;
  };
  const A = reach(site.A),
    B = reach(site.B);
  const excluded = [A, B].every(
    (r) => outside(upstream, r) && outside(downstream, r),
  );
  return { A, B, upstream, downstream, excluded };
}
