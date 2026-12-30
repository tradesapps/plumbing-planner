import {
  bound,
  add,
  mul,
  real,
  higher,
  unit,
  zero,
  div,
  ray,
  sqrt,
  sub,
  type I,
} from "../bay/bounds";
import type { Bend, Scheme } from "./mixed";

// Required depth measured down from the top of the subfloor. Incoming
// tangent plumb down, exact outlet grade 1/4 in/ft and downstream +Z.
// Every straight (including axial takeoffs) obeys at least this fall.
const grade = div(real(1), real(48));
const cos = (a: Bend) => (a === 60 ? real(0.5) : ray(a === 45 ? 2 : 1).x);
const sin = (a: Bend) =>
  a === 60 ? sqrt(real(0.75)) : ray(a === 45 ? 2 : 1).z;
const face = (a: Bend, v: Scheme["source"]) =>
  a === 60
    ? real(2)
    : a === 45
      ? real(2.25)
      : v === "print"
        ? real(1.25)
        : div(real(144), real(100));
const parts: Bend[] = [22.5, 45, 60];
const inches = (x: bigint) => Number(x) / Number(unit);
function overhead(c: I, s: I) {
  const x = sub(c, mul(s, grade));
  return bound(higher(0n, x.lo), higher(0n, x.hi));
}
// Excess depth per inch of direction v = -v.y - g * v.z.
// After cumulative bend A≤90° the smallest possible excess per inch
// is max(0,cos(A)-g sin(A)). No later straight can offset this cost.
export function headroom(
  z: number,
  depth: number,
  source: Scheme["source"] = "print",
) {
  if (z < 0 || depth < 0) throw Error("Use positive distance and depth.");
  const deck = real(0.75);
  const base = add(deck, mul(grade, real(z)));
  const all = parts.flatMap((a) =>
    parts.map((b) => {
      const f = face(a, source),
        h = face(b, source);
      const first = mul(add(f, h), overhead(cos(a), sin(a)));
      const nextCos = sub(mul(cos(a), cos(b)), mul(sin(a), sin(b)));
      const nextSin = add(mul(sin(a), cos(b)), mul(cos(a), sin(b)));
      // If the first two turns cannot reach the receiver direction,
      // another hub is compulsory. Use the smallest permitted next fitting.
      const second =
        a + b < 90
          ? mul(add(h, face(22.5, source)), overhead(nextCos, nextSin))
          : zero;
      const total = add(add(base, f), add(first, second));
      return {
        a,
        b,
        first: inches(first.lo),
        second: inches(second.lo),
        lip: inches(f.lo),
        depth: inches(total.lo),
      };
    }),
  );
  const witness = all.reduce((a, b) => (a.depth < b.depth ? a : b));
  const lower = witness.depth;
  return {
    minimum: lower,
    base: inches(base.lo),
    all,
    limiting: [witness.a, witness.b],
    excluded: inches(real(depth).hi) < lower,
  };
}
