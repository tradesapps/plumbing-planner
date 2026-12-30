import { quarters } from "../triple/quarter";
import {
  add,
  sub,
  mul,
  div,
  square,
  sqrt,
  zero,
  one,
  ray,
  real,
  neg,
  bound,
  unit,
  higher,
  lower,
  type I,
} from "../bay/bounds";
import { parts } from "../triple/duo";

// Exact binary inch fractions for the catalog rows. A negative leg is a spigot.
type Leg = { angle: number; enter: number; exit: number; id: string };
const stock: Leg[] = [...parts, ...quarters].flatMap(
  ({ n, angle, stop, tip }) => [
    { angle, enter: stop, exit: tip ? -tip : stop, id: String(n) },
    ...(tip ? [{ angle, enter: -tip, exit: stop, id: n + "R" }] : []),
  ],
);
const compatible = (a: Leg, b: Leg) => a.exit > 0 || b.enter > 0;
const fixed = (a: Leg, b: Leg) => a.exit < 0 || b.enter < 0;
const gap = (a: Leg, b: Leg) =>
  real(Math.abs(a.exit) + Math.abs(b.enter) + (fixed(a, b) ? 0 : 1.5));
const cos = (angle: number) =>
  angle === 90 ? zero : angle === 60 ? real(0.5) : ray(angle === 45 ? 2 : 1).x;
const positive = (a: I) => bound(higher(0n, a.lo), higher(0n, a.hi));
const g = div(one, real(48)),
  c = div(one, sqrt(add(one, square(g)))),
  s = mul(g, c);

// Relax downstream reach and all frame and profile restrictions except the
// deck. Project the feasible length polygon onto X at each axis interval.
export function throughThree(
  depth: number,
  offset: number,
  budget = 8192,
  expand = false,
  travel = 0,
) {
  if (!(
    depth > 0 &&
    depth <= 8 &&
    Number.isFinite(offset) &&
    Number.isFinite(travel) &&
    travel >= 0 &&
    Number.isSafeInteger(budget) &&
    budget >= 0
  ))
    throw Error("Check short-chain bounds");
  const target = add(real(offset), bound(real(-travel).lo, real(travel).hi));
  const room = sub(real(depth), add(real(1.5), mul(g, real(46.25))));
  let boxes = 0;
  const open: string[] = [];
  const counts = [0, 0, 0];
  const allowed = stock.filter((p) => expand || p.angle !== 90);
  for (const a of allowed) {
    if (a.enter < 0) continue;
    if (a.exit > 0) counts[0]++; // No listed single bend turns from down to grade.
    const y1 = cos(a.angle),
      r1sq = sub(one, square(y1));
    const firstRate = sub(y1, mul(g, sqrt(r1sq)));
    const available = sub(room, real(a.enter));
    for (const b of allowed) {
      if (!compatible(a, b)) continue;
      const d1 = gap(a, b);
      const left = sub(available, mul(d1, firstRate));
      const pairs: (Leg | null)[] = b.exit > 0 ? [null] : [];
      for (const t of allowed)
        if (t.exit > 0 && compatible(b, t)) pairs.push(t);
      for (const t of pairs) {
        counts[t ? 2 : 1]++;
        if (a.angle === 90 || left.hi < 0n) continue;
        const d2 = t ? gap(b, t) : zero;
        const label = [a.id, b.id, ...(t ? [t.id] : [])].join("/");
        const upper = t ? add(g, div(left, d2)).hi : s.hi;
        if (upper < s.lo) continue;
        if (upper >= unit) {
          open.push(label);
          continue;
        }
        const todo = [bound(s.lo, upper)];
        while (todo.length) {
          if (boxes >= budget) {
            open.push(label);
            break;
          }
          boxes++;
          const y = todo.pop()!;
          // y is the second down component. The outgoing cone gives z.
          // With two bends the second direction is already the outlet.
          const z = t ? div(sub(cos(t.angle), mul(s, y)), c) : c;
          const r2sq = sub(one, square(y));
          const x2sq = t ? sub(r2sq, square(z)) : zero;
          const dot = sub(cos(b.angle), mul(y1, y));
          const crossSq = sub(mul(r1sq, r2sq), square(dot));
          if (x2sq.hi < 0n || crossSq.hi < 0n) continue;
          if (r2sq.lo <= 0n) {
            open.push(label);
            break;
          }
          const x = sqrt(positive(x2sq)),
            root = sqrt(positive(crossSq));
          const secondRate = positive(sub(y, mul(g, z)));
          let possible = false;
          // Reflect both axes together to take x2>=0, then test both
          // signed offsets. Both signs of the horizontal cross product matter.
          for (const k of [root, neg(root)]) {
            const x1 = div(add(mul(dot, x), mul(k, z)), r2sq);
            const z1 = div(sub(mul(dot, z), mul(k, x)), r2sq);
            const cost = sub(y1, mul(g, z1));
            const spare = sub(
              sub(available, mul(d1, cost)),
              mul(d2, secondRate),
            );
            if (spare.hi < 0n) continue;
            const range = (d: I, rate: I, locked: boolean) => {
              if (locked) return d;
              if (rate.lo <= 0n) return null;
              return bound(d.lo, add(d, div(positive(spare), rate)).hi);
            };
            const m = range(d1, cost, fixed(a, b)),
              n = range(d2, secondRate, !t || fixed(b, t));
            if (!m || !n) {
              possible = true;
              break;
            }
            const reach = add(mul(m, x1), mul(n, x));
            possible = [target, neg(target)].some(
              (o) => lower(o.hi, reach.hi) >= higher(o.lo, reach.lo),
            );
            if (possible) break;
          }
          if (!possible) continue;
          if (!t || y.hi - y.lo < 32n) {
            open.push(label);
            break;
          }
          const mid = (y.lo + y.hi) / 2n;
          todo.push(bound(y.lo, mid), bound(mid, y.hi));
        }
      }
    }
  }
  return { counts, boxes, open, excluded: open.length === 0 };
}
