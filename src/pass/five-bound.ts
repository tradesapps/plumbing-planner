import { quarters } from "../triple/quarter";
import {
  add,
  sub,
  div,
  mul,
  real,
  one,
  ray,
  sqrt,
  square,
  neg,
  zero,
  higher,
  lower,
  bound,
  type I,
} from "../bay/bounds";
import { throughFour } from "./four-bound";

type Axis = { x: I; y: I; z: I };
type Part = { name: string; angle: number; entry: number; exit: number };
const table: Part[] = [
  { name: "319", angle: 60, entry: 131, exit: 131 },
  { name: "321", angle: 45, entry: 150, exit: 150 },
  { name: "324", angle: 22.5, entry: 69, exit: 69 },
  { name: "320", angle: 60, entry: 131, exit: -219 },
  { name: "323", angle: 45, entry: 150, exit: -238 },
  { name: "326", angle: 22.5, entry: 69, exit: -150 },
];
const quarterParts = quarters.map((p) => ({
  name: String(p.n),
  angle: p.angle,
  entry: p.stop * 100,
  exit: (p.tip ? -p.tip : p.stop) * 100,
}));
const all = [...table, ...quarterParts];
const oriented = [
  ...all,
  ...all
    .filter((p) => p.exit < 0)
    .map((p) => ({ ...p, name: p.name + "R", entry: p.exit, exit: p.entry })),
];
const frac = (n: number) => div(real(n), real(100));
const minRun = (a: number, b: number) =>
  frac(Math.abs(a) + Math.abs(b) + (a > 0 && b > 0 ? 150 : 0));
const half = real(0.5),
  cos22 = ray(1).x,
  cos45 = ray(2).x;
const cos = (angle: number) =>
  angle === 90 ? zero : angle === 60 ? half : angle === 45 ? cos45 : cos22;
const g = div(one, real(48)),
  c = div(one, sqrt(add(one, square(g)))),
  s = mul(g, c);
const axis = { x: zero, y: s, z: c };
const d1 = frac(281),
  d2 = frac(219);
const y0 = sub(mul(half, cos22), mul(sqrt(real(0.75)), ray(1).z));
const positive = (x: I) => bound(higher(0n, x.lo), higher(0n, x.hi));
const rate = (v: Axis) => positive(sub(v.y, mul(g, v.z)));

// Given the down components, each preceding axis has two possible
// horizontal roots. Reconstruct from downstream, never sampling a roll.
function turn(v: Axis, y: I, angle: number, sign: number): Axis | null {
  const dot = sub(cos(angle), mul(y, v.y));
  const rr = sub(one, square(v.y));
  const disc = sub(mul(sub(one, square(y)), rr), square(dot));
  if (disc.hi < 0n) return null;
  const cross = sign > 0 ? sqrt(positive(disc)) : neg(sqrt(positive(disc)));
  return {
    x: div(add(mul(dot, v.x), mul(cross, v.z)), rr),
    y,
    z: div(sub(mul(dot, v.z), mul(cross, v.x)), rr),
  };
}
const sum = (a: I, b: I, h: I, k: I) => add(add(a, b), add(h, k));

export function throughFive(
  depth: number,
  offset: number,
  budget = 6000,
  expand = false,
  travel = 0,
  fullCorner = false,
) {
  if (!Number.isFinite(travel) || travel < 0) throw Error("Check inlet travel");
  const dx = add(real(offset), bound(real(-travel).lo, real(travel).hi));
  const outer = Math.abs(offset) + travel;
  if (real(outer).hi < higher(dx.hi, -dx.lo)) return null;
  const early = throughFour(depth, outer, expand);
  if (!early?.excluded) return null;
  if (!Number.isSafeInteger(budget) || budget < 0)
    throw Error("Check proof budget");
  const room = sub(sub(real(depth), frac(281)), mul(g, real(46.25)));
  const allowance = div(real(early.spare), d2);
  const initial = [
    bound(y0.lo, add(y0, allowance).hi),
    bound(s.lo, add(g, allowance).hi),
    bound(s.lo, add(g, allowance).hi),
  ];

  const maxLength = div(sub(real(depth), frac(281)), s).hi;
  const pending: string[] = [];
  let cells = 0,
    orders = 0;
  const allowed = oriented.filter((p) => expand || p.angle !== 90);
  for (const a of allowed)
    for (const b of allowed) {
      if (b.exit < 0 || (a.exit < 0 && b.entry < 0)) continue;
      orders++;
      // A full 1½″ ball at corner three must also miss the flat
      // inlet disk of the next hub along their common pipe.
      const d3 =
          fullCorner && a.entry > 0 ? frac(225 + a.entry) : minRun(69, a.entry),
        d4 = minRun(a.exit, b.entry);
      const vary3 = a.entry > 0,
        vary4 = a.exit > 0 && b.entry > 0;
      const todo = [initial];
      while (todo.length) {
        const box = todo.pop()!;
        const [y2, y3, y4] = box;
        if (cells >= budget) {
          pending.push(a.name + "/" + b.name);
          break;
        }
        cells++;
        const v4 = turn(axis, y4, b.angle, 1);
        if (!v4) continue;
        let maybe = false;
        roots: for (const j of [1, -1]) {
          const v3 = turn(v4, y3, a.angle, j);
          if (!v3) continue;
          for (const k of [1, -1]) {
            const v2 = turn(v3, y2, 22.5, k);
            if (!v2) continue;
            for (const l of [1, -1]) {
              const v1 = turn(v2, half, 22.5, l);
              if (!v1) continue;
              const r3 = rate(v3),
                r4 = rate(v4);
              const spare = sub(
                room,
                sum(
                  mul(d1, rate(v1)),
                  mul(d2, rate(v2)),
                  mul(d3, r3),
                  mul(d4, r4),
                ),
              );
              if (spare.hi < 0n) continue;
              const extra = (r: I, allowed: boolean) =>
                !allowed
                  ? zero
                  : bound(
                      0n,
                      r.lo > 0
                        ? lower(maxLength, div(positive(spare), r).hi)
                        : maxLength,
                    );
              const e3 = extra(r3, vary3),
                e4 = extra(r4, vary4);
              const x = sum(
                mul(d1, v1.x),
                mul(d2, v2.x),
                mul(add(d3, e3), v3.x),
                mul(add(d4, e4), v4.x),
              );
              if ([dx, neg(dx)].some((t) => x.lo <= t.hi && x.hi >= t.lo)) {
                maybe = true;
                break roots;
              }
            }
          }
        }
        if (!maybe) continue;
        const width = (i: number) => box[i].hi - box[i].lo;
        const i =
          width(0) >= width(1) && width(0) >= width(2)
            ? 0
            : width(1) >= width(2)
              ? 1
              : 2;
        if (width(i) < 256n) {
          pending.push(a.name + "/" + b.name);
          break;
        }
        const mid = (box[i].hi + box[i].lo) / 2n;
        for (const h of [bound(mid, box[i].hi), bound(box[i].lo, mid)])
          todo.push(box.map((x, n) => (n === i ? h : x)));
      }
    }
  return { orders, cells, pending, excluded: pending.length === 0 };
}
