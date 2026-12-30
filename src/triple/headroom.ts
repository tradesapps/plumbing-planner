import { quarters } from "./quarter";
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
const cos = (a: Bend | 90) =>
  a === 90 ? zero : a === 60 ? real(0.5) : ray(a === 45 ? 2 : 1).x;
const sin = (a: Bend | 90) =>
  a === 90 ? real(1) : a === 60 ? sqrt(real(0.75)) : ray(a === 45 ? 2 : 1).z;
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

// Negative socket values are spigot tip distances. Allow either direction
// for the street fittings to relax (never tighten) the geometric screen.
export type DataSet = "print" | "table";
export function streetBound(
  z: number,
  depth: number,
  source: DataSet = "print",
  expand = false,
) {
  if (z < 0 || depth < 0) throw Error("Use positive distance and depth.");
  type Part = [string, Bend | 90, number, number];
  const street: Part[] =
    source === "table"
      ? [
          ["320", 60, 1.31, -2.19],
          ["323", 45, 1.5, -2.38],
          ["326", 22.5, 0.69, -1.5],
        ]
      : [
          ["320", 60, 1.3125, -2.1875],
          ["323", 45, 1.46875, -2.125],
          ["326", 22.5, 0.6875, -1.5],
        ];
  const first = source === "table" ? 1.31 : 1.25,
    small = source === "table" ? 0.69 : 0.5;
  if (expand) street.push(["302", 90, quarters[1].stop, -quarters[1].tip]);
  const bends: Part[] = [
    ["319", 60, first, first],
    ["321", 45, 1.5, 1.5],
    ["324", 22.5, small, small],
    ...street,
    ...street.map(([name, t, a, b]): Part => [name + " reversed", t, b, a]),
  ];
  if (expand)
    for (const p of quarters)
      if (!p.tip) bends.push([String(p.n), 90, p.stop, p.stop]);
  // A direct connection includes one hub stop and one spigot tip.
  // A pair of positive stops requires at least 1.5 inches of pipe.
  // Use exact ten-thousandths for the table sensitivity check.
  const length = (x: number) =>
    source === "table"
      ? div(real(Math.round(10000 * x) / 100), real(100))
      : real(x);
  function spacing(out: number, into: number) {
    return length(
      Math.abs(out) + Math.abs(into) + (out > 0 && into > 0 ? 1.5 : 0),
    );
  }
  const rows: { prefix: string[]; depth: number }[] = [];
  const base = add(real(1.5), mul(real(z), grade)); // 3/4 deck plus 3/4 first hub
  for (const [i, a, h, u] of bends) {
    if (h < 0 || a === 90) continue; // plain pipe in, strictly downhill out
    for (const [j, b, v, w] of bends) {
      if (u < 0 && v < 0) continue;
      const first = add(
        add(base, length(h)),
        mul(spacing(u, v), overhead(cos(a), sin(a))),
      );
      if (a + b >= 90) {
        rows.push({ prefix: [i, j], depth: inches(first.lo) });
        continue;
      }
      const second = overhead(
        sub(mul(cos(a), cos(b)), mul(sin(a), sin(b))),
        add(mul(sin(a), cos(b)), mul(cos(a), sin(b))),
      );
      for (const [k, , t] of bends) {
        if (w < 0 && t < 0) continue;
        rows.push({
          prefix: [i, j, k],
          depth: inches(add(first, mul(spacing(w, t), second)).lo),
        });
      }
    }
  }
  rows.sort((x, y) => x.depth - y.depth);
  const minimum = rows[0].depth;
  const room = inches(real(depth).hi);
  return {
    minimum,
    excluded: room < minimum,
    rows,
    possible: rows.filter((r) => r.depth <= room),
  };
}
