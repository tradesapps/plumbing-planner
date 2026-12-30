import {
  real as R,
  add,
  sub,
  mul,
  div,
  sqrt,
  square,
  bound,
  one,
  unit,
  neg,
  type I,
} from "../bay/bounds";
import { type Hand, head, type Head } from "./head";
import { terminalParts, type Tie } from "./tie";
type Base = Head["base"];
type Box = {
  z: I;
  left: I;
  right: I;
  hand: Hand;
  rear: Hand;
  part: Tie["part"];
};
const n = (x: bigint) => Number(x) / Number(unit);
const mid = (i: I) => n((i.lo + i.hi) / 2n);
const span = (lo: number, hi: number) => bound(R(lo).lo, R(hi).hi);
const c = sqrt(R(0.5)),
  length = sqrt(add(square(R(48)), one)),
  s = div(one, length),
  k = div(R(48), length);
const f = div(mul(c, sub(one, s)), k),
  b = sqrt(sub(R(0.5), square(f)));
const lateral = (sign: Hand) => (sign > 0 ? b : neg(b));
const mismatch = (a: I, depth: I, r: I) =>
  a.hi < r.lo || a.lo > sub(depth, r).hi;
const shell = R(1.25),
  barrel = R(1.5);
function screen(
  base: Base,
  q: Box,
  reserve: number,
  source: "table" | "print",
) {
  const { t, h } = base,
    { wall } = h.low;
  const depth = R(wall.face),
    demand = R(reserve);
  const r = add(shell, demand);
  if (mismatch(q.z, depth, add(barrel, demand))) return "barrel";
  const start = R(t.end.z);
  if (mismatch(start, depth, shell)) return "riser";
  const x = sub(R(wall.stackX), R(t.end.x)),
    z = sub(q.z, start);
  const squareL = add(square(x), square(z));
  const a = R(source === "print" ? 1.125 : 1.13);
  const parts = terminalParts(source, { part: q.part, hand: q.rear, cut: 1.5 });
  const d1 = add(add(a, a), q.left);
  const d2 = add(add(R(parts.w.C), R(parts.exit)), q.right);
  const b1 = lateral(q.hand),
    b2 = lateral(q.rear);
  const offset = add(mul(b1, d1), mul(b2, d2));
  const projected = sub(squareL, square(offset));
  if (projected.hi < 0n) return "offset";
  if (projected.lo < 0n || squareL.lo <= 0n) return null;
  const forward = sqrt(projected);
  if (
    forward.hi <
    add(mul(f, add(d1, d2)), mul(k, add(add(a, R(parts.inlet)), R(1.374)))).lo
  )
    return "length";
  const dx = div(add(mul(x, forward), mul(z, offset)), squareL);
  const dz = div(sub(mul(z, forward), mul(x, offset)), squareL);
  const second = add(start, mul(d1, add(mul(f, dz), mul(b1, dx))));
  if (mismatch(second, depth, shell)) return "entry";
  const third = sub(q.z, mul(d2, add(mul(f, dz), mul(b2, dx))));
  if (mismatch(third, depth, r)) return "exit";
  const lip = sub(third, mul(mul(k, dz), add(R(parts.inlet), R(0.687))));
  if (mismatch(lip, depth, r)) return "lip";
  return null;
}
export type Range = {
  depth: [number, number];
  reserve: number;
  part: Tie["part"];
  source?: "table" | "print";
  minimum?: number;
  limit?: number;
};
const width = (i: I) => n(i.hi - i.lo);
export function tieRange(base: Base, range: Range) {
  const {
    depth: [lo, hi],
    reserve,
    part,
    minimum = 1.374,
    source = base.h.settings.source,
    limit = 2048,
  } = range;
  if (!(
    base.pass &&
    minimum >= 1.374 &&
    minimum <= 24 &&
    hi >= lo &&
    reserve >= 0 &&
    reserve <= 1 &&
    Number.isInteger(limit) &&
    limit >= 0 &&
    limit <= 50000
  ))
    throw Error("Check range or budget");
  const todo: Box[] = [];
  for (const hand of [-1, 1] as const)
    for (const rear of [-1, 1] as const)
      todo.push({
        z: span(lo, hi),
        left: span(minimum, 24),
        right: part === "321" ? span(minimum, 24) : R(0),
        hand,
        rear,
        part,
      });
  let checked = 0,
    unresolved = 0;
  const rejected: Record<string, number> = {};
  let witness: Head | null = null;
  // Breadth first. Never discard a live box for a failed midpoint.
  for (; checked < todo.length && checked < limit;) {
    const p = todo[checked++];
    const reject = screen(base, p, reserve, source);
    if (reject) {
      rejected[reject] = (rejected[reject] ?? 0) + 1;
      continue;
    }
    const z = lo === hi ? lo : mid(p.z);
    if (z >= lo && z <= hi) {
      try {
        const t = head(
          base,
          z,
          p.hand,
          mid(p.left),
          2.125,
          true,
          { hand: p.rear, part, cut: mid(p.right) },
          source,
        );
        const u = t.fitting!;
        if (
          t.status === "conditional" &&
          Math.min(u.barrel, u.bend) >= reserve
        ) {
          witness = t;
          break;
        }
      } catch (e) {
        if (!(
          e instanceof Error && /remaining run|forward heading/.test(e.message)
        ))
          throw e;
      }
    }
    const keys = ["z", "left", "right"] as const;
    const scale = (a: (typeof keys)[number]) =>
      width(p[a]) * (a === "z" ? 7 : 1);
    const key = keys.reduce((a, b) => (scale(a) > scale(b) ? a : b));
    const v = p[key],
      half = (v.lo + v.hi) / 2n;
    if (width(v) < 1e-6) {
      unresolved++;
      continue;
    }
    todo.push(
      { ...p, [key]: bound(v.lo, half) },
      { ...p, [key]: bound(half, v.hi) },
    );
  }
  const open = todo.length - checked + unresolved;
  const status = witness ? "witness" : open ? "unresolved" : "excluded";
  return { status, checked, rejected, open, witness };
}
